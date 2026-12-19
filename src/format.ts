import type { AssetClass, Ticker } from './types';

export function pricePrecision(price: number): number {
  const p = Math.abs(price);
  if (p >= 100) return 2;
  if (p >= 1) return 4;
  if (p >= 0.01) return 5;
  return 8;
}

export function formatPrice(price: number, precision = pricePrecision(price)): string {
  return price.toLocaleString('en-US', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}

/** Formats a ticker value, honouring units like '%' (rates) and 'K' (thousands of units). */
export function formatValue(value: number, unit?: string): string {
  if (unit === '%') return `${value.toFixed(2)}%`;
  if (unit === 'mo') return `${value.toFixed(1)} mo`;
  if (unit === 'K') return `${formatPrice(value, 0)}K`;
  return formatPrice(value);
}

export function unitPrecision(unit: string | undefined, sample: number): number {
  if (unit === '%') return 2;
  if (unit === 'mo') return 1;
  if (unit === 'K') return 0;
  return pricePrecision(sample);
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });

export function formatVolume(v: number): string {
  return compact.format(v);
}

export function formatPercent(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
}

export function baseAsset(symbol: string): string {
  return symbol.replace(/(USDT|USDC|BUSD|BTC|ETH)$/, '') || symbol;
}

/** Human-friendly ticker: EURUSD=X → EUR/USD, GC=F → GC1!, ^GSPC → SPX-style GSPC, FRED:X → X. */
export function displaySymbol(symbol: string): string {
  if (symbol.startsWith('FRED:')) return symbol.slice(5);
  const fx = /^([A-Z]{3})([A-Z]{3})=X$/.exec(symbol);
  if (fx) return `${fx[1]}/${fx[2]}`;
  if (symbol.endsWith('=F')) return `${symbol.slice(0, -2)}1!`;
  return symbol.replace(/^\^/, '');
}

export function symbolInitial(symbol: string): string {
  return (symbol.startsWith('FRED:') ? symbol.slice(5) : symbol.replace(/^\^/, ''))[0] ?? '?';
}

export function isCryptoSymbol(symbol: string): boolean {
  return /USDT$/.test(symbol);
}

/** Best guess of a symbol's asset class before its ticker has loaded. */
export function guessClass(symbol: string, t?: Ticker): AssetClass {
  if (t?.assetClass) return t.assetClass;
  if (symbol.startsWith('FRED:')) return 'rates';
  if (isCryptoSymbol(symbol)) return 'crypto';
  if (symbol.endsWith('=X')) return 'forex';
  if (symbol.endsWith('=F')) return 'commodities';
  if (symbol.startsWith('^')) return 'indices';
  return 'stocks';
}

/** Paper trading supports real, USD-quoted instruments; indices, yields and economic data are reference only. */
export function isTradable(t: Ticker | undefined): boolean {
  if (!t) return false;
  if (t.kind === 'economic' || t.kind === 'index' || t.unit === '%') return false;
  return t.currency === 'USD' || t.currency === 'USDT';
}

export function quoteCurrency(t: Ticker | undefined): string {
  return t?.currency || 'USD';
}

export function symbolColor(symbol: string): string {
  let h = 0;
  for (const c of symbol) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h}, 65%, 50%)`;
}
