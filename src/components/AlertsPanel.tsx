import { useEffect, useState, type FormEvent } from 'react';
import { displaySymbol, formatPrice } from '../format';
import type { Alert, User } from '../types';
import SignInPrompt from './SignInPrompt';

type Props = {
  user: User | null;
  symbol: string;
  lastPrice: number | undefined;
  alerts: Alert[];
  draftPrice: number | null;
  onCreate: (input: { symbol: string; price: number; note: string; condition?: 'above' | 'below' }) => Promise<boolean>;
  onDelete: (id: number) => void;
  onClearTriggered: () => void;
  onSelectSymbol: (s: string) => void;
};

const timeFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function AlertsPanel(props: Props) {
  const { user, symbol, lastPrice, alerts, draftPrice } = props;
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [condition, setCondition] = useState<'above' | 'below'>('above');

  useEffect(() => {
    if (draftPrice !== null) {
      setPrice(formatPrice(draftPrice).replace(/,/g, ''));
      if (lastPrice !== undefined) setCondition(draftPrice >= lastPrice ? 'above' : 'below');
    }
  }, [draftPrice, lastPrice]);

  useEffect(() => {
    setPrice('');
  }, [symbol]);

  if (!user) {
    return (
      <>
        <div className="panel-header">
          <span>Alerts</span>
        </div>
        <SignInPrompt
          icon={<path d="M9 18v-5a5 5 0 0110 0v5l2 2.5H7L9 18zM12 23a2 2 0 004 0" strokeLinejoin="round" />}
          title="Never miss a move"
          body="Sign in to set price alerts. Baahzaar watches the market around the clock and pings you the moment a level is crossed."
          reason="Sign in to create price alerts."
        />
      </>
    );
  }

  const numeric = Number(price);
  const valid = Number.isFinite(numeric) && numeric > 0;
  const inferred = valid && lastPrice !== undefined ? (numeric >= lastPrice ? 'above' : 'below') : null;
  const direction = valid ? condition : inferred;
  const active = alerts.filter((a) => a.status === 'active');
  const triggered = alerts.filter((a) => a.status === 'triggered');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    if (await props.onCreate({ symbol, price: numeric, note, condition })) {
      setPrice('');
      setNote('');
    }
    setBusy(false);
  };

  return (
    <>
      <div className="panel-header">
        <span>Alerts</span>
        <span className="muted small">{active.length} active</span>
      </div>
      <form className="alert-form" onSubmit={submit}>
        <div className="alert-form-title">
          New alert on <b>{displaySymbol(symbol)}</b>
        </div>
        <label className="field compact">
          <span>Price</span>
          <div className="input-affix">
            <input
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder={lastPrice !== undefined ? formatPrice(lastPrice).replace(/,/g, '') : 'Price'}
            />
            {lastPrice !== undefined && (
              <button type="button" className="affix-btn" onClick={() => setPrice(formatPrice(lastPrice).replace(/,/g, ''))}>
                Last
              </button>
            )}
          </div>
        </label>
        <div className="alert-cond" role="radiogroup" aria-label="Alert condition">
          <button type="button" role="radio" aria-checked={condition === 'above'} className={condition === 'above' ? 'on' : ''} onClick={() => setCondition('above')}>
            Price above
          </button>
          <button type="button" role="radio" aria-checked={condition === 'below'} className={condition === 'below' ? 'on' : ''} onClick={() => setCondition('below')}>
            Price below
          </button>
        </div>
        <label className="field compact">
          <span>Message (optional)</span>
          <input value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Breakout above resistance" />
        </label>
        <div className="alert-preview muted">
          {direction ? (
            <>
              Triggers when {displaySymbol(symbol)} crosses <b className={direction === 'above' ? 'up' : 'down'}>{direction}</b> {formatPrice(numeric)}
            </>
          ) : (
            'Tip: use the bell tool on the left toolbar to pick a price on the chart.'
          )}
        </div>
        <button className="btn primary block" disabled={!valid || busy}>
          {busy ? <span className="spinner" /> : 'Create alert'}
        </button>
      </form>

      <div className="alert-list">
        {active.length > 0 && <div className="list-heading">Active</div>}
        {active.map((a) => (
          <div key={a.id} className="alert-item">
            <button className="alert-main" onClick={() => props.onSelectSymbol(a.symbol)}>
              <span className={`alert-dir ${a.condition === 'above' ? 'up' : 'down'}`}>{a.condition === 'above' ? '▲' : '▼'}</span>
              <span>
                <b>{displaySymbol(a.symbol)}</b> {a.condition} {formatPrice(a.price)}
                {a.note && <span className="muted block">{a.note}</span>}
              </span>
            </button>
            <button className="icon-btn" aria-label="Delete alert" onClick={() => props.onDelete(a.id)}>
              ×
            </button>
          </div>
        ))}
        {triggered.length > 0 && (
          <div className="list-heading">
            Triggered
            <button className="link small" onClick={props.onClearTriggered}>
              Clear
            </button>
          </div>
        )}
        {triggered.map((a) => (
          <div key={a.id} className="alert-item triggered">
            <button className="alert-main" onClick={() => props.onSelectSymbol(a.symbol)}>
              <span className="alert-dir">✓</span>
              <span>
                <b>{displaySymbol(a.symbol)}</b> crossed {a.condition} {formatPrice(a.price)}
                <span className="muted block">{a.triggeredAt ? timeFmt.format(a.triggeredAt) : ''}</span>
              </span>
            </button>
            <button className="icon-btn" aria-label="Delete alert" onClick={() => props.onDelete(a.id)}>
              ×
            </button>
          </div>
        ))}
        {!alerts.length && <div className="empty muted">No alerts yet. Create one above.</div>}
      </div>
    </>
  );
}
