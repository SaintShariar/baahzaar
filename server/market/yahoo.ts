import type { AssetClass, Candle, InstrumentKind, MarketState, Ticker } from './types';

const BASE = 'https://query1.finance.yahoo.com';
const SEARCH = 'https://query2.finance.yahoo.com/v1/finance/search';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36' };

type Plan = { interval: string; range: string; liveRange: string; bucket?: number };

const PLANS: Record<string, Plan> = {
  '1m': { interval: '1m', range: '5d', liveRange: '1d' },
  '5m': { interval: '5m', range: '1mo', liveRange: '1d' },
  '15m': { interval: '15m', range: '1mo', liveRange: '5d' },
  '30m': { interval: '30m', range: '1mo', liveRange: '5d' },
  '1h': { interval: '60m', range: '6mo', liveRange: '5d' },
  '4h': { interval: '60m', range: '2y', liveRange: '1mo', bucket: 14_400 },
  '1d': { interval: '1d', range: '10y', liveRange: '5d' },
  '1w': { interval: '1wk', range: 'max', liveRange: '3mo' },
  '1M': { interval: '1mo', range: 'max', liveRange: '5y' },
};

const KINDS: Record<string, InstrumentKind> = {
  EQUITY: 'equity',
  ETF: 'etf',
  MUTUALFUND: 'etf',
  INDEX: 'index',
  CURRENCY: 'currency',
  FUTURE: 'future',
  CRYPTOCURRENCY: 'crypto',
};

const CLASSES: Record<InstrumentKind, AssetClass> = {
  equity: 'stocks',
  etf: 'stocks',
  index: 'indices',
  currency: 'forex',
  future: 'commodities',
  crypto: 'crypto',
  economic: 'rates',
};

// Yahoo throttles aggressive clients, so cap concurrent requests.
const MAX_CONCURRENT = 4;
let active = 0;
const waiting: (() => void)[] = [];

async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

async function getJson(url: string): Promise<any> {
  return limited(async () => {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10_000) });
    const body: any = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.chart?.error?.description ?? `Yahoo ${res.status}`);
    return body;
  });
}

export type ChartResult = { meta: any; candles: Candle[] };

const STEP: Record<string, number> = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '60m': 3600, '1d': 86_400, '1wk': 604_800, '1mo': 2_592_000 };

/**
 * While a bar is forming, Yahoo appends it stamped with the latest trade time
 * (e.g. 14:05:33 instead of 14:00). Snap it back onto the bar grid so repeated
 * polls update one candle instead of appending a new one every time.
 */
function alignTrailing(candles: Candle[], step: number | undefined) {
  if (!step || candles.length < 2) return;
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const diff = last.time - prev.time;
  const off = diff % step;
  // Daily and weekly bars shift by an hour across DST changes.
  const tolerance = step >= 86_400 ? 3600 : 0;
  if (diff >= step - tolerance && (off <= tolerance || step - off <= tolerance)) return;
  const time = prev.time + Math.floor(diff / step) * step;
  if (time === prev.time) {
    candles.pop();
    prev.high = Math.max(prev.high, last.high);
    prev.low = Math.min(prev.low, last.low);
    prev.close = last.close;
    prev.volume = Math.max(prev.volume, last.volume);
  } else {
    // The bar itself isn't published yet, only the latest quote: open it at the prior
    // close so the open stays fixed across polls.
    last.time = time;
    last.open = prev.close;
    last.high = Math.max(last.high, prev.close);
    last.low = Math.min(last.low, prev.close);
  }
}

async function chart(symbol: string, interval: string, range: string): Promise<ChartResult> {
  const url = `${BASE}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}&includePrePost=false`;
  const body = await getJson(url);
  const result = body?.chart?.result?.[0];
  if (!result) throw new Error(`No data for ${symbol}`);
  const ts: number[] = result.timestamp ?? [];
  const q = result.indicators?.quote?.[0] ?? {};
  const candles: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const close = q.close?.[i];
    if (close == null) continue;
    const c = {
      time: ts[i],
      open: q.open?.[i] ?? close,
      high: q.high?.[i] ?? close,
      low: q.low?.[i] ?? close,
      close,
      volume: q.volume?.[i] ?? 0,
    };
    const prev = candles[candles.length - 1];
    if (prev && c.time <= prev.time) candles[candles.length - 1] = { ...c, time: prev.time };
    else candles.push(c);
  }
  alignTrailing(candles, STEP[interval]);
  return { meta: result.meta, candles };
}

function aggregate(candles: Candle[], bucket: number): Candle[] {
  const out: Candle[] = [];
  for (const c of candles) {
    const time = Math.floor(c.time / bucket) * bucket;
    const last = out[out.length - 1];
    if (last && last.time === time) {
      last.high = Math.max(last.high, c.high);
      last.low = Math.min(last.low, c.low);
      last.close = c.close;
      last.volume += c.volume;
    } else {
      out.push({ ...c, time });
    }
  }
  return out;
}

/** Recent bars plus the chart metadata (latest price, session times) for live polling. */
export async function yahooLive(symbol: string, interval: string): Promise<ChartResult> {
  const plan = PLANS[interval];
  const { meta, candles } = await chart(symbol, plan.interval, plan.liveRange);
  return { meta, candles: plan.bucket ? aggregate(candles, plan.bucket) : candles };
}

export async function yahooCandles(symbol: string, interval: string, live = false): Promise<Candle[]> {
  if (live) return (await yahooLive(symbol, interval)).candles;
  const plan = PLANS[interval];
  const { candles } = await chart(symbol, plan.interval, plan.range);
  return plan.bucket ? aggregate(candles, plan.bucket) : candles;
}

/** Session status from chart metadata. Quotes lagging more than 5 minutes in session count as delayed. */
export function marketStateOf(meta: any, now = Date.now() / 1000): MarketState {
  if (meta?.instrumentType === 'CRYPTOCURRENCY') return 'live';
  const periods = meta?.currentTradingPeriod;
  const within = (p: any) => p && now >= p.start && now < p.end;
  if (within(periods?.regular)) return now - Number(meta.regularMarketTime ?? 0) > 300 ? 'delayed' : 'live';
  if (within(periods?.pre)) return 'pre';
  if (within(periods?.post)) return 'post';
  return 'closed';
}

/**
 * Builds a ticker from chart metadata. `chartPreviousClose` is only the prior
 * session's close for a 1-day range, so other callers pass the known open.
 */
export function tickerFromMeta(symbol: string, meta: any, open?: number): Ticker {
  const last = Number(meta.regularMarketPrice);
  if (!Number.isFinite(last)) throw new Error(`No price for ${symbol}`);
  const kind = KINDS[meta.instrumentType] ?? 'equity';
  const volume = Number(meta.regularMarketVolume ?? 0);
  return {
    symbol,
    last,
    open: open ?? Number(meta.chartPreviousClose ?? meta.previousClose ?? last),
    high: Number(meta.regularMarketDayHigh ?? last),
    low: Number(meta.regularMarketDayLow ?? last),
    volume,
    quoteVolume: volume * last,
    name: meta.longName ?? meta.shortName ?? symbol,
    kind,
    assetClass: CLASSES[kind],
    currency: meta.currency ?? 'USD',
    exchange: meta.fullExchangeName ?? meta.exchangeName ?? 'Yahoo Finance',
    marketState: marketStateOf(meta),
    marketTime: Number(meta.regularMarketTime) || undefined,
  };
}

export async function yahooTicker(symbol: string): Promise<Ticker> {
  const { meta } = await chart(symbol, '1d', '1d');
  return tickerFromMeta(symbol, meta);
}

export type Spark = { points: number[]; prevClose?: number };

/** Intraday closes for up to 20 symbols in one request. */
export async function yahooSpark(symbols: string[]): Promise<Map<string, Spark>> {
  const out = new Map<string, Spark>();
  if (!symbols.length) return out;
  const body = await getJson(`${BASE}/v8/finance/spark?symbols=${symbols.map(encodeURIComponent).join(',')}&range=1d&interval=5m`);
  for (const s of symbols) {
    const r = body?.[s];
    if (!r) continue;
    const points = ((r.close ?? []) as (number | null)[]).filter((v): v is number => v != null && Number.isFinite(v));
    const prevClose = Number(r.chartPreviousClose ?? r.previousClose);
    out.set(s, { points, prevClose: Number.isFinite(prevClose) ? prevClose : undefined });
  }
  return out;
}

export type SearchResult = { symbol: string; name: string; assetClass: AssetClass; exchange?: string };

export async function yahooSearch(query: string): Promise<SearchResult[]> {
  const body = await getJson(`${SEARCH}?q=${encodeURIComponent(query)}&quotesCount=20&newsCount=0&listsCount=0`);
  return (body?.quotes ?? [])
    .filter((q: any) => KINDS[q.quoteType] && q.symbol && KINDS[q.quoteType] !== 'crypto')
    .map((q: any) => ({
      symbol: String(q.symbol).toUpperCase(),
      name: q.longname ?? q.shortname ?? q.symbol,
      assetClass: CLASSES[KINDS[q.quoteType]],
      exchange: q.exchDisp,
    }));
}
