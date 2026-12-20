import { useRef } from 'react';
import { useFlip } from '../motion';

type Props = { value: string; className?: string };

/**
 * Split-flap price: only the characters that changed since the last value flip through two
 * stepped poses, tinted by direction. Width never changes, so columns stay aligned.
 */
export default function FlipNumber({ value, className = '' }: Props) {
  const level = useFlip();
  const state = useRef({ prev: value, shown: value, from: value.length, dir: '' as '' | 'up' | 'down', version: 0 });
  const s = state.current;
  if (value !== s.shown) {
    const prevNum = parseFloat(s.shown.replace(/[^0-9.-]/g, ''));
    const nextNum = parseFloat(value.replace(/[^0-9.-]/g, ''));
    let i = 0;
    while (i < value.length && value[i] === s.shown[i]) i++;
    s.prev = s.shown;
    s.shown = value;
    s.from = i;
    s.dir = Number.isFinite(prevNum) && Number.isFinite(nextNum) && nextNum !== prevNum ? (nextNum > prevNum ? 'up' : 'down') : '';
    s.version++;
  }
  if (level === 'off' || s.version === 0) return <span className={className}>{value}</span>;
  const head = value.slice(0, s.from);
  const tail = value.slice(s.from);
  return (
    <span className={`flipnum ${className}`} aria-label={value}>
      <span aria-hidden="true">{head}</span>
      <span key={s.version} className={`flipnum-tail ${s.dir}`} aria-hidden="true">
        {[...tail].map((ch, i) => (
          <span key={i} className="flip-digit" style={{ animationDelay: `${i * 28}ms` }}>
            {ch}
          </span>
        ))}
      </span>
    </span>
  );
}
