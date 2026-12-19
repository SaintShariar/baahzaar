import { useEffect, useMemo, useState } from 'react';
import { formatPrice, formatVolume } from '../format';
import { useTickers } from '../hooks';

type LoanKind = 'mortgage' | 'auto' | 'card';

type Props = { onSelectSymbol: (s: string) => void };

const RATE_SYMBOLS = {
  mortgage30: 'FRED:MORTGAGE30US',
  mortgage15: 'FRED:MORTGAGE15US',
  auto: 'FRED:RIFLPBCIANM60NM',
  card: 'FRED:TERMCBCCALLNS',
  homePrice: 'FRED:MSPUS',
} as const;

const KINDS: { value: LoanKind; label: string }[] = [
  { value: 'mortgage', label: 'Mortgage' },
  { value: 'auto', label: 'Auto loan' },
  { value: 'card', label: 'Credit card' },
];

const TERMS: Record<LoanKind, { months: number; label: string }[]> = {
  mortgage: [
    { months: 360, label: '30 yr' },
    { months: 180, label: '15 yr' },
  ],
  auto: [
    { months: 36, label: '36 mo' },
    { months: 48, label: '48 mo' },
    { months: 60, label: '60 mo' },
    { months: 72, label: '72 mo' },
  ],
  card: [
    { months: 12, label: '1 yr' },
    { months: 24, label: '2 yr' },
    { months: 36, label: '3 yr' },
    { months: 60, label: '5 yr' },
  ],
};

const DEFAULTS: Record<LoanKind, { amount: number; months: number }> = {
  mortgage: { amount: 400_000, months: 360 },
  auto: { amount: 35_000, months: 60 },
  card: { amount: 6_000, months: 24 },
};

const money = (n: number) => `$${formatPrice(n, n >= 1000 ? 0 : 2)}`;
const parseNum = (s: string) => Number(s.replace(/[^0-9.]/g, ''));

function payment(principal: number, annualRate: number, months: number): number {
  const r = annualRate / 100 / 12;
  if (r === 0) return principal / months;
  return (principal * r) / (1 - (1 + r) ** -months);
}

/** Yearly principal and interest paid plus the balance left at each year end. */
function schedule(principal: number, annualRate: number, months: number) {
  const r = annualRate / 100 / 12;
  const pmt = payment(principal, annualRate, months);
  const years: { year: number; principal: number; interest: number; balance: number }[] = [];
  let balance = principal;
  for (let m = 0; m < months; m++) {
    const interest = balance * r;
    const toPrincipal = Math.min(pmt - interest, balance);
    balance -= toPrincipal;
    const y = Math.floor(m / 12);
    years[y] ??= { year: y + 1, principal: 0, interest: 0, balance: 0 };
    years[y].principal += toPrincipal;
    years[y].interest += interest;
    years[y].balance = Math.max(balance, 0);
  }
  return years;
}

export default function LoansPanel({ onSelectSymbol }: Props) {
  const tickers = useTickers(Object.values(RATE_SYMBOLS));
  const [kind, setKind] = useState<LoanKind>('mortgage');
  const [amount, setAmount] = useState(String(DEFAULTS.mortgage.amount));
  const [downPct, setDownPct] = useState('20');
  const [months, setMonths] = useState(DEFAULTS.mortgage.months);
  const [rate, setRate] = useState('');
  const [rateEdited, setRateEdited] = useState(false);

  const rateSymbol = kind === 'mortgage' ? (months === 180 ? RATE_SYMBOLS.mortgage15 : RATE_SYMBOLS.mortgage30) : RATE_SYMBOLS[kind];
  const liveRate = tickers[rateSymbol]?.last;
  const medianHome = tickers[RATE_SYMBOLS.homePrice]?.last;

  useEffect(() => {
    if (!rateEdited && liveRate !== undefined) setRate(liveRate.toFixed(2));
  }, [liveRate, rateEdited]);

  const switchKind = (k: LoanKind) => {
    setKind(k);
    setMonths(DEFAULTS[k].months);
    setAmount(String(k === 'mortgage' && medianHome ? Math.round(medianHome) : DEFAULTS[k].amount));
    setRateEdited(false);
  };

  const price = parseNum(amount);
  const down = kind === 'mortgage' ? (price * Math.min(parseNum(downPct), 100)) / 100 : 0;
  const principal = Math.max(price - down, 0);
  const apr = parseNum(rate);
  const valid = principal > 0 && rate !== '' && apr >= 0 && apr < 100;

  const result = useMemo(() => {
    if (!valid) return null;
    const pmt = payment(principal, apr, months);
    const years = schedule(principal, apr, months);
    const totalInterest = pmt * months - principal;
    return { pmt, years, totalInterest };
  }, [valid, principal, apr, months]);

  const maxYear = result ? Math.max(...result.years.map((y) => y.principal + y.interest)) : 1;
  const interestShare = result ? result.totalInterest / (result.totalInterest + principal) : 0;

  return (
    <>
      <div className="panel-header">
        <span>Loans</span>
        <span className="tag">Live rates</span>
      </div>
      <div className="loans">
        <div className="segmented three">
          {KINDS.map((k) => (
            <button key={k.value} type="button" className={kind === k.value ? 'on' : ''} onClick={() => switchKind(k.value)}>
              {k.label}
            </button>
          ))}
        </div>

        <button className="rate-card" onClick={() => onSelectSymbol(rateSymbol)} title="Open rate history chart">
          <span className="muted small">{tickers[rateSymbol]?.name ?? 'Average market rate'}</span>
          <span className="rate-value">{liveRate !== undefined ? `${liveRate.toFixed(2)}%` : <span className="skeleton" />}</span>
          {tickers[rateSymbol] && (
            <span className={`small ${tickers[rateSymbol].last >= tickers[rateSymbol].open ? 'down' : 'up'}`}>
              {tickers[rateSymbol].last >= tickers[rateSymbol].open ? '▲' : '▼'} {Math.abs(tickers[rateSymbol].last - tickers[rateSymbol].open).toFixed(2)} pts vs prior
            </span>
          )}
          <span className="rate-link">View chart →</span>
        </button>

        <label className="field compact">
          <span>{kind === 'mortgage' ? 'Home price' : kind === 'auto' ? 'Vehicle price' : 'Card balance'} ($)</span>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        {kind === 'mortgage' && medianHome !== undefined && (
          <button type="button" className="link small hint-link" onClick={() => setAmount(String(Math.round(medianHome)))}>
            Use US median home price ({money(medianHome)})
          </button>
        )}

        {kind === 'mortgage' && (
          <label className="field compact">
            <span>Down payment (%) · {money(down)}</span>
            <input inputMode="decimal" value={downPct} onChange={(e) => setDownPct(e.target.value)} />
          </label>
        )}

        <div className="field compact">
          <span>{kind === 'card' ? 'Pay off in' : 'Term'}</span>
          <div className="tabs-inline">
            {TERMS[kind].map((t) => (
              <button
                key={t.months}
                type="button"
                className={months === t.months ? 'on' : ''}
                onClick={() => {
                  setMonths(t.months);
                  if (kind === 'mortgage') setRateEdited(false);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <label className="field compact">
          <span>
            Interest rate (APR %)
            {rateEdited && liveRate !== undefined && (
              <button type="button" className="link small" onClick={() => setRateEdited(false)}>
                {' '}
                Reset to {liveRate.toFixed(2)}%
              </button>
            )}
          </span>
          <input
            inputMode="decimal"
            value={rate}
            onChange={(e) => {
              setRate(e.target.value);
              setRateEdited(true);
            }}
          />
        </label>

        {result ? (
          <>
            <div className="loan-result">
              <span className="muted small">Monthly payment</span>
              <span className="loan-payment">{money(result.pmt)}</span>
              <div className="loan-split" aria-hidden>
                <span style={{ width: `${(1 - interestShare) * 100}%` }} className="principal" />
                <span style={{ width: `${interestShare * 100}%` }} className="interest" />
              </div>
              <div className="details-grid">
                <span className="muted">
                  <i className="swatch principal" /> Principal
                </span>
                <span>{money(principal)}</span>
                <span className="muted">
                  <i className="swatch interest" /> Total interest
                </span>
                <span>{money(result.totalInterest)}</span>
                <span className="muted">Total cost</span>
                <span>{money(principal + result.totalInterest + down)}</span>
              </div>
            </div>

            <div className="amort">
              <div className="muted small">Paid per year</div>
              <div className="amort-bars">
                {result.years.map((y) => (
                  <div
                    key={y.year}
                    className="amort-col"
                    title={`Year ${y.year}: ${money(y.principal)} principal, ${money(y.interest)} interest, ${money(y.balance)} left`}
                  >
                    <span className="interest" style={{ height: `${(y.interest / maxYear) * 100}%` }} />
                    <span className="principal" style={{ height: `${(y.principal / maxYear) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="amort-axis muted small">
                <span>Year 1</span>
                <span>Year {result.years.length}</span>
              </div>
              <table className="amort-table">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>Principal</th>
                    <th>Interest</th>
                    <th>Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {result.years
                    .filter((y, i, all) => all.length <= 8 || i < 3 || (y.year % 5 === 0) || i === all.length - 1)
                    .map((y) => (
                      <tr key={y.year}>
                        <td>{y.year}</td>
                        <td>{formatVolume(y.principal)}</td>
                        <td>{formatVolume(y.interest)}</td>
                        <td>{formatVolume(y.balance)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="muted small">Enter an amount and rate to see your payment.</div>
        )}
        <p className="muted small center">Estimates use national average rates from FRED®. Your actual rate depends on your credit and lender.</p>
      </div>
    </>
  );
}
