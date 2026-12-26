import type { ReactNode } from 'react';

/** Original two-frame line icons. Frame B shows only while the flip animation runs. */
type Frames = { a: ReactNode; b: ReactNode };

export type FlipIconName = 'chart' | 'markets' | 'trade' | 'globe' | 'bell' | 'house' | 'calendar' | 'details';

const ICONS: Record<FlipIconName, Frames> = {
  chart: {
    a: <path d="M6 21V13M12 21V7M18 21V15M24 21V9" strokeLinecap="round" />,
    b: <path d="M6 21V9M12 21V14M18 21V6M24 21V12" strokeLinecap="round" />,
  },
  markets: {
    a: (
      <>
        <path d="M5 7h18M5 14h18M5 21h12" strokeLinecap="round" />
        <path d="M21 19l2 2 2-4" strokeLinecap="round" strokeLinejoin="round" opacity="0" />
      </>
    ),
    b: (
      <>
        <path d="M5 7h12M5 14h18M5 21h18" strokeLinecap="round" />
        <path d="M20 5l2-2 2 2" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
  trade: {
    a: <path d="M4 20l6-6 4 4 10-10M17 8h7v7" strokeLinecap="round" strokeLinejoin="round" />,
    b: <path d="M4 18l6-8 4 6 10-11M17 5h7v7" strokeLinecap="round" strokeLinejoin="round" />,
  },
  globe: {
    a: (
      <>
        <circle cx="13" cy="13" r="8" />
        <ellipse cx="11" cy="13" rx="3.4" ry="8" />
        <path d="M5.5 10h15M5.5 16h15M19 19l4.5 4.5" strokeLinecap="round" />
      </>
    ),
    b: (
      <>
        <circle cx="13" cy="13" r="8" />
        <ellipse cx="15" cy="13" rx="3.4" ry="8" />
        <path d="M5.5 10h15M5.5 16h15M19 19l4.5 4.5" strokeLinecap="round" />
      </>
    ),
  },
  bell: {
    a: (
      <g transform="rotate(-12 14 5)">
        <path d="M9 18v-5a5 5 0 0110 0v5l2 2.5H7L9 18z" strokeLinejoin="round" />
        <path d="M12 23a2 2 0 004 0" />
      </g>
    ),
    b: (
      <g transform="rotate(12 14 5)">
        <path d="M9 18v-5a5 5 0 0110 0v5l2 2.5H7L9 18z" strokeLinejoin="round" />
        <path d="M12 23a2 2 0 004 0" />
        <path d="M5 9.5l-1.5-1M23 9.5l1.5-1" strokeLinecap="round" />
      </g>
    ),
  },
  house: {
    a: <path d="M4 13L14 5l10 8M7 11v12h14V11M11 21l6-6M11.5 15.5h.01M16.5 20.5h.01" strokeLinecap="round" strokeLinejoin="round" />,
    b: (
      <>
        <path d="M4 12L14 4l10 8M7 11v12h14V11M11 21l6-6M11.5 15.5h.01M16.5 20.5h.01" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M19 4.5v3" strokeLinecap="round" />
      </>
    ),
  },
  details: {
    a: (
      <>
        <rect x="6" y="5" width="16" height="18" rx="2.5" />
        <path d="M10 11h8M10 15h8M10 19h5" strokeLinecap="round" />
      </>
    ),
    b: (
      <>
        <rect x="6" y="5" width="16" height="18" rx="2.5" />
        <path d="M10 11h6M10 15h8M10 19h7" strokeLinecap="round" />
      </>
    ),
  },
  calendar: {
    a: (
      <>
        <rect x="4.5" y="6.5" width="19" height="17" rx="3.5" />
        <path d="M4.5 12h19M10 4.5v4M18 4.5v4" strokeLinecap="round" />
        <path d="M9 16.5h2M13 16.5h2M17 16.5h2M9 20h2M13 20h2" strokeLinecap="round" />
      </>
    ),
    b: (
      <>
        <path d="M8 6.5h12a3.5 3.5 0 013.5 3.5v7.5L17.5 23.5H8A3.5 3.5 0 014.5 20V10A3.5 3.5 0 018 6.5z" strokeLinejoin="round" />
        <path d="M4.5 12h19M10 4.5v4M18 4.5v4" strokeLinecap="round" />
        <path d="M17.5 23.5v-4a2 2 0 012-2h4" strokeLinejoin="round" />
        <path d="M9 16.5h2M13 16.5h2" strokeLinecap="round" />
      </>
    ),
  },
};

type Props = { name: FlipIconName; size?: number; className?: string; strokeWidth?: number };

export default function FlipIcon({ name, size = 23, className = '', strokeWidth = 1.65 }: Props) {
  const icon = ICONS[name];
  return (
    <svg
      className={`flip-icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      aria-hidden="true"
    >
      <g className="flip-a">{icon.a}</g>
      <g className="flip-b">{icon.b}</g>
    </svg>
  );
}
