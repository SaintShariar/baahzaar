import type { Panel } from '../hooks';

type Props = {
  panel: Panel | null;
  alertCount: number;
  positionCount: number;
  calendarOpen: boolean;
  onPanel: (p: Panel) => void;
  onClosePanel?: () => void;
  onToggleCalendar: () => void;
};

const ITEMS: { id: Panel; label: string; shortLabel: string; icon: React.ReactNode }[] = [
  {
    id: 'watchlist',
    label: 'Watchlist',
    shortLabel: 'Markets',
    icon: <path d="M5 7h18M5 14h18M5 21h12" strokeLinecap="round" />,
  },
  {
    id: 'trade',
    label: 'Trade',
    shortLabel: 'Trade',
    icon: <path d="M4 20l6-6 4 4 10-10M17 8h7v7" strokeLinecap="round" strokeLinejoin="round" />,
  },
  {
    id: 'research',
    label: 'Screener, News, Depth & Ideas',
    shortLabel: 'Hub',
    icon: (
      <>
        <circle cx="12" cy="12" r="7" />
        <path d="M17.5 17.5L23 23M12 8v8M8 12h8" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'alerts',
    label: 'Alerts',
    shortLabel: 'Alerts',
    icon: <path d="M9 18v-5a5 5 0 0110 0v5l2 2.5H7L9 18zM12 23a2 2 0 004 0" strokeLinejoin="round" />,
  },
  {
    id: 'loans',
    label: 'Loans & mortgages',
    shortLabel: 'Loans',
    icon: <path d="M4 13L14 5l10 8M7 11v12h14V11M11 21l6-6M11.5 15.5h.01M16.5 20.5h.01" strokeLinecap="round" strokeLinejoin="round" />,
  },
];

export default function RightRail({ panel, alertCount, positionCount, calendarOpen, onPanel, onClosePanel, onToggleCalendar }: Props) {
  const badges: Record<Panel, number> = { watchlist: 0, alerts: alertCount, trade: positionCount, research: 0, loans: 0 };
  const chartOn = panel === null && !calendarOpen;
  return (
    <nav className="rail" aria-label="Panels">
      <button
        className={`rail-btn rail-chart-btn ${chartOn ? 'on' : ''}`}
        aria-label="Chart"
        aria-pressed={chartOn}
        onClick={() => onClosePanel?.()}
      >
        <svg width="22" height="22" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M6 21V13M12 21V7M18 21V15M24 21V9" strokeLinecap="round" />
        </svg>
        <span className="rail-label">Chart</span>
      </button>
      {ITEMS.map((item) => (
        <button
          key={item.id}
          className={`rail-btn ${panel === item.id ? 'on' : ''}`}
          data-tip={item.label}
          data-tip-side="left"
          aria-label={item.label}
          aria-pressed={panel === item.id}
          onClick={() => onPanel(item.id)}
        >
          <span className="rail-icon-wrap">
            <svg width="23" height="23" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.65">
              {item.icon}
            </svg>
            {badges[item.id] > 0 && <span className="rail-badge">{badges[item.id]}</span>}
          </span>
          <span className="rail-label">{item.shortLabel}</span>
        </button>
      ))}
      <button
        className={`rail-btn rail-calendar-btn ${calendarOpen ? 'on' : ''}`}
        data-tip="Economic calendar"
        data-tip-side="left"
        aria-label="Economic calendar"
        aria-pressed={calendarOpen}
        onClick={onToggleCalendar}
      >
        <span className="rail-icon-wrap">
          <svg width="23" height="23" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.65">
            <rect x="4.5" y="6.5" width="19" height="17" rx="3.5" />
            <path d="M4.5 12h19M10 4.5v4M18 4.5v4" strokeLinecap="round" />
            <path d="M9 16.5h2M13 16.5h2M17 16.5h2M9 20h2M13 20h2" strokeLinecap="round" />
          </svg>
        </span>
        <span className="rail-label">Calendar</span>
      </button>
    </nav>
  );
}
