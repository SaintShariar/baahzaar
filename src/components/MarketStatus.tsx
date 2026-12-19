import type { MarketState, Ticker } from '../types';

const LABEL: Record<MarketState, string> = {
  live: 'Live',
  delayed: 'Delayed',
  pre: 'Pre-market',
  post: 'After hours',
  closed: 'Closed',
  economic: 'Economic data',
  sim: 'Simulated',
};

function describe(state: MarketState, t: Ticker): string {
  const at = t.marketTime ? new Date(t.marketTime * 1000).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : null;
  switch (state) {
    case 'live':
      return t.kind === 'crypto' ? 'Streaming in real time' : 'Session open · quotes refresh every few seconds';
    case 'delayed':
      return `Session open · exchange quotes are delayed${at ? ` (last ${at})` : ''}`;
    case 'pre':
    case 'post':
      return `Outside regular hours · showing the regular-session price${at ? ` (${at})` : ''}`;
    case 'closed':
      return `Market closed${at ? ` · last trade ${at}` : ''}`;
    case 'economic':
      return 'Economic data · updates when new figures are published';
    default:
      return 'Exchange unreachable · simulated prices';
  }
}

export function stateOf(t?: Ticker): MarketState | undefined {
  if (!t) return undefined;
  return t.marketState ?? (t.kind === 'economic' ? 'economic' : undefined);
}

type Props = { ticker?: Ticker; compact?: boolean; className?: string };

/** LIVE / DELAYED / CLOSED indicator for a quote. `compact` renders just the dot. */
export default function MarketStatus({ ticker, compact = false, className = '' }: Props) {
  const state = stateOf(ticker);
  if (!state || !ticker) return null;
  const title = describe(state, ticker);
  if (compact) return <span className={`mkt-dot ${state} ${className}`} title={`${LABEL[state]} · ${title}`} aria-label={LABEL[state]} />;
  return (
    <span className={`mkt-status ${state} ${className}`} title={title}>
      <span className={`mkt-dot ${state}`} aria-hidden="true" />
      {LABEL[state]}
    </span>
  );
}
