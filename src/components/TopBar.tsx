import { useCallback, useEffect, useRef, useState } from 'react';
import { CHART_TYPES, INDICATORS, INTERVALS, type ChartType, type IndicatorKey, type Interval } from '../types';
import type { Mode } from '../api/market';
import { displaySymbol, symbolColor, symbolInitial } from '../format';
import { useConnection } from '../hooks';
import { useAuth } from '../state/auth';
import Brand from './Brand';
import { CalendarIcon } from './EconomicCalendar';

type FxMode = 'arcade' | 'clean';

type Props = {
  symbol: string;
  interval: Interval;
  chartType: ChartType;
  indicators: Record<IndicatorKey, boolean>;
  mode: Mode;
  fx: FxMode;
  toolsOpen: boolean;
  calendarOpen: boolean;
  onToggleCalendar: () => void;
  onOpenSearch: () => void;
  onInterval: (i: Interval) => void;
  onChartType: (t: ChartType) => void;
  onToggleIndicator: (k: IndicatorKey) => void;
  onToggleFx: () => void;
  onToggleTools: () => void;
  onResetAccount: () => void;
};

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
  const { symbol, interval, chartType, indicators, mode, fx, toolsOpen } = props;
  const { user, openAuth, logout } = useAuth();
  const connection = useConnection();
  const activeCount = INDICATORS.filter((i) => indicators[i.key]).length;
  const economic = symbol.startsWith('FRED:');
  const shortChartLabel = CHART_TYPES.find((c) => c.value === chartType)?.label ?? 'Candles';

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

          <button
            className={`tb-btn fx-toggle ${fx === 'arcade' ? 'on' : ''}`}
            onClick={props.onToggleFx}
            title={fx === 'arcade' ? 'Arcade chart FX on (click for clean mode)' : 'Clean chart mode (click for Arcade FX)'}
            aria-pressed={fx === 'arcade'}
          >
            <span className="fx-spark" aria-hidden="true" />
            <span>{fx === 'arcade' ? 'HUD' : 'Flat'}</span>
          </button>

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
                      <div className="strong">{user.name}</div>
                      <div className="muted small">{user.email}</div>
                    </div>
                  </div>
                  <div className="menu-sep" />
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
                      logout();
                    }}
                  >
                    Sign out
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

        <Dropdown label={<>{shortChartLabel} <span className="caret">▾</span></>}>
          {(close) =>
            CHART_TYPES.map((c) => (
              <button
                key={c.value}
                className={`menu-item ${chartType === c.value ? 'selected' : ''}`}
                onClick={() => {
                  props.onChartType(c.value);
                  close();
                }}
              >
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
