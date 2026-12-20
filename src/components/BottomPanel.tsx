import { useState } from 'react';
import { displaySymbol, formatPercent, formatPrice } from '../format';
import type { Portfolio, Ticker, User } from '../types';
import { useAuth } from '../state/auth';
import { useToast } from '../state/toast';

type Props = {
  user: User | null;
  portfolio: Portfolio | null;
  tickers: Record<string, Ticker>;
  open: boolean;
  onToggle: () => void;
  onSelectSymbol: (s: string) => void;
  onCancel: (id: number) => void;
  onClosePosition: (symbol: string, qty: number, side: 'buy' | 'sell') => void;
  onReset: () => void;
};

type Tab = 'positions' | 'orders' | 'history';

const timeFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const qtyFmt = (n: number) => String(Number(n.toFixed(8)));
const money = (n: number) => formatPrice(n, 2);
const signed = (n: number) => `${n >= 0 ? '+' : ''}${money(n)}`;

export default function BottomPanel(props: Props) {
  const { user, portfolio, tickers, open } = props;
  const { openAuth, continueAsGuest } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('positions');

  const positions = (portfolio?.positions ?? []).map((p) => {
    const last = tickers[p.symbol]?.last ?? p.avgPrice;
    const value = Math.abs(p.qty) * last;
    const pnl = (last - p.avgPrice) * p.qty;
    const pnlPct = p.avgPrice ? ((last - p.avgPrice) / p.avgPrice) * 100 * Math.sign(p.qty) : 0;
    return { ...p, last, value, pnl, pnlPct };
  });
  const cash = portfolio?.account.cash ?? 0;
  const unrealized = positions.reduce((s, p) => s + p.pnl, 0);
  const equity = cash + positions.reduce((s, p) => s + p.qty * p.last, 0);
  const starting = portfolio?.account.startingCash ?? 0;
  const ret = starting ? ((equity - starting) / starting) * 100 : 0;

  const counts: Record<Tab, number> = {
    positions: positions.length,
    orders: portfolio?.openOrders.length ?? 0,
    history: portfolio?.history.length ?? 0,
  };

  return (
    <section className={`bottom-panel ${open ? 'open' : ''}`}>
      <div className="bp-bar">
        <span className="bp-title">Paper trading</span>
        {(['positions', 'orders', 'history'] as const).map((t) => (
          <button
            key={t}
            className={`bp-tab ${tab === t && open ? 'on' : ''}`}
            onClick={() => {
              setTab(t);
              if (!open) props.onToggle();
            }}
          >
            {t === 'positions' ? 'Positions' : t === 'orders' ? 'Orders' : 'History'}
            {user && counts[t] > 0 && <span className="count">{counts[t]}</span>}
          </button>
        ))}
        <span className="spacer" />
        {user && portfolio && (
          <div className="bp-stats">
            <span>
              <em>Equity</em> {money(equity)}
            </span>
            <span>
              <em>Cash</em> {money(cash)}
            </span>
            <span className={unrealized >= 0 ? 'up' : 'down'}>
              <em>Unrealized</em> {signed(unrealized)}
            </span>
            <span className={portfolio.account.realizedPnl >= 0 ? 'up' : 'down'}>
              <em>Realized</em> {signed(portfolio.account.realizedPnl)}
            </span>
            <span className={ret >= 0 ? 'up' : 'down'}>
              <em>Return</em> {formatPercent(ret)}
            </span>
          </div>
        )}
        {user && portfolio && (
          <span className={`bp-mini-stat ${ret >= 0 ? 'up' : 'down'}`}>
            {formatPercent(ret)}
          </span>
        )}
        <button className="icon-btn chevron" aria-label={open ? 'Collapse panel' : 'Expand panel'} onClick={props.onToggle}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" style={{ transform: open ? 'rotate(180deg)' : undefined }}>
            <path d="M4 10l4-4 4 4" />
          </svg>
        </button>
      </div>

      {open && (
        <div className="bp-body">
          {!user ? (
            <div className="bp-empty">
              <p>Sign in to paper trade with a $100,000 virtual balance. Your positions and P&L update live.</p>
              <div className="bp-empty-actions">
                <button className="btn primary" onClick={() => openAuth('register', 'Sign in to start paper trading.')}>
                  Start paper trading
                </button>
                <button className="btn ghost" onClick={() => continueAsGuest().catch((e) => toast({ kind: 'error', title: (e as Error).message }))}>
                  Try as guest
                </button>
              </div>
            </div>
          ) : !portfolio ? (
            <div className="bp-empty muted">Loading account…</div>
          ) : tab === 'positions' ? (
            positions.length ? (
              <table className="grid-table">
                <thead>
                  <tr>
                    <th>Symbol</th>
                    <th>Qty</th>
                    <th>Avg price</th>
                    <th>Last</th>
                    <th>Market value</th>
                    <th>Unrealized P&L</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {positions.map((p) => (
                    <tr key={p.symbol}>
                      <td>
                        <button className="link strong" onClick={() => props.onSelectSymbol(p.symbol)}>
                          {displaySymbol(p.symbol)}
                        </button>{' '}
                        <span className={`pos-tag ${p.qty >= 0 ? 'up' : 'down'}`}>{p.qty >= 0 ? 'LONG' : 'SHORT'}</span>
                      </td>
                      <td>{qtyFmt(Math.abs(p.qty))}</td>
                      <td>{formatPrice(p.avgPrice)}</td>
                      <td>{formatPrice(p.last)}</td>
                      <td>{money(p.value)}</td>
                      <td className={p.pnl >= 0 ? 'up' : 'down'}>
                        {signed(p.pnl)} ({formatPercent(p.pnlPct)})
                      </td>
                      <td>
                        <button
                          className="btn tiny ghost"
                          onClick={() => props.onClosePosition(p.symbol, Math.abs(p.qty), p.qty >= 0 ? 'sell' : 'buy')}
                        >
                          {p.qty >= 0 ? 'Close' : 'Cover'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="bp-empty muted">No open positions. Use the Trade panel on the right to place your first order.</div>
            )
          ) : tab === 'orders' ? (
            portfolio.openOrders.length ? (
              <table className="grid-table">
                <thead>
                  <tr>
                    <th>Placed</th>
                    <th>Symbol</th>
                    <th>Side</th>
                    <th>Type</th>
                    <th>Qty</th>
                    <th>Trigger / Limit</th>
                    <th>Distance</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {portfolio.openOrders.map((o) => {
                    const last = tickers[o.symbol]?.last;
                    const ref = o.price ?? o.stopPrice ?? 0;
                    const typeLabel =
                      o.type === 'limit' ? 'Limit' : o.type === 'stop' ? 'Stop' : o.type === 'stop_limit' ? 'Stop-Limit' : 'Market';
                    return (
                      <tr key={o.id}>
                        <td className="muted">{timeFmt.format(o.createdAt)}</td>
                        <td>
                          <button className="link strong" onClick={() => props.onSelectSymbol(o.symbol)}>
                            {displaySymbol(o.symbol)}
                          </button>
                        </td>
                        <td className={o.side === 'buy' ? 'up' : 'down'}>{o.side.toUpperCase()}</td>
                        <td>{typeLabel}</td>
                        <td>{qtyFmt(o.qty)}</td>
                        <td>
                          {o.stopPrice ? `S ${formatPrice(o.stopPrice)}` : ''}
                          {o.stopPrice && o.price ? ' / ' : ''}
                          {o.price ? `L ${formatPrice(o.price)}` : ''}
                        </td>
                        <td className="muted">{last && ref ? formatPercent(((ref - last) / last) * 100) : '—'}</td>
                        <td>
                          <button className="btn tiny ghost" onClick={() => props.onCancel(o.id)}>
                            Cancel
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="bp-empty muted">No working orders. Limit orders appear here until they fill.</div>
            )
          ) : portfolio.history.length ? (
            <table className="grid-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th>Type</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th>Value</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.history.map((o) => {
                  const price = o.fillPrice ?? o.price ?? 0;
                  return (
                    <tr key={o.id}>
                      <td className="muted">{timeFmt.format(o.updatedAt)}</td>
                      <td>{displaySymbol(o.symbol)}</td>
                      <td className={o.side === 'buy' ? 'up' : 'down'}>{o.side.toUpperCase()}</td>
                      <td>{o.type === 'market' ? 'Market' : 'Limit'}</td>
                      <td>{qtyFmt(o.qty)}</td>
                      <td>{formatPrice(price)}</td>
                      <td>{o.status === 'filled' ? money(price * o.qty) : '—'}</td>
                      <td>
                        <span className={`status ${o.status}`} title={o.reason ?? undefined}>
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="bp-empty muted">No trades yet.</div>
          )}
          {user && portfolio && (
            <div className="bp-footer-actions">
              <button className="link small bp-reset" onClick={props.onReset}>
                Reset account
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
