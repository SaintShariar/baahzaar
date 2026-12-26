import type { Tool } from '../types';

type Props = {
  tool: Tool;
  magnet: boolean;
  canUndo: boolean;
  canRedo: boolean;
  drawingCount: number;
  mobileOpen?: boolean;
  floating?: boolean;
  objectsOpen?: boolean;
  onTool: (t: Tool) => void;
  onToggleMagnet: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleObjects: () => void;
  onClear: () => void;
  onCloseMobile?: () => void;
};

const TOOLS: { value: Tool; title: string; icon: React.ReactNode }[] = [
  {
    value: 'cursor',
    title: 'Crosshair (Esc)',
    icon: <path d="M14 3v22M3 14h22" strokeLinecap="round" />,
  },
  {
    value: 'trend',
    title: 'Trend line',
    icon: (
      <>
        <path d="M6 22L22 6" />
        <circle cx="6" cy="22" r="2.5" fill="var(--bg)" />
        <circle cx="22" cy="6" r="2.5" fill="var(--bg)" />
      </>
    ),
  },
  {
    value: 'ray',
    title: 'Ray',
    icon: (
      <>
        <path d="M6 22L24 6" />
        <circle cx="6" cy="22" r="2.5" fill="var(--bg)" />
        <path d="M20 4l4 2-3 3" />
      </>
    ),
  },
  {
    value: 'hline',
    title: 'Horizontal line',
    icon: (
      <>
        <path d="M3 14h22" />
        <circle cx="14" cy="14" r="2.5" fill="var(--bg)" />
      </>
    ),
  },
  {
    value: 'vline',
    title: 'Vertical line',
    icon: (
      <>
        <path d="M14 3v22" />
        <circle cx="14" cy="14" r="2.5" fill="var(--bg)" />
      </>
    ),
  },
  {
    value: 'fib',
    title: 'Fib retracement',
    icon: (
      <>
        <path d="M4 6h20M4 11h20M4 17h20M4 22h20" strokeLinecap="round" />
        <path d="M6 22L22 6" strokeDasharray="2 2" opacity="0.65" />
      </>
    ),
  },
  {
    value: 'channel',
    title: 'Parallel channel',
    icon: (
      <>
        <path d="M4 19L19 5M9 23L24 9" strokeLinecap="round" />
        <path d="M6.5 21L21.5 7" strokeDasharray="2 2" opacity="0.55" />
      </>
    ),
  },
  {
    value: 'rect',
    title: 'Rectangle / zone',
    icon: <rect x="5" y="7" width="18" height="14" rx="2" fill="currentColor" fillOpacity="0.14" />,
  },
  {
    value: 'range',
    title: 'Price range',
    icon: (
      <>
        <rect x="6" y="8" width="16" height="12" rx="1" fill="currentColor" fillOpacity="0.12" />
        <path d="M6 20L22 8" />
      </>
    ),
  },
  {
    value: 'long',
    title: 'Long position (R:R)',
    icon: (
      <>
        <rect x="5" y="5" width="18" height="9" fill="#00f5a0" fillOpacity="0.22" stroke="#00f5a0" />
        <rect x="5" y="14" width="18" height="8" fill="#ff3d71" fillOpacity="0.22" stroke="#ff3d71" />
      </>
    ),
  },
  {
    value: 'short',
    title: 'Short position (R:R)',
    icon: (
      <>
        <rect x="5" y="5" width="18" height="8" fill="#ff3d71" fillOpacity="0.22" stroke="#ff3d71" />
        <rect x="5" y="13" width="18" height="9" fill="#00f5a0" fillOpacity="0.22" stroke="#00f5a0" />
      </>
    ),
  },
  {
    value: 'text',
    title: 'Text note',
    icon: <path d="M6 7h16M14 7v15M10 22h8" strokeLinecap="round" />,
  },
  {
    value: 'ruler',
    title: 'Measure',
    icon: (
      <>
        <path d="M5 20L20 5l3 3L8 23z" />
        <path d="M9 16l2 2M12 13l2 2M15 10l2 2" />
      </>
    ),
  },
  {
    value: 'alert',
    title: 'Set alert on chart',
    icon: <path d="M9 18v-5a5 5 0 0110 0v5l2 2.5H7L9 18zM12 23a2 2 0 004 0" strokeLinejoin="round" />,
  },
];

export default function Toolbar(props: Props) {
  const { tool, magnet, canUndo, canRedo, drawingCount, mobileOpen = false, floating = false, objectsOpen = false } = props;
  return (
    <aside className={`toolbar ${mobileOpen ? 'mobile-open' : ''} ${floating ? 'floating' : ''}`} aria-label="Drawing tools">
      {TOOLS.map((t) => (
        <button
          key={t.value}
          className={`tool ${tool === t.value ? 'selected' : ''}`}
          data-tip={t.title}
          data-tip-side={floating ? 'right' : undefined}
          aria-label={t.title}
          aria-pressed={tool === t.value}
          onClick={() => {
            props.onTool(tool === t.value ? 'cursor' : t.value);
            props.onCloseMobile?.();
          }}
        >
          <svg width="20" height="20" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.7">
            {t.icon}
          </svg>
        </button>
      ))}
      <div className="toolbar-sep" />
      <button
        className={`tool ${magnet ? 'selected' : ''}`}
        data-tip={magnet ? 'Magnet on: snaps to OHLC (Shift+M)' : 'Magnet: snap to OHLC (Shift+M)'}
        aria-label="Magnet mode"
        aria-pressed={magnet}
        onClick={props.onToggleMagnet}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M6 4v8a6 6 0 0012 0V4M6 8h4M14 8h4" strokeLinecap="round" />
        </svg>
      </button>
      <button className="tool" data-tip="Undo (Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={props.onUndo}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M9 14L4 9l5-5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 20v-7a4 4 0 00-4-4H4" strokeLinecap="round" />
        </svg>
      </button>
      <button className="tool" data-tip="Redo (Ctrl+Y)" aria-label="Redo" disabled={!canRedo} onClick={props.onRedo}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M15 14l5-5-5-5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 20v-7a4 4 0 014-4h12" strokeLinecap="round" />
        </svg>
      </button>
      <button
        className={`tool tool-count ${objectsOpen ? 'selected' : ''}`}
        data-tip={`Drawings list (${drawingCount})`}
        aria-label="Manage drawings"
        aria-pressed={objectsOpen}
        onClick={props.onToggleObjects}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" strokeLinejoin="round" />
        </svg>
        {drawingCount > 0 && <span className="tool-badge">{drawingCount}</span>}
      </button>
      <button
        className="tool"
        data-tip="Delete all drawings (undoable)"
        aria-label="Delete all drawings"
        disabled={drawingCount === 0}
        onClick={() => {
          props.onClear();
          props.onCloseMobile?.();
        }}
      >
        <svg width="19" height="19" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M7 9h14M11 9V6.5h6V9M9 9l1 13h8l1-13M12.5 12.5v6M15.5 12.5v6" />
        </svg>
      </button>
    </aside>
  );
}
