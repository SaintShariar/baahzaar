import { memo, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import type { ViewTicker } from '../chartSync';
import { FIB_LEVELS } from '../drawings';
import type { ChartPoint, Drawing } from '../types';

export type HandleKey = 'a' | 'b' | 'price' | 'offset' | 'stop' | 'target';

export type Geometry = {
  /** UTC seconds → x pixel in the plot, or null when the chart isn't ready. */
  x: (utc: number) => number | null;
  y: (price: number) => number | null;
  size: () => { width: number; height: number };
  /** Bars between two UTC times on this chart's interval. */
  bars: (a: number, b: number) => number;
  fmt: (price: number) => string;
};

export type Ruler = { a: ChartPoint; b: ChartPoint };

type Props = {
  ticker: ViewTicker;
  geo: Geometry;
  svgRef: RefObject<SVGSVGElement | null>;
  drawings: Drawing[];
  preview: Drawing | null;
  ruler: Ruler | null;
  selectedId: string | null;
  defaultColor: string;
  interactive: boolean;
  onSelect: (id: string) => void;
  onHandleDown: (id: string, key: HandleKey, e: ReactPointerEvent) => void;
  onBodyDown?: (id: string, e: ReactPointerEvent) => void;
};

const UP = '#16b979';
const DOWN = '#ef4f5f';
const FONT = "'Inter Variable', Inter, 'Segoe UI', system-ui, sans-serif";

function pct(from: number, to: number) {
  if (!from) return '';
  const v = ((to - from) / Math.abs(from)) * 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
}

function Tag({ x, y, text, fill, color = '#0b0f19', anchor = 'start' }: { x: number; y: number; text: string; fill: string; color?: string; anchor?: 'start' | 'end' | 'middle' }) {
  const w = text.length * 6.4 + 10;
  const left = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
  return (
    <g>
      <rect x={left} y={y - 9} width={w} height={18} rx={4} fill={fill} />
      <text x={left + w / 2} y={y + 4} fill={color} fontSize={11} fontWeight={650} fontFamily={FONT} textAnchor="middle">
        {text}
      </text>
    </g>
  );
}

function DrawingLayer(props: Props) {
  useSyncExternalStore(props.ticker.subscribe, props.ticker.get);
  const { geo, drawings, preview, ruler, selectedId, defaultColor, interactive } = props;
  const { width, height } = geo.size();
  if (width <= 0 || height <= 0) return <svg ref={props.svgRef} className="drawing-layer" width={0} height={0} />;

  const handle = (id: string, key: HandleKey, x: number | null, y: number | null) =>
    x === null || y === null ? null : (
      <circle
        key={`h-${key}`}
        className="dw-handle"
        cx={x}
        cy={y}
        r={5}
        fill="#0b0f19"
        stroke={defaultColor}
        strokeWidth={2}
        onPointerDown={(e) => props.onHandleDown(id, key, e)}
      />
    );

  const render = (d: Drawing, mode: 'normal' | 'preview') => {
    if (d.hidden && mode === 'normal') return null;
    const color = d.color ?? defaultColor;
    const w = d.width ?? (d.kind === 'hline' ? 1 : 2);
    const selected = mode === 'normal' && d.id === selectedId;
    const editable = selected && !d.locked && interactive;
    const id = d.id ?? '';
    const hit = (path: ReactNode) =>
      interactive && mode === 'normal' ? (
        <g
          className="dw-hit"
          onPointerDown={(e) => {
            e.stopPropagation();
            props.onSelect(id);
            if (!d.locked) props.onBodyDown?.(id, e);
          }}
        >
          {path}
        </g>
      ) : null;
    const glow = selected ? { filter: 'drop-shadow(0 0 3px rgba(255,176,32,0.65))' } : undefined;
    const parts: ReactNode[] = [];
    const handles: ReactNode[] = [];

    switch (d.kind) {
      case 'hline': {
        const y = geo.y(d.price);
        if (y === null) return null;
        parts.push(<line key="l" x1={0} x2={width} y1={y} y2={y} stroke={color} strokeWidth={w} strokeDasharray="6 4" />);
        parts.push(<Tag key="t" x={width - 4} y={y} text={geo.fmt(d.price)} fill={color} anchor="end" />);
        parts.push(hit(<line key="h" x1={0} x2={width} y1={y} y2={y} />));
        if (editable) handles.push(handle(id, 'price', width / 2, y));
        break;
      }
      case 'vline': {
        const x = geo.x(d.time);
        if (x === null) return null;
        parts.push(<line key="l" x1={x} x2={x} y1={0} y2={height} stroke={color} strokeWidth={w} strokeDasharray="5 4" />);
        parts.push(hit(<line key="h" x1={x} x2={x} y1={0} y2={height} />));
        if (editable) handles.push(handle(id, 'a', x, height / 2));
        break;
      }
      case 'trend':
      case 'ray': {
        const x1 = geo.x(d.a.time), y1 = geo.y(d.a.price), x2 = geo.x(d.b.time), y2 = geo.y(d.b.price);
        if (x1 === null || y1 === null || x2 === null || y2 === null) return null;
        let ex = x2, ey = y2;
        if (d.kind === 'ray') {
          const dx = x2 - x1, dy = y2 - y1;
          if (dx !== 0 || dy !== 0) {
            const tx = dx === 0 ? Infinity : ((dx > 0 ? width : 0) - x1) / dx;
            const ty = dy === 0 ? Infinity : ((dy > 0 ? height : 0) - y1) / dy;
            const tHit = Math.max(1, Math.min(tx > 0 ? tx : Infinity, ty > 0 ? ty : Infinity));
            if (Number.isFinite(tHit)) {
              ex = x1 + dx * tHit;
              ey = y1 + dy * tHit;
            }
          }
        }
        parts.push(<line key="l" x1={x1} y1={y1} x2={ex} y2={ey} stroke={color} strokeWidth={w} strokeLinecap="round" />);
        parts.push(hit(<line key="h" x1={x1} y1={y1} x2={ex} y2={ey} />));
        if (editable) handles.push(handle(id, 'a', x1, y1), handle(id, 'b', x2, y2));
        break;
      }
      case 'range': {
        const x1 = geo.x(d.a.time), y1 = geo.y(d.a.price), x2 = geo.x(d.b.time), y2 = geo.y(d.b.price);
        if (x1 === null || y1 === null || x2 === null || y2 === null) return null;
        const up = d.b.price >= d.a.price;
        const c = up ? UP : DOWN;
        const delta = d.b.price - d.a.price;
        const bars = geo.bars(d.a.time, d.b.time);
        const label = `${delta >= 0 ? '+' : ''}${geo.fmt(delta)} (${pct(d.a.price, d.b.price)}) · ${bars} bar${Math.abs(bars) === 1 ? '' : 's'}`;
        parts.push(<rect key="r" x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} fill={c} fillOpacity={0.14} stroke={c} strokeDasharray="4 3" />);
        parts.push(<line key="ln" x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={1.5} />);
        parts.push(<Tag key="t" x={(x1 + x2) / 2} y={up ? Math.min(y1, y2) - 14 : Math.max(y1, y2) + 14} text={label} fill={c} color="#fff" anchor="middle" />);
        parts.push(hit(<rect key="h" className="fill-hit" x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.max(8, Math.abs(x2 - x1))} height={Math.max(8, Math.abs(y2 - y1))} />));
        if (editable) handles.push(handle(id, 'a', x1, y1), handle(id, 'b', x2, y2));
        break;
      }
      case 'rect': {
        const x1 = geo.x(d.a.time), y1 = geo.y(d.a.price), x2 = geo.x(d.b.time), y2 = geo.y(d.b.price);
        if (x1 === null || y1 === null || x2 === null || y2 === null) return null;
        const r = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
        parts.push(<rect key="r" {...r} fill={color} fillOpacity={0.12} stroke={color} strokeWidth={w} rx={2} />);
        parts.push(hit(<rect key="h" {...r} />));
        if (editable) handles.push(handle(id, 'a', x1, y1), handle(id, 'b', x2, y2));
        break;
      }
      case 'fib': {
        const x1 = geo.x(d.a.time), x2 = geo.x(d.b.time);
        if (x1 === null || x2 === null) return null;
        const left = Math.min(x1, x2);
        const right = Math.max(x1, x2) + Math.max(40, Math.abs(x2 - x1) * 0.25);
        const ys = FIB_LEVELS.map((lv) => {
          const price = d.b.price + (d.a.price - d.b.price) * lv;
          return { lv, price, y: geo.y(price) };
        });
        ys.forEach((row, i) => {
          if (row.y === null) return;
          const next = ys[i + 1];
          if (next && next.y !== null) {
            parts.push(
              <rect key={`f${i}`} x={left} width={right - left} y={Math.min(row.y, next.y)} height={Math.abs(next.y - row.y)} fill={color} fillOpacity={i % 2 ? 0.05 : 0.1} />,
            );
          }
          parts.push(<line key={`l${i}`} x1={left} x2={right} y1={row.y} y2={row.y} stroke={color} strokeWidth={row.lv === 0.5 ? w : Math.max(1, w - 0.5)} opacity={0.9} />);
          parts.push(
            <text key={`t${i}`} x={left + 4} y={row.y - 4} fill={color} fontSize={10.5} fontWeight={600} fontFamily={FONT}>
              {`${row.lv} (${geo.fmt(row.price)})`}
            </text>,
          );
        });
        const ya = geo.y(d.a.price), yb = geo.y(d.b.price);
        if (ya !== null && yb !== null) {
          parts.push(<line key="d" x1={x1} y1={ya} x2={x2} y2={yb} stroke={color} strokeWidth={1} strokeDasharray="3 4" opacity={0.7} />);
          parts.push(hit(<line key="h" x1={x1} y1={ya} x2={x2} y2={yb} />));
          if (editable) handles.push(handle(id, 'a', x1, ya), handle(id, 'b', x2, yb));
        }
        break;
      }
      case 'channel': {
        const x1 = geo.x(d.a.time), y1 = geo.y(d.a.price), x2 = geo.x(d.b.time), y2 = geo.y(d.b.price);
        const o1 = geo.y(d.a.price + d.offset), o2 = geo.y(d.b.price + d.offset);
        if (x1 === null || y1 === null || x2 === null || y2 === null || o1 === null || o2 === null) return null;
        parts.push(<polygon key="p" points={`${x1},${y1} ${x2},${y2} ${x2},${o2} ${x1},${o1}`} fill={color} fillOpacity={0.08} />);
        parts.push(<line key="a" x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={w} />);
        parts.push(<line key="b" x1={x1} y1={o1} x2={x2} y2={o2} stroke={color} strokeWidth={w} />);
        parts.push(<line key="m" x1={x1} y1={(y1 + o1) / 2} x2={x2} y2={(y2 + o2) / 2} stroke={color} strokeWidth={1} strokeDasharray="4 4" opacity={0.6} />);
        parts.push(hit(<path key="h" d={`M${x1},${y1}L${x2},${y2}M${x1},${o1}L${x2},${o2}`} />));
        if (editable) handles.push(handle(id, 'a', x1, y1), handle(id, 'b', x2, y2), handle(id, 'offset', (x1 + x2) / 2, (o1 + o2) / 2));
        break;
      }
      case 'text': {
        const x = geo.x(d.a.time), y = geo.y(d.a.price);
        if (x === null || y === null) return null;
        const tw = Math.max(24, d.text.length * 7 + 14);
        parts.push(<rect key="bg" x={x} y={y - 22} width={tw} height={22} rx={5} fill="rgba(11,15,25,0.82)" stroke={color} strokeWidth={1} />);
        parts.push(
          <text key="t" x={x + 7} y={y - 7} fill={color} fontSize={12} fontWeight={600} fontFamily={FONT}>
            {d.text}
          </text>,
        );
        parts.push(hit(<rect key="h" className="fill-hit" x={x} y={y - 22} width={tw} height={22} />));
        if (editable) handles.push(handle(id, 'a', x, y));
        break;
      }
      case 'long':
      case 'short': {
        const x1 = geo.x(d.a.time), x2 = geo.x(d.b.time);
        const ye = geo.y(d.a.price), yt = geo.y(d.target), ys = geo.y(d.stop);
        if (x1 === null || x2 === null || ye === null || yt === null || ys === null) return null;
        const left = Math.min(x1, x2);
        const bw = Math.max(Math.abs(x2 - x1), 24);
        const risk = Math.abs(d.a.price - d.stop);
        const rr = risk ? Math.abs(d.target - d.a.price) / risk : 0;
        parts.push(<rect key="t" x={left} width={bw} y={Math.min(ye, yt)} height={Math.abs(yt - ye)} fill={UP} fillOpacity={0.18} stroke={UP} strokeWidth={1} />);
        parts.push(<rect key="s" x={left} width={bw} y={Math.min(ye, ys)} height={Math.abs(ys - ye)} fill={DOWN} fillOpacity={0.18} stroke={DOWN} strokeWidth={1} />);
        parts.push(<line key="e" x1={left} x2={left + bw} y1={ye} y2={ye} stroke={color} strokeWidth={w} />);
        const mid = left + bw / 2;
        parts.push(<Tag key="lt" x={mid} y={yt + (yt < ye ? -12 : 12)} text={`Target ${geo.fmt(d.target)} ${pct(d.a.price, d.target)}`} fill={UP} anchor="middle" />);
        parts.push(<Tag key="ls" x={mid} y={ys + (ys > ye ? 12 : -12)} text={`Stop ${geo.fmt(d.stop)} ${pct(d.a.price, d.stop)}`} fill={DOWN} anchor="middle" />);
        parts.push(<Tag key="lr" x={mid} y={ye} text={`${d.kind === 'long' ? 'Long' : 'Short'} · R:R ${rr.toFixed(2)}`} fill={color} anchor="middle" />);
        parts.push(hit(<rect key="h" x={left} width={bw} y={Math.min(yt, ys)} height={Math.abs(yt - ys)} />));
        if (editable) handles.push(handle(id, 'a', x1, ye), handle(id, 'b', x2, ye), handle(id, 'target', mid, yt), handle(id, 'stop', mid, ys));
        break;
      }
    }
    return (
      <g key={mode === 'preview' ? 'preview' : id} className={mode === 'preview' ? 'dw-preview' : 'dw'} style={glow}>
        {parts}
        {handles}
      </g>
    );
  };

  let rulerEl: ReactNode = null;
  if (ruler) {
    const x1 = geo.x(ruler.a.time), y1 = geo.y(ruler.a.price), x2 = geo.x(ruler.b.time), y2 = geo.y(ruler.b.price);
    if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
      const up = ruler.b.price >= ruler.a.price;
      const c = up ? '#42a5f5' : DOWN;
      const delta = ruler.b.price - ruler.a.price;
      const bars = geo.bars(ruler.a.time, ruler.b.time);
      const label = `${delta >= 0 ? '+' : ''}${geo.fmt(delta)} (${pct(ruler.a.price, ruler.b.price)}) · ${bars} bar${Math.abs(bars) === 1 ? '' : 's'}`;
      rulerEl = (
        <g className="dw-ruler">
          <rect x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} fill={c} fillOpacity={0.14} stroke={c} strokeDasharray="4 3" />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={1.5} />
          <Tag x={(x1 + x2) / 2} y={up ? Math.min(y1, y2) - 14 : Math.max(y1, y2) + 14} text={label} fill={c} color="#fff" anchor="middle" />
        </g>
      );
    }
  }

  return (
    <svg ref={props.svgRef} className="drawing-layer" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {drawings.map((d) => render(d, 'normal'))}
      {preview && render(preview, 'preview')}
      {rulerEl}
    </svg>
  );
}

export default memo(DrawingLayer);
