/** `time` is the candle open time in UTC seconds. */
export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type AssetClass = 'crypto' | 'stocks' | 'indices' | 'forex' | 'commodities' | 'realestate' | 'rates';

/** What the instrument actually is, independent of how it is grouped in the UI. */
export type InstrumentKind = 'crypto' | 'equity' | 'etf' | 'index' | 'currency' | 'future' | 'economic';

export type Ticker = {
  symbol: string;
  last: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  quoteVolume: number;
  name?: string;
  assetClass?: AssetClass;
  kind?: InstrumentKind;
  currency?: string;
  exchange?: string;
  /** Display unit for economic series, e.g. "%". */
  unit?: string;
  /** Trading session status of the quote source. */
  marketState?: MarketState;
  /** Time of the last trade/quote in UTC seconds, when the provider reports it. */
  marketTime?: number;
};

export type MarketState = 'live' | 'delayed' | 'pre' | 'post' | 'closed' | 'economic' | 'sim';

export const INTERVAL_SECONDS: Record<string, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
  '1w': 604800,
  '1M': 2_592_000,
};
