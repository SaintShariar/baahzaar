import { Router } from 'express';
import { requireAuth } from './auth';
import { notifyUser } from './bus';
import { all, get, run } from './db';
import { HttpError, badRequest, parsePositive, parseSymbol } from './http';
import { ensureTicker, feed, retainTicker } from './market/feed';
import type { Ticker } from './market/types';

type AlertRow = {
  id: number;
  user_id: number;
  symbol: string;
  condition: 'above' | 'below';
  price: number;
  note: string;
  status: 'active' | 'triggered';
  created_at: number;
  triggered_at: number | null;
  triggered_price: number | null;
};

const toJson = (a: AlertRow) => ({
  id: a.id,
  symbol: a.symbol,
  condition: a.condition,
  price: a.price,
  note: a.note,
  status: a.status,
  createdAt: a.created_at,
  triggeredAt: a.triggered_at,
  triggeredPrice: a.triggered_price,
});

const MAX_ACTIVE = 100;

/** Active alerts indexed by symbol so each tick only checks relevant alerts. */
const active = new Map<string, AlertRow[]>();
const watching = new Map<string, () => void>();

function index(alert: AlertRow) {
  const list = active.get(alert.symbol) ?? [];
  list.push(alert);
  active.set(alert.symbol, list);
  if (!watching.has(alert.symbol)) watching.set(alert.symbol, retainTicker(alert.symbol));
}

function unindex(id: number) {
  for (const [symbol, list] of active) {
    const next = list.filter((a) => a.id !== id);
    if (next.length !== list.length) {
      if (next.length) active.set(symbol, next);
      else {
        active.delete(symbol);
        watching.get(symbol)?.();
        watching.delete(symbol);
      }
      return;
    }
  }
}

function check(batch: Ticker[]) {
  for (const t of batch) {
    const list = active.get(t.symbol);
    if (!list) continue;
    for (const alert of list) {
      const hit = alert.condition === 'above' ? t.last >= alert.price : t.last <= alert.price;
      if (!hit) continue;
      const now = Date.now();
      run("UPDATE alerts SET status = 'triggered', triggered_at = ?, triggered_price = ? WHERE id = ?", now, t.last, alert.id);
      unindex(alert.id);
      notifyUser(alert.user_id, {
        type: 'alert',
        data: toJson({ ...alert, status: 'triggered', triggered_at: now, triggered_price: t.last }),
      });
    }
  }
}

export function startAlertEngine() {
  for (const a of all<AlertRow>("SELECT * FROM alerts WHERE status = 'active'")) index(a);
  feed.on('tickers', check);
}

export const alertsRouter = Router();
alertsRouter.use(requireAuth);

alertsRouter.get('/', (req, res) => {
  const rows = all<AlertRow>(
    "SELECT * FROM alerts WHERE user_id = ? ORDER BY status = 'active' DESC, COALESCE(triggered_at, created_at) DESC LIMIT 200",
    req.userId!,
  );
  res.json({ alerts: rows.map(toJson) });
});

alertsRouter.post('/', async (req, res) => {
  const symbol = parseSymbol(req.body?.symbol);
  const price = parsePositive(req.body?.price, 'Price');
  const note = String(req.body?.note ?? '').trim().slice(0, 140);
  const ticker = await ensureTicker(symbol, 30_000);
  if (!ticker) throw badRequest(`${symbol} is not available`);
  const condition = req.body?.condition === 'above' || req.body?.condition === 'below'
    ? req.body.condition
    : price >= ticker.last ? 'above' : 'below';
  const count = get<{ n: number }>("SELECT COUNT(*) AS n FROM alerts WHERE user_id = ? AND status = 'active'", req.userId!)!.n;
  if (count >= MAX_ACTIVE) throw badRequest(`You can have up to ${MAX_ACTIVE} active alerts`);

  const { lastInsertRowid } = run(
    'INSERT INTO alerts (user_id, symbol, condition, price, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    req.userId!,
    symbol,
    condition,
    price,
    note,
    Date.now(),
  );
  const alert = get<AlertRow>('SELECT * FROM alerts WHERE id = ?', lastInsertRowid)!;
  index(alert);
  check([ticker]);
  res.status(201).json({ alert: toJson(get<AlertRow>('SELECT * FROM alerts WHERE id = ?', alert.id)!) });
});

alertsRouter.delete('/triggered', (req, res) => {
  run("DELETE FROM alerts WHERE user_id = ? AND status = 'triggered'", req.userId!);
  res.status(204).end();
});

alertsRouter.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const { changes } = run('DELETE FROM alerts WHERE id = ? AND user_id = ?', id, req.userId!);
  if (!changes) throw new HttpError(404, 'Alert not found');
  unindex(id);
  res.status(204).end();
});
