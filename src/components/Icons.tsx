import type { ReactNode } from 'react';
import type { ChartLayout, ChartType } from '../types';

function Svg({ size = 16, children, sw = 1.6 }: { size?: number; children: ReactNode; sw?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const FullscreenIcon = ({ exit = false, size }: { exit?: boolean; size?: number }) => (
  <Svg size={size}>
    {exit ? <path d="M7 3v4H3M13 3v4h4M7 17v-4H3M13 17v-4h4" /> : <path d="M3 7V3h4M17 7V3h-4M3 13v4h4M17 13v4h-4" />}
  </Svg>
);

export const FocusIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <rect x="2.5" y="4" width="15" height="12" rx="2" />
    <path d="M6 4v12" opacity="0.45" />
    <path d="M14 4v12" opacity="0.45" />
    <path d="M8.5 10h3" />
  </Svg>
);

export const CameraIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="M3 7a2 2 0 012-2h1.5l1.2-1.6h4.6L13.5 5H15a2 2 0 012 2v7a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
    <circle cx="10" cy="10.5" r="3" />
  </Svg>
);

export const ReplayIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="M4 4v4h4" />
    <path d="M4.6 8A6 6 0 1110 16" />
    <path d="M9 7.5v5l3.5-2.5z" fill="currentColor" stroke="none" />
  </Svg>
);

export const CompareIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="M2.5 14l4-4 3 2.5 6-6.5" />
    <path d="M2.5 10.5l4 2 3-4 3 3 5-3" opacity="0.55" strokeDasharray="2 2" />
    <path d="M15.5 3h2v2" />
  </Svg>
);

export const HelpIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <circle cx="10" cy="10" r="7.5" />
    <path d="M7.8 7.8a2.3 2.3 0 114 1.6c-.8.6-1.8 1.1-1.8 2.3" />
    <path d="M10 14.4h.01" strokeWidth="2.2" />
  </Svg>
);

export const UndoIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="M7 12L3 8l4-4" />
    <path d="M17 16v-4a4 4 0 00-4-4H3" />
  </Svg>
);

export const RedoIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="M13 12l4-4-4-4" />
    <path d="M3 16v-4a4 4 0 014-4h10" />
  </Svg>
);

export const PencilIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="M3 17l1-4L13.5 3.5a2 2 0 013 3L7 16z" />
    <path d="M12 5l3 3" />
  </Svg>
);

export function LayoutIcon({ layout, size }: { layout: ChartLayout; size?: number }) {
  return (
    <Svg size={size} sw={1.5}>
      <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
      {layout === '2' && <path d="M10 3.5v13" />}
      {layout === '4' && <path d="M10 3.5v13M2.5 10h15" />}
    </Svg>
  );
}

export function ChartTypeIcon({ type, size = 16 }: { type: ChartType; size?: number }) {
  switch (type) {
    case 'hollow':
      return (
        <Svg size={size}>
          <path d="M6 2.5v3M6 13.5v4M14 4v2.5M14 12.5v3" />
          <rect x="4" y="5.5" width="4" height="8" rx="0.6" />
          <rect x="12" y="6.5" width="4" height="6" rx="0.6" />
        </Svg>
      );
    case 'bars':
      return (
        <Svg size={size}>
          <path d="M6 3v14M3.5 6H6M6 13h2.5M14 5v11M11.5 13H14M14 7.5h2.5" />
        </Svg>
      );
    case 'heikin':
      return (
        <Svg size={size}>
          <path d="M6 3v14M14 3v14" opacity="0.5" />
          <rect x="4" y="6" width="4" height="7" rx="0.6" fill="currentColor" fillOpacity="0.35" />
          <rect x="12" y="5" width="4" height="6" rx="0.6" fill="currentColor" fillOpacity="0.35" />
          <path d="M2 15c4-1 8-5 16-9" strokeDasharray="1.5 2" />
        </Svg>
      );
    case 'line':
      return (
        <Svg size={size}>
          <path d="M2.5 14.5l4.5-5 3.5 3 6.5-8" />
        </Svg>
      );
    case 'area':
      return (
        <Svg size={size}>
          <path d="M2.5 14.5l4.5-5 3.5 3 6.5-8V17h-14.5z" fill="currentColor" fillOpacity="0.22" />
        </Svg>
      );
    case 'baseline':
      return (
        <Svg size={size}>
          <path d="M2 10h16" strokeDasharray="2 2" opacity="0.6" />
          <path d="M2.5 13l3.5-1.5L9 6l3.5 7 5-6" />
        </Svg>
      );
    default:
      return (
        <Svg size={size}>
          <path d="M6 2.5v3M6 13.5v4M14 4v2.5M14 12.5v3" />
          <rect x="4" y="5.5" width="4" height="8" rx="0.6" fill="currentColor" fillOpacity="0.85" />
          <rect x="12" y="6.5" width="4" height="6" rx="0.6" />
        </Svg>
      );
  }
}
