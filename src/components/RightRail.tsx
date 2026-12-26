import type { Panel } from '../hooks';
import FlipIcon, { type FlipIconName } from './FlipIcons';

type Props = {
  panel: Panel | null;
  alertCount: number;
  positionCount: number;
  calendarOpen: boolean;
  onPanel: (p: Panel) => void;
  onClosePanel?: () => void;
  onToggleCalendar: () => void;
};

const ITEMS: { id: Panel; label: string; shortLabel: string; icon: FlipIconName }[] = [
  { id: 'watchlist', label: 'Watchlist', shortLabel: 'Markets', icon: 'markets' },
  { id: 'details', label: 'Symbol details', shortLabel: 'Details', icon: 'details' },
  { id: 'trade', label: 'Trade', shortLabel: 'Trade', icon: 'trade' },
  { id: 'research', label: 'Screener, News, Depth & Ideas', shortLabel: 'Hub', icon: 'globe' },
  { id: 'alerts', label: 'Alerts', shortLabel: 'Alerts', icon: 'bell' },
  { id: 'loans', label: 'Loans & mortgages', shortLabel: 'Loans', icon: 'house' },
];

export default function RightRail({ panel, alertCount, positionCount, calendarOpen, onPanel, onClosePanel, onToggleCalendar }: Props) {
  const badges: Record<Panel, number> = { watchlist: 0, details: 0, alerts: alertCount, trade: positionCount, research: 0, loans: 0 };
  const chartOn = panel === null && !calendarOpen;
  return (
    <nav className="rail" aria-label="Panels">
      <button
        className={`rail-btn rail-chart-btn ${chartOn ? 'on' : ''}`}
        aria-label="Chart"
        aria-pressed={chartOn}
        onClick={() => onClosePanel?.()}
      >
        <span className="rail-icon-wrap">
          <FlipIcon name="chart" size={22} strokeWidth={1.7} />
        </span>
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
          <span className="rail-icon-wrap" key={badges[item.id]}>
            <FlipIcon name={item.icon} />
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
          <FlipIcon name="calendar" />
        </span>
        <span className="rail-label">Calendar</span>
      </button>
    </nav>
  );
}
