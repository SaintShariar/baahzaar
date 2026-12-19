import { useId } from 'react';
import type { Spark } from '../types';

type Props = {
  spark?: Spark;
  /** Latest live price, appended as the final point. */
  live?: number;
  up: boolean;
  className?: string;
  title?: string;
};

const W = 100;
const H = 32;

/** Inline SVG sparkline; sized by CSS (the drawing stretches to fill its box). */
export default function Sparkline({ spark, live, up, className = '', title }: Props) {
  const gradientId = useId();
  const points = spark?.points ?? [];
  const tone = up ? 'up' : 'down';
  if (points.length < 2) return <span className={`spark spark-empty ${className}`} aria-hidden="true" />;

  const values = live !== undefined && Number.isFinite(live) && live !== points[points.length - 1] ? [...points, live] : points;
  const base = spark?.prevClose;
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (base !== undefined && base >= lo - (hi - lo) * 0.5 && base <= hi + (hi - lo) * 0.5) {
    lo = Math.min(lo, base);
    hi = Math.max(hi, base);
  }
  const span = hi - lo || Math.abs(hi) * 0.01 || 1;
  const x = (i: number) => (i / (values.length - 1)) * W;
  const y = (v: number) => H - 2 - ((v - lo) / span) * (H - 4);
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join('');

  return (
    <svg className={`spark ${tone} ${className}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={title ?? 'Price trend'}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {base !== undefined && base >= lo && base <= hi && (
        <line className="spark-base" x1="0" x2={W} y1={y(base)} y2={y(base)} vectorEffect="non-scaling-stroke" />
      )}
      <path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#${gradientId})`} stroke="none" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
