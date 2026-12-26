import type { NextFunction, Request, Response } from 'express';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (message: string) => new HttpError(400, message);

/** Binance (BTCUSDT), Yahoo (AAPL, BRK-B, ^GSPC, EURUSD=X, GC=F, 7203.T) or FRED (FRED:MORTGAGE30US). */
export const SYMBOL_PATTERN = '(?:FRED:[A-Z0-9]{1,30}|[A-Z0-9^][A-Z0-9.=\\-]{0,19})';
export const SYMBOL_RE = new RegExp(`^${SYMBOL_PATTERN}$`);
export const INTERVALS = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w', '1M'] as const;
export type Interval = (typeof INTERVALS)[number];

export function parseSymbol(value: unknown): string {
  const s = String(value ?? '').toUpperCase();
  if (!SYMBOL_RE.test(s)) throw badRequest('Invalid symbol');
  return s;
}

export function parseInterval(value: unknown): Interval {
  if (!INTERVALS.includes(value as Interval)) throw badRequest('Invalid interval');
  return value as Interval;
}

export function parsePositive(value: unknown, field: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw badRequest(`${field} must be a positive number`);
  return n;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof SyntaxError) {
    res.status(400).json({ error: 'Malformed JSON' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side' });
}
