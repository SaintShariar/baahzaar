import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import {
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type Logical,
  type SeriesType,
  type UTCTimestamp,
} from 'lightweight-charts';
import { loadDrawings, saveDrawings } from '../api/drawings';
import { TZ_OFFSET, fetchCandles, subscribeCandles } from '../api/market';
import { createTicker, crosshairSync } from '../chartSync';
import { DrawingHistory, TOOL_HINT, TOOL_POINTS, cloneDrawings, newId, withIds } from '../drawings';
import { bollinger, ema, heikinAshi, macd, rsi, sma } from '../indicators';
import { displaySymbol, formatPercent, formatPrice, formatValue, formatVolume, isCryptoSymbol, unitPrecision } from '../format';
import DrawingLayer, { type Geometry, type HandleKey, type Ruler } from './DrawingLayer';
import FlipNumber from './FlipNumber';
import MarketStatus from './MarketStatus';
import type { Theme } from '../theme';
import ObjectTree, { DrawingEditBar } from './ObjectTree';
import {
  DEFAULT_INDICATOR_PARAMS,
  INDICATORS,
  type Candle,
  type ChartPoint,
  type ChartType,
  type Drawing,
  type IndicatorKey,
  type IndicatorParams,
  type Interval,
  type PriceMarker,
  type ScaleMode,
  type Ticker,
  type Tool,
} from '../types';

const PALETTES = {
  millennium: {
    bg: '#0e0c1d',
    up: '#3df5c4',
    upBorder: '#9dfbe2',
    upWick: '#5ff7cf',
    down: '#ff5c9d',
    downBorder: '#ffa3c7',
    downWick: '#ff7bb0',
    accent: '#9f8cff',
    line: '#5ef2ff',
    areaTop: 'rgba(94, 242, 255, 0.32)',
    areaBottom: 'rgba(159, 140, 255, 0.02)',
    grid: 'rgba(170, 160, 255, 0.10)',
    border: 'rgba(190, 178, 255, 0.24)',
    text: '#b9b3dc',
    crosshair: 'rgba(94, 242, 255, 0.6)',
    labelBg: '#2a2456',
    paneSep: 'rgba(190, 178, 255, 0.2)',
    volUp: 'rgba(61, 245, 196, 0.38)',
    volDown: 'rgba(255, 92, 157, 0.38)',
    sma: '#5ef2ff',
    ema: '#ff8ac0',
    bb: '#b9a6ff',
    bbMid: '#ff9b3d',
    rsi: '#c3b1ff',
    macdLine: '#5ef2ff',
    macdSignal: '#ff9b3d',
  },
  pearl: {
    bg: '#f3f2f8',
    up: '#06a374',
    upBorder: '#06855e',
    upWick: '#06855e',
    down: '#e0306f',
    downBorder: '#cc1f63',
    downWick: '#cc1f63',
    accent: '#6449e0',
    line: '#6449e0',
    areaTop: 'rgba(100, 73, 224, 0.26)',
    areaBottom: 'rgba(8, 127, 150, 0.02)',
    grid: 'rgba(72, 58, 150, 0.08)',
    border: 'rgba(72, 58, 150, 0.22)',
    text: '#4a4570',
    crosshair: 'rgba(100, 73, 224, 0.55)',
    labelBg: '#4f33cc',
    paneSep: 'rgba(72, 58, 150, 0.18)',
    volUp: 'rgba(6, 163, 116, 0.32)',
    volDown: 'rgba(224, 48, 111, 0.32)',
    sma: '#087f96',
    ema: '#cc1f63',
    bb: '#7a66e8',
    bbMid: '#c75f00',
    rsi: '#6449e0',
    macdLine: '#087f96',
    macdSignal: '#c75f00',
  },
  arcade: {
    bg: '#060911',
    up: '#00f5a0',
    upBorder: '#82ffd3',
    upWick: '#3cf9b6',
    down: '#ff3d71',
    downBorder: '#ff8cae',
    downWick: '#ff5d89',
    accent: '#ffb020',
    line: '#00d9ff',
    areaTop: 'rgba(0, 217, 255, 0.36)',
    areaBottom: 'rgba(0, 217, 255, 0.01)',
    grid: 'rgba(92, 136, 255, 0.09)',
    border: 'rgba(104, 144, 255, 0.22)',
    text: '#a9b8db',
    crosshair: 'rgba(0, 217, 255, 0.55)',
    labelBg: '#10203d',
    paneSep: 'rgba(104, 144, 255, 0.2)',
    volUp: 'rgba(0, 245, 160, 0.42)',
    volDown: 'rgba(255, 61, 113, 0.42)',
    sma: '#00e5ff',
    ema: '#f72585',
    bb: '#4cc9f0',
    bbMid: '#ffb020',
    rsi: '#c77dff',
    macdLine: '#4cc9f0',
    macdSignal: '#ff9e00',
  },
  clean: {
    bg: '#0e1117',
    up: '#16b979',
    upBorder: '#16b979',
    upWick: '#16b979',
    down: '#ef4f5f',
    downBorder: '#ef4f5f',
    downWick: '#ef4f5f',
    accent: '#f5a524',
    line: '#f5a524',
    areaTop: 'rgba(245, 165, 36, 0.32)',
    areaBottom: 'rgba(245, 165, 36, 0)',
    grid: 'rgba(255, 255, 255, 0.04)',
    border: '#252a36',
    text: '#b6bccb',
    crosshair: '#787b86',
    labelBg: '#2a3140',
    paneSep: '#252a36',
    volUp: 'rgba(22, 185, 121, 0.45)',
    volDown: 'rgba(239, 79, 95, 0.45)',
    sma: '#26c6da',
    ema: '#e040fb',
    bb: '#2196f3',
    bbMid: '#ff9800',
    rsi: '#7e57c2',
    macdLine: '#42a5f5',
    macdSignal: '#ff6d00',
  },
} as const satisfies Record<Theme, Record<string, string>>;

/** Glow beacon, reticles and momentum gauge: everything except the flat look. */
const isHud = (theme: Theme) => theme !== 'clean';

export const chartPalette = (theme: Theme) => PALETTES[theme];

export const COMPARE_COLORS = ['#b388ff', '#4cc9f0', '#ff9e00'];

type ManagedSeries = {
  series: ISeriesApi<SeriesType>;
  compute: (candles: Candle[]) => any[];
  compare?: string;
};

type Beacon = { x: number; y: number; up: boolean };
type Pulse = { id: number; delta: number; up: boolean };
type Replay = { phase: 'pick' } | { phase: 'on'; index: number; playing: boolean; speed: number };
type TextDraft = { point: ChartPoint; x: number; y: number };

export type ChartHandle = {
  undo: () => void;
  redo: () => void;
  clearAll: () => void;
  screenshot: () => Promise<void>;
  toggleReplay: () => void;
  autoScale: () => void;
};

export type ChartStatus = { count: number; canUndo: boolean; canRedo: boolean; replay: boolean };

type Props = {
  ref?: Ref<ChartHandle>;
  cellId: string;
  symbol: string;
  interval: Interval;
  chartType: ChartType;
  scaleMode: ScaleMode;
  compareSymbols: string[];
  indicators: Record<IndicatorKey, boolean>;
  indicatorHidden?: Record<IndicatorKey, boolean>;
  indicatorParams?: IndicatorParams;
  tool: Tool;
  theme: Theme;
  magnet: boolean;
  syncCrosshair: boolean;
  active: boolean;
  objectsOpen: boolean;
  userId: number | null;
  markers: PriceMarker[];
  ticker?: Ticker;
  onActivate?: () => void;
  onToolUsed: () => void;
  onPrice?: (price: number) => void;
  onAlertAt: (price: number) => void;
  onStatus?: (status: ChartStatus) => void;
  onCloseObjects?: () => void;
  onScaleMode: (mode: ScaleMode) => void;
  onAddCompare?: () => void;
  onRemoveCompare?: (symbol: string) => void;
  onToggleIndicator?: (k: IndicatorKey) => void;
  onHideIndicator?: (k: IndicatorKey) => void;
  onEditIndicator?: (k: IndicatorKey) => void;
};

const t = (time: number) => time as UTCTimestamp;

const INTERVAL_SECONDS: Record<Interval, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '4h': 14_400,
  '1d': 86_400,
  '1w': 604_800,
  '1M': 2_592_000,
};
const REPLAY_SPEEDS = [1, 2, 5, 10];

function toLine(candles: Candle[], values: (number | null)[]) {
  const out: { time: UTCTimestamp; value: number }[] = [];
  values.forEach((v, i) => v !== null && out.push({ time: t(candles[i].time), value: v }));
  return out;
}

const closes = (c: Candle[]) => c.map((x) => x.close);

const overlayLine = { lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false } as const;

/** Returns a 0–100 directional pressure meter from the most recent candles. */
function computeMomentum(candles: Candle[]): number {
  const sample = candles.slice(-15);
  if (sample.length < 2) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i < sample.length; i++) {
    const diff = sample[i].close - sample[i - 1].close;
    if (diff > 0) gains += diff;
    else losses -= diff;
  }
  const total = gains + losses;
  if (total === 0) return 50;
  return Math.round((gains / total) * 100);
}

/** Index of the last candle at or before `time`, or -1. */
function barAtOrBefore(candles: Candle[], time: number) {
  let lo = 0;
  let hi = candles.length - 1;
  if (hi < 0 || candles[0].time > time) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (candles[mid].time <= time) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Maps another symbol's closes onto this chart's bar times (last close at or before each bar). */
function alignCompare(main: Candle[], other: Candle[]) {
  const out: { time: UTCTimestamp; value: number }[] = [];
  let j = 0;
  let lastClose: number | null = null;
  for (const bar of main) {
    while (j < other.length && other[j].time <= bar.time) lastClose = other[j++].close;
    if (lastClose !== null) out.push({ time: t(bar.time), value: lastClose });
  }
  return out;
}

const priceOnLine = (a: ChartPoint, b: ChartPoint, time: number) =>
  a.time === b.time ? a.price : a.price + ((b.price - a.price) * (time - a.time)) / (b.time - a.time);

/** Builds a drawing (or a live preview of one) from the points clicked so far. */
function buildDrawing(tool: Tool, pts: ChartPoint[]): Drawing | null {
  const [a, b, c] = pts;
  if (!a) return null;
  switch (tool) {
    case 'hline':
      return { kind: 'hline', price: a.price };
    case 'text':
      return null;
    case 'trend':
    case 'fib':
    case 'rect':
      return b ? { kind: tool, a, b } : null;
    case 'channel':
      return b ? { kind: 'channel', a, b, offset: c ? c.price - priceOnLine(a, b, c.time) : 0 } : null;
    case 'long':
    case 'short': {
      if (!b) return null;
      return { kind: tool, a, b: { time: b.time, price: a.price }, target: b.price, stop: a.price - (b.price - a.price) };
    }
    default:
      return null;
  }
}

export default function Chart(props: Props) {
  const { cellId, symbol, interval, theme, userId, markers, ticker, active } = props;
  const tool: Tool = active ? props.tool : 'cursor';
  const economic = symbol.startsWith('FRED:');
  const unit = ticker?.unit;
  const pal = PALETTES[theme];
  // Economic series are sparse, volume-less observations: always show them as an area chart.
  const chartType: ChartType = economic ? 'area' : props.chartType;
  const indicators = useMemo(() => (economic ? { ...props.indicators, volume: false } : props.indicators), [economic, props.indicators]);
  const compareKey = props.compareSymbols.filter((s) => s !== symbol).join(',');
  const chartKey = `${symbol}:${interval}`;
  const wrapRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const managedRef = useRef<ManagedSeries[]>([]);
  const candlesRef = useRef<Candle[]>([]);
  const viewRef = useRef<Candle[]>([]);
  const displayRef = useRef<Candle[]>([]);
  const byTimeRef = useRef(new Map<number, Candle>());
  const compareDataRef = useRef<Record<string, Candle[]>>({});
  const drawingsRef = useRef<Drawing[]>([]);
  const historyRef = useRef(new DrawingHistory());
  const markerLinesRef = useRef<IPriceLine[]>([]);
  const pendingRef = useRef<ChartPoint[]>([]);
  const replayRef = useRef<Replay | null>(null);
  const toolRef = useRef(tool);
  const themeRef = useRef(theme);
  const chartTypeRef = useRef(chartType);
  const magnetRef = useRef(props.magnet);
  const syncRef = useRef(props.syncCrosshair);
  const callbacksRef = useRef(props);
  const persistRef = useRef({ chartKey, signedIn: userId !== null });
  const rafRef = useRef<number>(0);
  const compareRafRef = useRef<number>(0);
  const pulseIdRef = useRef(0);
  const viewTicker = useMemo(createTicker, []);
  callbacksRef.current = props;
  toolRef.current = tool;
  themeRef.current = theme;
  chartTypeRef.current = chartType;
  magnetRef.current = props.magnet;
  syncRef.current = props.syncCrosshair;
  persistRef.current = { chartKey, signedIn: userId !== null };

  const [last, setLast] = useState<Candle | null>(null);
  const [hover, setHover] = useState<Candle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [hoverPt, setHoverPt] = useState<ChartPoint | null>(null);
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ruler, setRuler] = useState<Ruler | null>(null);
  const [textDraft, setTextDraft] = useState<TextDraft | null>(null);
  const [replay, setReplayState] = useState<Replay | null>(null);
  const [beacon, setBeacon] = useState<Beacon | null>(null);
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const [momentum, setMomentum] = useState<number>(50);
  const [scrolledBack, setScrolledBack] = useState(false);

  const setReplay = (r: Replay | null) => {
    replayRef.current = r;
    setReplayState(r);
  };

  const scheduleBeaconUpdate = useCallback(() => {
    viewTicker.bump();
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      const chart = chartRef.current;
      const main = mainRef.current;
      const el = wrapRef.current;
      const view = viewRef.current;
      const lastCandle = view[view.length - 1];
      if (!chart || !main || !el || !lastCandle || !isHud(themeRef.current)) {
        setBeacon(null);
        return;
      }
      try {
        const x = chart.timeScale().timeToCoordinate(t(lastCandle.time));
        const y = main.priceToCoordinate(lastCandle.close);
        const rect = el.getBoundingClientRect();
        // Keep beacon cleanly inside the plot region (exclude right price scale & bottom time scale).
        if (x === null || y === null || x < 8 || x > rect.width - 54 || y < 8 || y > rect.height - 28) {
          setBeacon(null);
        } else {
          setBeacon({ x, y, up: lastCandle.close >= lastCandle.open });
        }
      } catch {
        setBeacon(null);
      }
    });
  }, [viewTicker]);

  // ---------- time <-> logical mapping (works for points beyond the last bar) ----------
  function barSpacing(view: Candle[]) {
    const n = Math.min(10, view.length - 1);
    if (n < 1) return INTERVAL_SECONDS[interval];
    return (view[view.length - 1].time - view[view.length - 1 - n].time) / n || INTERVAL_SECONDS[interval];
  }

  function logicalOf(chartTime: number): number | null {
    const view = viewRef.current;
    if (!view.length) return null;
    const lastIdx = view.length - 1;
    if (chartTime >= view[lastIdx].time) return lastIdx + (chartTime - view[lastIdx].time) / barSpacing(view);
    if (chartTime <= view[0].time) return (chartTime - view[0].time) / barSpacing(view);
    const i = barAtOrBefore(view, chartTime);
    return i + (chartTime - view[i].time) / (view[i + 1].time - view[i].time);
  }

  function timeOf(logical: number): number {
    const view = viewRef.current;
    const lastIdx = view.length - 1;
    if (logical >= lastIdx) return view[lastIdx].time + (logical - lastIdx) * barSpacing(view);
    if (logical <= 0) return view[0].time + logical * barSpacing(view);
    const i = Math.floor(logical);
    return view[i].time + (logical - i) * (view[i + 1].time - view[i].time);
  }

  /** Converts a pixel inside the plot to a UTC chart point, snapping to OHLC when the magnet is on. */
  function pointAt(x: number, y: number): ChartPoint | null {
    const chart = chartRef.current;
    const main = mainRef.current;
    const view = viewRef.current;
    if (!chart || !main || !view.length) return null;
    const logical = chart.timeScale().coordinateToLogical(x);
    const price = main.coordinateToPrice(y);
    if (logical === null || price === null) return null;
    const idx = Math.round(logical);
    let time = timeOf(idx);
    let snapped: number = price;
    if (magnetRef.current) {
      const bar = displayRef.current[Math.min(Math.max(idx, 0), view.length - 1)];
      if (bar) {
        time = bar.time;
        let best = Infinity;
        for (const v of [bar.open, bar.high, bar.low, bar.close]) {
          const vy = main.priceToCoordinate(v);
          if (vy !== null && Math.abs(vy - y) < best) {
            best = Math.abs(vy - y);
            snapped = v;
          }
        }
      }
    }
    return { time: time + TZ_OFFSET, price: snapped };
  }

  const geo = useMemo<Geometry>(
    () => ({
      x: (utc) => {
        const chart = chartRef.current;
        const l = logicalOf(utc - TZ_OFFSET);
        return chart && l !== null ? chart.timeScale().logicalToCoordinate(l as Logical) : null;
      },
      y: (price) => mainRef.current?.priceToCoordinate(price) ?? null,
      size: () => {
        const chart = chartRef.current;
        if (!chart) return { width: 0, height: 0 };
        try {
          return { width: chart.timeScale().width(), height: chart.paneSize(0).height };
        } catch {
          return { width: 0, height: 0 };
        }
      },
      bars: (a, b) => {
        const la = logicalOf(a - TZ_OFFSET);
        const lb = logicalOf(b - TZ_OFFSET);
        return la === null || lb === null ? 0 : Math.round(lb - la);
      },
      fmt: (price) => {
        const lastClose = viewRef.current[viewRef.current.length - 1]?.close ?? price;
        return formatPrice(price, unitPrecision(callbacksRef.current.ticker?.unit, lastClose));
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [interval],
  );

  // ---------- drawings ----------
  function reportStatus() {
    callbacksRef.current.onStatus?.({
      count: drawingsRef.current.length,
      canUndo: historyRef.current.canUndo,
      canRedo: historyRef.current.canRedo,
      replay: replayRef.current !== null,
    });
  }

  function persistDrawings() {
    const { chartKey: key, signedIn } = persistRef.current;
    saveDrawings(key, drawingsRef.current, signedIn);
  }

  function setAll(next: Drawing[]) {
    drawingsRef.current = next;
    setDrawings(next);
    setHistoryVersion((v) => v + 1);
    persistDrawings();
  }

  function commit(next: Drawing[]) {
    historyRef.current.push(drawingsRef.current);
    setAll(next);
  }

  function undo() {
    const prev = historyRef.current.undo(drawingsRef.current);
    if (prev) setAll(prev);
  }

  function redo() {
    const next = historyRef.current.redo(drawingsRef.current);
    if (next) setAll(next);
  }

  function patchDrawing(id: string, patch: Partial<Drawing>) {
    commit(drawingsRef.current.map((d) => (d.id === id ? ({ ...d, ...patch } as Drawing) : d)));
    if (patch.hidden) setSelectedId(null);
  }

  function removeDrawing(id: string) {
    commit(drawingsRef.current.filter((d) => d.id !== id));
    setSelectedId((s) => (s === id ? null : s));
  }

  function clearAll() {
    if (!drawingsRef.current.length) return;
    commit([]);
    setSelectedId(null);
  }

  function resetPending() {
    pendingRef.current = [];
    setPendingCount(0);
    setHoverPt(null);
  }

  function place(pt: ChartPoint) {
    const current = toolRef.current;
    if (current === 'alert') {
      callbacksRef.current.onAlertAt(pt.price);
      callbacksRef.current.onToolUsed();
      return;
    }
    if (current === 'text') {
      const x = geo.x(pt.time);
      const y = geo.y(pt.price);
      if (x !== null && y !== null) setTextDraft({ point: pt, x, y });
      return;
    }
    const need = TOOL_POINTS[current] ?? 0;
    if (!need) return;
    pendingRef.current = [...pendingRef.current, pt];
    if (pendingRef.current.length < need) {
      setPendingCount(pendingRef.current.length);
      return;
    }
    const pts = pendingRef.current;
    resetPending();
    if (current === 'ruler') {
      setRuler({ a: pts[0], b: pts[1] });
    } else {
      const d = buildDrawing(current, pts);
      if (d) {
        const id = newId();
        commit([...drawingsRef.current, { ...d, id }]);
        setSelectedId(id);
      }
    }
    callbacksRef.current.onToolUsed();
  }

  function submitText(text: string) {
    const draft = textDraft;
    setTextDraft(null);
    const clean = text.trim().slice(0, 80);
    if (draft && clean) {
      const id = newId();
      commit([...drawingsRef.current, { kind: 'text', a: draft.point, text: clean, id }]);
      setSelectedId(id);
    }
    callbacksRef.current.onToolUsed();
  }

  function onHandleDown(id: string, key: HandleKey, e: ReactPointerEvent) {
    e.stopPropagation();
    e.preventDefault();
    const chart = chartRef.current;
    const box = containerRef.current?.getBoundingClientRect();
    const d = drawingsRef.current.find((x) => x.id === id);
    if (!chart || !box || !d || d.locked) return;
    const before = cloneDrawings(drawingsRef.current);
    chart.applyOptions({ handleScroll: false, handleScale: false });
    const move = (ev: PointerEvent) => {
      const pt = pointAt(ev.clientX - box.left, ev.clientY - box.top);
      if (!pt) return;
      if (d.kind === 'hline') d.price = pt.price;
      else if (d.kind === 'vline') d.time = pt.time;
      else if (key === 'a' && 'a' in d) {
        if (d.kind === 'long' || d.kind === 'short') {
          const delta = pt.price - d.a.price;
          d.target += delta;
          d.stop += delta;
          d.b = { time: d.b.time, price: pt.price };
        }
        d.a = pt;
      } else if (key === 'b' && 'b' in d) {
        d.b = d.kind === 'long' || d.kind === 'short' ? { time: pt.time, price: d.a.price } : pt;
      } else if (key === 'offset' && d.kind === 'channel') d.offset = pt.price - priceOnLine(d.a, d.b, pt.time);
      else if (key === 'target' && (d.kind === 'long' || d.kind === 'short')) d.target = pt.price;
      else if (key === 'stop' && (d.kind === 'long' || d.kind === 'short')) d.stop = pt.price;
      viewTicker.bump();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      chart.applyOptions({ handleScroll: true, handleScale: true });
      historyRef.current.push(before);
      setAll([...drawingsRef.current]);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  // ---------- series ----------
  function renderMarkers() {
    const main = mainRef.current;
    for (const line of markerLinesRef.current) {
      try {
        main?.removePriceLine(line);
      } catch {
        /* series already removed */
      }
    }
    markerLinesRef.current = [];
    if (!main) return;
    for (const m of callbacksRef.current.markers) {
      markerLinesRef.current.push(
        main.createPriceLine({
          price: m.price,
          color: m.color,
          lineWidth: 1,
          lineStyle: m.dashed ? LineStyle.Dashed : LineStyle.Solid,
          axisLabelVisible: true,
          title: m.title,
        }),
      );
    }
  }

  function applyFormat() {
    const lastCandle = candlesRef.current[candlesRef.current.length - 1];
    if (!lastCandle || !mainRef.current) return;
    const u = callbacksRef.current.ticker?.unit;
    const precision = unitPrecision(u, lastCandle.close);
    mainRef.current.applyOptions({
      priceFormat:
        u === '%'
          ? { type: 'custom', minMove: 0.01, formatter: (v: number) => `${v.toFixed(2)}%` }
          : { type: 'price', precision, minMove: 10 ** -precision },
    });
  }

  function computeView() {
    const all = candlesRef.current;
    const r = replayRef.current;
    const view = r?.phase === 'on' ? all.slice(0, r.index + 1) : all;
    viewRef.current = view;
    displayRef.current = chartTypeRef.current === 'heikin' ? heikinAshi(view) : view;
    return view;
  }

  function applyAll() {
    const view = computeView();
    for (const m of managedRef.current) m.series.setData(m.compute(view));
    const lastCandle = view[view.length - 1] ?? null;
    if (chartTypeRef.current === 'baseline' && mainRef.current && view.length) {
      const sample = view.slice(-150);
      const base = sample.reduce((s, c) => s + c.close, 0) / sample.length;
      mainRef.current.applyOptions({ baseValue: { type: 'price', price: base } });
    }
    applyFormat();
    if (lastCandle && !replayRef.current) callbacksRef.current.onPrice?.(lastCandle.close);
    setLast(lastCandle);
    setMomentum(computeMomentum(view));
    scheduleBeaconUpdate();
  }

  function onLive(c: Candle) {
    const candles = candlesRef.current;
    const prev = candles[candles.length - 1];
    if (!prev) return;
    const replaying = replayRef.current?.phase === 'on';
    if (c.time < prev.time) {
      // Polled sources resend the previous bar once it closes; apply its final values.
      const i = candles.length - 2;
      if (i < 0 || candles[i].time !== c.time) return;
      candles[i] = c;
      byTimeRef.current.set(c.time, c);
      if (!replaying) applyAll();
      return;
    }
    const delta = c.close - prev.close;
    if (c.time === prev.time) {
      // Polled snapshots only see the latest price, so keep extremes already seen in this bar.
      c = { ...c, high: Math.max(c.high, prev.high), low: Math.min(c.low, prev.low) };
      candles[candles.length - 1] = c;
    } else candles.push(c);
    byTimeRef.current.set(c.time, c);
    if (replaying) return;
    const view = computeView();
    for (const m of managedRef.current) {
      const data = m.compute(view);
      if (data.length) m.series.update(data[data.length - 1]);
    }
    setLast(c);
    setMomentum(computeMomentum(candles));
    callbacksRef.current.onPrice?.(c.close);
    if (delta !== 0 && isHud(themeRef.current)) {
      pulseIdRef.current += 1;
      setPulse({ id: pulseIdRef.current, delta, up: delta > 0 });
    }
    scheduleBeaconUpdate();
  }

  // Create the chart once.
  useEffect(() => {
    const p = PALETTES[themeRef.current];
    const chart = createChart(containerRef.current!, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: p.text,
        fontFamily: "'Inter Variable', Inter, 'Segoe UI', system-ui, sans-serif",
        panes: { separatorColor: p.paneSep, separatorHoverColor: `${p.accent}66` },
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: p.grid, style: LineStyle.Dotted },
        horzLines: { color: p.grid, style: LineStyle.Dotted },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: p.crosshair, width: 1, style: LineStyle.Dashed, labelBackgroundColor: p.labelBg },
        horzLine: { color: p.crosshair, width: 1, style: LineStyle.Dashed, labelBackgroundColor: p.labelBg },
      },
      rightPriceScale: { borderColor: p.border, minimumWidth: 64, scaleMargins: { top: 0.14, bottom: 0.2 } },
      timeScale: { borderColor: p.border, timeVisible: true, secondsVisible: false, rightOffset: 10 },
    });
    chartRef.current = chart;

    chart.subscribeCrosshairMove((param) => {
      const time = param.time as number | undefined;
      setHover(time !== undefined ? byTimeRef.current.get(time) ?? null : null);
      if (pendingRef.current.length && param.point) setHoverPt(pointAt(param.point.x, param.point.y));
      viewTicker.bump();
      if (param.sourceEvent && syncRef.current) crosshairSync.publish(cellId, time !== undefined ? time + TZ_OFFSET : null);
    });

    const offSync = crosshairSync.subscribe((source, utc) => {
      const main = mainRef.current;
      if (source === cellId || !main) return;
      if (utc === null || !syncRef.current) {
        chart.clearCrosshairPosition();
        return;
      }
      const view = viewRef.current;
      const i = barAtOrBefore(view, utc - TZ_OFFSET);
      if (i < 0) chart.clearCrosshairPosition();
      else chart.setCrosshairPosition(view[i].close, t(view[i].time), main);
    });

    const onRange = () => {
      scheduleBeaconUpdate();
      const range = chart.timeScale().getVisibleLogicalRange();
      const count = viewRef.current.length;
      if (range && count > 0) setScrolledBack(range.to < count - 6);
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange);
    const onSize = () => scheduleBeaconUpdate();
    chart.timeScale().subscribeSizeChange(onSize);

    const ro = new ResizeObserver(scheduleBeaconUpdate);
    if (wrapRef.current) ro.observe(wrapRef.current);

    chart.subscribeClick((param) => {
      const r = replayRef.current;
      if (r?.phase === 'pick') {
        if (param.logical === undefined) return;
        const lastIdx = candlesRef.current.length - 1;
        const index = Math.min(Math.max(Math.round(param.logical), 20), lastIdx);
        setReplay({ phase: 'on', index, playing: false, speed: 1 });
        applyAll();
        reportStatus();
        return;
      }
      const current = toolRef.current;
      if (current === 'cursor') {
        setSelectedId(null);
        setRuler(null);
        return;
      }
      if (!param.point) return;
      const pt = pointAt(param.point.x, param.point.y);
      if (pt) place(pt);
    });

    return () => {
      ro.disconnect();
      offSync();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (compareRafRef.current) cancelAnimationFrame(compareRafRef.current);
      rafRef.current = 0;
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange);
      chart.timeScale().unsubscribeSizeChange(onSize);
      chart.remove();
      chartRef.current = null;
      mainRef.current = null;
      managedRef.current = [];
      markerLinesRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleBeaconUpdate, cellId]);

  // Apply chart chrome colors when FX mode changes.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const p = PALETTES[theme];
    chart.applyOptions({
      layout: {
        textColor: p.text,
        panes: { separatorColor: p.paneSep, separatorHoverColor: `${p.accent}66` },
      },
      grid: {
        vertLines: { color: p.grid, style: isHud(theme) ? LineStyle.Dotted : LineStyle.Solid },
        horzLines: { color: p.grid, style: isHud(theme) ? LineStyle.Dotted : LineStyle.Solid },
      },
      crosshair: {
        vertLine: { color: p.crosshair, labelBackgroundColor: p.labelBg },
        horzLine: { color: p.crosshair, labelBackgroundColor: p.labelBg },
      },
      rightPriceScale: { borderColor: p.border },
      timeScale: { borderColor: p.border },
    });
    if (!isHud(theme)) {
      setBeacon(null);
      setPulse(null);
    } else {
      scheduleBeaconUpdate();
    }
  }, [theme, scheduleBeaconUpdate]);

  // Rebuild series whenever the chart type, indicator set, comparisons or FX palette change.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const p = PALETTES[theme];
    for (const m of managedRef.current) chart.removeSeries(m.series);
    managedRef.current = [];
    markerLinesRef.current = [];
    while (chart.panes().length > 1) chart.removePane(chart.panes().length - 1);

    const add = (series: ISeriesApi<SeriesType>, compute: ManagedSeries['compute'], compare?: string) => {
      managedRef.current.push({ series, compute, compare });
      return series;
    };

    const ohlc = (c: Candle) => ({ time: t(c.time), open: c.open, high: c.high, low: c.low, close: c.close });
    const closeLine = (c: Candle[]) => c.map((x) => ({ time: t(x.time), value: x.close }));
    const lineWidth = isHud(theme) ? 3 : 2;
    let main: ISeriesApi<SeriesType>;
    switch (chartType) {
      case 'bars':
        main = add(chart.addSeries(BarSeries, { upColor: p.up, downColor: p.down }), (c) => c.map(ohlc));
        break;
      case 'line':
        main = add(chart.addSeries(LineSeries, { color: p.line, lineWidth }), closeLine);
        break;
      case 'area':
        main = add(chart.addSeries(AreaSeries, { lineColor: p.line, topColor: p.areaTop, bottomColor: p.areaBottom, lineWidth }), closeLine);
        break;
      case 'baseline':
        main = add(
          chart.addSeries(BaselineSeries, {
            lineWidth: 2,
            topLineColor: p.up,
            topFillColor1: p.volUp,
            topFillColor2: 'rgba(0,0,0,0)',
            bottomLineColor: p.down,
            bottomFillColor1: 'rgba(0,0,0,0)',
            bottomFillColor2: p.volDown,
          }),
          closeLine,
        );
        break;
      case 'hollow':
        main = add(
          chart.addSeries(CandlestickSeries, {
            upColor: 'rgba(0,0,0,0)',
            downColor: p.down,
            borderVisible: true,
            borderUpColor: p.up,
            borderDownColor: p.down,
            wickUpColor: p.up,
            wickDownColor: p.down,
          }),
          (c) => c.map(ohlc),
        );
        break;
      default: {
        const candleOpts = {
          upColor: p.up,
          downColor: p.down,
          borderVisible: isHud(theme),
          borderUpColor: p.upBorder,
          borderDownColor: p.downBorder,
          wickUpColor: p.upWick,
          wickDownColor: p.downWick,
        };
        main = add(
          chart.addSeries(CandlestickSeries, candleOpts),
          chartType === 'heikin' ? (c) => heikinAshi(c).map(ohlc) : (c) => c.map(ohlc),
        );
      }
    }
    mainRef.current = main;
    main.priceScale().applyOptions({ scaleMargins: indicators.volume ? { top: 0.18, bottom: 0.26 } : { top: 0.18, bottom: 0.14 } });

    compareKey
      .split(',')
      .filter(Boolean)
      .forEach((sym, i) => {
        add(
          chart.addSeries(LineSeries, { color: COMPARE_COLORS[i % COMPARE_COLORS.length], lineWidth: 2, priceLineVisible: false, lastValueVisible: true, title: displaySymbol(sym) }),
          (c) => alignCompare(c, compareDataRef.current[sym] ?? []),
          sym,
        );
      });

    if (indicators.volume) {
      const vol = add(
        chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'volume', lastValueVisible: false, priceLineVisible: false }),
        (c) => c.map((x) => ({ time: t(x.time), value: x.volume, color: x.close >= x.open ? p.volUp : p.volDown })),
      );
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    }
    if (indicators.sma) {
      add(chart.addSeries(LineSeries, { ...overlayLine, color: p.sma, lineWidth: isHud(theme) ? 2 : 1 }), (c) => toLine(c, sma(closes(c), 20)));
    }
    if (indicators.ema) {
      add(chart.addSeries(LineSeries, { ...overlayLine, color: p.ema, lineWidth: isHud(theme) ? 2 : 1 }), (c) => toLine(c, ema(closes(c), 50)));
    }
    if (indicators.bb) {
      const band = { ...overlayLine, color: p.bb };
      add(chart.addSeries(LineSeries, band), (c) => toLine(c, bollinger(closes(c)).upper));
      add(chart.addSeries(LineSeries, { ...overlayLine, color: p.bbMid }), (c) => toLine(c, bollinger(closes(c)).mid));
      add(chart.addSeries(LineSeries, band), (c) => toLine(c, bollinger(closes(c)).lower));
    }

    let pane = 1;
    if (indicators.rsi) {
      const s = add(
        chart.addSeries(
          LineSeries,
          { color: p.rsi, lineWidth: isHud(theme) ? 2 : 1, priceLineVisible: false, priceFormat: { type: 'price', precision: 2, minMove: 0.01 } },
          pane,
        ),
        (c) => toLine(c, rsi(closes(c))),
      );
      for (const level of [70, 30]) {
        s.createPriceLine({ price: level, color: '#787b86', lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: '' });
      }
      pane++;
    }
    if (indicators.macd) {
      const fmt = { type: 'price', precision: 4, minMove: 0.0001 } as const;
      add(
        chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false, priceFormat: fmt }, pane),
        (c) => {
          const { hist } = macd(closes(c));
          return toLine(c, hist).map((pt) => ({ ...pt, color: pt.value >= 0 ? p.volUp : p.volDown }));
        },
      );
      add(chart.addSeries(LineSeries, { ...overlayLine, color: p.macdLine, priceFormat: fmt }, pane), (c) => toLine(c, macd(closes(c)).line));
      add(chart.addSeries(LineSeries, { ...overlayLine, color: p.macdSignal, priceFormat: fmt }, pane), (c) => toLine(c, macd(closes(c)).signal));
      pane++;
    }
    chart.panes().forEach((pn, i) => pn.setStretchFactor(i === 0 ? 4 : 1));

    applyAll();
    renderMarkers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartType, indicators, theme, compareKey]);

  // Price scale: comparisons always read in percent so different prices line up.
  const effectiveScale: ScaleMode = compareKey ? 'percent' : props.scaleMode;
  useEffect(() => {
    const mode = effectiveScale === 'log' ? PriceScaleMode.Logarithmic : effectiveScale === 'percent' ? PriceScaleMode.Percentage : PriceScaleMode.Normal;
    chartRef.current?.priceScale('right').applyOptions({ mode });
    viewTicker.bump();
  }, [effectiveScale, viewTicker]);

  // Load comparison symbols and keep them live.
  useEffect(() => {
    const syms = compareKey.split(',').filter(Boolean);
    if (!syms.length) return;
    let cancelled = false;
    const offs: (() => void)[] = [];
    const refreshCompare = () => {
      if (compareRafRef.current) return;
      compareRafRef.current = requestAnimationFrame(() => {
        compareRafRef.current = 0;
        for (const m of managedRef.current) if (m.compare) m.series.setData(m.compute(viewRef.current));
      });
    };
    for (const sym of syms) {
      fetchCandles(sym, interval)
        .then((candles) => {
          if (cancelled) return;
          compareDataRef.current[sym] = candles;
          refreshCompare();
          offs.push(
            subscribeCandles(sym, interval, (c) => {
              const list = compareDataRef.current[sym];
              if (!list?.length) return;
              const lastBar = list[list.length - 1];
              if (c.time === lastBar.time) list[list.length - 1] = c;
              else if (c.time > lastBar.time) list.push(c);
              refreshCompare();
            }),
          );
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      offs.forEach((off) => off());
    };
  }, [compareKey, interval]);

  useEffect(renderMarkers, [markers]);
  useEffect(applyFormat, [unit]);

  useEffect(() => {
    let cancelled = false;
    drawingsRef.current = [];
    historyRef.current.reset();
    setDrawings([]);
    setSelectedId(null);
    setRuler(null);
    setTextDraft(null);
    resetPending();
    loadDrawings(chartKey, userId !== null).then((list) => {
      if (cancelled) return;
      const next = withIds(Array.isArray(list) ? list : []);
      drawingsRef.current = next;
      setDrawings(next);
      setHistoryVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [chartKey, userId]);

  // Load history and stream live updates for the selected market.
  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};
    setLoading(true);
    setError(null);
    setBeacon(null);
    setScrolledBack(false);
    setReplay(null);
    candlesRef.current = [];
    byTimeRef.current = new Map();
    applyAll();

    fetchCandles(symbol, interval)
      .then((candles) => {
        if (cancelled) return;
        candlesRef.current = candles;
        byTimeRef.current = new Map(candles.map((c) => [c.time, c]));
        applyAll();
        const width = wrapRef.current?.clientWidth ?? window.innerWidth;
        const visible = width < 640 ? 64 : width < 1024 ? 105 : 150;
        chartRef.current?.timeScale().setVisibleLogicalRange({ from: candles.length - visible, to: candles.length + 8 });
        scheduleBeaconUpdate();
        unsubscribe = subscribeCandles(symbol, interval, onLive);
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, interval, scheduleBeaconUpdate]);

  // Between candle polls, move the forming bar with the latest quote (polled markets only;
  // crypto already streams every trade).
  const quote = ticker?.symbol === symbol ? ticker : undefined;
  useEffect(() => {
    if (!quote || economic || isCryptoSymbol(symbol) || quote.marketState === 'closed') return;
    const candles = candlesRef.current;
    const bar = candles[candles.length - 1];
    if (!bar || bar.close === quote.last) return;
    const barStart = bar.time + TZ_OFFSET;
    if (quote.marketTime && (quote.marketTime < barStart || quote.marketTime >= barStart + INTERVAL_SECONDS[interval])) return;
    onLive({ ...bar, close: quote.last, high: Math.max(bar.high, quote.last), low: Math.min(bar.low, quote.last) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote?.last, quote?.marketTime]);

  useEffect(() => {
    resetPending();
    setTextDraft(null);
    if (tool !== 'cursor') setSelectedId(null);
  }, [tool]);

  useEffect(reportStatus, [drawings, historyVersion, replay !== null]);

  // Replay playback clock.
  const replayPlaying = replay?.phase === 'on' && replay.playing;
  const replaySpeed = replay?.phase === 'on' ? replay.speed : 1;
  useEffect(() => {
    if (!replayPlaying) return;
    const timer = window.setInterval(() => stepReplay(1), 1000 / replaySpeed);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayPlaying, replaySpeed]);

  function stepReplay(dir: 1 | -1) {
    const r = replayRef.current;
    if (r?.phase !== 'on') return;
    const lastIdx = candlesRef.current.length - 1;
    const index = Math.min(Math.max(r.index + dir, 1), lastIdx);
    setReplay({ ...r, index, playing: r.playing && index < lastIdx });
    applyAll();
    if (dir > 0) chartRef.current?.timeScale().scrollToRealTime();
  }

  function exitReplay() {
    setReplay(null);
    applyAll();
    chartRef.current?.timeScale().scrollToRealTime();
    reportStatus();
  }

  function toggleReplay() {
    if (replayRef.current) exitReplay();
    else {
      setReplay({ phase: 'pick' });
      reportStatus();
    }
  }

  async function screenshot() {
    const chart = chartRef.current;
    const wrap = containerRef.current;
    if (!chart || !wrap) return;
    const shot = chart.takeScreenshot();
    const ratio = shot.width / Math.max(1, wrap.clientWidth);
    const header = Math.round(34 * ratio);
    const out = document.createElement('canvas');
    out.width = shot.width;
    out.height = shot.height + header;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = PALETTES[themeRef.current].bg;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(shot, 0, header);
    const svg = svgRef.current;
    if (svg && svg.width.baseVal.value > 0) {
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.querySelectorAll('.dw-handle, .dw-hit').forEach((n) => n.remove());
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
      try {
        await img.decode();
        ctx.drawImage(img, 0, header, svg.width.baseVal.value * ratio, svg.height.baseVal.value * ratio);
      } catch {
        /* overlay skipped */
      }
    }
    const name = callbacksRef.current.ticker?.name ?? displaySymbol(symbol);
    const lastBar = viewRef.current[viewRef.current.length - 1];
    ctx.font = `600 ${Math.round(13 * ratio)}px Inter, 'Segoe UI', sans-serif`;
    ctx.fillStyle = themeRef.current === 'pearl' ? '#15122b' : '#f4f6fa';
    ctx.textBaseline = 'middle';
    const info = `${name} · ${economic ? 'Macro' : interval.toUpperCase()}${lastBar ? ` · ${formatValue(lastBar.close, unit)}` : ''}`;
    ctx.fillText(info, 12 * ratio, header / 2);
    ctx.font = `700 ${Math.round(12 * ratio)}px Cinzel, Georgia, serif`;
    ctx.fillStyle = PALETTES[themeRef.current].accent;
    ctx.textAlign = 'right';
    ctx.fillText(`BAAHZAAR · ${new Date().toLocaleString()}`, out.width - 12 * ratio, header / 2);
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `baahzaar-${displaySymbol(symbol).replace(/[^A-Za-z0-9]+/g, '-')}-${interval}-${new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  useImperativeHandle(props.ref, () => ({
    undo,
    redo,
    clearAll,
    screenshot,
    toggleReplay,
    autoScale: () => {
      chartRef.current?.priceScale('right').applyOptions({ autoScale: true });
      viewTicker.bump();
    },
  }));

  // Keyboard: delete selection, cancel in-progress tools.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [role="dialog"]:not(.object-tree)')) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        const d = drawingsRef.current.find((x) => x.id === selectedId);
        if (d && !d.locked) {
          e.preventDefault();
          removeDrawing(selectedId);
        }
      } else if (e.key === 'Escape') {
        resetPending();
        setRuler(null);
        setTextDraft(null);
        setSelectedId(null);
        if (replayRef.current?.phase === 'pick') setReplay(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, selectedId]);

  const preview = useMemo(() => {
    if (!pendingCount || !hoverPt) return null;
    const d = buildDrawing(tool, [...pendingRef.current, hoverPt]);
    return d ? { ...d, id: 'preview' } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingCount, hoverPt, tool]);
  const previewRuler = tool === 'ruler' && pendingCount === 1 && hoverPt ? { a: pendingRef.current[0], b: hoverPt } : null;

  const shown = hover ?? last;
  const view = viewRef.current;
  const prevIdx = shown ? view.findIndex((c) => c.time === shown.time) - 1 : -1;
  const prev = prevIdx >= 0 ? view[prevIdx] : undefined;
  const change = shown && prev ? shown.close - prev.close : 0;
  const changePct = shown && prev ? (change / prev.close) * 100 : 0;
  const isUp = shown ? shown.close >= shown.open : true;
  const color = isUp ? pal.up : pal.down;
  const precision = last ? unitPrecision(unit, last.close) : 2;
  const activeIndicators = INDICATORS.filter((i) => indicators[i.key] && i.key !== 'volume');
  const momLabel = momentum >= 62 ? 'BULL' : momentum <= 38 ? 'BEAR' : 'EVEN';
  const momClass = momentum >= 62 ? 'up' : momentum <= 38 ? 'down' : 'neutral';
  const compares = compareKey.split(',').filter(Boolean);
  const selected = drawings.find((d) => d.id === selectedId && !d.hidden) ?? null;
  const replayOn = replay?.phase === 'on' ? replay : null;
  const hint =
    replay?.phase === 'pick'
      ? 'Tap a bar to start the replay from there'
      : tool !== 'cursor' && !textDraft
        ? TOOL_HINT[tool]?.[Math.min(pendingCount, (TOOL_HINT[tool]?.length ?? 1) - 1)]
        : null;

  const jumpToLive = () => {
    chartRef.current?.timeScale().scrollToRealTime();
    setScrolledBack(false);
  };

  return (
    <div
      ref={wrapRef}
      className={`chart-wrap ${isHud(theme) ? 'chart-arcade' : 'chart-clean'} chart-theme-${theme} ${replay ? 'is-replay' : ''}`}
      style={{ cursor: tool === 'cursor' && replay?.phase !== 'pick' ? 'default' : 'crosshair' }}
      onPointerDownCapture={props.onActivate}
      onMouseLeave={() => syncRef.current && crosshairSync.publish(cellId, null)}
    >
      <div className="chart-backdrop" aria-hidden="true" />
      <div ref={containerRef} className="chart" />

      <DrawingLayer
        ticker={viewTicker}
        geo={geo}
        svgRef={svgRef}
        drawings={drawings}
        preview={preview}
        ruler={ruler ?? previewRuler}
        selectedId={selectedId}
        defaultColor={pal.accent}
        interactive={tool === 'cursor' && !replay}
        onSelect={setSelectedId}
        onHandleDown={onHandleDown}
      />

      {isHud(theme) && (
        <div className="chart-reticles" aria-hidden="true">
          <span className="reticle tl" />
          <span className="reticle tr" />
          <span className="reticle bl" />
          <span className="reticle br" />
        </div>
      )}

      {isHud(theme) && beacon && !loading && !error && !replay && (
        <div
          className={`chart-beacon ${beacon.up ? 'up' : 'down'}`}
          style={{ transform: `translate(${beacon.x}px, ${beacon.y}px)` }}
          aria-hidden="true"
        >
          <span className="beacon-ring" />
          <span className="beacon-core" />
          {pulse && <span key={pulse.id} className={`beacon-shock ${pulse.up ? 'up' : 'down'}`} />}
          {pulse && (
            <span key={`d${pulse.id}`} className={`beacon-pop ${pulse.up ? 'up' : 'down'}`}>
              {pulse.delta > 0 ? '+' : ''}
              {formatPrice(pulse.delta, precision)}
            </span>
          )}
        </div>
      )}

      <div className="legend">
        <div className="legend-card">
          <div className="legend-row">
            <span className="legend-symbol">{ticker?.name ?? displaySymbol(symbol)}</span>
            <span className="legend-tag">
              {economic ? 'MACRO' : interval.toUpperCase()}
              {ticker?.exchange ? ` · ${ticker.exchange}` : ''}
            </span>
            <MarketStatus ticker={ticker} className="legend-status" />
            {shown && (
              <span className="legend-live-price" style={{ color }}>
                {hover ? formatValue(shown.close, unit) : <FlipNumber value={formatValue(shown.close, unit)} />}
                <span className={`legend-delta ${change >= 0 ? 'up' : 'down'}`}>{formatPercent(changePct)}</span>
              </span>
            )}
          </div>

          {shown && (
            <div className="legend-row legend-ohlc">
              <span>O<b style={{ color }}>{formatPrice(shown.open, precision)}</b></span>
              <span>H<b style={{ color }}>{formatPrice(shown.high, precision)}</b></span>
              <span>L<b style={{ color }}>{formatPrice(shown.low, precision)}</b></span>
              <span>C<b style={{ color }}>{formatPrice(shown.close, precision)}</b></span>
              {indicators.volume && (
                <span>V<b style={{ color }}>{formatVolume(shown.volume)}</b></span>
              )}
            </div>
          )}

          {(activeIndicators.length > 0 || compares.length > 0) && (
            <div className="legend-chips">
              {compares.map((s, i) => (
                <span key={s} className="legend-chip compare-chip">
                  <span className="legend-dot" style={{ background: COMPARE_COLORS[i % COMPARE_COLORS.length] }} />
                  {displaySymbol(s)}
                  {props.onRemoveCompare && (
                    <button className="chip-x" aria-label={`Remove ${displaySymbol(s)} comparison`} onClick={() => props.onRemoveCompare?.(s)}>
                      ×
                    </button>
                  )}
                </span>
              ))}
              {activeIndicators.map((i) => {
                const dotColor =
                  i.key === 'sma'
                    ? pal.sma
                    : i.key === 'ema'
                      ? pal.ema
                      : i.key === 'bb'
                        ? pal.bb
                        : i.key === 'rsi'
                          ? pal.rsi
                          : i.key === 'macd'
                            ? pal.macdLine
                            : i.color;
                return (
                  <span key={i.key} className="legend-chip">
                    <span className="legend-dot" style={{ background: dotColor }} />
                    {i.label.split(' ')[0]}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {isHud(theme) && last && !loading && !economic && !replay && (
          <div className="momentum-hud" title="Directional pressure over the last 14 candles">
            <span className="mom-title">MOMENTUM</span>
            <div className="mom-track">
              <div className="mom-fill" style={{ width: `${momentum}%` }} />
              <span className="mom-needle" style={{ left: `${momentum}%` }} />
            </div>
            <span className={`mom-score ${momClass}`}>
              {momLabel} {momentum}
            </span>
          </div>
        )}
      </div>

      {selected && tool === 'cursor' && (
        <DrawingEditBar
          drawing={selected}
          defaultColor={pal.accent}
          onPatch={(patch) => patchDrawing(selected.id!, patch)}
          onRemove={() => removeDrawing(selected.id!)}
          onClose={() => setSelectedId(null)}
        />
      )}

      {props.objectsOpen && active && (
        <ObjectTree
          drawings={drawings}
          selectedId={selectedId}
          defaultColor={pal.accent}
          onSelect={(id) => setSelectedId(id)}
          onPatch={patchDrawing}
          onRemove={removeDrawing}
          onClearAll={clearAll}
          onClose={() => props.onCloseObjects?.()}
        />
      )}

      {textDraft && (
        <form
          className="text-draft"
          style={{ left: Math.max(4, textDraft.x), top: Math.max(4, textDraft.y - 34) }}
          onSubmit={(e) => {
            e.preventDefault();
            submitText(new FormData(e.currentTarget).get('note') as string);
          }}
        >
          <input
            name="note"
            autoFocus
            maxLength={80}
            placeholder="Note text, then Enter"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setTextDraft(null);
                props.onToolUsed();
              }
            }}
          />
        </form>
      )}

      <div className="scale-btns" role="group" aria-label="Price scale">
        <button className="scale-btn" data-tip="Auto-fit prices" aria-label="Auto scale" onClick={() => {
          chartRef.current?.priceScale('right').applyOptions({ autoScale: true });
          viewTicker.bump();
        }}>
          A
        </button>
        <button
          className={`scale-btn ${effectiveScale === 'percent' ? 'on' : ''}`}
          data-tip={compares.length ? 'Percent scale (locked while comparing)' : 'Percent scale'}
          aria-pressed={effectiveScale === 'percent'}
          disabled={compares.length > 0}
          onClick={() => props.onScaleMode(props.scaleMode === 'percent' ? 'normal' : 'percent')}
        >
          %
        </button>
        <button
          className={`scale-btn ${effectiveScale === 'log' ? 'on' : ''}`}
          data-tip={compares.length ? 'Log scale (off while comparing)' : 'Logarithmic scale'}
          aria-pressed={effectiveScale === 'log'}
          disabled={compares.length > 0}
          onClick={() => props.onScaleMode(props.scaleMode === 'log' ? 'normal' : 'log')}
        >
          log
        </button>
      </div>

      {scrolledBack && !loading && !replay && (
        <button className="jump-live" onClick={jumpToLive} title="Jump back to latest candle">
          <span className="jump-dot" aria-hidden="true" />
          Live
        </button>
      )}

      {replayOn && (
        <div className="replay-bar" role="toolbar" aria-label="Bar replay">
          <span className="replay-tag">Replay</span>
          <button className="replay-btn" aria-label="Step back" data-tip="Step back" onClick={() => stepReplay(-1)}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M3 3h2v10H3zM13 3v10L6 8z" />
            </svg>
          </button>
          <button
            className="replay-btn primary"
            aria-label={replayOn.playing ? 'Pause' : 'Play'}
            onClick={() => setReplay({ ...replayOn, playing: !replayOn.playing && replayOn.index < candlesRef.current.length - 1 })}
          >
            {replayOn.playing ? (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M4 3h3v10H4zM9 3h3v10H9z" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M4 3v10l9-5z" />
              </svg>
            )}
          </button>
          <button className="replay-btn" aria-label="Step forward" data-tip="Step forward" onClick={() => stepReplay(1)}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M11 3h2v10h-2zM3 3v10l7-5z" />
            </svg>
          </button>
          <select
            className="replay-speed"
            aria-label="Replay speed"
            value={replayOn.speed}
            onChange={(e) => setReplay({ ...replayOn, speed: Number(e.target.value) })}
          >
            {REPLAY_SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
          <span className="replay-pos">
            {replayOn.index + 1}/{candlesRef.current.length}
          </span>
          <button className="replay-btn" onClick={exitReplay}>
            Exit
          </button>
        </div>
      )}

      {hint && (
        <div className="chart-hint">
          <span>{hint}</span>
          <button
            className="hint-cancel"
            onClick={() => {
              resetPending();
              if (replay?.phase === 'pick') {
                setReplay(null);
                reportStatus();
              } else props.onToolUsed();
            }}
          >
            {replay?.phase === 'pick' ? 'Cancel' : 'Done'}
          </button>
        </div>
      )}

      {loading && (
        <div className="chart-overlay">
          <span className="spinner" />
          <span>Loading {ticker?.name ?? displaySymbol(symbol)}…</span>
        </div>
      )}
      {error && <div className="chart-overlay error">{error}</div>}
    </div>
  );
}
