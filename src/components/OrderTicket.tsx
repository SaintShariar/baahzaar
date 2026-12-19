import { useEffect, useState, type FormEvent } from 'react';
import { baseAsset, displaySymbol, formatPrice, formatVolume, isTradable, pricePrecision, quoteCurrency } from '../format';
import type { OrderSide, OrderType, Portfolio, Ticker, User } from '../types';
import SignInPrompt from './SignInPrompt';

type Props = {
  user: User | null;
  symbol: string;
  ticker: Ticker | undefined;
  portfolio: Portfolio | null;
  onSubmit: (input: {
    symbol: string;
    side: OrderSide;
    type: OrderType;
    qty: number;
    price?: number;
    stopPrice?: number;
    stopLoss?: number;
    takeProfit?: number;
  }) => Promise<boolean>;
};

const trimNum = (n: number, digits: number) => String(Number(n.toFixed(digits)));

function unitLabel(t: Ticker | undefined, symbol: string): string {
  if (!t || t.kind === 'crypto') return baseAsset(symbol);
  if (t.kind === 'currency') return 'units';
  if (t.kind === 'future') return 'contracts';
  return 'shares';
}

const ORDER_TYPES: { value: OrderType; label: string }[] = [
  { value: 'market', label: 'Market' },
  { value: 'limit', label: 'Limit' },
  { value: 'stop', label: 'Stop' },
  { value: 'stop_limit', label: 'Stop-Limit' },
];

export default function OrderTicket({ user, symbol, ticker, portfolio, onSubmit }: Props) {
  const lastPrice = ticker?.last;
  const [side, setSide] = useState<OrderSide>('buy');
  const [type, setType] = useState<OrderType>('market');
  const [qty, setQty] = useState('');
  const [limit, setLimit] = useState('');
  const [stop, setStop] = useState('');
  const [useBrackets, setUseBrackets] = useState(false);
  const [sl, setSl] = useState('');
  const [tp, setTp] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setQty('');
    setLimit('');
    setStop('');
    setSl('');
    setTp('');
  }, [symbol]);

  const header = (
    <div className="panel-header">
      <span>Trade {user ? displaySymbol(symbol) : ''}</span>
      <span className="tag">Paper · Margin</span>
    </div>
  );

  if (!user) {
    return (
      <>
        {header}
        <SignInPrompt
          icon={<path d="M4 20l6-6 4 4 10-10M17 8h7v7" strokeLinecap="round" strokeLinejoin="round" />}
          title="Practice with $100,000"
          body="Paper trade stocks, ETFs, forex, commodities and crypto with market, limit, stop, bracket TP/SL and short selling."
          reason="Sign in to start paper trading."
        />
      </>
    );
  }

  if (ticker && !isTradable(ticker)) {
    return (
      <>
        {header}
        <div className="empty">
          <p>
            <b>{ticker.name ?? displaySymbol(symbol)}</b> is a reference {ticker.kind === 'index' ? 'index' : 'series'}, so it can't be traded
            directly.
          </p>
          <p className="muted small">
            {ticker.currency && ticker.currency !== 'USD' && ticker.kind !== 'economic'
              ? `Paper trading supports USD-quoted markets; this one is quoted in ${ticker.currency}.`
              : 'Try a tracking fund instead, like SPY for the S&P 500, VNQ for real estate or TLT for Treasuries.'}
          </p>
        </div>
      </>
    );
  }

  const base = unitLabel(ticker, symbol);
  const ccy = quoteCurrency(ticker);
  const cash = portfolio?.account.cash ?? 0;
  const pos = portfolio?.positions.find((p) => p.symbol === symbol);
  const held = pos?.qty ?? 0;
  const execPrice = type === 'limit' || type === 'stop_limit' ? Number(limit) : type === 'stop' ? Number(stop) : lastPrice ?? 0;
  const qtyNum = Number(qty);
  const total = qtyNum > 0 && execPrice > 0 ? qtyNum * execPrice : 0;
  const maxBuyQty = execPrice > 0 ? Math.max(cash, 0) / execPrice : 0;
  const maxShortQty = execPrice > 0 ? (Math.max(cash, 0) * 2) / execPrice + Math.max(held, 0) : 0;
  const maxQty = side === 'buy' ? (held < 0 ? maxBuyQty + Math.abs(held) : maxBuyQty) : maxShortQty;
  const qtyDigits = ticker?.kind === 'crypto' ? (execPrice >= 1000 ? 6 : execPrice >= 1 ? 4 : 0) : ticker?.kind === 'currency' ? 0 : 4;
  const needStop = (type === 'stop' || type === 'stop_limit') && !(Number(stop) > 0);
  const needLimit = (type === 'limit' || type === 'stop_limit') && !(Number(limit) > 0);
  const insufficient = qtyNum > maxQty * (1 + 1e-9);
  const valid = qtyNum > 0 && execPrice > 0 && !needStop && !needLimit && !insufficient;

  const setPct = (pct: number) => {
    const cap = side === 'buy' ? maxBuyQty : held > 0 ? held : (Math.max(cash, 0) / (execPrice || 1));
    const q = Math.floor(cap * pct * 10 ** qtyDigits) / 10 ** qtyDigits;
    setQty(q > 0 ? trimNum(q, qtyDigits) : '');
  };

  const applyPresetBracket = (slPct: number, tpPct: number) => {
    const ref = execPrice || lastPrice;
    if (!ref) return;
    const prec = pricePrecision(ref);
    const s = side === 'buy' ? ref * (1 - slPct) : ref * (1 + slPct);
    const tpv = side === 'buy' ? ref * (1 + tpPct) : ref * (1 - tpPct);
    setSl(s.toFixed(prec));
    setTp(tpv.toFixed(prec));
  };

  const actionLabel =
    side === 'buy' ? (held < 0 ? 'Buy / Cover' : 'Buy / Long') : held > 0 ? 'Sell / Close' : 'Sell / Short';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    const ok = await onSubmit({
      symbol,
      side,
      type,
      qty: qtyNum,
      price: type === 'limit' || type === 'stop_limit' ? Number(limit) : undefined,
      stopPrice: type === 'stop' || type === 'stop_limit' ? Number(stop) : undefined,
      stopLoss: useBrackets && Number(sl) > 0 ? Number(sl) : undefined,
      takeProfit: useBrackets && Number(tp) > 0 ? Number(tp) : undefined,
    });
    if (ok) {
      setQty('');
      setSl('');
      setTp('');
    }
    setBusy(false);
  };

  return (
    <>
      {header}
      <form className="ticket" onSubmit={submit}>
        <div className={`segmented side ${side}`}>
          <button type="button" className={side === 'buy' ? 'on' : ''} onClick={() => setSide('buy')}>
            Buy / Long
          </button>
          <button type="button" className={side === 'sell' ? 'on' : ''} onClick={() => setSide('sell')}>
            Sell / Short
          </button>
        </div>

        <div className="tabs-inline compact-tabs">
          {ORDER_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              className={type === t.value ? 'on' : ''}
              onClick={() => {
                setType(t.value);
                if ((t.value === 'limit' || t.value === 'stop_limit') && !limit && lastPrice) {
                  setLimit(formatPrice(lastPrice).replace(/,/g, ''));
                }
                if ((t.value === 'stop' || t.value === 'stop_limit') && !stop && lastPrice) {
                  setStop(formatPrice(lastPrice).replace(/,/g, ''));
                }
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="ticket-price">
          <span className="muted">Last price</span>
          <span className="mono strong">
            {lastPrice !== undefined ? formatPrice(lastPrice) : '—'} {ccy}
          </span>
        </div>

        {(type === 'stop' || type === 'stop_limit') && (
          <label className="field compact">
            <span>Stop trigger ({ccy})</span>
            <input inputMode="decimal" value={stop} onChange={(e) => setStop(e.target.value)} />
          </label>
        )}

        {(type === 'limit' || type === 'stop_limit') && (
          <label className="field compact">
            <span>Limit price ({ccy})</span>
            <input inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />
          </label>
        )}

        <label className="field compact">
          <span>Quantity ({base})</span>
          <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" />
        </label>

        <div className="pct-row">
          {[0.25, 0.5, 0.75, 1].map((p) => (
            <button key={p} type="button" onClick={() => setPct(p)}>
              {p * 100}%
            </button>
          ))}
        </div>

        <label className="bracket-toggle">
          <input type="checkbox" checked={useBrackets} onChange={(e) => setUseBrackets(e.target.checked)} />
          <span>Bracket orders (Stop-Loss / Take-Profit)</span>
        </label>

        {useBrackets && (
          <div className="bracket-box">
            <div className="pct-row">
              <button type="button" onClick={() => applyPresetBracket(0.01, 0.02)}>1:2</button>
              <button type="button" onClick={() => applyPresetBracket(0.02, 0.04)}>2:4%</button>
              <button type="button" onClick={() => applyPresetBracket(0.02, 0.06)}>1:3</button>
              <button type="button" onClick={() => applyPresetBracket(0.05, 0.1)}>5:10%</button>
            </div>
            <div className="bracket-grid">
              <label className="field compact">
                <span className="down">Stop-loss</span>
                <input inputMode="decimal" value={sl} onChange={(e) => setSl(e.target.value)} placeholder="Price" />
              </label>
              <label className="field compact">
                <span className="up">Take-profit</span>
                <input inputMode="decimal" value={tp} onChange={(e) => setTp(e.target.value)} placeholder="Price" />
              </label>
            </div>
          </div>
        )}

        <div className="ticket-summary">
          <span className="muted">Cash / Buying Power</span>
          <span className="mono">${formatPrice(cash, 2)}</span>
          <span className="muted">Current Position</span>
          <span className={`mono ${held > 0 ? 'up' : held < 0 ? 'down' : ''}`}>
            {held === 0 ? 'Flat' : `${held > 0 ? 'LONG' : 'SHORT'} ${trimNum(Math.abs(held), 6)}`}
          </span>
          <span className="muted">Order value</span>
          <span className="mono">{total ? `${formatPrice(total, 2)} ${ccy}` : '—'}</span>
        </div>

        {insufficient && <div className="form-error">Insufficient cash or margin collateral for this order</div>}

        <button className={`btn block ${side}`} disabled={!valid || busy}>
          {busy ? <span className="spinner" /> : `${actionLabel} ${qtyNum > 0 ? trimNum(qtyNum, 6) : ''} ${base}`}
        </button>
        <p className="muted small center">Virtual funds with 2× short margin & OCO bracket fills. Cash ${formatVolume(cash)}.</p>
      </form>
    </>
  );
}
