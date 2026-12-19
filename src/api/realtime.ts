import type { Ticker } from '../types';

type Message = { type: string; [key: string]: any };
type Listener = (msg: Message) => void;
export type ConnectionState = 'connecting' | 'open' | 'reconnecting';

/** Single shared WebSocket to the Baahzaar server with ref-counted subscriptions and auto-reconnect. */
class Realtime {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private stateListeners = new Set<(s: ConnectionState) => void>();
  private tickerRefs = new Map<string, number>();
  private klineRefs = new Map<string, number>();
  private retry: number | undefined;
  private attempts = 0;
  state: ConnectionState = 'connecting';

  connect() {
    clearTimeout(this.retry);
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onopen = () => {
      this.attempts = 0;
      this.setState('open');
      if (this.tickerRefs.size) this.send({ op: 'sub', ch: 'ticker', symbols: [...this.tickerRefs.keys()] });
      for (const key of this.klineRefs.keys()) {
        const [symbol, interval] = key.split(':');
        this.send({ op: 'sub', ch: 'kline', symbol, interval });
      }
    };
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data) as Message;
      for (const l of this.listeners) l(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.setState('reconnecting');
      const delay = Math.min(1000 * 2 ** this.attempts++, 15_000);
      this.retry = window.setTimeout(() => this.connect(), delay);
    };
  }

  /** Reconnects so the server picks up a changed session cookie. */
  reconnect() {
    const old = this.ws;
    this.ws = null;
    old?.close();
    this.connect();
  }

  private setState(s: ConnectionState) {
    this.state = s;
    for (const l of this.stateListeners) l(s);
  }

  onState(cb: (s: ConnectionState) => void) {
    this.stateListeners.add(cb);
    return () => void this.stateListeners.delete(cb);
  }

  private send(msg: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  on(type: string, cb: (msg: Message) => void) {
    const listener: Listener = (m) => m.type === type && cb(m);
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  subscribeTickers(symbols: string[], cb: (t: Ticker) => void) {
    const wanted = new Set(symbols);
    const fresh = symbols.filter((s) => {
      const n = this.tickerRefs.get(s) ?? 0;
      this.tickerRefs.set(s, n + 1);
      return n === 0;
    });
    if (fresh.length) this.send({ op: 'sub', ch: 'ticker', symbols: fresh });
    const off = this.on('tickers', (m) => {
      for (const t of m.data as Ticker[]) if (wanted.has(t.symbol)) cb(t);
    });
    return () => {
      off();
      const stale = symbols.filter((s) => {
        const n = (this.tickerRefs.get(s) ?? 1) - 1;
        if (n <= 0) this.tickerRefs.delete(s);
        else this.tickerRefs.set(s, n);
        return n <= 0;
      });
      if (stale.length) this.send({ op: 'unsub', ch: 'ticker', symbols: stale });
    };
  }

  subscribeKline<T>(symbol: string, interval: string, cb: (candle: T) => void) {
    const key = `${symbol}:${interval}`;
    const n = this.klineRefs.get(key) ?? 0;
    this.klineRefs.set(key, n + 1);
    if (n === 0) this.send({ op: 'sub', ch: 'kline', symbol, interval });
    const off = this.on('kline', (m) => m.key === key && cb(m.data));
    return () => {
      off();
      const left = (this.klineRefs.get(key) ?? 1) - 1;
      if (left <= 0) {
        this.klineRefs.delete(key);
        this.send({ op: 'unsub', ch: 'kline', symbol, interval });
      } else this.klineRefs.set(key, left);
    };
  }
}

export const realtime = new Realtime();
realtime.connect();
