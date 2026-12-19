import { INTERVAL_SECONDS, type Candle, type Ticker } from './types';

/** Simulated market used when the Binance API is unreachable. */

const BASE_PRICES: Record<string, number> = {
  BTCUSDT: 97000,
  ETHUSDT: 3600,
  BNBUSDT: 690,
  SOLUSDT: 210,
  XRPUSDT: 2.3,
  ADAUSDT: 0.95,
  DOGEUSDT: 0.38,
  AVAXUSDT: 45,
  LINKUSDT: 24,
  DOTUSDT: 8.5,
  LTCUSDT: 110,
  TRXUSDT: 0.25,
  SHIBUSDT: 0.000024,
  POLUSDT: 0.55,
};

export const DEMO_SYMBOLS = Object.keys(BASE_PRICES);

const prices = new Map<string, number>();
const opens = new Map<string, number>();
const series = new Map<string, Candle[]>();

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const gauss = (r: () => number) => (r() + r() + r() + r() - 2) / 0.58;

const price = (symbol: string) => prices.get(symbol) ?? BASE_PRICES[symbol] ?? 100;

export function demoTicker(symbol: string): Ticker {
  const last = price(symbol);
  let open = opens.get(symbol);
  if (open === undefined) {
    open = last * (1 + (rng(hash(symbol))() - 0.5) * 0.1);
    opens.set(symbol, open);
  }
  return {
    symbol,
    last,
    open,
    high: Math.max(open, last) * 1.02,
    low: Math.min(open, last) * 0.98,
    volume: 5e8 / last,
    quoteVolume: 5e8,
  };
}

export function demoCandles(symbol: string, interval: string): Candle[] {
  const key = `${symbol}:${interval}`;
  const cached = series.get(key);
  if (cached) return cached.map((c) => ({ ...c }));

  const step = INTERVAL_SECONDS[interval];
  const vol = Math.min(0.004 * Math.sqrt(step / 60), 0.08);
  const rand = rng(hash(key));
  const lastOpen = Math.floor(Date.now() / 1000 / step) * step;
  const baseVolume = 1e6 / price(symbol);
  const out: Candle[] = [];
  // Walk backwards from the current price so history ends where the ticker is.
  let close = price(symbol);
  for (let i = 0; i < 800; i++) {
    const open = close / (1 + gauss(rand) * vol * 0.5 + 0.0002);
    out.push({
      time: lastOpen - i * step,
      open,
      close,
      high: Math.max(open, close) * (1 + rand() * vol * 0.4),
      low: Math.min(open, close) * (1 - rand() * vol * 0.4),
      volume: baseVolume * (0.3 + rand() * 1.4) * Math.sqrt(step / 60),
    });
    close = open;
  }
  out.reverse();
  series.set(key, out);
  return out.map((c) => ({ ...c }));
}

/** Advances all simulated prices once per second. */
export function startDemo(onTickers: (t: Ticker[]) => void, onCandle: (key: string, c: Candle) => void) {
  setInterval(() => {
    const batch: Ticker[] = [];
    for (const symbol of DEMO_SYMBOLS) {
      prices.set(symbol, price(symbol) * (1 + gauss(Math.random) * 0.0005));
      batch.push(demoTicker(symbol));
    }
    onTickers(batch);

    for (const [key, candles] of series) {
      const [symbol, interval] = key.split(':');
      const step = INTERVAL_SECONDS[interval];
      const p = price(symbol);
      const nowOpen = Math.floor(Date.now() / 1000 / step) * step;
      let last = candles[candles.length - 1];
      if (nowOpen > last.time) {
        last = { time: nowOpen, open: last.close, high: last.close, low: last.close, close: last.close, volume: 0 };
        candles.push(last);
      }
      last.close = p;
      last.high = Math.max(last.high, p);
      last.low = Math.min(last.low, p);
      last.volume += (Math.random() * 1e4) / p;
      onCandle(key, { ...last });
    }
  }, 1000);
}
