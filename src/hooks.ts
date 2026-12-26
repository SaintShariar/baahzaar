import { useCallback, useEffect, useRef, useState } from 'react';
import * as account from './api/account';
import { fetchSparklines, fetchTickers, subscribeTickers } from './api/market';
import { realtime, type ConnectionState } from './api/realtime';
import { formatPrice } from './format';
import { useToast } from './state/toast';
import {
  DEFAULT_INDICATOR_PARAMS,
  type Alert,
  type ChartCell,
  type ChartLayout,
  type ChartType,
  type CustomScript,
  type FlipMotion,
  type IndicatorKey,
  type IndicatorParams,
  type Interval,
  type Order,
  type Portfolio,
  type ScaleMode,
  type Spark,
  type Ticker,
  type User,
  type WatchlistTab,
} from './types';

export type Panel = 'watchlist' | 'alerts' | 'details' | 'trade' | 'research' | 'loans';

export type Settings = {
  version: number;
  symbol: string;
  interval: Interval;
  chartType: ChartType;
  scaleMode: ScaleMode;
  layout: ChartLayout;
  /** Symbol/interval of each multi-chart cell; `symbol`/`interval` mirror the active cell. */
  cells: ChartCell[];
  activeCell: number;
  syncCrosshair: boolean;
  /** Chart fills the window with panels and toolbars collapsed. */
  zen: boolean;
  flipMotion: FlipMotion;
  magnet: boolean;
  compareSymbols: string[];
  indicators: Record<IndicatorKey, boolean>;
  indicatorHidden: Record<IndicatorKey, boolean>;
  indicatorParams: IndicatorParams;
  customScripts: CustomScript[];
  watchlist: string[];
  watchlistTabs: WatchlistTab[];
  activeWatchlistId: string;
  panel: Panel | null;
  bottomOpen: boolean;
};

const SETTINGS_VERSION = 5;
/** Settings saved before this version used 'subtle' as the flip-motion default. */
const FULL_FLIP_SINCE = 4;

const DEFAULT_WATCHLIST = [
  'AAPL', 'NVDA', 'MSFT', 'TSLA', 'SPY',
  '^GSPC', '^IXIC', '^DJI',
  'EURUSD=X', 'GBPUSD=X', 'USDJPY=X',
  'BTCUSDT', 'ETHUSDT', 'SOLUSDT',
  'GC=F', 'CL=F',
  'FRED:MSPUS', 'VNQ', 'FRED:HOUST',
  'FRED:MORTGAGE30US', 'FRED:DGS10',
];

const DEFAULT_SCRIPTS: CustomScript[] = [
  {
    id: 'ema-cross',
    name: 'EMA Spread (9-21)',
    formula: 'ema(close, 9) - ema(close, 21)',
    color: '#22d3ee',
    enabled: false,
    pane: 'separate',
  },
];

const DEFAULT_SETTINGS: Settings = {
  version: SETTINGS_VERSION,
  symbol: 'AAPL',
  interval: '1d',
  chartType: 'candles',
  scaleMode: 'normal',
  layout: '1',
  cells: [],
  activeCell: 0,
  syncCrosshair: true,
  zen: false,
  flipMotion: 'full',
  magnet: false,
  compareSymbols: [],
  indicators: {
    volume: true,
    sma: false,
    ema: false,
    bb: false,
    vwap: false,
    ichimoku: false,
    supertrend: false,
    pivots: false,
    vpvr: false,
    rsi: false,
    macd: false,
    stoch: false,
    atr: false,
  },
  indicatorHidden: {
    volume: false,
    sma: false,
    ema: false,
    bb: false,
    vwap: false,
    ichimoku: false,
    supertrend: false,
    pivots: false,
    vpvr: false,
    rsi: false,
    macd: false,
    stoch: false,
    atr: false,
  },
  indicatorParams: DEFAULT_INDICATOR_PARAMS,
  customScripts: DEFAULT_SCRIPTS,
  watchlist: DEFAULT_WATCHLIST,
  watchlistTabs: [
    { id: 'main', name: 'Main', symbols: DEFAULT_WATCHLIST },
    { id: 'crypto', name: 'Crypto', symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'] },
    { id: 'tech', name: 'Tech', symbols: ['AAPL', 'NVDA', 'MSFT', 'AMZN', 'GOOGL', 'META', 'TSLA'] },
  ],
  activeWatchlistId: 'main',
  panel: 'watchlist',
  bottomOpen: true,
};

const LOCAL_KEY = 'baahzaar.settings';

export const LAYOUT_CELLS: Record<ChartLayout, number> = { '1': 1, '2': 2, '4': 4 };
const INTERVAL_VALUES: Interval[] = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w', '1M'];
const CHART_TYPE_VALUES: ChartType[] = ['candles', 'hollow', 'bars', 'heikin', 'line', 'area', 'baseline'];
const CELL_DEFAULTS: ChartCell[] = [
  { symbol: 'AAPL', interval: '1d' },
  { symbol: 'BTCUSDT', interval: '1h' },
  { symbol: 'EURUSD=X', interval: '1h' },
  { symbol: '^GSPC', interval: '1d' },
];

function normalizeCells(raw: unknown, symbol: string, interval: Interval): ChartCell[] {
  const list = Array.isArray(raw) ? raw : [];
  return CELL_DEFAULTS.map((fallback, i) => {
    const c = list[i] as Partial<ChartCell> | undefined;
    if (c && typeof c.symbol === 'string' && c.interval && INTERVAL_VALUES.includes(c.interval)) return { symbol: c.symbol, interval: c.interval };
    return i === 0 ? { symbol, interval } : fallback;
  });
}

function mergeFlip(partial: Partial<Settings> | null | undefined): FlipMotion {
  const saved = partial?.flipMotion;
  if (saved === 'off') return 'off';
  if (saved === 'subtle' && (partial?.version ?? 1) >= FULL_FLIP_SINCE) return 'subtle';
  return 'full';
}

function merge(partial: Partial<Settings> | null | undefined): Settings {
  const watchlist = Array.isArray(partial?.watchlist) ? partial.watchlist : DEFAULT_SETTINGS.watchlist;
  const mergedWatchlist = (partial?.version ?? 1) < 2 ? [...new Set([...DEFAULT_WATCHLIST, ...watchlist])] : watchlist;
  const tabs =
    Array.isArray(partial?.watchlistTabs) && partial.watchlistTabs.length
      ? partial.watchlistTabs
      : [
          { id: 'main', name: 'Main', symbols: mergedWatchlist },
          { id: 'crypto', name: 'Crypto', symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'] },
          { id: 'tech', name: 'Tech', symbols: ['AAPL', 'NVDA', 'MSFT', 'AMZN', 'GOOGL', 'META', 'TSLA'] },
        ];
  const activeId = tabs.some((t) => t.id === partial?.activeWatchlistId) ? partial!.activeWatchlistId! : tabs[0].id;
  const symbol = typeof partial?.symbol === 'string' ? partial.symbol : DEFAULT_SETTINGS.symbol;
  const interval = partial?.interval && INTERVAL_VALUES.includes(partial.interval) ? partial.interval : DEFAULT_SETTINGS.interval;
  const layout = partial?.layout && LAYOUT_CELLS[partial.layout] ? partial.layout : DEFAULT_SETTINGS.layout;
  const activeCell = Number.isInteger(partial?.activeCell) ? Math.min(Math.max(partial!.activeCell!, 0), LAYOUT_CELLS[layout] - 1) : 0;
  const cells = normalizeCells(partial?.cells, symbol, interval);
  cells[activeCell] = { symbol, interval };
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    version: SETTINGS_VERSION,
    symbol,
    interval,
    layout,
    cells,
    activeCell,
    chartType: CHART_TYPE_VALUES.includes(partial?.chartType as ChartType) ? partial!.chartType! : DEFAULT_SETTINGS.chartType,
    flipMotion: mergeFlip(partial),
    indicators: { ...DEFAULT_SETTINGS.indicators, ...partial?.indicators },
    indicatorHidden: { ...DEFAULT_SETTINGS.indicatorHidden, ...partial?.indicatorHidden },
    indicatorParams: { ...DEFAULT_INDICATOR_PARAMS, ...partial?.indicatorParams },
    customScripts: Array.isArray(partial?.customScripts) ? partial.customScripts : DEFAULT_SCRIPTS,
    compareSymbols: Array.isArray(partial?.compareSymbols) ? partial.compareSymbols.slice(0, 3) : [],
    watchlist: tabs.find((t) => t.id === activeId)?.symbols ?? mergedWatchlist,
    watchlistTabs: tabs,
    activeWatchlistId: activeId,
  };
}

function loadLocal(): Settings {
  try {
    return merge(JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null'));
  } catch {
    return merge(null);
  }
}

/** Workspace settings: always cached locally, and synced to the account when signed in. */
export function useSettings(user: User | null) {
  const [settings, setSettings] = useState<Settings>(loadLocal);
  const latest = useRef(settings);
  latest.current = settings;
  const syncedFor = useRef<number | null>(null);

  useEffect(() => localStorage.setItem(LOCAL_KEY, JSON.stringify(settings)), [settings]);

  useEffect(() => {
    syncedFor.current = null;
    if (!user) return;
    let cancelled = false;
    account
      .getSettings<Partial<Settings>>()
      .then((remote) => {
        if (cancelled) return;
        syncedFor.current = user.id;
        if (remote) setSettings(merge(remote));
        else account.putSettings(latest.current).catch(() => {});
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user || syncedFor.current !== user.id) return;
    const t = window.setTimeout(() => account.putSettings(settings).catch(() => {}), 800);
    return () => clearTimeout(t);
  }, [settings, user]);

  const update = useCallback(<K extends keyof Settings>(key: K, value: Settings[K] | ((prev: Settings[K]) => Settings[K])) => {
    setSettings((s) => ({ ...s, [key]: typeof value === 'function' ? (value as (p: Settings[K]) => Settings[K])(s[key]) : value }));
  }, []);

  return [settings, update] as const;
}

export function useTickers(symbols: string[]) {
  const [tickers, setTickers] = useState<Record<string, Ticker>>({});
  const key = [...new Set(symbols)].sort().join(',');
  useEffect(() => {
    let cancelled = false;
    const list = key ? key.split(',') : [];
    fetchTickers(list)
      .then((rows) => !cancelled && setTickers((prev) => ({ ...prev, ...Object.fromEntries(rows.map((r) => [r.symbol, r])) })))
      .catch(() => {});
    const unsubscribe = subscribeTickers(list, (t) => setTickers((prev) => ({ ...prev, [t.symbol]: t })));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [key]);
  return tickers;
}

/** Intraday sparkline data for the given symbols, refreshed every minute. */
export function useSparklines(symbols: string[]) {
  const [sparks, setSparks] = useState<Record<string, Spark>>({});
  const key = [...new Set(symbols)].sort().join(',');
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const load = () =>
      fetchSparklines(key.split(','))
        .then((rows) => !cancelled && setSparks((prev) => ({ ...prev, ...rows })))
        .catch(() => {});
    load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [key]);
  return sparks;
}

export function useConnection() {
  const [state, setState] = useState<ConnectionState>(realtime.state);
  useEffect(() => realtime.onState(setState), []);
  return state;
}

export function usePortfolio(user: User | null) {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const toast = useToast();

  const refresh = useCallback(() => {
    if (user) account.getPortfolio().then(setPortfolio).catch(() => {});
  }, [user]);

  useEffect(() => {
    setPortfolio(null);
    if (!user) return;
    refresh();
    const offOrder = realtime.on('order', (m) => {
      const o = m.data as Order;
      refresh();
      if (o.status === 'filled') {
        toast({ kind: 'success', title: `Limit ${o.side} filled`, body: `${o.qty} ${o.symbol} @ ${formatPrice(o.fillPrice ?? 0)}` });
      } else if (o.status === 'rejected') {
        toast({ kind: 'error', title: `Limit ${o.side} rejected`, body: o.reason ?? undefined });
      }
    });
    const offPortfolio = realtime.on('portfolio', refresh);
    const offHello = realtime.on('hello', refresh);
    return () => {
      offOrder();
      offPortfolio();
      offHello();
    };
  }, [user, refresh, toast]);

  return { portfolio, setPortfolio, refresh };
}

function chime() {
  try {
    const ctx = new AudioContext();
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = 'sine';
      const start = ctx.currentTime + i * 0.14;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.15, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.4);
    });
  } catch {
    /* audio unavailable */
  }
}

export function useAlerts(user: User | null) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const toast = useToast();

  const refresh = useCallback(() => {
    if (user) account.listAlerts().then(setAlerts).catch(() => {});
  }, [user]);

  useEffect(() => {
    setAlerts([]);
    if (!user) return;
    refresh();
    const offAlert = realtime.on('alert', (m) => {
      const a = m.data as Alert;
      refresh();
      const title = `${a.symbol} crossed ${a.condition} ${formatPrice(a.price)}`;
      const body = a.note || `Last price ${formatPrice(a.triggeredPrice ?? a.price)}`;
      toast({ kind: 'alert', title, body });
      chime();
      if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
        new Notification(`Baahzaar alert: ${title}`, { body, icon: '/brand/baahzaar-mark.png' });
      }
    });
    const offHello = realtime.on('hello', refresh);
    return () => {
      offAlert();
      offHello();
    };
  }, [user, refresh, toast]);

  return { alerts, setAlerts, refresh };
}
