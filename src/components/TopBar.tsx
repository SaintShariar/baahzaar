import { useCallback, useEffect, useRef, useState } from 'react';
import { CHART_TYPES, INDICATORS, INTERVALS, type ChartLayout, type ChartType, type FlipMotion, type IndicatorKey, type Interval } from '../types';
import type { Mode } from '../api/market';
import { displaySymbol, symbolColor, symbolInitial } from '../format';
import { useConnection } from '../hooks';
import { useAuth } from '../state/auth';
import { THEMES, type Theme } from '../theme';
import Brand from './Brand';
import { DownloadIcon } from './DownloadsDialog';
import { CalendarIcon } from './EconomicCalendar';
import { CameraIcon, ChartTypeIcon, CompareIcon, FocusIcon, FullscreenIcon, HelpIcon, LayoutIcon, ReplayIcon } from './Icons';

type Props = {
  symbol: string;
  interval: Interval;
  chartType: ChartType;
  indicators: Record<IndicatorKey, boolean>;
  mode: Mode;
  theme: Theme;
  flipMotion: FlipMotion;
  reducedMotion: boolean;
  layout: ChartLayout;
  syncCrosshair: boolean;
  compareCount: number;
  zen: boolean;
  fullscreen: boolean;
  replay: boolean;
  toolsOpen: boolean;
  calendarOpen: boolean;
  onToggleCalendar: () => void;
  onOpenSearch: () => void;
  onInterval: (i: Interval) => void;
  onChartType: (t: ChartType) => void;
  onToggleIndicator: (k: IndicatorKey) => void;
  onSetTheme: (theme: Theme) => void;
  onOpenTour: () => void;
  onOpenDownloads: () => void;
  onFlipMotion: (m: FlipMotion) => void;
  onLayout: (l: ChartLayout) => void;
  onToggleSync: () => void;
  onCompare: () => void;
  onReplay: () => void;
  onScreenshot: () => void;
  onToggleZen: () => void;
  onToggleFullscreen: () => void;
  onShowHelp: () => void;
  onToggleTools: () => void;
  onResetAccount: () => void;
};

const FLIP_LEVELS: { value: FlipMotion; label: string; hint: string }[] = [
  { value: 'off', label: 'Off', hint: 'No stepped motion' },
  { value: 'subtle', label: 'Subtle', hint: 'Light two-pose flips on lists and prices' },
  { value: 'full', label: 'Full', hint: 'Flipbook: rows, headers, icons and digits snap between two poses as you scroll' },
];

const TourIcon = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M4 3.5h8.5L16 7v9.5H4z" strokeLinejoin="round" />
    <path d="M12.5 3.5V7H16M7 10.5h6M7 13.5h4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function useClickOutside(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);
  return ref;
}

type DropdownProps = {
  label: React.ReactNode;
  align?: 'left' | 'right';
  buttonClass?: string;
  ariaLabel?: string;
  children: (close: () => void) => React.ReactNode;
};

function Dropdown({ label, align = 'left', buttonClass = 'tb-btn', ariaLabel, children }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const btnRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const ref = useClickOutside(close);

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && btnRef.current) {
        const rect = btnRef.current.getBoundingClientRect();
        const width = Math.min(240, window.innerWidth - 16);
        const top = Math.min(rect.bottom + 6, window.innerHeight - 160);
        const left = align === 'right'
          ? Math.max(8, rect.right - width)
          : Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
        setPos({ position: 'fixed', top, left, width: 'auto', minWidth: Math.min(220, window.innerWidth - 16), maxWidth: width });
      }
      return next;
    });
  };

  return (
    <div className="dropdown" ref={ref}>
      <button
        ref={btnRef}
        className={`${buttonClass} ${open ? 'active' : ''}`}
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={toggle}
      >
        {label}
      </button>
      {open && (
        <div className={`dropdown-menu ${align}`} style={pos}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export default function TopBar(props: Props) {
  const { symbol, interval, chartType, indicators, mode, theme, toolsOpen } = props;
  const themeInfo = THEMES.find((t) => t.value === theme) ?? THEMES[0];
  const { user, openAuth, logout } = useAuth();
  const connection = useConnection();
  const activeCount = INDICATORS.filter((i) => indicators[i.key]).length;
  const economic = symbol.startsWith('FRED:');
  const shortChartLabel = CHART_TYPES.find((c) => c.value === chartType)?.label ?? 'Candles';
  const { layout, flipMotion } = props;

  return (
    <header className="topbar">
      <div className="tb-primary">
        <Brand />

        <div className="divider desktop-only" />

        <button className="tb-btn symbol-btn" onClick={props.onOpenSearch} title="Symbol search">
          <span className="coin" style={{ background: symbolColor(symbol) }}>
            {symbolInitial(symbol)}
          </span>
          <span className="symbol-label">{displaySymbol(symbol)}</span>
          <svg width="15" height="15" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7">
            <circle cx="8" cy="8" r="5" />
            <path d="M12 12l4 4" />
          </svg>
        </button>

        <div className="spacer tb-mobile-spacer" />

        <div className="tb-right">
          <button
            className={`tb-btn tb-calendar ${props.calendarOpen ? 'on' : ''}`}
            onClick={props.onToggleCalendar}
            aria-pressed={props.calendarOpen}
            aria-label="Economic calendar"
            title="Economic calendar"
          >
            <CalendarIcon size={17} />
            <span className="tb-calendar-label">Calendar</span>
          </button>

          <button className="tb-btn tb-tour" onClick={props.onOpenTour} aria-label="Tour" title="Take the tour">
            <TourIcon />
            <span className="tb-tour-label">Tour</span>
          </button>

          <button className="tb-btn tb-downloads" onClick={props.onOpenDownloads} aria-label="Download the desktop app" title="Download Baazaar Connect for desktop">
            <DownloadIcon size={17} />
            <span className="tb-downloads-label">Download</span>
          </button>

          <Dropdown
            align="right"
            buttonClass={`tb-btn fx-toggle ${theme !== 'clean' ? 'on' : ''}`}
            ariaLabel="Effects"
            label={
              <>
                <span className="fx-spark" aria-hidden="true" />
                <span className="fx-label">{themeInfo.label}</span>
              </>
            }
          >
            {(close) => (
              <>
                <div className="menu-label">Theme</div>
                <div className="menu-segment theme-segment" role="radiogroup" aria-label="Theme">
                  {THEMES.map((t) => (
                    <button
                      key={t.value}
                      role="radio"
                      title={t.hint}
                      aria-checked={theme === t.value}
                      className={theme === t.value ? 'on' : ''}
                      onClick={() => props.onSetTheme(t.value)}
                    >
                      <span className={`theme-swatch sw-${t.value}`} aria-hidden="true" />
                      {t.label}
                    </button>
                  ))}
                </div>
                <p className="menu-note">{themeInfo.hint}</p>
                <div className="menu-label">Flip motion</div>
                <div className="menu-segment" role="radiogroup" aria-label="Flip motion">
                  {FLIP_LEVELS.map((l) => (
                    <button
                      key={l.value}
                      role="radio"
                      title={l.hint}
                      aria-checked={flipMotion === l.value}
                      className={flipMotion === l.value ? 'on' : ''}
                      onClick={() => props.onFlipMotion(l.value)}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
                <p className="menu-note">
                  {props.reducedMotion
                    ? 'Your system asks for reduced motion, so flips stay off.'
                    : FLIP_LEVELS.find((l) => l.value === flipMotion)?.hint}
                </p>
                <div className="menu-sep" />
                <button
                  className="menu-item with-icon"
                  onClick={() => {
                    close();
                    props.onOpenTour();
                  }}
                >
                  <TourIcon />
                  Take the tour
                </button>
              </>
            )}
          </Dropdown>

          <div
            className={`mode ${connection === 'open' ? mode : 'offline'}`}
            title={
              connection !== 'open'
                ? 'Connection to Baahzaar lost. Reconnecting…'
                : mode === 'live'
                  ? 'Streaming real-time data'
                  : 'Exchange unreachable, showing simulated data'
            }
          >
            <span className="mode-dot" />
            <span className="mode-text">{connection !== 'open' ? 'Syncing' : mode === 'live' ? 'Live' : 'Demo'}</span>
          </div>

          {user ? (
            <Dropdown
              align="right"
              buttonClass="avatar-btn"
              ariaLabel="Account menu"
              label={
                <span className="avatar" style={{ background: symbolColor(user.email) }}>
                  {initials(user.name)}
                </span>
              }
            >
              {(close) => (
                <>
                  <div className="menu-user">
                    <span className="avatar lg" style={{ background: symbolColor(user.email) }}>
                      {initials(user.name)}
                    </span>
                    <div>
                      <div className="strong">
                        {user.name}
                        {user.isGuest && <span className="guest-badge">Guest</span>}
                      </div>
                      <div className="muted small">{user.isGuest ? 'Not saved to an account yet' : user.email}</div>
                    </div>
                  </div>
                  <div className="menu-sep" />
                  {user.isGuest && (
                    <button
                      className="menu-item strong"
                      onClick={() => {
                        close();
                        openAuth('register');
                      }}
                    >
                      Save account (keep your trades)
                    </button>
                  )}
                  <button
                    className="menu-item"
                    onClick={() => {
                      close();
                      props.onResetAccount();
                    }}
                  >
                    Reset paper account
                  </button>
                  <button
                    className="menu-item"
                    onClick={() => {
                      close();
                      if (user.isGuest && !window.confirm('Leave guest mode? Your guest trades will be lost unless you save an account first.')) return;
                      logout();
                    }}
                  >
                    {user.isGuest ? 'Leave guest mode' : 'Sign out'}
                  </button>
                </>
              )}
            </Dropdown>
          ) : (
            <div className="auth-btns">
              <button className="tb-btn signin-btn" onClick={() => openAuth('login')}>
                Sign in
              </button>
              <button className="btn primary sm" onClick={() => openAuth('register')}>
                Start
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="divider desktop-only" />

      <div className="tb-controls">
        <div className="intervals" title={economic ? 'Economic series are published at a fixed frequency' : undefined}>
          {INTERVALS.map((i) => (
            <button
              key={i.value}
              disabled={economic}
              className={`tb-btn interval-btn ${interval === i.value && !economic ? 'selected' : ''}`}
              onClick={() => props.onInterval(i.value)}
            >
              {i.label}
            </button>
          ))}
        </div>

        <div className="divider" />

        <Dropdown
          ariaLabel={`Chart type: ${shortChartLabel}`}
          label={
            <>
              <ChartTypeIcon type={chartType} />
              <span className="ct-label">{shortChartLabel}</span> <span className="caret">▾</span>
            </>
          }
        >
          {(close) =>
            CHART_TYPES.map((c) => (
              <button
                key={c.value}
                className={`menu-item with-icon ${chartType === c.value ? 'selected' : ''}`}
                onClick={() => {
                  props.onChartType(c.value);
                  close();
                }}
              >
                <ChartTypeIcon type={c.value} />
                {c.label}
              </button>
            ))
          }
        </Dropdown>

        <Dropdown
          label={
            <>
              <i className="fx">ƒx</i>
              <span className="ind-label">Indicators</span>
              {activeCount ? <span className="badge">{activeCount}</span> : null}
            </>
          }
        >
          {() =>
            INDICATORS.map((i) => (
              <label key={i.key} className="menu-item check">
                <input type="checkbox" checked={indicators[i.key]} onChange={() => props.onToggleIndicator(i.key)} />
                <span className="legend-dot" style={{ background: i.color }} />
                {i.label}
              </label>
            ))
          }
        </Dropdown>

        <button
          className={`tb-btn ${props.compareCount ? 'selected' : ''}`}
          onClick={props.onCompare}
          data-tip="Compare another symbol (percent scale)"
          data-tip-side="bottom"
          aria-label="Compare symbol"
        >
          <CompareIcon />
          <span className="ind-label">Compare</span>
          {props.compareCount ? <span className="badge">{props.compareCount}</span> : null}
        </button>

        <div className="divider" />

        <div className="tb-chart-actions">
          <Dropdown ariaLabel="Chart layout" buttonClass="tb-btn tb-icon" label={<LayoutIcon layout={layout} />}>
            {(close) => (
              <>
                <div className="menu-label">Layout</div>
                <div className="layout-picker">
                  {(['1', '2', '4'] as ChartLayout[]).map((l) => (
                    <button
                      key={l}
                      className={`layout-opt ${layout === l ? 'on' : ''}`}
                      aria-pressed={layout === l}
                      onClick={() => {
                        props.onLayout(l);
                        close();
                      }}
                    >
                      <LayoutIcon layout={l} size={22} />
                      <span>{l === '1' ? 'Single' : l === '2' ? 'Side by side' : 'Grid'}</span>
                    </button>
                  ))}
                </div>
                <label className="menu-item check">
                  <input type="checkbox" checked={props.syncCrosshair} onChange={props.onToggleSync} />
                  Sync crosshair across charts
                </label>
              </>
            )}
          </Dropdown>
          <button className={`tb-btn tb-icon ${props.replay ? 'selected' : ''}`} aria-label="Bar replay" aria-pressed={props.replay} data-tip="Bar replay (Shift+R)" data-tip-side="bottom" onClick={props.onReplay}>
            <ReplayIcon />
          </button>
          <button className="tb-btn tb-icon" aria-label="Save chart image" data-tip="Save chart as PNG (Shift+S)" data-tip-side="bottom" onClick={props.onScreenshot}>
            <CameraIcon />
          </button>
          <button className={`tb-btn tb-icon ${props.zen ? 'selected' : ''}`} aria-label="Focus mode" aria-pressed={props.zen} data-tip="Focus mode (Shift+Z)" data-tip-side="bottom" onClick={props.onToggleZen}>
            <FocusIcon />
          </button>
          <button className="tb-btn tb-icon" aria-label="Fullscreen chart" data-tip="Fullscreen (Shift+F)" data-tip-side="bottom" onClick={props.onToggleFullscreen}>
            <FullscreenIcon exit={props.fullscreen} />
          </button>
          <button className="tb-btn tb-icon desktop-only" aria-label="Keyboard shortcuts" data-tip="Shortcuts (?)" data-tip-side="bottom" onClick={props.onShowHelp}>
            <HelpIcon />
          </button>
        </div>

        <button
          className={`tb-btn mobile-tools-btn ${toolsOpen ? 'selected' : ''}`}
          onClick={props.onToggleTools}
          aria-pressed={toolsOpen}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 20l16-16M14 4h6v6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Tools
        </button>
      </div>
    </header>
  );
}
