import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type SeriesType,
  type UTCTimestamp,
} from 'lightweight-charts';
import { loadDrawings, saveDrawings } from '../api/drawings';
import { TZ_OFFSET, fetchCandles, subscribeCandles } from '../api/market';
import { bollinger, ema, heikinAshi, macd, rsi, sma } from '../indicators';
import { displaySymbol, formatPercent, formatPrice, formatValue, formatVolume, isCryptoSymbol, unitPrecision } from '../format';
import MarketStatus from './MarketStatus';
import {
  INDICATORS,
  type Candle,
  type ChartType,
  type Drawing,
  type IndicatorKey,
  type Interval,
  type PriceMarker,
  type Ticker,
  type Tool,
} from '../types';

type FxMode = 'arcade' | 'clean';

const PALETTES = {
  arcade: {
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
} as const;

/** A point in chart time (local-shifted seconds). */
type Point = { time: number; price: number };

type ManagedSeries = {
  series: ISeriesApi<SeriesType>;
  compute: (candles: Candle[]) => any[];
};

type Beacon = { x: number; y: number; up: boolean };
type Pulse = { id: number; delta: number; up: boolean };

type Props = {
  symbol: string;
  interval: Interval;
  chartType: ChartType;
  indicators: Record<IndicatorKey, boolean>;
  tool: Tool;
  fx: FxMode;
  clearSignal: number;
  userId: number | null;
  markers: PriceMarker[];
  ticker?: Ticker;
  onToolUsed: () => void;
  onPrice: (price: number) => void;
  onAlertAt: (price: number) => void;
  onDrawingsChange?: (count: number) => void;
};

const t = (time: number) => time as UTCTimestamp;

const INTERVAL_SECONDS: Record<Interval, number> = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '4h': 14_400, '1d': 86_400, '1w': 604_800 };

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

export default function Chart(props: Props) {
  const { symbol, interval, tool, fx, clearSignal, userId, markers, ticker } = props;
  const economic = symbol.startsWith('FRED:');
  const unit = ticker?.unit;
  const pal = PALETTES[fx];
  // Economic series are sparse, volume-less observations: always show them as an area chart.
  const chartType: ChartType = economic ? 'area' : props.chartType;
  const indicators = useMemo(() => (economic ? { ...props.indicators, volume: false } : props.indicators), [economic, props.indicators]);
  const chartKey = `${symbol}:${interval}`;
  const wrapRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const managedRef = useRef<ManagedSeries[]>([]);
  const candlesRef = useRef<Candle[]>([]);
  const byTimeRef = useRef(new Map<number, Candle>());
  const drawingsRef = useRef<Drawing[]>([]);
  const drawingObjsRef = useRef<{ lines: IPriceLine[]; series: ISeriesApi<SeriesType>[] }>({ lines: [], series: [] });
  const markerLinesRef = useRef<IPriceLine[]>([]);
  const pendingRef = useRef<Point | null>(null);
  const toolRef = useRef(tool);
  const fxRef = useRef(fx);
  const callbacksRef = useRef(props);
  const persistRef = useRef({ chartKey, signedIn: userId !== null });
  const rafRef = useRef<number>(0);
  const pulseIdRef = useRef(0);
  callbacksRef.current = props;
  toolRef.current = tool;
  fxRef.current = fx;
  persistRef.current = { chartKey, signedIn: userId !== null };

  const [last, setLast] = useState<Candle | null>(null);
  const [hover, setHover] = useState<Candle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [beacon, setBeacon] = useState<Beacon | null>(null);
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const [momentum, setMomentum] = useState<number>(50);
  const [scrolledBack, setScrolledBack] = useState(false);

  const scheduleBeaconUpdate = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      const chart = chartRef.current;
      const main = mainRef.current;
      const el = wrapRef.current;
      const candles = candlesRef.current;
      const lastCandle = candles[candles.length - 1];
      if (!chart || !main || !el || !lastCandle || fxRef.current !== 'arcade') {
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
  }, []);

  function notifyDrawings() {
    props.onDrawingsChange?.(drawingsRef.current.length);
  }

  function persistDrawings() {
    const { chartKey: key, signedIn } = persistRef.current;
    saveDrawings(key, drawingsRef.current, signedIn);
    notifyDrawings();
  }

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

  function clearDrawingObjects() {
    const chart = chartRef.current;
    const objs = drawingObjsRef.current;
    for (const line of objs.lines) {
      try {
        mainRef.current?.removePriceLine(line);
      } catch {
        /* series already removed */
      }
    }
    for (const s of objs.series) chart?.removeSeries(s);
    drawingObjsRef.current = { lines: [], series: [] };
  }

  function renderDrawings() {
    clearDrawingObjects();
    const chart = chartRef.current;
    const main = mainRef.current;
    if (!chart || !main) return;
    const drawColor = PALETTES[fxRef.current].accent;
    for (const d of drawingsRef.current) {
      if (d.kind === 'hline') {
        drawingObjsRef.current.lines.push(
          main.createPriceLine({ price: d.price, color: drawColor, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '' }),
        );
      } else if ('b' in d && d.a.time !== d.b.time) {
        const s = chart.addSeries(LineSeries, {
          color: drawColor,
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
          autoscaleInfoProvider: () => null,
        });
        const pts = [d.a, d.b].sort((x, y) => x.time - y.time);
        s.setData(pts.map((p) => ({ time: t(p.time - TZ_OFFSET), value: p.price })));
        drawingObjsRef.current.series.push(s);
      }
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

  function applyAll() {
    const candles = candlesRef.current;
    for (const m of managedRef.current) m.series.setData(m.compute(candles));
    const lastCandle = candles[candles.length - 1] ?? null;
    applyFormat();
    if (lastCandle) callbacksRef.current.onPrice(lastCandle.close);
    setLast(lastCandle);
    setMomentum(computeMomentum(candles));
    scheduleBeaconUpdate();
  }

  function onLive(c: Candle) {
    const candles = candlesRef.current;
    const prev = candles[candles.length - 1];
    if (!prev) return;
    if (c.time < prev.time) {
      // Polled sources resend the previous bar once it closes; apply its final values.
      const i = candles.length - 2;
      if (i < 0 || candles[i].time !== c.time) return;
      candles[i] = c;
      byTimeRef.current.set(c.time, c);
      for (const m of managedRef.current) m.series.setData(m.compute(candles));
      return;
    }
    const delta = c.close - prev.close;
    if (c.time === prev.time) {
      // Polled snapshots only see the latest price, so keep extremes already seen in this bar.
      c = { ...c, high: Math.max(c.high, prev.high), low: Math.min(c.low, prev.low) };
      candles[candles.length - 1] = c;
    } else candles.push(c);
    byTimeRef.current.set(c.time, c);
    for (const m of managedRef.current) {
      const data = m.compute(candles);
      if (data.length) m.series.update(data[data.length - 1]);
    }
    setLast(c);
    setMomentum(computeMomentum(candles));
    callbacksRef.current.onPrice(c.close);
    if (delta !== 0 && fxRef.current === 'arcade') {
      pulseIdRef.current += 1;
      setPulse({ id: pulseIdRef.current, delta, up: delta > 0 });
    }
    scheduleBeaconUpdate();
  }

  // Create the chart once.
  useEffect(() => {
    const p = PALETTES[fxRef.current];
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
    });

    const onRange = () => {
      scheduleBeaconUpdate();
      const range = chart.timeScale().getVisibleLogicalRange();
      const count = candlesRef.current.length;
      if (range && count > 0) setScrolledBack(range.to < count - 6);
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange);

    const ro = new ResizeObserver(scheduleBeaconUpdate);
    if (wrapRef.current) ro.observe(wrapRef.current);

    chart.subscribeClick((param) => {
      const main = mainRef.current;
      const current = toolRef.current;
      if (current === 'cursor' || !param.point || !main) return;
      const price = main.coordinateToPrice(param.point.y);
      if (price === null) return;
      if (current === 'alert') {
        callbacksRef.current.onAlertAt(price);
        callbacksRef.current.onToolUsed();
      } else if (current === 'hline') {
        drawingsRef.current.push({ kind: 'hline', price });
        renderDrawings();
        persistDrawings();
        callbacksRef.current.onToolUsed();
      } else if (current === 'trend' && param.time !== undefined) {
        const point = { time: param.time as number, price };
        if (!pendingRef.current) {
          pendingRef.current = point;
          setPending(true);
        } else {
          const toUtc = (pt: Point) => ({ time: pt.time + TZ_OFFSET, price: pt.price });
          drawingsRef.current.push({ kind: 'trend', a: toUtc(pendingRef.current), b: toUtc(point) });
          pendingRef.current = null;
          setPending(false);
          renderDrawings();
          persistDrawings();
          callbacksRef.current.onToolUsed();
        }
      }
    });

    return () => {
      ro.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange);
      chart.remove();
      chartRef.current = null;
      mainRef.current = null;
      managedRef.current = [];
      markerLinesRef.current = [];
      drawingObjsRef.current = { lines: [], series: [] };
    };
  }, [scheduleBeaconUpdate]);

  // Apply chart chrome colors when FX mode changes.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const p = PALETTES[fx];
    chart.applyOptions({
      layout: {
        textColor: p.text,
        panes: { separatorColor: p.paneSep, separatorHoverColor: `${p.accent}66` },
      },
      grid: {
        vertLines: { color: p.grid, style: fx === 'arcade' ? LineStyle.Dotted : LineStyle.Solid },
        horzLines: { color: p.grid, style: fx === 'arcade' ? LineStyle.Dotted : LineStyle.Solid },
      },
      crosshair: {
        vertLine: { color: p.crosshair, labelBackgroundColor: p.labelBg },
        horzLine: { color: p.crosshair, labelBackgroundColor: p.labelBg },
      },
      rightPriceScale: { borderColor: p.border },
      timeScale: { borderColor: p.border },
    });
    if (fx !== 'arcade') {
      setBeacon(null);
      setPulse(null);
    } else {
      scheduleBeaconUpdate();
    }
  }, [fx, scheduleBeaconUpdate]);

  // Rebuild series whenever the chart type, indicator set, or FX palette changes.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const p = PALETTES[fx];
    clearDrawingObjects();
    for (const m of managedRef.current) chart.removeSeries(m.series);
    managedRef.current = [];
    markerLinesRef.current = [];
    while (chart.panes().length > 1) chart.removePane(chart.panes().length - 1);

    const add = (series: ISeriesApi<SeriesType>, compute: ManagedSeries['compute']) => {
      managedRef.current.push({ series, compute });
      return series;
    };

    const ohlc = (c: Candle) => ({ time: t(c.time), open: c.open, high: c.high, low: c.low, close: c.close });
    let main: ISeriesApi<SeriesType>;
    switch (chartType) {
      case 'bars':
        main = add(chart.addSeries(BarSeries, { upColor: p.up, downColor: p.down }), (c) => c.map(ohlc));
        break;
      case 'line':
        main = add(chart.addSeries(LineSeries, { color: p.line, lineWidth: fx === 'arcade' ? 3 : 2 }), (c) =>
          c.map((x) => ({ time: t(x.time), value: x.close })),
        );
        break;
      case 'area':
        main = add(
          chart.addSeries(AreaSeries, {
            lineColor: p.line,
            topColor: p.areaTop,
            bottomColor: p.areaBottom,
            lineWidth: fx === 'arcade' ? 3 : 2,
          }),
          (c) => c.map((x) => ({ time: t(x.time), value: x.close })),
        );
        break;
      default: {
        const candleOpts = {
          upColor: p.up,
          downColor: p.down,
          borderVisible: fx === 'arcade',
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

    if (indicators.volume) {
      const vol = add(
        chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'volume', lastValueVisible: false, priceLineVisible: false }),
        (c) => c.map((x) => ({ time: t(x.time), value: x.volume, color: x.close >= x.open ? p.volUp : p.volDown })),
      );
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    }
    if (indicators.sma) {
      add(chart.addSeries(LineSeries, { ...overlayLine, color: p.sma, lineWidth: fx === 'arcade' ? 2 : 1 }), (c) => toLine(c, sma(closes(c), 20)));
    }
    if (indicators.ema) {
      add(chart.addSeries(LineSeries, { ...overlayLine, color: p.ema, lineWidth: fx === 'arcade' ? 2 : 1 }), (c) => toLine(c, ema(closes(c), 50)));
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
          { color: p.rsi, lineWidth: fx === 'arcade' ? 2 : 1, priceLineVisible: false, priceFormat: { type: 'price', precision: 2, minMove: 0.01 } },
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
    renderDrawings();
    renderMarkers();
  }, [chartType, indicators, fx]);

  useEffect(renderMarkers, [markers]);
  useEffect(applyFormat, [unit]);

  useEffect(() => {
    let cancelled = false;
    drawingsRef.current = [];
    pendingRef.current = null;
    setPending(false);
    renderDrawings();
    loadDrawings(chartKey, userId !== null).then((drawings) => {
      if (cancelled) return;
      drawingsRef.current = drawings;
      renderDrawings();
      notifyDrawings();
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
    candlesRef.current = [];
    byTimeRef.current = new Map();
    applyAll();

    fetchCandles(symbol, interval)
      .then((candles) => {
        if (cancelled) return;
        candlesRef.current = candles;
        byTimeRef.current = new Map(candles.map((c) => [c.time, c]));
        applyAll();
        const visible = window.innerWidth < 640 ? 64 : window.innerWidth < 1024 ? 105 : 150;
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
  }, [quote?.last, quote?.marketTime]);

  useEffect(() => {
    if (clearSignal === 0) return;
    drawingsRef.current = [];
    renderDrawings();
    persistDrawings();
    notifyDrawings();
  }, [clearSignal]);

  useEffect(() => {
    pendingRef.current = null;
    setPending(false);
  }, [tool]);

  const shown = hover ?? last;
  const prevIdx = shown ? candlesRef.current.findIndex((c) => c.time === shown.time) - 1 : -1;
  const prev = prevIdx >= 0 ? candlesRef.current[prevIdx] : undefined;
  const change = shown && prev ? shown.close - prev.close : 0;
  const changePct = shown && prev ? (change / prev.close) * 100 : 0;
  const isUp = shown ? shown.close >= shown.open : true;
  const color = isUp ? pal.up : pal.down;
  const precision = last ? unitPrecision(unit, last.close) : 2;
  const activeIndicators = INDICATORS.filter((i) => indicators[i.key] && i.key !== 'volume');
  const momLabel = momentum >= 62 ? 'BULL' : momentum <= 38 ? 'BEAR' : 'EVEN';
  const momClass = momentum >= 62 ? 'up' : momentum <= 38 ? 'down' : 'neutral';

  const jumpToLive = () => {
    chartRef.current?.timeScale().scrollToRealTime();
    setScrolledBack(false);
  };

  return (
    <div ref={wrapRef} className={`chart-wrap ${fx === 'arcade' ? 'chart-arcade' : 'chart-clean'}`} style={{ cursor: tool === 'cursor' ? 'default' : 'crosshair' }}>
      <div className="chart-backdrop" aria-hidden="true" />
      <div ref={containerRef} className="chart" />

      {fx === 'arcade' && (
        <div className="chart-reticles" aria-hidden="true">
          <span className="reticle tl" />
          <span className="reticle tr" />
          <span className="reticle bl" />
          <span className="reticle br" />
        </div>
      )}

      {fx === 'arcade' && beacon && !loading && !error && (
        <div
          className={`chart-beacon ${beacon.up ? 'up' : 'down'}`}
          style={{ transform: `translate(${beacon.x}px, ${beacon.y}px)` }}
          aria-hidden="true"
        >
          <span className="beacon-ring" />
          <span className="beacon-core" />
          {pulse && (
            <span key={pulse.id} className={`beacon-shock ${pulse.up ? 'up' : 'down'}`} />
          )}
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
                {formatValue(shown.close, unit)}
                <span className={`legend-delta ${change >= 0 ? 'up' : 'down'}`}>
                  {formatPercent(changePct)}
                </span>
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

          {activeIndicators.length > 0 && (
            <div className="legend-chips">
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

        {fx === 'arcade' && last && !loading && !economic && (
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

      {scrolledBack && !loading && (
        <button className="jump-live" onClick={jumpToLive} title="Jump back to latest candle">
          <span className="jump-dot" aria-hidden="true" />
          Live
        </button>
      )}

      {(tool !== 'cursor' || pending) && (
        <div className="chart-hint">
          <span>
            {pending
              ? 'Tap the second point of the trend line'
              : tool === 'alert'
                ? 'Tap a price level to set an alert'
                : tool === 'hline'
                  ? 'Tap to place a horizontal line'
                  : 'Tap the first point of the trend line'}
          </span>
          <button className="hint-cancel" onClick={props.onToolUsed}>
            Done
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
