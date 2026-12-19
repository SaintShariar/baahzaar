import { createHash } from 'node:crypto';
import { all, db, get, run, tx } from '../db';
import { fredCandles } from './fred';

/**
 * Economic calendar backed by a public weekly release-schedule feed. Every
 * successful download is archived in SQLite, so past weeks stay browsable and
 * the calendar keeps working (stale) while the feed is unreachable.
 */

db.exec(`CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  ts INTEGER NOT NULL,
  title TEXT NOT NULL,
  country TEXT NOT NULL,
  impact TEXT NOT NULL,
  forecast TEXT NOT NULL DEFAULT '',
  previous TEXT NOT NULL DEFAULT '',
  actual TEXT NOT NULL DEFAULT '',
  actual_source TEXT,
  updated_at INTEGER NOT NULL
)`);
db.exec('CREATE INDEX IF NOT EXISTS calendar_events_ts ON calendar_events (ts)');
db.exec('CREATE TABLE IF NOT EXISTS calendar_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');

const CALENDAR_FEED_URL = 'https://nfs.faireconomy.media/ff_calendar_{week}.json';
const FEEDS = ['thisweek', 'nextweek'].map((week) => CALENDAR_FEED_URL.replace('{week}', week));
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36',
  Accept: 'application/json',
};
const TTL_MS = 20 * 60_000;
const FAIL_BACKOFF_MS = 5 * 60_000;
const RATE_LIMIT_BACKOFF_MS = 30 * 60_000;
const DAY_MS = 86_400_000;

export type Impact = 'high' | 'medium' | 'low' | 'holiday' | 'none';
export type CalendarSource = 'live' | 'cache' | 'sample';

export type CalendarEvent = {
  id: string;
  ts: number;
  title: string;
  country: string;
  impact: Impact;
  allDay: boolean;
  forecast: string;
  previous: string;
  actual: string;
  actualSource?: string;
};

type Row = {
  id: string;
  ts: number;
  title: string;
  country: string;
  impact: Impact;
  forecast: string;
  previous: string;
  actual: string;
  actual_source: string | null;
};

const IMPACTS: Record<string, Impact> = { high: 'high', medium: 'medium', low: 'low', holiday: 'holiday' };

const toEvent = (r: Row): CalendarEvent => ({
  id: r.id,
  ts: r.ts,
  title: r.title,
  country: r.country,
  impact: r.impact,
  allDay: r.impact === 'holiday',
  forecast: r.forecast,
  previous: r.previous,
  actual: r.actual,
  actualSource: r.actual_source ?? undefined,
});

const meta = (key: string) => get<{ value: string }>('SELECT value FROM calendar_meta WHERE key = ?', key)?.value;
const setMeta = (key: string, value: string) =>
  run('INSERT INTO calendar_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);

let lastError: string | null = null;
let retryAt = 0;
let inflight: Promise<void> | null = null;

async function download(url: string): Promise<any[] | null> {
  // Upstream error text can include the request URL or response body, which must not reach clients.
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12_000) }).catch(() => {
    throw new Error('Calendar feed unreachable');
  });
  if (res.status === 404) return null;
  if (res.status === 429) {
    retryAt = Date.now() + RATE_LIMIT_BACKOFF_MS;
    throw new Error('Calendar feed rate limited (429)');
  }
  if (!res.ok) throw new Error(`Calendar feed returned ${res.status}`);
  const body = await res.json().catch(() => null);
  if (!Array.isArray(body)) throw new Error('Calendar feed returned an unexpected payload');
  return body;
}

function archive(rows: any[]) {
  const now = Date.now();
  const parsed = rows
    .map((e) => {
      const ts = Date.parse(e.date);
      const title = String(e.title ?? '').trim();
      const country = String(e.country ?? '').trim().toUpperCase();
      if (!Number.isFinite(ts) || !title || !country) return null;
      const id = createHash('sha1').update(`${country}|${title}|${ts}`).digest('hex').slice(0, 16);
      const impact = IMPACTS[String(e.impact ?? '').toLowerCase()] ?? 'none';
      return { id, ts, title, country, impact, forecast: String(e.forecast ?? ''), previous: String(e.previous ?? ''), actual: String(e.actual ?? '') };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);
  if (!parsed.length) return;
  const from = Math.min(...parsed.map((e) => e.ts));
  const to = Math.max(...parsed.map((e) => e.ts));
  tx(() => {
    // Events dropped or rescheduled upstream disappear from the covered window.
    const keep = new Set(parsed.map((e) => e.id));
    for (const r of all<{ id: string }>('SELECT id FROM calendar_events WHERE ts BETWEEN ? AND ?', from, to)) {
      if (!keep.has(r.id)) run('DELETE FROM calendar_events WHERE id = ?', r.id);
    }
    for (const e of parsed) {
      run(
        `INSERT INTO calendar_events (id, ts, title, country, impact, forecast, previous, actual, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET impact = excluded.impact, forecast = excluded.forecast, previous = excluded.previous,
           actual = CASE WHEN excluded.actual <> '' THEN excluded.actual ELSE calendar_events.actual END,
           actual_source = CASE WHEN excluded.actual <> '' THEN NULL ELSE calendar_events.actual_source END,
           updated_at = excluded.updated_at`,
        e.id,
        e.ts,
        e.title,
        e.country,
        e.impact,
        e.forecast,
        e.previous,
        e.actual,
        now,
      );
    }
  });
}

async function refresh() {
  const [current, next] = await Promise.allSettled(FEEDS.map(download));
  if (current.status === 'rejected') throw current.reason;
  if (current.value) archive(current.value);
  if (next.status === 'fulfilled' && next.value) archive(next.value);
  setMeta('fetched_at', String(Date.now()));
  lastError = null;
  fillActuals().catch(() => {});
}

/** Refreshes the archive when it is older than the TTL, honouring failure backoff. */
function ensureFresh(): Promise<void> {
  const fetchedAt = Number(meta('fetched_at') ?? 0);
  if (Date.now() - fetchedAt < TTL_MS || Date.now() < retryAt) return Promise.resolve();
  inflight ??= refresh()
    .catch((e: Error) => {
      lastError = e.message;
      retryAt = Math.max(retryAt, Date.now() + FAIL_BACKOFF_MS);
      console.warn(`Calendar feed unavailable: ${e.message}`);
    })
    .finally(() => (inflight = null));
  return inflight;
}

setInterval(() => void ensureFresh(), 5 * 60_000).unref();
setInterval(() => void fillActuals().catch(() => {}), 10 * 60_000).unref();

// ---------------------------------------------------------------------------
// Actuals from FRED for US releases the feed does not report
// ---------------------------------------------------------------------------

type Rule = { series: string; calc: 'level' | 'pct' | 'diff'; freq: 'monthly' | 'weekly' | 'daily'; fmt: (v: number) => string };

const pct1 = (v: number) => `${v.toFixed(1)}%`;
const millions = (v: number) => `${(v / 1000).toFixed(2)}M`;

const FRED_RULES: Record<string, Rule> = {
  'Unemployment Rate': { series: 'UNRATE', calc: 'level', freq: 'monthly', fmt: pct1 },
  'Unemployment Claims': { series: 'ICSA', calc: 'level', freq: 'weekly', fmt: (v) => `${Math.round(v / 1000)}K` },
  'Non-Farm Employment Change': { series: 'PAYEMS', calc: 'diff', freq: 'monthly', fmt: (v) => `${Math.round(v)}K` },
  'CPI m/m': { series: 'CPIAUCSL', calc: 'pct', freq: 'monthly', fmt: pct1 },
  'Core CPI m/m': { series: 'CPILFESL', calc: 'pct', freq: 'monthly', fmt: pct1 },
  'PPI m/m': { series: 'PPIFIS', calc: 'pct', freq: 'monthly', fmt: pct1 },
  'Retail Sales m/m': { series: 'RSAFS', calc: 'pct', freq: 'monthly', fmt: pct1 },
  'Core Retail Sales m/m': { series: 'RSFSXMV', calc: 'pct', freq: 'monthly', fmt: pct1 },
  'Industrial Production m/m': { series: 'INDPRO', calc: 'pct', freq: 'monthly', fmt: pct1 },
  'Capacity Utilization Rate': { series: 'TCU', calc: 'level', freq: 'monthly', fmt: pct1 },
  'Core PCE Price Index m/m': { series: 'PCEPILFE', calc: 'pct', freq: 'monthly', fmt: pct1 },
  'Housing Starts': { series: 'HOUST', calc: 'level', freq: 'monthly', fmt: millions },
  'Building Permits': { series: 'PERMIT', calc: 'level', freq: 'monthly', fmt: millions },
  'Federal Funds Rate': { series: 'DFEDTARU', calc: 'level', freq: 'daily', fmt: (v) => `${v.toFixed(2)}%` },
};

/** True when a FRED observation dated `obs` is the period reported by a release at `ts`. */
function matchesPeriod(rule: Rule, obs: number, ts: number): boolean {
  const o = new Date(obs);
  const r = new Date(ts);
  if (rule.freq === 'daily') return obs >= Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), r.getUTCDate());
  if (rule.freq === 'weekly') return ts - obs >= 3 * DAY_MS && ts - obs <= 8 * DAY_MS;
  const expected = r.getUTCFullYear() * 12 + r.getUTCMonth() - 1;
  return o.getUTCFullYear() * 12 + o.getUTCMonth() === expected;
}

const attempted = new Map<string, number>();

async function fillActuals() {
  const now = Date.now();
  const rows = all<Row>(
    "SELECT * FROM calendar_events WHERE country = 'USD' AND actual = '' AND ts BETWEEN ? AND ?",
    now - 3 * DAY_MS,
    now - 10 * 60_000,
  );
  for (const r of rows) {
    const rule = FRED_RULES[r.title];
    if (!rule || now - (attempted.get(r.id) ?? 0) < 30 * 60_000) continue;
    attempted.set(r.id, now);
    try {
      const obs = await fredCandles(rule.series, Math.min(now - r.ts, 30 * 60_000));
      const last = obs[obs.length - 1];
      const prev = obs[obs.length - 2];
      if (!last || !matchesPeriod(rule, last.time * 1000, r.ts)) continue;
      if (rule.calc !== 'level' && !prev) continue;
      const value = rule.calc === 'level' ? last.close : rule.calc === 'diff' ? last.close - prev.close : ((last.close - prev.close) / prev.close) * 100;
      run("UPDATE calendar_events SET actual = ?, actual_source = 'FRED' WHERE id = ? AND actual = ''", rule.fmt(value), r.id);
    } catch {
      /* FRED unavailable; retried on a later pass */
    }
  }
}

// ---------------------------------------------------------------------------
// Sample data when nothing has ever been downloaded
// ---------------------------------------------------------------------------

const SAMPLE: [day: number, hourUtc: number, country: string, impact: Impact, title: string, forecast: string, previous: string][] = [
  [0, 21.75, 'NZD', 'low', 'Services Activity Index', '', '51.7'],
  [0, 23.83, 'JPY', 'medium', 'Business Sentiment Survey', '26', '24'],
  [1, 2, 'CNY', 'medium', 'Industrial Production y/y', '5.3%', '5.6%'],
  [1, 9.5, 'GBP', 'medium', 'Claimant Count Change', '22.4K', '26.7K'],
  [1, 10, 'EUR', 'medium', 'Investor Sentiment Survey', '7.5', '7.4'],
  [1, 13.5, 'USD', 'high', 'Retail Sales m/m', '0.3%', '0.4%'],
  [1, 13.5, 'CAD', 'high', 'CPI m/m', '0.2%', '0.4%'],
  [2, 0.5, 'AUD', 'medium', 'Flash Manufacturing PMI', '50.2', '49.9'],
  [2, 7, 'GBP', 'high', 'CPI y/y', '2.6%', '2.3%'],
  [2, 9, 'EUR', 'high', 'Flash Services PMI', '51.0', '51.6'],
  [2, 15.5, 'USD', 'medium', 'Crude Oil Inventories', '-1.2M', '0.5M'],
  [2, 19, 'USD', 'high', 'Federal Funds Rate', '4.50%', '4.50%'],
  [2, 19.5, 'USD', 'high', 'FOMC Press Conference', '', ''],
  [3, 0, 'JPY', 'high', 'BOJ Policy Rate', '0.25%', '0.25%'],
  [3, 12, 'GBP', 'high', 'Official Bank Rate', '4.75%', '4.75%'],
  [3, 13.5, 'USD', 'medium', 'Unemployment Claims', '220K', '242K'],
  [3, 13.5, 'USD', 'medium', 'Philly Fed Manufacturing Index', '3.1', '-5.5'],
  [4, 7, 'GBP', 'medium', 'Retail Sales m/m', '0.5%', '-0.7%'],
  [4, 13.5, 'USD', 'high', 'Core PCE Price Index m/m', '0.2%', '0.3%'],
  [4, 13.5, 'CAD', 'medium', 'Retail Sales m/m', '0.6%', '0.4%'],
  [4, 15, 'USD', 'low', 'Revised Consumer Sentiment', '74.0', '74.0'],
  [5, 0, 'CHF', 'holiday', 'Bank Holiday', '', ''],
];

function sampleWeek(from: number, to: number): CalendarEvent[] {
  // Anchor the template on the Sunday (UTC) of the requested range.
  const start = new Date(from + 2 * DAY_MS);
  const sunday = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() - start.getUTCDay());
  return SAMPLE.map(([day, hour, country, impact, title, forecast, previous], i) => ({
    id: `sample-${i}`,
    ts: sunday + day * DAY_MS + hour * 3_600_000,
    title,
    country,
    impact,
    allDay: impact === 'holiday',
    forecast,
    previous,
    actual: '',
  })).filter((e) => e.ts >= from && e.ts < to);
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export type CalendarResponse = {
  events: CalendarEvent[];
  source: CalendarSource;
  fetchedAt: number | null;
  coverage: { from: number; to: number } | null;
  error: string | null;
};

export async function getCalendar(from: number, to: number): Promise<CalendarResponse> {
  const hasArchive = Boolean(get('SELECT 1 FROM calendar_events LIMIT 1'));
  const refresh = ensureFresh();
  // Serve the archive immediately when we have one; only block on the very first download.
  if (!hasArchive) await refresh;

  const fetchedAt = Number(meta('fetched_at') ?? 0) || null;
  const range = get<{ lo: number | null; hi: number | null }>('SELECT MIN(ts) AS lo, MAX(ts) AS hi FROM calendar_events');
  if (range?.lo == null || range.hi == null) {
    return { events: sampleWeek(from, to), source: 'sample', fetchedAt: null, coverage: null, error: lastError };
  }
  const events = all<Row>('SELECT * FROM calendar_events WHERE ts >= ? AND ts < ? ORDER BY ts, country, title', from, to).map(toEvent);
  const fresh = fetchedAt !== null && Date.now() - fetchedAt < 2 * TTL_MS && !lastError;
  return { events, source: fresh ? 'live' : 'cache', fetchedAt, coverage: { from: range.lo, to: range.hi }, error: lastError };
}

/** Earlier releases of the same event, newest first. */
export function getEventHistory(title: string, country: string) {
  return all<Row>('SELECT * FROM calendar_events WHERE title = ? AND country = ? AND ts <= ? ORDER BY ts DESC LIMIT 24', title, country, Date.now()).map(
    toEvent,
  );
}
