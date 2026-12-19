import { db, get, run } from '../db';
import type { Candle } from './types';

/**
 * Economic series from FRED (Federal Reserve Bank of St. Louis). FRED throttles
 * bursts of downloads, so requests are serialized and results cached in SQLite.
 */

db.exec('CREATE TABLE IF NOT EXISTS fred_cache (id TEXT PRIMARY KEY, fetched_at INTEGER NOT NULL, csv TEXT NOT NULL)');

const TTL_MS = 6 * 3600_000;
const GAP_MS = 1500;

let queue: Promise<unknown> = Promise.resolve();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const task = queue.then(fn, fn);
  queue = task.then(
    () => sleep(GAP_MS),
    () => sleep(GAP_MS),
  );
  return task;
}

function parse(csv: string): Candle[] {
  const out: Candle[] = [];
  for (const line of csv.trim().split('\n').slice(1)) {
    const [date, raw] = line.trim().split(',');
    const value = Number(raw);
    if (!date || raw === '.' || raw === '' || !Number.isFinite(value)) continue;
    const [y, m, d] = date.split('-').map(Number);
    const time = Date.UTC(y, m - 1, d) / 1000;
    out.push({ time, open: value, high: value, low: value, close: value, volume: 0 });
  }
  return out;
}

const inflight = new Map<string, Promise<Candle[]>>();

export function fredCandles(id: string, maxAgeMs = TTL_MS): Promise<Candle[]> {
  const cached = get<{ fetched_at: number; csv: string }>('SELECT fetched_at, csv FROM fred_cache WHERE id = ?', id);
  if (cached && Date.now() - cached.fetched_at < maxAgeMs) return Promise.resolve(parse(cached.csv));
  const pending = inflight.get(id);
  if (pending) return pending;

  const task = enqueue(async () => {
    const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 Baahzaar' },
      signal: AbortSignal.timeout(15_000),
    });
    const csv = await res.text();
    if (!res.ok || !csv.split('\n')[0]?.includes(',')) throw new Error(`FRED unavailable for ${id} (${res.status})`);
    run(
      `INSERT INTO fred_cache (id, fetched_at, csv) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET fetched_at = excluded.fetched_at, csv = excluded.csv`,
      id,
      Date.now(),
      csv,
    );
    return parse(csv);
  })
    .then((candles) => {
      if (!candles.length) throw new Error(`No observations for ${id}`);
      return candles;
    })
    .catch((e) => {
      if (cached) return parse(cached.csv);
      throw e;
    })
    .finally(() => inflight.delete(id));

  inflight.set(id, task);
  return task;
}
