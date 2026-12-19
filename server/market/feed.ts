import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import { CATALOG, catalogBySymbol } from './catalog';
import { DEMO_SYMBOLS, demoCandles, demoTicker, startDemo } from './demo';
import { fredCandles } from './fred';
import type { AssetClass, Candle, Ticker } from './types';
import { marketStateOf, tickerFromMeta, yahooCandles, yahooLive, yahooSearch, yahooSpark, yahooTicker, type SearchResult, type Spark } from './yahoo';

const BINANCE_REST = 'https://data-api.binance.vision/api/v3';
const BINANCE_WS = 'wss://data-stream.binance.vision';
const QUOTE = 'USDT';
const FRED_PREFIX = 'FRED:';
const POLL_MS = 15_000;
/** Yahoo live-candle polling: fast while a session is open, slow while it is closed. */
const KLINE_POLL_MS = 5_000;
const KLINE_IDLE_MS = 60_000;
const SPARK_TTL_MS = 60_000;

export type Mode = 'live' | 'demo';
type Provider = 'binance' | 'yahoo' | 'fred';

/**
 * Events:
 * - `tickers` (Ticker[]): batch of updated tickers from any provider.
 * - `kline` (key: "SYMBOL:interval", Candle): live update of the forming candle.
 */
export const feed = new EventEmitter();
feed.setMaxListeners(50);

let mode: Mode = 'demo';
const tickers = new Map<string, Ticker>();
const fetchedAt = new Map<string, number>();
const binanceSymbols = new Set<string>();

export const getMode = () => mode;
export const getTicker = (symbol: string) => tickers.get(symbol);

export function providerOf(symbol: string): Provider {
  if (symbol.startsWith(FRED_PREFIX)) return 'fred';
  if (binanceSymbols.has(symbol)) return 'binance';
  return 'yahoo';
}

/** Instruments that can be paper traded: real, USD-quoted assets (not indices, yields or economic data). */
export function isTradable(t: Ticker): boolean {
  if (t.kind === 'economic' || t.kind === 'index' || t.unit === '%') return false;
  return t.currency === 'USD' || t.currency === 'USDT';
}

function decorate(t: Ticker): Ticker {
  const entry = catalogBySymbol.get(t.symbol);
  return entry ? { ...t, name: entry.name, assetClass: entry.assetClass, unit: entry.unit ?? t.unit } : t;
}

function store(batch: Ticker[]) {
  const now = Date.now();
  const out = batch.map(decorate);
  for (const t of out) {
    tickers.set(t.symbol, t);
    fetchedAt.set(t.symbol, now);
  }
  feed.emit('tickers', out);
}

const cryptoTicker = (t: Omit<Ticker, 'kind'>): Ticker => ({
  ...t,
  name: t.symbol.replace(/USDT$/, ''),
  kind: 'crypto',
  assetClass: 'crypto',
  currency: 'USDT',
  exchange: 'Binance',
  marketState: mode === 'live' ? 'live' : 'sim',
});

function persistentSocket(url: string, onMessage: (data: any) => void): () => void {
  let socket: WebSocket | null = null;
  let closed = false;
  let retry: NodeJS.Timeout | undefined;
  const connect = () => {
    socket = new WebSocket(url);
    socket.on('message', (raw) => {
      try {
        onMessage(JSON.parse(raw.toString()));
      } catch {
        /* ignore malformed frames */
      }
    });
    socket.on('error', () => {});
    socket.on('close', () => {
      if (!closed) retry = setTimeout(connect, 3000);
    });
  };
  connect();
  return () => {
    closed = true;
    clearTimeout(retry);
    socket?.terminate();
  };
}

async function fetchJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`Upstream ${res.status} for ${url}`);
  return (await res.json()) as T;
}

// ---------------------------------------------------------------------------
// Economic series (FRED)
// ---------------------------------------------------------------------------

function fredTicker(symbol: string, candles: Candle[]): Ticker {
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2] ?? last;
  const yearAgo = last.time - 365 * 86_400;
  const window = candles.filter((c) => c.time >= yearAgo).map((c) => c.close);
  return {
    symbol,
    last: last.close,
    open: prev.close,
    high: Math.max(...window),
    low: Math.min(...window),
    volume: 0,
    quoteVolume: 0,
    kind: 'economic',
    assetClass: 'rates',
    currency: '',
    exchange: 'FRED · St. Louis Fed',
    marketState: 'economic',
  };
}

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------

export async function startFeed(): Promise<Mode> {
  try {
    const rows = await fetchJson<any[]>(`${BINANCE_REST}/ticker/24hr?type=MINI`, 10_000);
    mode = 'live';
    const usdt = rows.filter((t) => t.symbol.endsWith(QUOTE));
    for (const t of usdt) binanceSymbols.add(t.symbol);
    store(
      usdt.map((t) =>
        cryptoTicker({
          symbol: t.symbol,
          last: +t.lastPrice,
          open: +t.openPrice,
          high: +t.highPrice,
          low: +t.lowPrice,
          volume: +t.volume,
          quoteVolume: +t.quoteVolume,
        }),
      ),
    );
    persistentSocket(`${BINANCE_WS}/ws/!miniTicker@arr`, (rows: any[]) => {
      store(
        rows
          .filter((t) => t.s.endsWith(QUOTE))
          .map((t) => cryptoTicker({ symbol: t.s, last: +t.c, open: +t.o, high: +t.h, low: +t.l, volume: +t.v, quoteVolume: +t.q })),
      );
    });
  } catch (e) {
    console.warn(`Binance unreachable (${(e as Error).message}); using simulated crypto data.`);
    mode = 'demo';
    for (const s of DEMO_SYMBOLS) binanceSymbols.add(s);
    store(DEMO_SYMBOLS.map((s) => cryptoTicker(demoTicker(s))));
    startDemo(
      (batch) => store(batch.map(cryptoTicker)),
      (key, candle) => feed.emit('kline', key, candle),
    );
  }

  setInterval(pollTracked, POLL_MS);
  // Warm the economic series cache in the background; FRED requests are queued.
  for (const e of CATALOG) if (e.symbol.startsWith(FRED_PREFIX)) ensureTicker(e.symbol).catch(() => {});
  return mode;
}

// ---------------------------------------------------------------------------
// Tickers for non-streaming providers
// ---------------------------------------------------------------------------

const tickerInflight = new Map<string, Promise<Ticker>>();

async function fetchTicker(symbol: string): Promise<Ticker> {
  if (providerOf(symbol) === 'fred') return fredTicker(symbol, await fredCandles(symbol.slice(FRED_PREFIX.length)));
  return yahooTicker(symbol);
}

/** Returns a ticker no older than `maxAgeMs`, fetching it if needed. Binance tickers are always live. */
export async function ensureTicker(symbol: string, maxAgeMs = 60_000): Promise<Ticker | undefined> {
  if (providerOf(symbol) === 'binance') return tickers.get(symbol);
  const cached = tickers.get(symbol);
  if (cached && Date.now() - (fetchedAt.get(symbol) ?? 0) < maxAgeMs) return cached;
  let task = tickerInflight.get(symbol);
  if (!task) {
    task = fetchTicker(symbol).finally(() => tickerInflight.delete(symbol));
    tickerInflight.set(symbol, task);
  }
  try {
    store([await task]);
    return tickers.get(symbol);
  } catch {
    return cached;
  }
}

const tracked = new Map<string, number>();

/** Keeps a non-streaming symbol's ticker refreshed while retained (by sockets, alerts or orders). */
export function retainTicker(symbol: string): () => void {
  if (providerOf(symbol) === 'binance') return () => {};
  tracked.set(symbol, (tracked.get(symbol) ?? 0) + 1);
  ensureTicker(symbol).catch(() => {});
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const n = (tracked.get(symbol) ?? 1) - 1;
    if (n <= 0) tracked.delete(symbol);
    else tracked.set(symbol, n);
  };
}

async function pollTracked() {
  await Promise.allSettled(
    [...tracked.keys()].map((s) => ensureTicker(s, providerOf(s) === 'fred' ? 30 * 60_000 : POLL_MS - 1000)),
  );
}

export async function getTickers(symbols: string[]): Promise<Ticker[]> {
  const rows = await Promise.all(symbols.map((s) => ensureTicker(s)));
  return rows.filter((t): t is Ticker => Boolean(t));
}

export function getCryptoSymbols(): string[] {
  return [...binanceSymbols].sort();
}

// ---------------------------------------------------------------------------
// Candles
// ---------------------------------------------------------------------------

const candleCache = new Map<string, { at: number; data: Promise<Candle[]> }>();

function binanceCandles(symbol: string, interval: string): Promise<Candle[]> {
  if (mode === 'demo') return Promise.resolve(demoCandles(symbol, interval));
  return fetchJson<unknown[][]>(`${BINANCE_REST}/klines?symbol=${symbol}&interval=${interval}&limit=1000`).then((rows) =>
    rows.map((k) => ({
      time: Math.floor(Number(k[0]) / 1000),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5]),
    })),
  );
}

export function getCandles(symbol: string, interval: string): Promise<Candle[]> {
  const provider = providerOf(symbol);
  if (provider === 'fred') return fredCandles(symbol.slice(FRED_PREFIX.length));
  const key = `${symbol}:${interval}`;
  const cached = candleCache.get(key);
  if (cached && Date.now() - cached.at < (provider === 'binance' ? 10_000 : 30_000)) return cached.data;
  const data = provider === 'binance' ? binanceCandles(symbol, interval) : yahooCandles(symbol, interval);
  data.catch(() => candleCache.delete(key));
  candleCache.set(key, { at: Date.now(), data });
  if (candleCache.size > 300) candleCache.delete(candleCache.keys().next().value!);
  return data;
}

// ---------------------------------------------------------------------------
// Sparklines
// ---------------------------------------------------------------------------

const sparkCache = new Map<string, { at: number; data: Spark }>();

async function binanceSpark(symbol: string): Promise<Spark> {
  const candles =
    mode === 'demo'
      ? demoCandles(symbol, '15m').slice(-96)
      : await fetchJson<unknown[][]>(`${BINANCE_REST}/klines?symbol=${symbol}&interval=15m&limit=96`).then((rows) =>
          rows.map((k) => ({ open: Number(k[1]), close: Number(k[4]) })),
        );
  return { points: candles.map((c) => c.close), prevClose: candles[0]?.open };
}

async function fredSpark(symbol: string): Promise<Spark> {
  const points = (await fredCandles(symbol.slice(FRED_PREFIX.length))).slice(-60).map((c) => c.close);
  return { points, prevClose: points[points.length - 2] };
}

/** About a day of intraday closes per symbol (recent observations for economic series), cached briefly. */
export async function getSparklines(symbols: string[]): Promise<Record<string, Spark>> {
  const now = Date.now();
  const out: Record<string, Spark> = {};
  const stale: string[] = [];
  for (const s of symbols) {
    const hit = sparkCache.get(s);
    if (hit && now - hit.at < SPARK_TTL_MS) out[s] = hit.data;
    else stale.push(s);
  }
  const save = (s: string, data: Spark) => {
    if (!data.points.length) return;
    sparkCache.set(s, { at: Date.now(), data });
    out[s] = data;
  };

  const yahoo = stale.filter((s) => providerOf(s) === 'yahoo');
  const tasks: Promise<unknown>[] = stale
    .filter((s) => providerOf(s) !== 'yahoo')
    .map((s) => (providerOf(s) === 'binance' ? binanceSpark(s) : fredSpark(s)).then((d) => save(s, d)));
  for (let i = 0; i < yahoo.length; i += 20) {
    tasks.push(yahooSpark(yahoo.slice(i, i + 20)).then((m) => m.forEach((d, s) => save(s, d))));
  }
  await Promise.allSettled(tasks);

  for (const s of stale) {
    const hit = sparkCache.get(s);
    if (!out[s] && hit) out[s] = hit.data;
  }
  if (sparkCache.size > 1000) sparkCache.delete(sparkCache.keys().next().value!);
  return out;
}

// ---------------------------------------------------------------------------
// Live candles
// ---------------------------------------------------------------------------

const klineStreams = new Map<string, { refs: number; close: () => void }>();

function openKlineStream(symbol: string, interval: string, key: string): () => void {
  if (providerOf(symbol) === 'binance') {
    return persistentSocket(`${BINANCE_WS}/ws/${symbol.toLowerCase()}@kline_${interval}`, (m) => {
      const k = m.k;
      if (!k) return;
      feed.emit('kline', key, {
        time: Math.floor(k.t / 1000),
        open: +k.o,
        high: +k.h,
        low: +k.l,
        close: +k.c,
        volume: +k.v,
      } satisfies Candle);
    });
  }
  // Yahoo has no public stream: poll the most recent bars instead. Each poll also
  // refreshes the ticker from the same response, so quotes move at the poll rate.
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  const poll = async () => {
    let delay = KLINE_POLL_MS;
    try {
      const { meta, candles } = await yahooLive(symbol, interval);
      if (stopped) return;
      if (marketStateOf(meta) === 'closed') delay = KLINE_IDLE_MS;
      for (const c of candles.slice(-2)) feed.emit('kline', key, c);
      const cached = tickers.get(symbol);
      if (cached) store([tickerFromMeta(symbol, meta, cached.open)]);
    } catch {
      /* transient upstream failure; try again next tick */
    }
    if (!stopped) timer = setTimeout(poll, delay);
  };
  poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

/** Ref-counted live candle source; returns a release function. */
export function retainKline(symbol: string, interval: string): () => void {
  const key = `${symbol}:${interval}`;
  if (providerOf(symbol) === 'fred') return () => {};
  if (mode === 'demo' && providerOf(symbol) === 'binance') {
    demoCandles(symbol, interval);
    return () => {};
  }
  let stream = klineStreams.get(key);
  if (!stream) {
    stream = { refs: 0, close: openKlineStream(symbol, interval, key) };
    klineStreams.set(key, stream);
  }
  stream.refs++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const s = klineStreams.get(key);
    if (s && --s.refs <= 0) {
      s.close();
      klineStreams.delete(key);
    }
  };
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

const CLASS_ORDER: AssetClass[] = ['stocks', 'indices', 'forex', 'crypto', 'commodities', 'realestate', 'rates'];

export async function search(query: string, assetClass?: AssetClass): Promise<SearchResult[]> {
  const q = query.trim().toUpperCase();
  const results = new Map<string, SearchResult>();
  const add = (r: SearchResult) => {
    if (!results.has(r.symbol) && (!assetClass || r.assetClass === assetClass)) results.set(r.symbol, r);
  };

  const inCatalog = CATALOG.filter((e) => !q || e.symbol.includes(q) || e.name.toUpperCase().includes(q)).sort(
    (a, b) => CLASS_ORDER.indexOf(a.assetClass) - CLASS_ORDER.indexOf(b.assetClass),
  );
  for (const e of inCatalog) add({ symbol: e.symbol, name: e.name, assetClass: e.assetClass, exchange: tickers.get(e.symbol)?.exchange });

  if (assetClass === 'crypto' || (!assetClass && q)) {
    const crypto = [...binanceSymbols].filter((s) => !q || s.includes(q)).sort((a, b) => Number(!a.startsWith(q)) - Number(!b.startsWith(q)));
    for (const s of crypto.slice(0, q ? 40 : 200)) add({ symbol: s, name: s.replace(/USDT$/, ''), assetClass: 'crypto', exchange: 'Binance' });
  }

  if (q && assetClass !== 'crypto') {
    try {
      for (const r of await yahooSearch(query)) add({ ...r, assetClass: catalogBySymbol.get(r.symbol)?.assetClass ?? r.assetClass });
    } catch {
      /* search provider unavailable; catalog and crypto results still apply */
    }
  }
  return [...results.values()].slice(0, 80);
}
