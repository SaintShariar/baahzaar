import type { Spark, Ticker } from '../types';
import FlipNumber from './FlipNumber';
import MarketStatus from './MarketStatus';
import Sparkline from './Sparkline';
import { displaySymbol, formatPercent, formatPrice, formatValue, formatVolume, quoteCurrency, symbolColor, symbolInitial, unitPrecision } from '../format';

type Props = {
  symbol: string;
  ticker?: Ticker;
  spark?: Spark;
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

export default function DetailsPanel({ symbol, ticker, spark }: Props) {
  const change = ticker ? ticker.last - ticker.open : 0;
  const changePct = ticker && ticker.open ? (change / ticker.open) * 100 : 0;
  const range = ticker ? ticker.high - ticker.low : 0;
  const rangePos = ticker && range > 0 ? ((ticker.last - ticker.low) / range) * 100 : 50;

  return (
    <>
      <div className="panel-header">
        <span>Details</span>
      </div>
      <div className="details-panel">
        <div className="details-head">
          <span className="coin" style={{ background: symbolColor(symbol) }}>
            {symbolInitial(symbol)}
          </span>
          <div className="details-titles">
            <div className="details-symbol">
              {ticker?.name ?? displaySymbol(symbol)}
              <MarketStatus ticker={ticker} />
            </div>
            <div className="muted">
              {[displaySymbol(symbol), ticker?.exchange, ticker?.kind && KIND_LABEL[ticker.kind]].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>
        {ticker ? (
          <>
            <div className="details-price">
              <FlipNumber className="big" value={formatValue(ticker.last, ticker.unit)} />
              {!ticker.unit && ticker.kind !== 'economic' && <span className="muted">{quoteCurrency(ticker)}</span>}
              <span className={`pill ${change >= 0 ? 'up' : 'down'}`}>
                {change >= 0 ? '+' : ''}
                {formatPrice(change, unitPrecision(ticker.unit, ticker.last))} ({formatPercent(changePct)})
              </span>
            </div>
            <Sparkline className="details-spark" spark={spark} live={ticker.last} up={change >= 0} title="Recent trend" />
            <div className="range">
              <div className="range-labels">
                <span className="muted">{ticker.kind === 'crypto' ? '24h range' : ticker.kind === 'economic' ? '52-week range' : 'Day range'}</span>
              </div>
              <div className="range-track">
                <div className="range-dot" style={{ left: `${rangePos}%` }} />
              </div>
              <div className="range-labels">
                <span>{formatValue(ticker.low, ticker.unit)}</span>
                <span>{formatValue(ticker.high, ticker.unit)}</span>
              </div>
            </div>
            <div className="details-grid">
              <span className="muted">Open</span>
              <span>{formatValue(ticker.open, ticker.unit)}</span>
              <span className="muted">High</span>
              <span>{formatValue(ticker.high, ticker.unit)}</span>
              <span className="muted">Low</span>
              <span>{formatValue(ticker.low, ticker.unit)}</span>
              <span className="muted">Last</span>
              <span>{formatValue(ticker.last, ticker.unit)}</span>
              {ticker.volume > 0 && (
                <>
                  <span className="muted">Volume</span>
                  <span>{formatVolume(ticker.volume)}</span>
                </>
              )}
              {ticker.currency && (
                <>
                  <span className="muted">Currency</span>
                  <span>{ticker.currency}</span>
                </>
              )}
            </div>
            {ticker.marketState === 'delayed' && <p className="muted small">Quotes for this market may be delayed.</p>}
            {ticker.marketState === 'sim' && <p className="muted small">Simulated prices are shown because the live feed is unavailable.</p>}
            {ticker.kind === 'economic' && <p className="muted small">Source: Federal Reserve Economic Data (FRED®). Updates as new data is published.</p>}
          </>
        ) : (
          <div className="muted pad">Loading market stats…</div>
        )}
      </div>
    </>
  );
}
