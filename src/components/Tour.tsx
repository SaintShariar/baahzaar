import { useEffect, useRef, type ReactNode } from 'react';
import { useFlip } from '../motion';
import type { FlipMotion } from '../types';
import { BrandLogo } from './Brand';

type Props = { signedIn: boolean; onClose: () => void; onRegister: () => void };

/** Pixels of scroll per flipbook frame: every step swaps pose A and pose B. */
const STEP_PX: Record<FlipMotion, number> = { off: 0, subtle: 90, full: 44 };

type Candle = [open: number, close: number, high: number, low: number];

const CANDLES_A: Candle[] = [
  [150, 132, 122, 160],
  [132, 142, 124, 152],
  [142, 112, 102, 150],
  [112, 120, 102, 130],
  [120, 94, 86, 126],
  [94, 102, 84, 112],
  [102, 74, 64, 110],
  [74, 60, 50, 84],
];

const CANDLES_B: Candle[] = [
  [160, 140, 130, 170],
  [140, 122, 114, 148],
  [122, 130, 112, 140],
  [130, 100, 90, 138],
  [100, 108, 88, 118],
  [108, 82, 72, 116],
  [82, 90, 72, 98],
  [90, 56, 44, 98],
];

function Candles({ data }: { data: Candle[] }) {
  return (
    <>
      {data.map(([o, c, h, l], i) => {
        const x = 46 + i * 32;
        const up = c < o;
        return (
          <g key={i} className={up ? 'ta-up' : 'ta-down'}>
            <path d={`M${x} ${h}V${l}`} className={up ? 'ta-up-s' : 'ta-down-s'} strokeWidth="2.5" strokeLinecap="round" />
            <rect x={x - 8} y={Math.min(o, c)} width="16" height={Math.max(4, Math.abs(o - c))} rx="3" />
          </g>
        );
      })}
    </>
  );
}

function ChartArt() {
  return (
    <svg className="tour-art" viewBox="0 0 320 240" role="img" aria-label="Candlestick chart whose candles jump between two frames">
      <rect className="ta-panel" x="10" y="10" width="300" height="220" rx="16" />
      {[60, 100, 140, 180].map((y) => (
        <path key={y} className="ta-grid" d={`M26 ${y}H294`} />
      ))}
      <g className="pose-a">
        <Candles data={CANDLES_A} />
        <path className="ta-cyan-s" d="M30 176L296 74" strokeWidth="3" strokeLinecap="round" />
        <path className="ta-cyan" d="M300 72l-14-1 6 12z" />
        {[14, 22, 10, 26, 16, 30, 20, 34].map((h, i) => (
          <rect key={i} className={i % 3 === 1 ? 'ta-down-soft' : 'ta-up-soft'} x={38 + i * 32} y={218 - h} width="16" height={h} rx="2" />
        ))}
        <rect className="ta-lcd" x="206" y="22" width="92" height="26" rx="13" />
        <text className="ta-lcd-text" x="252" y="40" textAnchor="middle">+1.84%</text>
      </g>
      <g className="pose-b">
        <Candles data={CANDLES_B} />
        <path className="ta-cyan-s" d="M30 164L296 54" strokeWidth="3" strokeLinecap="round" />
        <path className="ta-cyan" d="M300 52l-14 0 5 12z" />
        {[24, 12, 30, 14, 28, 18, 34, 22].map((h, i) => (
          <rect key={i} className={i % 3 === 2 ? 'ta-down-soft' : 'ta-up-soft'} x={38 + i * 32} y={218 - h} width="16" height={h} rx="2" />
        ))}
        <rect className="ta-lcd" x="206" y="22" width="92" height="26" rx="13" />
        <text className="ta-lcd-text" x="252" y="40" textAnchor="middle">+2.31%</text>
      </g>
    </svg>
  );
}

function Chip({ x, y, label, tone }: { x: number; y: number; label: string; tone: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect className={`ta-chip ${tone}`} x="-27" y="-12" width="54" height="24" rx="12" />
      <text className="ta-chip-text" y="4.5" textAnchor="middle">
        {label}
      </text>
    </g>
  );
}

function GlobeArt() {
  return (
    <svg className="tour-art" viewBox="0 0 320 240" role="img" aria-label="Globe that turns between two frames with market chips orbiting it">
      <defs>
        <clipPath id="tour-globe-clip">
          <circle cx="160" cy="120" r="78" />
        </clipPath>
      </defs>
      <ellipse className="ta-orbit" cx="160" cy="120" rx="146" ry="46" transform="rotate(-10 160 120)" />
      <circle className="ta-glass" cx="160" cy="120" r="78" />
      <g clipPath="url(#tour-globe-clip)">
        <g className="pose-a">
          <path className="ta-land" d="M96 92c14-12 34-10 40 2s-6 22 4 30-2 26-18 24-14-18-26-22-14-24 0-34z" />
          <path className="ta-land" d="M178 70c16-6 30 2 30 14s-14 12-10 24 18 10 16 26-22 20-30 6 6-26-10-34-12-30 4-36z" />
          <ellipse className="ta-line" cx="160" cy="120" rx="24" ry="78" />
          <ellipse className="ta-line" cx="160" cy="120" rx="58" ry="78" />
          <path className="ta-line" d="M160 42V198" />
        </g>
        <g className="pose-b">
          <path className="ta-land" d="M120 92c14-12 34-10 40 2s-6 22 4 30-2 26-18 24-14-18-26-22-14-24 0-34z" />
          <path className="ta-land" d="M202 70c16-6 30 2 30 14s-14 12-10 24 18 10 16 26-22 20-30 6 6-26-10-34-12-30 4-36z" />
          <path className="ta-land" d="M70 140c10-6 22 0 20 10s-14 14-20 6z" />
          <ellipse className="ta-line" cx="160" cy="120" rx="42" ry="78" />
          <ellipse className="ta-line" cx="160" cy="120" rx="72" ry="78" />
        </g>
        <ellipse className="ta-line" cx="160" cy="120" rx="78" ry="24" />
        <path className="ta-line" d="M93 80H227M93 160H227" />
      </g>
      <circle className="ta-rim" cx="160" cy="120" r="78" />
      <g className="pose-a">
        <Chip x={46} y={96} label="BTC" tone="tc-crypto" />
        <Chip x={262} y={72} label="EUR" tone="tc-forex" />
        <Chip x={276} y={156} label="GOLD" tone="tc-commodities" />
        <Chip x={66} y={176} label="AAPL" tone="tc-stocks" />
      </g>
      <g className="pose-b">
        <Chip x={78} y={70} label="BTC" tone="tc-crypto" />
        <Chip x={284} y={110} label="EUR" tone="tc-forex" />
        <Chip x={232} y={186} label="GOLD" tone="tc-commodities" />
        <Chip x={38} y={144} label="AAPL" tone="tc-stocks" />
      </g>
    </svg>
  );
}

function CalendarArt() {
  const rows = (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <circle className={i === 1 ? 'ta-led' : 'ta-accent'} cx="96" cy={176 + i * 0} r="0" />
        </g>
      ))}
    </>
  );
  return (
    <svg className="tour-art" viewBox="0 0 320 240" role="img" aria-label="Calendar whose page flips between two days">
      <rect className="ta-sheet-back" x="78" y="50" width="180" height="172" rx="16" />
      <rect className="ta-panel" x="70" y="42" width="180" height="172" rx="16" />
      <path className="ta-band" d="M70 58a16 16 0 0116-16h148a16 16 0 0116 16v28H70z" />
      <rect className="ta-ring" x="110" y="30" width="10" height="26" rx="5" />
      <rect className="ta-ring" x="200" y="30" width="10" height="26" rx="5" />
      {rows}
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <circle className={i === 0 ? 'ta-led' : i === 1 ? 'ta-down' : 'ta-muted'} cx="98" cy={176 + i * 13} r="4" />
          <rect className="ta-bar" x="110" y={172 + i * 13} width={[96, 70, 84][i]} height="7" rx="3.5" />
        </g>
      ))}
      <g className="pose-a">
        <text className="ta-band-text" x="160" y="72" textAnchor="middle">THU</text>
        <text className="ta-day" x="160" y="150" textAnchor="middle">14</text>
      </g>
      <g className="pose-b">
        <text className="ta-band-text" x="160" y="72" textAnchor="middle">FRI</text>
        <text className="ta-day" x="160" y="150" textAnchor="middle">15</text>
        <path className="ta-page" d="M72 86H248L236 30Q160 6 84 30Z" />
        <text className="ta-day ta-day-ghost" x="160" y="-48" textAnchor="middle" transform="scale(1 -0.42)">14</text>
        <path className="ta-curl" d="M250 172v42h-40z" />
      </g>
    </svg>
  );
}

function PaperArt() {
  return (
    <svg className="tour-art" viewBox="0 0 320 240" role="img" aria-label="Phone with an order ticket that alternates between buy and sell">
      <rect className="ta-panel" x="108" y="14" width="104" height="212" rx="20" />
      <rect className="ta-screen" x="116" y="34" width="88" height="172" rx="9" />
      <rect className="ta-notch" x="146" y="22" width="28" height="5" rx="2.5" />
      <rect className="ta-guest" x="124" y="42" width="44" height="16" rx="8" />
      <text className="ta-guest-text" x="146" y="54" textAnchor="middle">GUEST</text>
      <text className="ta-lcd-text ta-small" x="124" y="80">$100,000</text>
      <g className="pose-a">
        <path className="ta-cyan-s" d="M124 132l12-10 10 6 14-18 12 8 16-20" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <rect className="ta-btn-up" x="122" y="164" width="36" height="24" rx="12" />
        <rect className="ta-btn-off" x="162" y="164" width="36" height="24" rx="12" />
        <text className="ta-btn-text on" x="140" y="180" textAnchor="middle">BUY</text>
        <text className="ta-btn-text" x="180" y="180" textAnchor="middle">SELL</text>
        <g transform="translate(58 92)">
          <rect className="ta-ticket" x="-46" y="-16" width="92" height="32" rx="10" />
          <text className="ta-ticket-text" y="5" textAnchor="middle">BUY 10 AAPL</text>
        </g>
        <circle className="ta-coin" cx="72" cy="160" r="15" />
        <text className="ta-coin-text" x="72" y="165" textAnchor="middle">$</text>
      </g>
      <g className="pose-b">
        <path className="ta-cyan-s" d="M124 118l12 6 10-12 14 10 12-16 16 4" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <rect className="ta-btn-off" x="122" y="164" width="36" height="24" rx="12" />
        <rect className="ta-btn-down" x="162" y="164" width="36" height="24" rx="12" />
        <text className="ta-btn-text" x="140" y="180" textAnchor="middle">BUY</text>
        <text className="ta-btn-text on" x="180" y="180" textAnchor="middle">SELL</text>
        <g transform="translate(264 70)">
          <rect className="ta-ticket filled" x="-44" y="-16" width="88" height="32" rx="10" />
          <text className="ta-ticket-text" y="5" textAnchor="middle">FILLED</text>
        </g>
        <circle className="ta-coin" cx="256" cy="150" r="15" />
        <text className="ta-coin-text" x="256" y="155" textAnchor="middle">$</text>
      </g>
    </svg>
  );
}

function Bell({ angle }: { angle: number }) {
  return (
    <g transform={`translate(160 34) rotate(${angle})`}>
      <circle className="ta-ring" cx="0" cy="0" r="7" />
      <path className="ta-bell" d="M-44 104C-36 94-34 78-34 54C-34 26-18 10 0 10S34 26 34 54C34 78 36 94 44 104Z" />
      <path className="ta-bell-shine" d="M-20 30C-26 42-26 62-26 80" />
      <rect className="ta-bell-rim" x="-52" y="102" width="104" height="13" rx="6.5" />
      <circle className="ta-led" cx={angle > 0 ? -7 : 7} cy="126" r="10" />
    </g>
  );
}

function AlertArt() {
  return (
    <svg className="tour-art" viewBox="0 0 320 240" role="img" aria-label="Alert bell swinging left and right between two frames">
      <defs>
        <linearGradient id="tour-bell-chrome" x1="0" x2="1">
          <stop offset="0" className="ts-chrome-lo" />
          <stop offset="0.45" className="ts-chrome-hi" />
          <stop offset="1" className="ts-chrome-lo" />
        </linearGradient>
      </defs>
      <path className="ta-alert-line" d="M16 204H304" />
      <rect className="ta-lcd" x="214" y="190" width="92" height="26" rx="13" />
      <text className="ta-lcd-text ta-small" x="260" y="207" textAnchor="middle">ALERT 187.50</text>
      <g className="pose-a">
        <Bell angle={-16} />
        <path className="ta-wave" d="M236 64q14 20 0 40M252 54q24 30 0 60" />
        <path className="ta-cyan-s" d="M16 228l30-6 26 4 30-10 24 4" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </g>
      <g className="pose-b">
        <Bell angle={16} />
        <path className="ta-wave" d="M84 64q-14 20 0 40M68 54q-24 30 0 60" />
        <path className="ta-cyan-s" d="M16 228l30-6 26 4 30-14 24-8" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <circle className="ta-hit" cx="126" cy="204" r="7" />
      </g>
    </svg>
  );
}

function ProArt() {
  const tapeA = 'AAPL 187.42 +  BTC 64,210 +  EUR 1.0841 -  GOLD';
  const tapeB = 'BTC 64,233 +  EUR 1.0838 -  GOLD 2,318 +  SPX';
  return (
    <svg className="tour-art" viewBox="0 0 320 240" role="img" aria-label="Monitor that jumps into fullscreen, with a moving price ticker">
      <defs>
        <clipPath id="tour-tape-clip">
          <rect x="14" y="200" width="292" height="28" rx="14" />
        </clipPath>
      </defs>
      <rect className="ta-panel" x="40" y="24" width="240" height="148" rx="14" />
      <path className="ta-stand" d="M140 172h40l8 18h-56z" />
      <rect className="ta-tape" x="14" y="200" width="292" height="28" rx="14" />
      <g className="pose-a">
        <rect className="ta-window" x="62" y="46" width="150" height="96" rx="8" />
        <path className="ta-cyan-s" d="M72 126l20-18 18 8 22-26 18 10 22-24 24 6" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path className="ta-bracket" d="M226 50h14v14M240 128v14h-14" />
        <g clipPath="url(#tour-tape-clip)">
          <text className="ta-tape-text" x="26" y="219">{tapeA}</text>
        </g>
      </g>
      <g className="pose-b">
        <rect className="ta-window" x="48" y="32" width="224" height="132" rx="10" />
        <path className="ta-cyan-s" d="M60 146l30-24 26 12 32-36 26 14 32-34 52 8" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path className="ta-bracket" d="M24 30V12h18M278 12h18v18M296 164v18h-18M42 182H24v-18" />
        <text className="ta-lcd-text ta-small" x="160" y="52" textAnchor="middle">FULLSCREEN</text>
        <g clipPath="url(#tour-tape-clip)">
          <text className="ta-tape-text" x="26" y="219">{tapeB}</text>
        </g>
      </g>
    </svg>
  );
}

type Section = {
  id: string;
  title: string;
  body: string;
  points: string[];
  stat: { value: string; label: string };
  art: () => ReactNode;
};

const SECTIONS: Section[] = [
  {
    id: 'charts',
    title: 'Live charts',
    body: 'Candles stream in tick by tick. Switch between seven chart types, stack 13 indicators, draw, measure and replay any bar.',
    points: ['Candles, bars, Heikin-Ashi, line, area and baseline', 'Trend lines, rulers and text that save with your account', 'Bar replay to rehearse any session'],
    stat: { value: '7', label: 'chart types' },
    art: ChartArt,
  },
  {
    id: 'markets',
    title: 'Multi-asset markets',
    body: 'Stocks, indices, forex, crypto, commodities, real estate and rates in one grouped watchlist with live sparklines.',
    points: ['Custom watchlist tabs', 'Instant symbol search across every class', 'Compare up to three symbols on one chart'],
    stat: { value: '7', label: 'asset classes' },
    art: GlobeArt,
  },
  {
    id: 'calendar',
    title: 'Economic calendar',
    body: 'The week ahead with impact, forecast and previous values, a live countdown to the next release and one tap to the markets it moves.',
    points: ['Impact filters and time-zone aware', 'Surprise scoring against forecast', 'Jump from an event straight to its chart'],
    stat: { value: '1 tap', label: 'from event to chart' },
    art: CalendarArt,
  },
  {
    id: 'paper',
    title: 'Paper trading + guest mode',
    body: 'Practice with virtual funds. Start instantly as a guest, then save an account whenever you want to keep your trades.',
    points: ['Market and limit orders', 'Positions, P&L and order history', 'Reset your paper account anytime'],
    stat: { value: '$100k', label: 'virtual balance' },
    art: PaperArt,
  },
  {
    id: 'alerts',
    title: 'Price alerts',
    body: 'Set a level and get a chime, a toast and a desktop notification the moment price crosses it, even with the tab in the background.',
    points: ['Right-click the chart to alert at a price', 'Watched on the server, not your browser tab', 'Notes on every alert'],
    stat: { value: '24/7', label: 'server-side watching' },
    art: AlertArt,
  },
  {
    id: 'pro',
    title: 'Pro tools & fullscreen',
    body: 'Go fullscreen or into focus mode, run up to four synced charts and drive everything from the keyboard.',
    points: ['Shift+F fullscreen, Shift+Z focus', 'Crosshair sync across layouts', 'One-click chart snapshots'],
    stat: { value: '4', label: 'synced charts' },
    art: ProArt,
  },
];

function FlipCaption({ level }: { level: FlipMotion }) {
  return (
    <div className="flip-caption">
      <span className="flip-hint" aria-hidden="true">
        <span className="fh-page fh-a" />
        <span className="fh-page fh-b" />
      </span>
      <span>{level === 'off' ? 'Flip motion is off' : 'Scroll to flip'}</span>
      <span className="frame-count" aria-hidden="true">
        <b className="fc-a">1</b>
        <b className="fc-b">2</b>
        <span>/2</span>
      </span>
    </div>
  );
}

export default function Tour({ signedIn, onClose, onRegister }: Props) {
  const level = useFlip();
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.focus({ preventScroll: true });
    const step = STEP_PX[level];
    let frame = 0;
    let settle = 0;
    const apply = () => {
      frame = 0;
      const max = root.scrollHeight - root.clientHeight;
      if (barRef.current) barRef.current.style.transform = `scaleX(${max > 0 ? root.scrollTop / max : 0})`;
      if (!step) return;
      const pose = Math.floor(root.scrollTop / step) % 2 === 0 ? 'a' : 'b';
      if (root.dataset.pose !== pose) root.dataset.pose = pose;
      root.dataset.scrolling = '1';
      window.clearTimeout(settle);
      settle = window.setTimeout(() => delete root.dataset.scrolling, 220);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    if (step) root.dataset.pose = 'a';
    else delete root.dataset.pose;
    apply();
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      root.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(settle);
    };
  }, [level]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver !== 'function') {
      root?.querySelectorAll('.tour-section').forEach((s) => s.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      },
      { root, threshold: 0.25 },
    );
    root.querySelectorAll('.tour-section').forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div ref={rootRef} className="tour" data-level={level} role="dialog" aria-modal="true" aria-label="Baahzaar tour" tabIndex={-1}>
      <header className="tour-top">
        <span className="brand-name tour-wordmark">Baahzaar</span>
        <span className="tour-top-tag">Tour</span>
        <span className="spacer" />
        <button className="btn primary sm" onClick={onClose}>
          Skip to terminal
        </button>
        <div className="tour-progress" aria-hidden="true">
          <div ref={barRef} className="tour-progress-bar" />
        </div>
      </header>

      <section className="tour-section tour-hero">
        <div className="tour-hero-inner">
          <BrandLogo className="tour-logo tour-flip-in" />
          <h1 className="tour-flip-in" style={{ '--i': 1 } as React.CSSProperties}>
            Every market. One terminal.
          </h1>
          <p className="tour-lede tour-flip-in" style={{ '--i': 2 } as React.CSSProperties}>
            Live charts, seven asset classes, an economic calendar and paper trading, right in your browser.
          </p>
          <div className="tour-actions tour-flip-in" style={{ '--i': 3 } as React.CSSProperties}>
            <button className="btn primary" onClick={onClose}>
              Skip to terminal
            </button>
            <a className="btn ghost" href="#tour-charts">
              Take the tour
            </a>
          </div>
          <div className="tour-scroll-cue" aria-hidden="true">
            <span className="cue-arrow cue-a" />
            <span className="cue-arrow cue-b" />
            <span>Scroll: each picture flips between two frames</span>
          </div>
        </div>
      </section>

      {SECTIONS.map((s, i) => {
        const Art = s.art;
        return (
          <section key={s.id} id={`tour-${s.id}`} className={`tour-section tour-feature ${i % 2 ? 'flip-side' : ''}`}>
            <div className="tour-copy">
              <span className="tour-num tour-flip-in">{String(i + 1).padStart(2, '0')}</span>
              <h2 className="tour-flip-in" style={{ '--i': 1 } as React.CSSProperties}>
                {s.title}
              </h2>
              <p className="tour-flip-in" style={{ '--i': 2 } as React.CSSProperties}>
                {s.body}
              </p>
              <ul className="tour-points tour-flip-in" style={{ '--i': 3 } as React.CSSProperties}>
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <div className="tour-stat tour-flip-in" style={{ '--i': 4 } as React.CSSProperties}>
                <b>{s.stat.value}</b>
                <span>{s.stat.label}</span>
              </div>
            </div>
            <figure className="flip-card">
              <div className="flip-card-page">
                <Art />
                <span className="flip-corner" aria-hidden="true" />
              </div>
              <figcaption>
                <FlipCaption level={level} />
              </figcaption>
            </figure>
          </section>
        );
      })}

      <section className="tour-section tour-end">
        <h2 className="tour-flip-in">Ready when you are</h2>
        <p className="tour-flip-in" style={{ '--i': 1 } as React.CSSProperties}>
          Open the terminal now. You can come back to this tour from the top bar anytime.
        </p>
        <div className="tour-actions tour-flip-in" style={{ '--i': 2 } as React.CSSProperties}>
          <button className="btn primary" onClick={onClose}>
            Open the terminal
          </button>
          {!signedIn && (
            <button className="btn ghost" onClick={onRegister}>
              Create a free account
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
