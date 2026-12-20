import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchCalendar, fetchCandles, fetchEventHistory } from '../api/market';
import { CATEGORIES, eventInfo, parseFigure, relatedSymbols, surprise, type EventCategory, type EventInfo, type FredLink } from '../calendarInfo';
import { useFlipList, useScrollPose } from '../motion';
import type { CalendarEvent, CalendarFeed, Impact } from '../types';
import FlipIcon from './FlipIcons';

type Props = {
  onClose: () => void;
  onSelectSymbol: (symbol: string) => void;
};

const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'CNY', 'ALL'];
const IMPACTS: { value: Exclude<Impact, 'none'>; label: string }[] = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'holiday', label: 'Holiday' },
];
const DAY_MS = 86_400_000;
const REFRESH_MS = 3 * 60_000;
const PREFS_KEY = 'baahzaar.calendar';

const ZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Zurich',
  'Europe/Moscow',
  'Africa/Johannesburg',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Hong_Kong',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland',
];

type Prefs = {
  tz: string;
  impacts: Impact[];
  currencies: string[];
  categories: EventCategory[];
  query: string;
};

const LOCAL_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const DEFAULT_PREFS: Prefs = {
  tz: LOCAL_TZ,
  impacts: ['high', 'medium', 'low', 'holiday'],
  currencies: CURRENCIES,
  categories: CATEGORIES.map((c) => c.value),
  query: '',
};

function loadPrefs(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<Prefs> | null;
    const prefs = { ...DEFAULT_PREFS, ...saved };
    new Intl.DateTimeFormat('en-US', { timeZone: prefs.tz });
    return prefs;
  } catch {
    return DEFAULT_PREFS;
  }
}

// ---------------------------------------------------------------------------
// Time zone helpers
// ---------------------------------------------------------------------------

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const formatters = new Map<string, Intl.DateTimeFormat>();

function zoned(ts: number, tz: string) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    });
    formatters.set(tz, f);
  }
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(ts)) p[part.type] = part.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, s: +p.second, wd: WEEKDAYS.indexOf(p.weekday) };
}

function offsetAt(ts: number, tz: string): number {
  const p = zoned(ts, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(ts / 1000) * 1000;
}

/** UTC milliseconds of 00:00 on the given calendar date in `tz`. */
function zonedMidnight(y: number, m: number, d: number, tz: string): number {
  const guess = Date.UTC(y, m - 1, d);
  return guess - offsetAt(guess - offsetAt(guess, tz), tz);
}

function weekRange(offset: number, tz: string, now: number) {
  const p = zoned(now, tz);
  const sunday = new Date(Date.UTC(p.y, p.m - 1, p.d - p.wd + offset * 7));
  const end = new Date(sunday.getTime() + 7 * DAY_MS);
  return {
    from: zonedMidnight(sunday.getUTCFullYear(), sunday.getUTCMonth() + 1, sunday.getUTCDate(), tz),
    to: zonedMidnight(end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate(), tz),
    sunday,
  };
}

const dayKey = (ts: number, tz: string) => {
  const p = zoned(ts, tz);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
};

function timeLabel(e: CalendarEvent, tz: string): string {
  if (e.allDay) return 'All Day';
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' })
    .format(e.ts)
    .replace(' ', '')
    .toLowerCase();
}

function zoneLabel(tz: string, now: number): string {
  const mins = Math.round(offsetAt(now, tz) / 60_000);
  const sign = mins < 0 ? '-' : '+';
  const abs = Math.abs(mins);
  const city = tz === 'UTC' ? 'UTC' : tz.split('/').pop()!.replace(/_/g, ' ');
  return `(GMT${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}) ${city}`;
}

const fmtDay = (ts: number, tz: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }).format(ts);

function ago(ts: number, now: number): string {
  const m = Math.round((now - ts) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

// ---------------------------------------------------------------------------
// Icons (original artwork)
// ---------------------------------------------------------------------------

export function CalendarIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" strokeLinecap="round" />
      <circle cx="8.5" cy="14" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="14" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="14" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="17.2" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ImpactGlyph({ impact }: { impact: Impact }) {
  const label = impact === 'none' ? 'Non-economic' : `${impact[0].toUpperCase()}${impact.slice(1)} impact`;
  if (impact === 'holiday') {
    return (
      <span className="cal-impact holiday" title="Holiday — market closed" aria-label="Holiday">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M4 14V2.5M4 3h7.5l-1.8 2.6L11.5 8.2H4" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  const level = impact === 'high' ? 3 : impact === 'medium' ? 2 : impact === 'low' ? 1 : 0;
  return (
    <span className={`cal-impact ${impact}`} title={label} aria-label={label}>
      <svg width="16" height="16" viewBox="0 0 16 16">
        {[0, 1, 2].map((i) => (
          <rect key={i} x={1.5 + i * 5} y={10 - i * 3.5} width="3.4" height={4.5 + i * 3.5} rx="1" className={i < level ? 'on' : 'off'} />
        ))}
      </svg>
    </span>
  );
}

const Chevron = ({ open }: { open: boolean }) => (
  <svg className={`cal-chevron ${open ? 'open' : ''}`} width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M5.5 3.5L10 8l-4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const GraphGlyph = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M2 14h12M4 11V8M7 11V4M10 11V6.5M13 11V9" strokeLinecap="round" />
  </svg>
);

// ---------------------------------------------------------------------------
// Countdown
// ---------------------------------------------------------------------------

function Countdown({ target, onElapsed }: { target: number; onElapsed: () => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= target) onElapsed();
    }, 1000);
    return () => clearInterval(id);
  }, [target, onElapsed]);
  const s = Math.max(0, Math.round((target - now) / 1000));
  const d = Math.floor(s / 86_400);
  const hms = [Math.floor((s % 86_400) / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
  return <span className="cal-countdown">{d ? `${d}d ${hms}` : hms}</span>;
}

// ---------------------------------------------------------------------------
// Detail row
// ---------------------------------------------------------------------------

type HistoryPoint = { t: number; v: number; label: string };

function fredFormat(link: FredLink, v: number): string {
  if (link.calc === 'pct') return `${v.toFixed(1)}%`;
  if (link.calc === 'diff') return `${Math.round(v)}K`;
  if (link.series === 'ICSA') return `${Math.round(v / 1000)}K`;
  if (link.series === 'HOUST' || link.series === 'PERMIT') return `${(v / 1000).toFixed(2)}M`;
  return `${v.toFixed(2)}%`;
}

async function loadHistory(e: CalendarEvent, info: EventInfo): Promise<{ points: HistoryPoint[]; source: string; bars: boolean }> {
  if (info.fred) {
    const link = info.fred;
    const obs = (await fetchCandles(`FRED:${link.series}`, '1d')).slice(-25);
    const points: HistoryPoint[] = [];
    for (let i = link.calc === 'level' ? 0 : 1; i < obs.length; i++) {
      const v = link.calc === 'level' ? obs[i].close : link.calc === 'diff' ? obs[i].close - obs[i - 1].close : ((obs[i].close - obs[i - 1].close) / obs[i - 1].close) * 100;
      points.push({ t: obs[i].time * 1000, v, label: fredFormat(link, v) });
    }
    return { points: points.slice(-24), source: `FRED® series ${link.series} · ${link.label}`, bars: link.calc !== 'level' };
  }
  const past = await fetchEventHistory(e.title, e.country);
  const points = past
    .filter((p) => parseFigure(p.actual) !== null)
    .map((p) => ({ t: p.ts, v: parseFigure(p.actual)!, label: p.actual }))
    .reverse();
  return { points, source: 'Releases archived by Baahzaar', bars: true };
}

function HistoryChart({ points, bars, tz }: { points: HistoryPoint[]; bars: boolean; tz: string }) {
  const W = 300;
  const H = 96;
  const values = points.map((p) => p.v);
  const lo = Math.min(...values, bars ? 0 : Infinity);
  const hi = Math.max(...values, bars ? 0 : -Infinity);
  const span = hi - lo || Math.abs(hi) || 1;
  const y = (v: number) => H - 6 - ((v - lo) / span) * (H - 12);
  const step = W / points.length;
  const dateOf = (t: number) => fmtDay(t, tz, { month: 'short', year: 'numeric' });
  return (
    <div className="cal-history">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="History chart">
        {bars ? (
          <>
            <line x1="0" x2={W} y1={y(0)} y2={y(0)} className="cal-history-zero" vectorEffect="non-scaling-stroke" />
            {points.map((p, i) => (
              <rect
                key={p.t}
                x={i * step + step * 0.18}
                width={step * 0.64}
                y={Math.min(y(p.v), y(0))}
                height={Math.max(1, Math.abs(y(p.v) - y(0)))}
                className={p.v >= 0 ? 'pos' : 'neg'}
              >
                <title>
                  {dateOf(p.t)}: {p.label}
                </title>
              </rect>
            ))}
          </>
        ) : (
          <>
            <path
              d={points.map((p, i) => `${i ? 'L' : 'M'}${i * step + step / 2},${y(p.v)}`).join('')}
              className="cal-history-line"
              vectorEffect="non-scaling-stroke"
            />
            {points.map((p, i) => (
              <rect key={p.t} x={i * step} width={step} y="0" height={H} className="cal-history-hit">
                <title>
                  {dateOf(p.t)}: {p.label}
                </title>
              </rect>
            ))}
          </>
        )}
      </svg>
      <div className="cal-history-axis">
        <span>{dateOf(points[0].t)}</span>
        <span>
          Latest <b>{points[points.length - 1].label}</b>
        </span>
        <span>{dateOf(points[points.length - 1].t)}</span>
      </div>
    </div>
  );
}

function EventDetail({ event, info, tz, focusGraph, onSelectSymbol }: { event: CalendarEvent; info: EventInfo; tz: string; focusGraph: boolean; onSelectSymbol: (s: string) => void }) {
  const [history, setHistory] = useState<{ points: HistoryPoint[]; source: string; bars: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    loadHistory(event, info)
      .then((h) => !cancelled && setHistory(h))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [event.id]);
  useEffect(() => {
    if (focusGraph) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [focusGraph]);
  const related = relatedSymbols(event);

  return (
    <div className="cal-detail" ref={ref}>
      <dl className="cal-specs">
        <dt>About</dt>
        <dd>{info.about}</dd>
        <dt>Measures</dt>
        <dd>{info.measures}</dd>
        <dt>Usual effect</dt>
        <dd>{info.usualEffect}</dd>
        {info.frequency && (
          <>
            <dt>Frequency</dt>
            <dd>{info.frequency}</dd>
          </>
        )}
        {info.source && (
          <>
            <dt>Source</dt>
            <dd>{info.source}</dd>
          </>
        )}
        <dt>Scheduled</dt>
        <dd>
          {fmtDay(event.ts, tz, { weekday: 'long', month: 'long', day: 'numeric' })} · {timeLabel(event, tz)}
          {event.actualSource && <> · actual figure from {event.actualSource}®</>}
        </dd>
      </dl>
      <div className="cal-detail-side">
        <div className="cal-detail-head">
          <GraphGlyph /> History
        </div>
        {history && history.points.length >= 2 ? (
          <>
            <HistoryChart points={history.points} bars={history.bars} tz={tz} />
            <div className="cal-history-source">{history.source}</div>
          </>
        ) : (
          <p className="muted small">
            {failed
              ? 'History is unavailable right now.'
              : history
                ? 'Not enough past releases yet. Baahzaar archives each release as it is published, so this chart fills in over time.'
                : 'Loading history…'}
          </p>
        )}
        {related.length > 0 && (
          <div className="cal-related">
            <span className="muted small">Open chart</span>
            {related.map((r) => (
              <button key={r.symbol} type="button" className="cal-related-btn" onClick={() => onSelectSymbol(r.symbol)}>
                {r.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function EconomicCalendar({ onClose, onSelectSymbol }: Props) {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [week, setWeek] = useState(0);
  const [feed, setFeed] = useState<CalendarFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const [open, setOpen] = useState<{ id: string; graph: boolean } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef(0);
  const scrolledFor = useRef<string | null>(null);
  const { tz } = prefs;

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* storage unavailable */
    }
  }, [prefs]);

  const today = dayKey(now, tz);
  const range = useMemo(() => weekRange(week, tz, Date.now()), [week, tz, today]);

  const load = useCallback(
    (quiet = false) => {
      const id = ++requestRef.current;
      if (!quiet) setLoading(true);
      fetchCalendar(range.from, range.to)
        .then((f) => {
          if (id !== requestRef.current) return;
          setFeed(f);
          setError(null);
        })
        .catch((e: Error) => id === requestRef.current && setError(e.message))
        .finally(() => id === requestRef.current && setLoading(false));
    },
    [range.from, range.to],
  );

  useEffect(() => {
    load();
    const id = window.setInterval(() => load(true), REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target as HTMLElement).closest('input, select')) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const onElapsed = useCallback(() => {
    setNow(Date.now());
    // Give the source a couple of minutes to publish the figure, then pick it up.
    window.setTimeout(() => load(true), 120_000);
  }, [load]);

  const query = prefs.query.trim().toLowerCase();
  const visible = useMemo(() => {
    return (feed?.events ?? []).filter((e) => {
      const impact = e.impact === 'none' ? 'low' : e.impact;
      if (!prefs.impacts.includes(impact)) return false;
      if (CURRENCIES.includes(e.country) && !prefs.currencies.includes(e.country)) return false;
      if (!prefs.categories.includes(eventInfo(e).category)) return false;
      return !query || e.title.toLowerCase().includes(query) || e.country.toLowerCase() === query;
    });
  }, [feed, prefs, query]);

  const days = useMemo(() => {
    const out: { key: string; ts: number; events: CalendarEvent[] }[] = [];
    for (const e of visible) {
      const key = dayKey(e.ts, tz);
      if (out[out.length - 1]?.key !== key) out.push({ key, ts: e.ts, events: [] });
      out[out.length - 1].events.push(e);
    }
    return out;
  }, [visible, tz]);

  const next = visible.find((e) => !e.allDay && e.ts > now);
  const total = feed?.events.length ?? 0;
  const highCount = visible.filter((e) => e.impact === 'high').length;
  const filtersActive =
    prefs.impacts.length < IMPACTS.length || prefs.currencies.length < CURRENCIES.length || prefs.categories.length < CATEGORIES.length || Boolean(query);

  // Bring the next release into view the first time each week is shown.
  useEffect(() => {
    if (loading || !next || scrolledFor.current === `${range.from}`) return;
    scrolledFor.current = `${range.from}`;
    window.requestAnimationFrame(() => scrollRef.current?.querySelector('.cal-next-line')?.scrollIntoView({ block: 'center' }));
  }, [loading, next, range.from]);

  const jumpToday = () => {
    setWeek(0);
    window.requestAnimationFrame(() => document.getElementById(`cal-day-${today}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };

  const weekLabel = `${fmtDay(range.from, tz, { month: 'short', day: 'numeric' })} – ${fmtDay(range.to - 1, tz, { month: 'short', day: 'numeric', year: 'numeric' })}`;

  useFlipList(scrollRef, [days]);
  useScrollPose(scrollRef);

  let emptyMessage: React.ReactNode = null;
  if (!loading && !days.length) {
    if (total && filtersActive) {
      emptyMessage = (
        <>
          <p>No events match your filters.</p>
          <button className="btn ghost sm" onClick={() => setPrefs((p) => ({ ...DEFAULT_PREFS, tz: p.tz }))}>
            Reset filters
          </button>
        </>
      );
    } else if (feed?.coverage && range.from > feed.coverage.to) {
      emptyMessage = (
        <p>
          This week’s schedule hasn’t been published yet. The source feed covers one week at a time and usually rolls forward over the weekend —
          check back then.
        </p>
      );
    } else if (feed?.coverage && range.to <= feed.coverage.from) {
      emptyMessage = <p>No archived events for this week. Baahzaar archives every week as it is published, so history builds up over time.</p>;
    } else {
      emptyMessage = <p>No events scheduled for this week.</p>;
    }
  }

  return (
    <section className="cal-view" aria-label="Economic calendar">
      <header className="cal-header">
        <div className="cal-title">
          <span className="cal-title-icon">
            <CalendarIcon size={20} />
          </span>
          <div>
            <h2>Economic Calendar</h2>
            <span className="cal-subtitle">{weekLabel}</span>
          </div>
        </div>

        <div className="cal-nav" role="group" aria-label="Week">
          <button className="cal-nav-arrow" onClick={() => setWeek((w) => w - 1)} aria-label="Previous week">
            ‹
          </button>
          {[
            [-1, 'Last week'],
            [0, 'This week'],
            [1, 'Next week'],
          ].map(([w, label]) => (
            <button key={w} className={`cal-nav-btn ${week === w ? 'on' : ''}`} onClick={() => setWeek(w as number)}>
              {label}
            </button>
          ))}
          <button className="cal-nav-btn today" onClick={jumpToday}>
            Today
          </button>
          <button className="cal-nav-arrow" onClick={() => setWeek((w) => w + 1)} aria-label="Next week">
            ›
          </button>
        </div>

        <div className="cal-tools">
          <label className="cal-tz">
            <span className="sr-only">Time zone</span>
            <select value={tz} onChange={(e) => setPrefs((p) => ({ ...p, tz: e.target.value }))}>
              {[...new Set([LOCAL_TZ, ...ZONES])].map((z) => (
                <option key={z} value={z}>
                  {zoneLabel(z, now)}
                  {z === LOCAL_TZ ? ' · local' : ''}
                </option>
              ))}
            </select>
          </label>
          <button className={`cal-tool-btn ${filtersOpen || filtersActive ? 'on' : ''}`} onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M2 3.5h12M4.5 8h7M7 12.5h2" strokeLinecap="round" />
            </svg>
            Filter{filtersActive ? ' •' : ''}
          </button>
          <button className="cal-tool-btn icon" onClick={() => load()} aria-label="Refresh" title="Refresh">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" className={loading ? 'spin' : ''}>
              <path d="M13.5 8a5.5 5.5 0 11-1.6-3.9M13.5 2.5v3h-3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button className="cal-tool-btn icon" onClick={onClose} aria-label="Close calendar" title="Back to chart (Esc)">
            ×
          </button>
        </div>
      </header>

      {filtersOpen && (
        <div className="cal-filters">
          <div className="cal-filter-group">
            <span className="cal-filter-label">Impact</span>
            {IMPACTS.map((i) => (
              <button
                key={i.value}
                className={`cal-chip ${prefs.impacts.includes(i.value) ? 'on' : ''}`}
                onClick={() => setPrefs((p) => ({ ...p, impacts: toggle(p.impacts, i.value) }))}
                aria-pressed={prefs.impacts.includes(i.value)}
              >
                <ImpactGlyph impact={i.value} />
                {i.label}
              </button>
            ))}
          </div>
          <div className="cal-filter-group">
            <span className="cal-filter-label">Currency</span>
            {CURRENCIES.map((c) => (
              <button
                key={c}
                className={`cal-chip ${prefs.currencies.includes(c) ? 'on' : ''}`}
                onClick={() => setPrefs((p) => ({ ...p, currencies: toggle(p.currencies, c) }))}
                aria-pressed={prefs.currencies.includes(c)}
              >
                {c === 'ALL' ? 'All' : c}
              </button>
            ))}
            <button className="cal-chip link" onClick={() => setPrefs((p) => ({ ...p, currencies: p.currencies.length === CURRENCIES.length ? [] : CURRENCIES }))}>
              {prefs.currencies.length === CURRENCIES.length ? 'None' : 'Select all'}
            </button>
          </div>
          <div className="cal-filter-group">
            <span className="cal-filter-label">Event type</span>
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                className={`cal-chip ${prefs.categories.includes(c.value) ? 'on' : ''}`}
                onClick={() => setPrefs((p) => ({ ...p, categories: toggle(p.categories, c.value) }))}
                aria-pressed={prefs.categories.includes(c.value)}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="cal-filter-group">
            <span className="cal-filter-label">Search</span>
            <input
              className="cal-search"
              placeholder="Event name, e.g. CPI or Payrolls"
              value={prefs.query}
              onChange={(e) => setPrefs((p) => ({ ...p, query: e.target.value }))}
            />
            {filtersActive && (
              <button className="cal-chip link" onClick={() => setPrefs((p) => ({ ...DEFAULT_PREFS, tz: p.tz }))}>
                Reset all
              </button>
            )}
          </div>
        </div>
      )}

      {feed?.source === 'sample' && (
        <div className="cal-banner warn">Sample data — the calendar feed is unreachable and no cached copy exists yet. Figures below are illustrative only.</div>
      )}
      {feed?.source === 'cache' && (
        <div className="cal-banner">
          Showing the cached calendar{feed.fetchedAt ? ` from ${ago(feed.fetchedAt, now)}` : ''} — the live feed is temporarily unavailable.
        </div>
      )}
      {error && <div className="cal-banner warn">Couldn’t load the calendar: {error}</div>}

      <div className="cal-scroll" ref={scrollRef}>
        <table className="cal-table">
          <thead>
            <tr>
              <th className="cal-date">Date</th>
              <th className="cal-time">Time</th>
              <th className="cal-cur">Cur.</th>
              <th className="cal-imp">Impact</th>
              <th className="cal-event">Event</th>
              <th className="cal-det">Detail</th>
              <th className="cal-num">Actual</th>
              <th className="cal-num">Forecast</th>
              <th className="cal-num">Previous</th>
              <th className="cal-graph">Graph</th>
            </tr>
          </thead>
          {days.map((day) => {
            const isToday = day.key === today;
            let lastTime = '';
            return (
              <tbody key={day.key} id={`cal-day-${day.key}`} className={isToday ? 'cal-today' : undefined}>
                <tr className="cal-day">
                  <th colSpan={10}>
                    <span className="pose-glyph" aria-hidden="true" />
                    <span className="cal-day-name">{fmtDay(day.ts, tz, { weekday: 'long' })}</span>
                    <span className="cal-day-date">{fmtDay(day.ts, tz, { month: 'short', day: 'numeric' })}</span>
                    {isToday && <span className="cal-today-tag">Today</span>}
                    <span className="cal-day-count">
                      {day.events.length} event{day.events.length === 1 ? '' : 's'}
                    </span>
                  </th>
                </tr>
                {day.events.map((e, i) => {
                  const info = eventInfo(e);
                  const time = timeLabel(e, tz);
                  const showTime = time !== lastTime;
                  lastTime = time;
                  const past = e.allDay ? dayKey(e.ts, tz) < today : e.ts <= now;
                  const isNext = next !== undefined && e.ts === next.ts && !e.allDay;
                  const result = surprise(e, info.direction);
                  const expanded = open?.id === e.id;
                  const hasFigures = Boolean(e.forecast || e.previous);
                  const toggleOpen = (graph: boolean) => setOpen((o) => (o?.id === e.id && o.graph === graph ? null : { id: e.id, graph }));
                  return (
                    <Fragment key={e.id}>
                      {next?.id === e.id && (
                        <tr className="cal-next-line">
                          <td colSpan={10}>
                            <span className="cal-next-label">
                              Up next in <Countdown target={next.ts} onElapsed={onElapsed} />
                            </span>
                          </td>
                        </tr>
                      )}
                      <tr
                        className={`cal-row flip-item impact-${e.impact} ${past ? 'past' : ''} ${isNext ? 'next' : ''} ${expanded ? 'expanded' : ''}`}
                        onClick={() => toggleOpen(false)}
                      >
                        <td className="cal-date">
                          {i === 0 && (
                            <>
                              <span>{fmtDay(e.ts, tz, { weekday: 'short' })}</span>
                              <b>{fmtDay(e.ts, tz, { month: 'short', day: 'numeric' })}</b>
                            </>
                          )}
                        </td>
                        <td className={`cal-time ${showTime ? '' : 'dup'}`}>
                          <span>{time}</span>
                        </td>
                        <td className="cal-cur">{e.country === 'ALL' ? 'All' : e.country}</td>
                        <td className="cal-imp">
                          <ImpactGlyph impact={e.impact} />
                        </td>
                        <td className="cal-event">
                          <span className="cal-event-title">{e.title}</span>
                        </td>
                        <td className="cal-det">
                          <button
                            className="cal-icon-btn"
                            aria-label={`${expanded ? 'Hide' : 'Show'} details for ${e.title}`}
                            aria-expanded={expanded}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              toggleOpen(false);
                            }}
                          >
                            <Chevron open={expanded} />
                          </button>
                        </td>
                        <td className={`cal-num cal-actual ${result ?? ''}`} data-label="Actual">
                          {e.actual ? (
                            <>
                              {e.actual}
                              {e.actualSource && (
                                <sup className="cal-src" title={`Actual from ${e.actualSource}`}>
                                  F
                                </sup>
                              )}
                            </>
                          ) : past && hasFigures ? (
                            <span className="cal-released" title="Released — the feed has not published the actual figure">
                              released
                            </span>
                          ) : (
                            ''
                          )}
                        </td>
                        <td className="cal-num cal-forecast" data-label="Forecast">
                          {e.forecast}
                        </td>
                        <td className="cal-num cal-previous" data-label="Previous">
                          {e.previous}
                        </td>
                        <td className="cal-graph">
                          <button
                            className={`cal-icon-btn ${expanded && open?.graph ? 'on' : ''}`}
                            aria-label={`History chart for ${e.title}`}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              toggleOpen(true);
                            }}
                          >
                            <GraphGlyph />
                          </button>
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="cal-detail-row">
                          <td colSpan={10}>
                            <EventDetail event={e} info={info} tz={tz} focusGraph={open?.graph ?? false} onSelectSymbol={onSelectSymbol} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            );
          })}
        </table>
        {loading && !days.length && (
          <div className="cal-empty">
            <span className="spinner" /> Loading calendar…
          </div>
        )}
        {emptyMessage && (
          <div className="cal-empty">
            <FlipIcon name="calendar" size={36} className="empty-flip" />
            {emptyMessage}
          </div>
        )}
      </div>

      <footer className="cal-footer">
        <span>
          {visible.length} of {total} events · {highCount} high impact · times in {zoneLabel(tz, now)}
        </span>
        <span className="spacer" />
        <span className={`cal-feed-state ${feed?.source ?? ''}`}>
          {feed?.source === 'live' ? 'Live feed' : feed?.source === 'cache' ? 'Cached copy' : feed?.source === 'sample' ? 'Sample data' : ''}
          {feed?.fetchedAt ? ` · updated ${ago(feed.fetchedAt, now)}` : ''}
        </span>
        <span className="cal-attribution">Calendar data from public economic release schedules. Some US actuals from FRED®.</span>
      </footer>
    </section>
  );
}
