import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { userIdFromCookie } from './auth';
import { userBus, type UserMessage } from './bus';
import { INTERVALS, SYMBOL_RE, type Interval } from './http';
import { feed, getMode, getTicker, retainKline, retainTicker } from './market/feed';
import type { Candle, Ticker } from './market/types';

type Client = {
  ws: WebSocket;
  userId: number | null;
  alive: boolean;
  tickers: Map<string, () => void>;
  klines: Map<string, () => void>;
};

const MAX_TICKERS = 300;
const MAX_KLINES = 8;

function send(ws: WebSocket, message: unknown) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

function validSymbols(value: unknown): string[] {
  return Array.isArray(value) ? value.map((s) => String(s).toUpperCase()).filter((s) => SYMBOL_RE.test(s)) : [];
}

function handle(client: Client, raw: string) {
  let msg: any;
  try {
    msg = JSON.parse(raw);
  } catch {
    return;
  }
  if (msg.ch === 'ticker') {
    const symbols = validSymbols(msg.symbols);
    if (msg.op === 'sub') {
      for (const s of symbols) {
        if (!client.tickers.has(s) && client.tickers.size < MAX_TICKERS) client.tickers.set(s, retainTicker(s));
      }
      const snapshot = symbols.map(getTicker).filter(Boolean);
      if (snapshot.length) send(client.ws, { type: 'tickers', data: snapshot });
    } else if (msg.op === 'unsub') {
      for (const s of symbols) {
        client.tickers.get(s)?.();
        client.tickers.delete(s);
      }
    }
  } else if (msg.ch === 'kline') {
    const symbol = String(msg.symbol ?? '').toUpperCase();
    const interval = msg.interval as Interval;
    if (!SYMBOL_RE.test(symbol) || !INTERVALS.includes(interval)) return;
    const key = `${symbol}:${interval}`;
    if (msg.op === 'sub' && !client.klines.has(key) && client.klines.size < MAX_KLINES) {
      client.klines.set(key, retainKline(symbol, interval));
    } else if (msg.op === 'unsub') {
      client.klines.get(key)?.();
      client.klines.delete(key);
    }
  }
}

export function attachRealtime(server: http.Server) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
  const clients = new Set<Client>();

  wss.on('connection', (ws, req) => {
    const client: Client = { ws, userId: userIdFromCookie(req.headers.cookie), alive: true, tickers: new Map(), klines: new Map() };
    clients.add(client);
    send(ws, { type: 'hello', mode: getMode(), authenticated: client.userId !== null });
    ws.on('pong', () => (client.alive = true));
    ws.on('message', (raw) => handle(client, raw.toString()));
    ws.on('close', () => {
      clients.delete(client);
      for (const release of client.klines.values()) release();
      for (const release of client.tickers.values()) release();
    });
  });

  feed.on('tickers', (batch: Ticker[]) => {
    for (const c of clients) {
      if (!c.tickers.size) continue;
      const data = batch.filter((t) => c.tickers.has(t.symbol));
      if (data.length) send(c.ws, { type: 'tickers', data });
    }
  });

  feed.on('kline', (key: string, candle: Candle) => {
    for (const c of clients) if (c.klines.has(key)) send(c.ws, { type: 'kline', key, data: candle });
  });

  userBus.on('message', (userId: number, message: UserMessage) => {
    for (const c of clients) if (c.userId === userId) send(c.ws, message);
  });

  setInterval(() => {
    for (const c of clients) {
      if (!c.alive) {
        c.ws.terminate();
        continue;
      }
      c.alive = false;
      c.ws.ping();
    }
  }, 30_000);
}
