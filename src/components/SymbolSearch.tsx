import { useEffect, useRef, useState } from 'react';
import { searchSymbols } from '../api/market';
import { displaySymbol, symbolColor, symbolInitial } from '../format';
import { useFlipList } from '../motion';
import { ASSET_CLASSES, type AssetClass, type SearchResult } from '../types';

type Props = {
  initialQuery: string;
  title?: string;
  watchlist: string[];
  onSelect: (s: string) => void;
  onToggleWatch: (s: string) => void;
  onClose: () => void;
};

const CLASS_LABEL = Object.fromEntries(ASSET_CLASSES.map((c) => [c.value, c.label])) as Record<AssetClass, string>;

export default function SymbolSearch({ initialQuery, title = 'Symbol Search', watchlist, onSelect, onToggleWatch, onClose }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [tab, setTab] = useState<AssetClass | 'all'>('all');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(
      () => {
        searchSymbols(query, tab === 'all' ? undefined : tab, ctrl.signal)
          .then((r) => {
            setResults(r);
            setFailed(false);
          })
          .catch((e: Error) => e.name !== 'AbortError' && setFailed(true));
      },
      query ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, tab]);

  const list = results ?? [];
  const listRef = useRef<HTMLDivElement>(null);
  useFlipList(listRef, [results]);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal search-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{title}</span>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <input
          className="search-input"
          autoFocus
          placeholder="Search stocks, forex, crypto, indices, housing, rates…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'Enter' && list[0]) onSelect(list[0].symbol);
          }}
        />
        <div className="search-tabs" role="tablist">
          {[{ value: 'all' as const, label: 'All' }, ...ASSET_CLASSES].map((c) => (
            <button key={c.value} role="tab" aria-selected={tab === c.value} className={tab === c.value ? 'on' : ''} onClick={() => setTab(c.value)}>
              {c.label}
            </button>
          ))}
        </div>
        <div className="search-results" ref={listRef}>
          {list.map((r) => {
            const watched = watchlist.includes(r.symbol);
            return (
              <div key={r.symbol} className="search-row flip-item" onClick={() => onSelect(r.symbol)}>
                <span className="coin small" style={{ background: symbolColor(r.symbol) }}>
                  {symbolInitial(r.symbol)}
                </span>
                <span className="search-symbol">{displaySymbol(r.symbol)}</span>
                <span className="search-name">{r.name}</span>
                <span className="spacer" />
                <span className={`class-chip ${r.assetClass}`}>{CLASS_LABEL[r.assetClass]}</span>
                {r.exchange && <span className="legend-muted search-exchange">{r.exchange}</span>}
                <button
                  className={`star ${watched ? 'on' : ''}`}
                  title={watched ? 'Remove from watchlist' : 'Add to watchlist'}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleWatch(r.symbol);
                  }}
                >
                  {watched ? '★' : '☆'}
                </button>
              </div>
            );
          })}
          {!list.length && (
            <div className="legend-muted pad">
              {failed ? 'Search is unavailable right now' : results ? 'No symbols match your search' : 'Loading markets…'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
