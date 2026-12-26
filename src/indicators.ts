import type { Candle } from './types';

export type Series = (number | null)[];

export function sma(values: number[], period: number): Series {
  const p = Math.max(1, Math.round(period));
  const out: Series = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= p) sum -= values[i - p];
    out.push(i >= p - 1 ? sum / p : null);
  }
  return out;
}

export function ema(values: number[], period: number): Series {
  const p = Math.max(1, Math.round(period));
  const out: Series = [];
  const k = 2 / (p + 1);
  let prev = 0;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    if (i < p - 1) {
      sum += values[i];
      out.push(null);
    } else if (i === p - 1) {
      sum += values[i];
      prev = sum / p;
      out.push(prev);
    } else {
      prev = values[i] * k + prev * (1 - k);
      out.push(prev);
    }
  }
  return out;
}

export function bollinger(values: number[], period = 20, mult = 2) {
  const p = Math.max(2, Math.round(period));
  const mid = sma(values, p);
  const upper: Series = [];
  const lower: Series = [];
  for (let i = 0; i < values.length; i++) {
    const m = mid[i];
    if (m === null) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    let variance = 0;
    for (let j = i - p + 1; j <= i; j++) variance += (values[j] - m) ** 2;
    const sd = Math.sqrt(variance / p);
    upper.push(m + mult * sd);
    lower.push(m - mult * sd);
  }
  return { upper, mid, lower };
}

export function rsi(values: number[], period = 14): Series {
  const p = Math.max(2, Math.round(period));
  const out: Series = [null];
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    const gain = Math.max(change, 0);
    const loss = Math.max(-change, 0);
    if (i <= p) {
      avgGain += gain / p;
      avgLoss += loss / p;
      if (i < p) {
        out.push(null);
        continue;
      }
    } else {
      avgGain = (avgGain * (p - 1) + gain) / p;
      avgLoss = (avgLoss * (p - 1) + loss) / p;
    }
    out.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
  }
  return out;
}

export function macd(values: number[], fast = 12, slow = 26, signalPeriod = 9) {
  const f = ema(values, fast);
  const s = ema(values, slow);
  const line: Series = values.map((_, i) => (f[i] !== null && s[i] !== null ? f[i]! - s[i]! : null));
  const start = line.findIndex((v) => v !== null);
  const signal: Series = new Array(values.length).fill(null);
  if (start >= 0) {
    const sig = ema(line.slice(start) as number[], signalPeriod);
    sig.forEach((v, i) => (signal[start + i] = v));
  }
  const hist: Series = line.map((v, i) => (v !== null && signal[i] !== null ? v - signal[i]! : null));
  return { line, signal, hist };
}

export function heikinAshi(candles: Candle[]): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const close = (c.open + c.high + c.low + c.close) / 4;
    const open = i === 0 ? (c.open + c.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({
      time: c.time,
      open,
      close,
      high: Math.max(c.high, open, close),
      low: Math.min(c.low, open, close),
      volume: c.volume,
    });
  }
  return out;
}

export function vwap(candles: Candle[]): Series {
  const out: Series = [];
  let cumPV = 0;
  let cumV = 0;
  let prevDay = '';
  for (const c of candles) {
    const day = new Date(c.time * 1000).toISOString().slice(0, 10);
    if (day !== prevDay) {
      prevDay = day;
      cumPV = 0;
      cumV = 0;
    }
    const typical = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 1;
    cumPV += typical * vol;
    cumV += vol;
    out.push(cumV > 0 ? cumPV / cumV : typical);
  }
  return out;
}

export function atr(candles: Candle[], period = 14): Series {
  const p = Math.max(2, Math.round(period));
  const tr: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) {
      tr.push(c.high - c.low);
    } else {
      const prev = candles[i - 1].close;
      tr.push(Math.max(c.high - c.low, Math.abs(c.high - prev), Math.abs(c.low - prev)));
    }
  }
  const out: Series = [];
  let avg = 0;
  for (let i = 0; i < tr.length; i++) {
    if (i < p - 1) {
      avg += tr[i] / p;
      out.push(null);
    } else if (i === p - 1) {
      avg += tr[i] / p;
      out.push(avg);
    } else {
      avg = (avg * (p - 1) + tr[i]) / p;
      out.push(avg);
    }
  }
  return out;
}

export function stochastic(candles: Candle[], kPeriod = 14, dPeriod = 3) {
  const kp = Math.max(2, Math.round(kPeriod));
  const dp = Math.max(1, Math.round(dPeriod));
  const k: Series = [];
  for (let i = 0; i < candles.length; i++) {
    if (i < kp - 1) {
      k.push(null);
      continue;
    }
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - kp + 1; j <= i; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    const span = hi - lo;
    k.push(span === 0 ? 50 : ((candles[i].close - lo) / span) * 100);
  }
  const start = k.findIndex((v) => v !== null);
  const d: Series = new Array(candles.length).fill(null);
  if (start >= 0) {
    const smooth = sma(k.slice(start) as number[], dp);
    smooth.forEach((v, i) => (d[start + i] = v));
  }
  return { k, d };
}

function midHighLow(candles: Candle[], period: number): Series {
  const p = Math.max(1, Math.round(period));
  const out: Series = [];
  for (let i = 0; i < candles.length; i++) {
    if (i < p - 1) {
      out.push(null);
      continue;
    }
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - p + 1; j <= i; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    out.push((hi + lo) / 2);
  }
  return out;
}

export function ichimoku(candles: Candle[], conversionPeriod = 9, basePeriod = 26, spanPeriod = 52, displacement = 26) {
  const conversion = midHighLow(candles, conversionPeriod);
  const base = midHighLow(candles, basePeriod);
  const rawA: Series = candles.map((_, i) =>
    conversion[i] !== null && base[i] !== null ? (conversion[i]! + base[i]!) / 2 : null,
  );
  const rawB = midHighLow(candles, spanPeriod);
  const shift = Math.max(0, Math.round(displacement));
  const spanA: Series = new Array(candles.length).fill(null);
  const spanB: Series = new Array(candles.length).fill(null);
  const lagging: Series = new Array(candles.length).fill(null);
  for (let i = 0; i < candles.length; i++) {
    if (i + shift < candles.length) {
      spanA[i + shift] = rawA[i];
      spanB[i + shift] = rawB[i];
    }
    if (i - shift >= 0) lagging[i - shift] = candles[i].close;
  }
  return { conversion, base, spanA, spanB, lagging, rawA, rawB };
}

export function supertrend(candles: Candle[], period = 10, mult = 3) {
  const atrVals = atr(candles, period);
  const line: Series = new Array(candles.length).fill(null);
  const dir: (1 | -1)[] = new Array(candles.length).fill(1);
  let prevUpper = 0;
  let prevLower = 0;
  let prevDir: 1 | -1 = 1;
  let initialized = false;

  for (let i = 0; i < candles.length; i++) {
    const a = atrVals[i];
    if (a === null) continue;
    const c = candles[i];
    const hl2 = (c.high + c.low) / 2;
    let upper = hl2 + mult * a;
    let lower = hl2 - mult * a;
    if (initialized) {
      const prevClose = candles[i - 1].close;
      if (!(upper < prevUpper || prevClose > prevUpper)) upper = prevUpper;
      if (!(lower > prevLower || prevClose < prevLower)) lower = prevLower;
      if (prevDir === -1 && c.close > prevUpper) prevDir = 1;
      else if (prevDir === 1 && c.close < prevLower) prevDir = -1;
    } else {
      initialized = true;
      prevDir = c.close >= hl2 ? 1 : -1;
    }
    prevUpper = upper;
    prevLower = lower;
    dir[i] = prevDir;
    line[i] = prevDir === 1 ? lower : upper;
  }
  return { line, dir };
}

export function pivotPoints(candles: Candle[]) {
  if (candles.length < 2) return null;
  const recent = candles.slice(-Math.min(20, candles.length - 1), -1);
  const h = Math.max(...recent.map((c) => c.high));
  const l = Math.min(...recent.map((c) => c.low));
  const c = recent[recent.length - 1].close;
  const p = (h + l + c) / 3;
  return {
    p,
    r1: 2 * p - l,
    s1: 2 * p - h,
    r2: p + (h - l),
    s2: p - (h - l),
  };
}

/** Computes a quick Buy / Sell / Neutral consensus rating from RSI, SMA20, EMA50, and MACD. */
export function technicalSummary(candles: Candle[]): { label: string; score: number; rsiValue: number | null; atrValue: number | null } {
  if (candles.length < 20) return { label: 'Neutral', score: 0, rsiValue: null, atrValue: null };
  const c = candles.map((x) => x.close);
  const last = c[c.length - 1];
  const r = rsi(c, 14);
  const rv = r[r.length - 1];
  const s20 = sma(c, 20)[c.length - 1];
  const e50 = ema(c, Math.min(50, Math.max(10, Math.floor(c.length / 2))))[c.length - 1];
  const m = macd(c);
  const hist = m.hist[m.hist.length - 1];
  const av = atr(candles, 14)[candles.length - 1];

  let score = 0;
  if (s20 !== null) score += last > s20 ? 1 : -1;
  if (e50 !== null) score += last > e50 ? 1 : -1;
  if (hist !== null) score += hist > 0 ? 1 : -1;
  if (rv !== null) {
    if (rv < 32) score += 1;
    else if (rv > 68) score -= 1;
    else if (rv > 55) score += 0.5;
    else if (rv < 45) score -= 0.5;
  }
  const label = score >= 2 ? 'Strong Buy' : score >= 0.75 ? 'Buy' : score <= -2 ? 'Strong Sell' : score <= -0.75 ? 'Sell' : 'Neutral';
  return { label, score, rsiValue: rv, atrValue: av };
}

/**
 * Safe recursive-descent formula evaluator for custom overlay scripts.
 * Supports: close, open, high, low, volume, hl2, hlc3, ohlc4, numbers,
 * +, -, *, /, parentheses, and functions: sma, ema, rsi, atr, highest, lowest, abs.
 * Never uses eval or Function.
 */
type Tok = { kind: 'num'; val: number } | { kind: 'id'; val: string } | { kind: 'op'; val: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let s = '';
      while (i < src.length && /[0-9.]/.test(src[i])) s += src[i++];
      const val = Number(s);
      if (!Number.isFinite(val)) throw new Error(`Invalid number: ${s}`);
      out.push({ kind: 'num', val });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let s = '';
      while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) s += src[i++];
      out.push({ kind: 'id', val: s.toLowerCase() });
      continue;
    }
    if ('+-*/(),'.includes(ch)) {
      out.push({ kind: 'op', val: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected character: ${ch}`);
  }
  return out;
}

function rollingExtremum(values: Series, period: number, isMax: boolean): Series {
  const p = Math.max(1, Math.round(period));
  return values.map((_, i) => {
    if (i < p - 1) return null;
    let best = isMax ? -Infinity : Infinity;
    for (let j = i - p + 1; j <= i; j++) {
      const v = values[j];
      if (v === null) return null;
      best = isMax ? Math.max(best, v) : Math.min(best, v);
    }
    return best;
  });
}

function applySeriesFn(name: string, args: Series[], candles: Candle[]): Series {
  const len = candles.length;
  const numOf = (s: Series | undefined, fallback: number) => {
    if (!s) return fallback;
    const found = s.find((v) => v !== null);
    return found !== null && found !== undefined ? found : fallback;
  };
  const toNums = (s: Series) => s.map((v) => v ?? 0);
  switch (name) {
    case 'sma':
      return sma(toNums(args[0] ?? []), numOf(args[1], 14));
    case 'ema':
      return ema(toNums(args[0] ?? []), numOf(args[1], 14));
    case 'rsi':
      return rsi(toNums(args[0] ?? []), numOf(args[1], 14));
    case 'atr':
      return atr(candles, numOf(args[0], 14));
    case 'highest':
      return rollingExtremum(args[0] ?? new Array(len).fill(null), numOf(args[1], 14), true);
    case 'lowest':
      return rollingExtremum(args[0] ?? new Array(len).fill(null), numOf(args[1], 14), false);
    case 'abs':
      return (args[0] ?? []).map((v) => (v === null ? null : Math.abs(v)));
    default:
      throw new Error(`Unknown function: ${name}`);
  }
}

export function evalCustomScript(source: string, candles: Candle[]): { values: Series; error: string | null } {
  if (!source.trim()) return { values: [], error: 'Enter a formula expression' };
  try {
    const tokens = tokenize(source);
    let pos = 0;
    const len = candles.length;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const binary = (a: Series, b: Series, op: (x: number, y: number) => number): Series =>
      a.map((v, i) => (v !== null && b[i] !== null ? op(v, b[i]!) : null));

    const parseExpr = (): Series => {
      let left = parseTerm();
      while (peek()?.kind === 'op' && (peek()!.val === '+' || peek()!.val === '-')) {
        const op = consume().val;
        const right = parseTerm();
        left = binary(left, right, op === '+' ? (x, y) => x + y : (x, y) => x - y);
      }
      return left;
    };

    const parseTerm = (): Series => {
      let left = parseUnary();
      while (peek()?.kind === 'op' && (peek()!.val === '*' || peek()!.val === '/')) {
        const op = consume().val;
        const right = parseUnary();
        left = binary(left, right, op === '*' ? (x, y) => x * y : (x, y) => (y === 0 ? 0 : x / y));
      }
      return left;
    };

    const parseUnary = (): Series => {
      if (peek()?.kind === 'op' && peek()!.val === '-') {
        consume();
        return parseUnary().map((v) => (v === null ? null : -v));
      }
      return parsePrimary();
    };

    const parsePrimary = (): Series => {
      const tok = consume();
      if (!tok) throw new Error('Unexpected end of formula');
      if (tok.kind === 'num') return new Array(len).fill(tok.val);
      if (tok.kind === 'op' && tok.val === '(') {
        const val = parseExpr();
        const close = consume();
        if (!close || close.val !== ')') throw new Error('Missing closing )');
        return val;
      }
      if (tok.kind === 'id') {
        if (peek()?.kind === 'op' && peek()!.val === '(') {
          consume();
          const args: Series[] = [];
          if (!(peek()?.kind === 'op' && peek()!.val === ')')) {
            do {
              args.push(parseExpr());
            } while (peek()?.kind === 'op' && peek()!.val === ',' && consume());
          }
          const close = consume();
          if (!close || close.val !== ')') throw new Error(`Missing ) after ${tok.val}`);
          return applySeriesFn(tok.val, args, candles);
        }
        switch (tok.val) {
          case 'close':
            return candles.map((c) => c.close);
          case 'open':
            return candles.map((c) => c.open);
          case 'high':
            return candles.map((c) => c.high);
          case 'low':
            return candles.map((c) => c.low);
          case 'volume':
            return candles.map((c) => c.volume);
          case 'hl2':
            return candles.map((c) => (c.high + c.low) / 2);
          case 'hlc3':
            return candles.map((c) => (c.high + c.low + c.close) / 3);
          case 'ohlc4':
            return candles.map((c) => (c.open + c.high + c.low + c.close) / 4);
          default:
            throw new Error(`Unknown identifier: ${tok.val}`);
        }
      }
      throw new Error(`Unexpected token: ${tok.val}`);
    };

    const result = parseExpr();
    if (pos < tokens.length) throw new Error(`Unexpected token: ${tokens[pos].val}`);
    return { values: result, error: null };
  } catch (e) {
    return { values: [], error: (e as Error).message };
  }
}
