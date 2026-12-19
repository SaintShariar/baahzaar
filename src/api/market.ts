import type { AssetClass, CalendarEvent, CalendarFeed, Candle, CatalogEntry, Interval, NewsItem, SearchResult, Spark, Ticker } from '../types';
import { api } from './http';
import { realtime } from './realtime';

export type Mode = 'live' | 'demo';

/** lightweight-charts renders timestamps as UTC, so shift them to display local time. */
export const TZ_OFFSET = new Date().getTimezoneOffset() * 60;

const toChart = (c: Candle): Candle => ({ ...c, time: c.time - TZ_OFFSET });

export async function fetchMode(): Promise<Mode> {
  return (await api<{ mode: Mode }>('/api/market/status')).mode;
}

export async function fetchCandles(symbol: string, interval: Interval): Promise<Candle[]> {
  const { candles } = await api<{ candles: Candle[] }>(`/api/market/candles?symbol=${encodeURIComponent(symbol)}&interval=${interval}`);
  return candles.map(toChart);
}

export function subscribeCandles(symbol: string, interval: Interval, onCandle: (c: Candle) => void) {
  return realtime.subscribeKline<Candle>(symbol, interval, (c) => onCandle(toChart(c)));
}

export async function fetchTickers(symbols: string[]): Promise<Ticker[]> {
  if (!symbols.length) return [];
  return (await api<{ tickers: Ticker[] }>(`/api/market/tickers?symbols=${encodeURIComponent(symbols.join(','))}`)).tickers;
}

export function subscribeTickers(symbols: string[], onTicker: (t: Ticker) => void) {
  return realtime.subscribeTickers(symbols, onTicker);
}

let catalogCache: Promise<CatalogEntry[]> | null = null;

export function fetchCatalog(): Promise<CatalogEntry[]> {
  catalogCache ??= api<{ catalog: CatalogEntry[] }>('/api/market/catalog')
    .then((r) => r.catalog)
    .catch((e) => {
      catalogCache = null;
      throw e;
    });
  return catalogCache;
}

export async function searchSymbols(query: string, assetClass?: AssetClass, signal?: AbortSignal): Promise<SearchResult[]> {
  const params = new URLSearchParams({ q: query });
  if (assetClass) params.set('class', assetClass);
  return (await api<{ results: SearchResult[] }>(`/api/market/search?${params}`, { signal })).results;
}

export async function fetchScreener(): Promise<Ticker[]> {
  return (await api<{ rows: Ticker[] }>('/api/market/screener')).rows;
}

export async function fetchNews(symbol: string): Promise<NewsItem[]> {
  return (await api<{ items: NewsItem[] }>(`/api/market/news?symbol=${encodeURIComponent(symbol)}`)).items;
}

export async function fetchSparklines(symbols: string[]): Promise<Record<string, Spark>> {
  if (!symbols.length) return {};
  return (await api<{ sparklines: Record<string, Spark> }>(`/api/market/sparklines?symbols=${encodeURIComponent(symbols.join(','))}`)).sparklines;
}

/** Economic calendar events released in [from, to) (UTC milliseconds). */
export async function fetchCalendar(from: number, to: number): Promise<CalendarFeed> {
  return api<CalendarFeed>(`/api/market/calendar?from=${from}&to=${to}`);
}

export async function fetchEventHistory(title: string, country: string): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({ title, country });
  return (await api<{ events: CalendarEvent[] }>(`/api/market/calendar/history?${params}`)).events;
}
