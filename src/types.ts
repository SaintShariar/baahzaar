/** `time` is in chart seconds (UTC seconds shifted to the local timezone). */
export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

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
  kind?: 'crypto' | 'equity' | 'etf' | 'index' | 'currency' | 'future' | 'economic';
  currency?: string;
  exchange?: string;
  /** Display unit for non-price series, e.g. '%' for rates. */
  unit?: string;
  marketState?: MarketState;
  /** Time of the last trade/quote in UTC seconds. */
  marketTime?: number;
};

export type MarketState = 'live' | 'delayed' | 'pre' | 'post' | 'closed' | 'economic' | 'sim';

/** Recent closes for an inline sparkline; `prevClose` is the reference for the day change. */
export type Spark = { points: number[]; prevClose?: number };

export type AssetClass = 'crypto' | 'stocks' | 'indices' | 'forex' | 'commodities' | 'realestate' | 'rates';

export type CatalogEntry = { symbol: string; name: string; assetClass: AssetClass; unit?: string };

export type SearchResult = { symbol: string; name: string; assetClass: AssetClass; exchange?: string };

export const ASSET_CLASSES: { value: AssetClass; label: string }[] = [
  { value: 'stocks', label: 'Stocks' },
  { value: 'indices', label: 'Indices' },
  { value: 'forex', label: 'Forex' },
  { value: 'crypto', label: 'Crypto' },
  { value: 'commodities', label: 'Commodities' },
  { value: 'realestate', label: 'Real Estate' },
  { value: 'rates', label: 'Rates & Loans' },
];

export type Interval = '1m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1d' | '1w' | '1M';
export type ChartType = 'candles' | 'hollow' | 'bars' | 'heikin' | 'line' | 'area' | 'baseline';
export type ScaleMode = 'normal' | 'log' | 'percent';
export type ChartLayout = '1' | '2' | '4';
export type FlipMotion = 'off' | 'subtle' | 'full';
/** One cell of the multi-chart layout. */
export type ChartCell = { symbol: string; interval: Interval };
export type IndicatorKey =
  | 'volume'
  | 'sma'
  | 'ema'
  | 'bb'
  | 'vwap'
  | 'ichimoku'
  | 'supertrend'
  | 'pivots'
  | 'vpvr'
  | 'rsi'
  | 'macd'
  | 'stoch'
  | 'atr';

export type IndicatorParams = {
  smaPeriod: number;
  emaPeriod: number;
  bbPeriod: number;
  bbMult: number;
  rsiPeriod: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  stochK: number;
  stochD: number;
  atrPeriod: number;
  stPeriod: number;
  stMult: number;
  ichiConv: number;
  ichiBase: number;
  ichiSpan: number;
  ichiDisp: number;
};

export const DEFAULT_INDICATOR_PARAMS: IndicatorParams = {
  smaPeriod: 20,
  emaPeriod: 50,
  bbPeriod: 20,
  bbMult: 2,
  rsiPeriod: 14,
  macdFast: 12,
  macdSlow: 26,
  macdSignal: 9,
  stochK: 14,
  stochD: 3,
  atrPeriod: 14,
  stPeriod: 10,
  stMult: 3,
  ichiConv: 9,
  ichiBase: 26,
  ichiSpan: 52,
  ichiDisp: 26,
};

export type CustomScript = {
  id: string;
  name: string;
  formula: string;
  color: string;
  enabled: boolean;
  pane: 'overlay' | 'separate';
};

export type WatchlistTab = {
  id: string;
  name: string;
  symbols: string[];
};

export type Tool =
  | 'cursor'
  | 'trend'
  | 'ray'
  | 'hline'
  | 'vline'
  | 'fib'
  | 'rect'
  | 'range'
  | 'channel'
  | 'text'
  | 'ruler'
  | 'long'
  | 'short'
  | 'alert';

export type ChartPoint = { time: number; price: number };

export type DrawingStyle = { id?: string; color?: string; width?: number; hidden?: boolean; locked?: boolean };

/** Drawing times are stored in UTC seconds so they survive timezone changes. */
export type Drawing = DrawingStyle &
  (
    | { kind: 'hline'; price: number; label?: string }
    | { kind: 'vline'; time: number }
    | { kind: 'trend'; a: ChartPoint; b: ChartPoint }
    | { kind: 'ray'; a: ChartPoint; b: ChartPoint }
    | { kind: 'fib'; a: ChartPoint; b: ChartPoint }
    | { kind: 'rect'; a: ChartPoint; b: ChartPoint }
    | { kind: 'range'; a: ChartPoint; b: ChartPoint }
    | { kind: 'channel'; a: ChartPoint; b: ChartPoint; offset: number }
    | { kind: 'text'; a: ChartPoint; text: string }
    | { kind: 'long'; a: ChartPoint; b: ChartPoint; stop: number; target: number }
    | { kind: 'short'; a: ChartPoint; b: ChartPoint; stop: number; target: number }
  );

export type DrawingKind = Drawing['kind'];

export type PriceMarker = { id: string; price: number; color: string; title: string; dashed?: boolean };

export type User = { id: number; email: string; name: string; createdAt: number; isGuest: boolean };

export type Alert = {
  id: number;
  symbol: string;
  condition: 'above' | 'below';
  price: number;
  note: string;
  status: 'active' | 'triggered';
  createdAt: number;
  triggeredAt: number | null;
  triggeredPrice: number | null;
};

export type OrderSide = 'buy' | 'sell';
export type OrderType = 'market' | 'limit' | 'stop' | 'stop_limit';

export type Order = {
  id: number;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  qty: number;
  price: number | null;
  stopPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  status: 'open' | 'filled' | 'cancelled' | 'rejected';
  fillPrice: number | null;
  reason: string | null;
  createdAt: number;
  updatedAt: number;
};

export type Position = { symbol: string; qty: number; avgPrice: number };

export type Portfolio = {
  account: { cash: number; realizedPnl: number; startingCash: number };
  positions: Position[];
  openOrders: Order[];
  history: Order[];
};

export type NewsItem = {
  title: string;
  link: string;
  source: string;
  publishedAt: string;
  symbol?: string;
};

export type Impact = 'high' | 'medium' | 'low' | 'holiday' | 'none';

export type CalendarEvent = {
  id: string;
  /** Release time in UTC milliseconds. */
  ts: number;
  title: string;
  /** Currency code affected, e.g. USD, or "ALL". */
  country: string;
  impact: Impact;
  allDay: boolean;
  forecast: string;
  previous: string;
  actual: string;
  actualSource?: string;
};

export type CalendarFeed = {
  events: CalendarEvent[];
  source: 'live' | 'cache' | 'sample';
  fetchedAt: number | null;
  coverage: { from: number; to: number } | null;
  error: string | null;
};

export type TradeIdea = {
  id: number;
  userId: number;
  authorName: string;
  symbol: string;
  interval: Interval;
  bias: 'long' | 'short' | 'neutral';
  title: string;
  body: string;
  entryPrice: number | null;
  targetPrice: number | null;
  stopPrice: number | null;
  createdAt: number;
};

export const INTERVALS: { value: Interval; label: string; hint: string }[] = [
  { value: '1m', label: '1m', hint: '1 minute' },
  { value: '5m', label: '5m', hint: '5 minutes' },
  { value: '15m', label: '15m', hint: '15 minutes' },
  { value: '30m', label: '30m', hint: '30 minutes' },
  { value: '1h', label: '1H', hint: '1 hour' },
  { value: '4h', label: '4H', hint: '4 hours' },
  { value: '1d', label: '1D', hint: '1 day' },
  { value: '1w', label: '1W', hint: '1 week' },
  { value: '1M', label: '1M', hint: '1 month' },
];

/** Seconds, ticks and sub-minute bars are not offered: the market feeds do not supply them. */
export const INTERVAL_NOTE = 'Feeds start at 1 minute. Seconds and tick charts are not available.';

export const CHART_TYPES: { value: ChartType; label: string }[] = [
  { value: 'candles', label: 'Candles' },
  { value: 'hollow', label: 'Hollow candles' },
  { value: 'bars', label: 'Bars' },
  { value: 'heikin', label: 'Heikin Ashi' },
  { value: 'line', label: 'Line' },
  { value: 'area', label: 'Area' },
  { value: 'baseline', label: 'Baseline' },
];

export const INDICATORS: { key: IndicatorKey; label: string; color: string; group: 'overlay' | 'oscillator' }[] = [
  { key: 'volume', label: 'Volume', color: '#787b86', group: 'overlay' },
  { key: 'sma', label: 'SMA', color: '#00e5ff', group: 'overlay' },
  { key: 'ema', label: 'EMA', color: '#f72585', group: 'overlay' },
  { key: 'bb', label: 'Bollinger Bands', color: '#4cc9f0', group: 'overlay' },
  { key: 'vwap', label: 'VWAP', color: '#ffd166', group: 'overlay' },
  { key: 'ichimoku', label: 'Ichimoku Cloud', color: '#00f5a0', group: 'overlay' },
  { key: 'supertrend', label: 'Supertrend', color: '#ff9f1c', group: 'overlay' },
  { key: 'pivots', label: 'Pivot Points', color: '#9b5de5', group: 'overlay' },
  { key: 'vpvr', label: 'Volume Profile', color: '#38bdf8', group: 'overlay' },
  { key: 'rsi', label: 'RSI', color: '#c77dff', group: 'oscillator' },
  { key: 'macd', label: 'MACD', color: '#4cc9f0', group: 'oscillator' },
  { key: 'stoch', label: 'Stochastic', color: '#f97316', group: 'oscillator' },
  { key: 'atr', label: 'ATR', color: '#22d3ee', group: 'oscillator' },
];
