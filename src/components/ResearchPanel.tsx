import { useEffect, useMemo, useRef, useState } from 'react';
import * as account from '../api/account';
import { fetchCalendar, fetchNews, fetchScreener } from '../api/market';
import { displaySymbol, formatPercent, formatValue, guessClass } from '../format';
import { useSparklines, useTickers } from '../hooks';
import { ASSET_CLASSES, type CalendarEvent, type NewsItem, type Ticker, type TradeIdea, type User } from '../types';
import { useFlipList, useScrollPose } from '../motion';
import MarketStatus from './MarketStatus';
import Sparkline from './Sparkline';

type Props = {
  user: User | null;
  symbol: string;
  onSelectSymbol: (s: string) => void;
  onOpenCalendar?: () => void;
};

const SCREENER_ROWS = 12;
const DAY_MS = 86_400_000;

/** Interleaves asset classes so the screener shows a cross-market mix. */
function mixClasses(rows: Ticker[], n: number): Ticker[] {
  const groups = ASSET_CLASSES.map((c) => rows.filter((r) => guessClass(r.symbol, r) === c.value));
  const out: Ticker[] = [];
  for (let i = 0; out.length < n && groups.some((g) => g.length > i); i++) {
    for (const g of groups) if (g[i] && out.length < n) out.push(g[i]);
  }
  return out;
}

export default function ResearchPanel({ user, symbol, onSelectSymbol, onOpenCalendar }: Props) {
  const [screener, setScreener] = useState<Ticker[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [ideas, setIdeas] = useState<TradeIdea[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchScreener()
      .then((rows) => !cancelled && setScreener(rows))
      .catch((e: Error) => !cancelled && setErr(e.message));
    const now = Date.now();
    fetchCalendar(now - DAY_MS, now + 7 * DAY_MS)
      .then((feed) => !cancelled && setEvents(feed.events))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setErr(null);
    Promise.all([fetchNews(symbol), account.listIdeas(symbol)])
      .then(([items, ideaRows]) => {
        if (cancelled) return;
        setNews(items);
        setIdeas(ideaRows);
      })
      .catch((e: Error) => !cancelled && setErr(e.message));
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  const rows = useMemo(() => mixClasses(screener, SCREENER_ROWS), [screener]);
  const symbols = useMemo(() => rows.map((t) => t.symbol), [rows]);
  const live = useTickers(symbols);
  const sparks = useSparklines(symbols);
  useFlipList(bodyRef, [screener.length, news, ideas, events.length]);
  useScrollPose(bodyRef);
  const upcoming = events.filter((e) => e.ts >= Date.now() - 3600_000 && (e.impact === 'high' || e.impact === 'medium')).slice(0, 6);

  return (
    <>
      <div className="panel-header">
        <span>Research</span>
      </div>
      <div className="panel-body research-panel" ref={bodyRef}>
        {err && <p className="muted">{err}</p>}
        <section>
          <h3 className="panel-subhead">Market screener</h3>
          <ul className="research-list screener-list">
            {rows.map((row) => {
              const t = live[row.symbol] ?? row;
              const chg = t.open ? ((t.last - t.open) / t.open) * 100 : 0;
              return (
                <li key={t.symbol} className="flip-item">
                  <button type="button" className="linkish screener-sym" onClick={() => onSelectSymbol(t.symbol)} title={t.name}>
                    <MarketStatus ticker={t} compact />
                    <span className="screener-sym-text">{displaySymbol(t.symbol)}</span>
                  </button>
                  <Sparkline className="screener-spark" spark={sparks[t.symbol]} live={t.last} up={chg >= 0} title={`${displaySymbol(t.symbol)} trend`} />
                  <span className="screener-last">{formatValue(t.last, t.unit)}</span>
                  <span className={chg >= 0 ? 'up' : 'down'}>{formatPercent(chg)}</span>
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h3 className="panel-subhead">News · {displaySymbol(symbol)}</h3>
          <ul className="research-list news">
            {news.slice(0, 6).map((n, i) => (
              <li key={`${n.link}-${i}`} className="flip-item">
                <a href={n.link} target="_blank" rel="noreferrer">
                  {n.title}
                </a>
                <span className="muted">{n.source}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="panel-subhead research-subhead-row">
            <span>Upcoming events</span>
            {onOpenCalendar && (
              <button type="button" className="linkish" onClick={onOpenCalendar}>
                Full calendar →
              </button>
            )}
          </h3>
          <ul className="research-list">
            {upcoming.map((e) => (
              <li key={e.id} className="flip-item">
                <span className={`cal-impact-dot ${e.impact}`} aria-label={`${e.impact} impact`} />
                <span>
                  <b>{e.country}</b> {e.title}
                </span>
                <span className="muted">{new Date(e.ts).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>
              </li>
            ))}
            {!upcoming.length && <li className="muted">No high or medium impact events scheduled in the published window.</li>}
          </ul>
        </section>
        <section>
          <h3 className="panel-subhead">Community ideas</h3>
          {!user && <p className="muted">Sign in to publish trade ideas.</p>}
          <ul className="research-list">
            {ideas.slice(0, 8).map((idea) => (
              <li key={idea.id} className="flip-item">
                <button type="button" className="linkish" onClick={() => onSelectSymbol(idea.symbol)}>
                  {displaySymbol(idea.symbol)}
                </button>
                <span>{idea.title}</span>
                <span className="muted">{idea.bias}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
