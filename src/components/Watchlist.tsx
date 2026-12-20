import { useEffect, useRef, useState } from 'react';
import { ASSET_CLASSES, type Spark, type Ticker, type WatchlistTab } from '../types';
import { useFlip, useFlipList, useScrollPose } from '../motion';
import FlipIcon from './FlipIcons';
import FlipNumber from './FlipNumber';
import MarketStatus from './MarketStatus';
import Sparkline from './Sparkline';
import {
  displaySymbol,
  formatPercent,
  formatPrice,
  formatValue,
  formatVolume,
  guessClass,
  quoteCurrency,
  symbolColor,
  symbolInitial,
  unitPrecision,
} from '../format';

type Props = {
  tabs: WatchlistTab[];
  activeTabId: string;
  symbols: string[];
  tickers: Record<string, Ticker>;
  sparks: Record<string, Spark>;
  active: string;
  onSelect: (s: string) => void;
  onRemove: (s: string) => void;
  onAdd: () => void;
  onSelectTab: (id: string) => void;
  onCreateTab: (name: string) => void;
  onDeleteTab: (id: string) => void;
};

const KIND_LABEL: Record<NonNullable<Ticker['kind']>, string> = {
  crypto: 'Spot crypto',
  equity: 'Stock',
  etf: 'ETF / Fund',
  index: 'Index',
  currency: 'Forex',
  future: 'Futures',
  economic: 'Economic series',
};

function rangeLabel(t: Ticker): string {
  if (t.kind === 'economic') return '52-week range';
  if (t.kind === 'crypto') return '24h range';
  return 'Day range';
}

export default function Watchlist(props: Props) {
  const { tabs, activeTabId, symbols, tickers, sparks, active, onSelect, onRemove, onAdd } = props;
  const [addingList, setAddingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const prevPrices = useRef<Record<string, number>>({});
  const listRef = useRef<HTMLDivElement>(null);
  const flip = useFlip();
  useFlipList(listRef, [activeTabId, symbols.length]);
  useScrollPose(listRef);
  useEffect(() => {
    for (const s of symbols) if (tickers[s]) prevPrices.current[s] = tickers[s].last;
  });

  const current = tickers[active];
  const change = current ? current.last - current.open : 0;
  const changePct = current && current.open ? (change / current.open) * 100 : 0;
  const range = current ? current.high - current.low : 0;
  const rangePos = current && range > 0 ? ((current.last - current.low) / range) * 100 : 50;
  const groups = ASSET_CLASSES.map((c) => ({ ...c, symbols: symbols.filter((s) => guessClass(s, tickers[s]) === c.value) })).filter(
    (g) => g.symbols.length,
  );

  const row = (s: string) => {
    const tk = tickers[s];
    const chg = tk ? tk.last - tk.open : 0;
    const pct = tk && tk.open ? (chg / tk.open) * 100 : 0;
    const cls = chg >= 0 ? 'up' : 'down';
    const prev = prevPrices.current[s];
    const flash = tk && prev !== undefined && tk.last !== prev ? (tk.last > prev ? 'flash-up' : 'flash-down') : '';
    const precision = tk ? unitPrecision(tk.unit, tk.last) : 2;
    return (
      <div key={s} className={`wl-row flip-item ${s === active ? 'active' : ''}`} onClick={() => onSelect(s)} title={tk?.name}>
        <span className="wl-symbol">
          <span className="coin small" style={{ background: symbolColor(s) }}>
            {symbolInitial(s)}
          </span>
          <span className="wl-names">
            <span className="wl-ticker">
              {displaySymbol(s)}
              <MarketStatus ticker={tk} compact />
            </span>
            {tk?.name && <span className="wl-name">{tk.name}</span>}
          </span>
        </span>
        <span className="wl-spark">
          <Sparkline spark={sparks[s]} live={tk?.last} up={chg >= 0} title={`${displaySymbol(s)} intraday trend`} />
        </span>
        <span className="wl-price-cell">
          {tk && flip !== 'off' ? (
            <FlipNumber className="wl-price" value={formatValue(tk.last, tk.unit)} />
          ) : (
            <span key={tk?.last} className={`wl-price ${flash}`}>
              {tk ? formatValue(tk.last, tk.unit) : <span className="skeleton" />}
            </span>
          )}
          <span className={`wl-chg ${cls}`}>{tk ? `${chg >= 0 ? '+' : ''}${formatPrice(chg, precision)}` : ''}</span>
        </span>
        <span className={`wl-pct ${cls}`}>{tk ? <span className={`wl-pct-pill ${cls}`}>{formatPercent(pct)}</span> : ''}</span>
        <button
          className="wl-remove"
          aria-label={`Remove ${s} from watchlist`}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(s);
          }}
        >
          ×
        </button>
      </div>
    );
  };

  return (
    <>
      <div className="panel-header">
        <span>Watchlist</span>
        <div className="row-actions">
          <button className="icon-btn" data-tip="New list" aria-label="New watchlist" onClick={() => setAddingList((v) => !v)}>
            ▤
          </button>
          <button className="icon-btn" data-tip="Add symbol" aria-label="Add symbol" onClick={onAdd}>
            +
          </button>
        </div>
      </div>

      <div className="wl-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`wl-tab ${tab.id === activeTabId ? 'on' : ''}`}
            onClick={() => props.onSelectTab(tab.id)}
          >
            {tab.name}
            {tabs.length > 1 && tab.id === activeTabId && (
              <span
                className="wl-tab-del"
                title="Delete list"
                onClick={(e) => {
                  e.stopPropagation();
                  props.onDeleteTab(tab.id);
                }}
              >
                ×
              </span>
            )}
          </button>
        ))}
      </div>

      {addingList && (
        <form
          className="wl-new-form"
          onSubmit={(e) => {
            e.preventDefault();
            const clean = newListName.trim();
            if (clean) {
              props.onCreateTab(clean);
              setNewListName('');
              setAddingList(false);
            }
          }}
        >
          <input
            autoFocus
            placeholder="List name (e.g. Swing)"
            value={newListName}
            maxLength={24}
            onChange={(e) => setNewListName(e.target.value)}
          />
          <button className="btn tiny primary" type="submit">Add</button>
        </form>
      )}

      <div className="wl-columns">
        <span>Symbol</span>
        <span>Trend</span>
        <span>Last</span>
        <span>Chg%</span>
      </div>
      <div className="wl-list" ref={listRef}>
        {groups.map((g) => (
          <section key={g.value} className="wl-group">
            <div className="wl-group-title">
              <span className="pose-glyph" aria-hidden="true" />
              <span className={`class-dot ${g.value}`} />
              {g.label}
              <span className="wl-group-count">{g.symbols.length}</span>
            </div>
            {g.symbols.map(row)}
          </section>
        ))}
        {!symbols.length && (
          <div className="empty">
            <FlipIcon name="markets" size={34} className="empty-flip" />
            <p>This watchlist is empty.</p>
            <button className="btn ghost" onClick={onAdd}>
              Add a symbol
            </button>
          </div>
        )}
      </div>

      <div className="details ink-card">
        <div className="details-head">
          <span className="coin" style={{ background: symbolColor(active) }}>
            {symbolInitial(active)}
          </span>
          <div className="details-titles">
            <div className="details-symbol">
              {current?.name ?? displaySymbol(active)}
              <MarketStatus ticker={current} />
            </div>
            <div className="muted">
              {[displaySymbol(active), current?.exchange, current?.kind && KIND_LABEL[current.kind]].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>
        {current ? (
          <>
            <div className="details-price">
              <FlipNumber className="big" value={formatValue(current.last, current.unit)} />
              {!current.unit && current.kind !== 'economic' && <span className="muted">{quoteCurrency(current)}</span>}
              <span className={`pill ${change >= 0 ? 'up' : 'down'}`}>
                {change >= 0 ? '+' : ''}
                {formatPrice(change, unitPrecision(current.unit, current.last))} ({formatPercent(changePct)})
              </span>
            </div>
            <Sparkline
              className="details-spark"
              spark={sparks[active]}
              live={current.last}
              up={change >= 0}
              title={current.kind === 'economic' ? 'Recent observations' : 'Intraday trend'}
            />

            <div className="range">
              <div className="range-labels">
                <span className="muted">{rangeLabel(current)}</span>
              </div>
              <div className="range-track">
                <div className="range-dot" style={{ left: `${rangePos}%` }} />
              </div>
              <div className="range-labels">
                <span>{formatValue(current.low, current.unit)}</span>
                <span>{formatValue(current.high, current.unit)}</span>
              </div>
            </div>
            {current.volume > 0 && (
              <div className="details-grid">
                <span className="muted">Volume</span>
                <span>{formatVolume(current.volume)}</span>
                <span className="muted">Turnover</span>
                <span>
                  {formatVolume(current.quoteVolume)} {quoteCurrency(current)}
                </span>
              </div>
            )}
            {current.kind === 'economic' && <p className="muted small">Source: Federal Reserve Economic Data (FRED®). Updates as new data is published.</p>}
          </>
        ) : (
          <div className="muted">Loading market stats…</div>
        )}
      </div>
    </>
  );
}
