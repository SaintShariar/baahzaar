import crypto from 'node:crypto';
import { Router } from 'express';
import { requireAuth } from './auth';
import { notifyUser } from './bus';
import { STARTING_CASH } from './config';
import { all, get, run, tx } from './db';
import { HttpError, badRequest, parsePositive, parseSymbol } from './http';
import { ensureTicker, feed, isTradable, retainTicker } from './market/feed';
import type { Ticker } from './market/types';

type OrderType = 'market' | 'limit' | 'stop' | 'stop_limit';

type OrderRow = {
  id: number;
  user_id: number;
  symbol: string;
  side: 'buy' | 'sell';
  type: OrderType;
  qty: number;
  price: number | null;
  stop_price: number | null;
  stop_loss: number | null;
  take_profit: number | null;
  group_id: string | null;
  status: 'open' | 'filled' | 'cancelled' | 'rejected';
  fill_price: number | null;
  reason: string | null;
  created_at: number;
  updated_at: number;
};

type PositionRow = { user_id: number; symbol: string; qty: number; avg_price: number };
type AccountRow = { user_id: number; cash: number; realized_pnl: number };

const EPSILON = 1e-9;

const orderJson = (o: OrderRow) => ({
  id: o.id,
  symbol: o.symbol,
  side: o.side,
  type: o.type,
  qty: o.qty,
  price: o.price,
  stopPrice: o.stop_price,
  stopLoss: o.stop_loss,
  takeProfit: o.take_profit,
  status: o.status,
  fillPrice: o.fill_price,
  reason: o.reason,
  createdAt: o.created_at,
  updatedAt: o.updated_at,
});

function account(userId: number): AccountRow {
  let acc = get<AccountRow>('SELECT * FROM accounts WHERE user_id = ?', userId);
  if (!acc) {
    run('INSERT INTO accounts (user_id, cash) VALUES (?, ?)', userId, STARTING_CASH);
    acc = get<AccountRow>('SELECT * FROM accounts WHERE user_id = ?', userId)!;
  }
  return acc;
}

/**
 * Applies a fill to the user's cash and signed position (positive = long, negative = short).
 * Opening/extending a short credits sale proceeds and checks simple 2x margin collateral.
 */
function applyFill(userId: number, symbol: string, side: 'buy' | 'sell', qty: number, price: number) {
  const acc = account(userId);
  const pos = get<PositionRow>('SELECT * FROM positions WHERE user_id = ? AND symbol = ?', userId, symbol);
  const curQty = pos?.qty ?? 0;
  const curAvg = pos?.avg_price ?? 0;
  const signedDelta = side === 'buy' ? qty : -qty;
  const nextQty = curQty + signedDelta;
  let cash = acc.cash;
  let realized = 0;

  if (side === 'buy') {
    const coverQty = curQty < 0 ? Math.min(qty, -curQty) : 0;
    const openLongQty = qty - coverQty;
    if (coverQty > 0) {
      realized += (curAvg - price) * coverQty;
      cash -= coverQty * price;
    }
    if (openLongQty > 0) {
      if (openLongQty * price > cash + EPSILON) throw badRequest('Insufficient cash balance');
      cash -= openLongQty * price;
    }
  } else {
    const closeLongQty = curQty > 0 ? Math.min(qty, curQty) : 0;
    const openShortQty = qty - closeLongQty;
    if (closeLongQty > 0) {
      realized += (price - curAvg) * closeLongQty;
      cash += closeLongQty * price;
    }
    if (openShortQty > 0) {
      // Allow shorting up to 2x account cash collateral for paper trading.
      if (openShortQty * price > Math.max(cash, 0) * 2 + EPSILON) {
        throw badRequest('Insufficient margin to open short position');
      }
      cash += openShortQty * price;
    }
  }

  let nextAvg = price;
  if (Math.abs(nextQty) <= EPSILON) {
    run('DELETE FROM positions WHERE user_id = ? AND symbol = ?', userId, symbol);
  } else {
    if ((curQty >= 0 && nextQty > 0 && side === 'buy') || (curQty <= 0 && nextQty < 0 && side === 'sell')) {
      nextAvg = (Math.abs(curQty) * curAvg + qty * price) / Math.abs(nextQty);
    } else if (Math.sign(curQty) === Math.sign(nextQty)) {
      nextAvg = curAvg;
    }
    run(
      `INSERT INTO positions (user_id, symbol, qty, avg_price) VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, symbol) DO UPDATE SET qty = excluded.qty, avg_price = excluded.avg_price`,
      userId,
      symbol,
      nextQty,
      nextAvg,
    );
  }

  run('UPDATE accounts SET cash = ?, realized_pnl = realized_pnl + ? WHERE user_id = ?', cash, realized, userId);
}

/** Open orders indexed by symbol for fast matching on each tick. */
const openOrders = new Map<string, OrderRow[]>();
const watching = new Map<string, () => void>();

function index(o: OrderRow) {
  const list = openOrders.get(o.symbol) ?? [];
  list.push(o);
  openOrders.set(o.symbol, list);
  if (!watching.has(o.symbol)) watching.set(o.symbol, retainTicker(o.symbol));
}

function unindex(id: number) {
  for (const [symbol, list] of openOrders) {
    const next = list.filter((o) => o.id !== id);
    if (next.length !== list.length) {
      if (next.length) openOrders.set(symbol, next);
      else {
        openOrders.delete(symbol);
        watching.get(symbol)?.();
        watching.delete(symbol);
      }
      return;
    }
  }
}

function spawnBrackets(order: OrderRow, fillPrice: number) {
  if (!order.stop_loss && !order.take_profit) return;
  const exitSide: 'buy' | 'sell' = order.side === 'buy' ? 'sell' : 'buy';
  const groupId = crypto.randomBytes(8).toString('hex');
  const now = Date.now();
  const created: OrderRow[] = [];

  if (order.stop_loss && order.stop_loss > 0) {
    const { lastInsertRowid } = run(
      `INSERT INTO orders (user_id, symbol, side, type, qty, price, stop_price, group_id, status, created_at, updated_at)
       VALUES (?, ?, ?, 'stop', ?, NULL, ?, ?, 'open', ?, ?)`,
      order.user_id,
      order.symbol,
      exitSide,
      order.qty,
      order.stop_loss,
      groupId,
      now,
      now,
    );
    created.push(get<OrderRow>('SELECT * FROM orders WHERE id = ?', lastInsertRowid)!);
  }
  if (order.take_profit && order.take_profit > 0) {
    const { lastInsertRowid } = run(
      `INSERT INTO orders (user_id, symbol, side, type, qty, price, stop_price, group_id, status, created_at, updated_at)
       VALUES (?, ?, ?, 'limit', ?, ?, NULL, ?, 'open', ?, ?)`,
      order.user_id,
      order.symbol,
      exitSide,
      order.qty,
      order.take_profit,
      groupId,
      now,
      now,
    );
    created.push(get<OrderRow>('SELECT * FROM orders WHERE id = ?', lastInsertRowid)!);
  }
  for (const child of created) {
    index(child);
    notifyUser(order.user_id, { type: 'order', data: orderJson(child) });
  }
  void fillPrice;
}

function shouldFill(order: OrderRow, last: number): { fill: boolean; execPrice: number } {
  if (order.type === 'limit') {
    const p = order.price ?? 0;
    const hit = order.side === 'buy' ? last <= p : last >= p;
    return { fill: hit, execPrice: p };
  }
  if (order.type === 'stop') {
    const sp = order.stop_price ?? 0;
    const hit = order.side === 'buy' ? last >= sp : last <= sp;
    return { fill: hit, execPrice: last };
  }
  if (order.type === 'stop_limit') {
    const sp = order.stop_price ?? 0;
    const p = order.price ?? 0;
    const triggered = order.side === 'buy' ? last >= sp : last <= sp;
    const limitOk = order.side === 'buy' ? last <= p : last >= p;
    return { fill: triggered && limitOk, execPrice: p };
  }
  return { fill: false, execPrice: last };
}

function match(batch: Ticker[]) {
  for (const t of batch) {
    const list = openOrders.get(t.symbol);
    if (!list) continue;
    for (const order of [...list]) {
      const { fill, execPrice } = shouldFill(order, t.last);
      if (!fill) continue;
      unindex(order.id);
      const now = Date.now();
      let filled = false;
      try {
        tx(() => {
          applyFill(order.user_id, order.symbol, order.side, order.qty, execPrice);
          run("UPDATE orders SET status = 'filled', fill_price = ?, updated_at = ? WHERE id = ?", execPrice, now, order.id);
          if (order.group_id) {
            const siblings = all<OrderRow>(
              "SELECT * FROM orders WHERE group_id = ? AND id != ? AND status = 'open'",
              order.group_id,
              order.id,
            );
            for (const sib of siblings) {
              unindex(sib.id);
              run("UPDATE orders SET status = 'cancelled', reason = 'OCO sibling filled', updated_at = ? WHERE id = ?", now, sib.id);
              notifyUser(sib.user_id, { type: 'order', data: orderJson(get<OrderRow>('SELECT * FROM orders WHERE id = ?', sib.id)!) });
            }
          }
          filled = true;
        });
      } catch (e) {
        const reason = e instanceof HttpError ? e.message : 'Fill failed';
        run("UPDATE orders SET status = 'rejected', reason = ?, updated_at = ? WHERE id = ?", reason, now, order.id);
      }
      const updated = get<OrderRow>('SELECT * FROM orders WHERE id = ?', order.id)!;
      notifyUser(order.user_id, { type: 'order', data: orderJson(updated) });
      if (filled) spawnBrackets(order, execPrice);
    }
  }
}

export function startTradingEngine() {
  for (const o of all<OrderRow>("SELECT * FROM orders WHERE status = 'open'")) index(o);
  feed.on('tickers', match);
}

function portfolio(userId: number) {
  const acc = account(userId);
  return {
    account: { cash: acc.cash, realizedPnl: acc.realized_pnl, startingCash: STARTING_CASH },
    positions: all<PositionRow>('SELECT * FROM positions WHERE user_id = ? ORDER BY symbol', userId).map((p) => ({
      symbol: p.symbol,
      qty: p.qty,
      avgPrice: p.avg_price,
    })),
    openOrders: all<OrderRow>("SELECT * FROM orders WHERE user_id = ? AND status = 'open' ORDER BY created_at DESC", userId).map(orderJson),
    history: all<OrderRow>(
      "SELECT * FROM orders WHERE user_id = ? AND status != 'open' ORDER BY updated_at DESC LIMIT 120",
      userId,
    ).map(orderJson),
  };
}

export const tradingRouter = Router();
tradingRouter.use(requireAuth);

tradingRouter.get('/portfolio', (req, res) => {
  res.json(portfolio(req.userId!));
});

tradingRouter.post('/orders', async (req, res) => {
  const userId = req.userId!;
  const symbol = parseSymbol(req.body?.symbol);
  const side = req.body?.side;
  const type: OrderType = req.body?.type;
  if (side !== 'buy' && side !== 'sell') throw badRequest('Side must be buy or sell');
  if (!['market', 'limit', 'stop', 'stop_limit'].includes(type)) {
    throw badRequest('Type must be market, limit, stop, or stop_limit');
  }
  const qty = parsePositive(req.body?.qty, 'Quantity');
  const stopLoss = req.body?.stopLoss ? parsePositive(req.body.stopLoss, 'Stop-loss') : null;
  const takeProfit = req.body?.takeProfit ? parsePositive(req.body.takeProfit, 'Take-profit') : null;
  const ticker = await ensureTicker(symbol, 20_000);
  if (!ticker) throw badRequest(`${symbol} is not available for trading`);
  if (!isTradable(ticker)) {
    const name = ticker.name ?? symbol;
    const reference = ticker.kind === 'economic' || ticker.kind === 'index' || ticker.unit === '%';
    throw badRequest(
      reference
        ? `${name} is a reference series and can't be traded`
        : `Paper trading supports USD-quoted markets; ${name} is quoted in ${ticker.currency}`,
    );
  }
  const last = ticker.last;
  const now = Date.now();

  if (type === 'market') {
    const order = tx(() => {
      applyFill(userId, symbol, side, qty, last);
      const { lastInsertRowid } = run(
        `INSERT INTO orders (user_id, symbol, side, type, qty, price, stop_price, stop_loss, take_profit, status, fill_price, created_at, updated_at)
         VALUES (?, ?, ?, 'market', ?, NULL, NULL, ?, ?, 'filled', ?, ?, ?)`,
        userId,
        symbol,
        side,
        qty,
        stopLoss,
        takeProfit,
        last,
        now,
        now,
      );
      return get<OrderRow>('SELECT * FROM orders WHERE id = ?', lastInsertRowid)!;
    });
    spawnBrackets(order, last);
    res.status(201).json({ order: orderJson(order), portfolio: portfolio(userId) });
    return;
  }

  const price = type === 'limit' || type === 'stop_limit' ? parsePositive(req.body?.price, 'Limit price') : null;
  const stopPrice = type === 'stop' || type === 'stop_limit' ? parsePositive(req.body?.stopPrice, 'Stop price') : null;
  const openCount = get<{ n: number }>("SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status = 'open'", userId)!.n;
  if (openCount >= 120) throw badRequest('You can have up to 120 open orders');

  const { lastInsertRowid } = run(
    `INSERT INTO orders (user_id, symbol, side, type, qty, price, stop_price, stop_loss, take_profit, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
    userId,
    symbol,
    side,
    type,
    qty,
    price,
    stopPrice,
    stopLoss,
    takeProfit,
    now,
    now,
  );
  const order = get<OrderRow>('SELECT * FROM orders WHERE id = ?', lastInsertRowid)!;
  index(order);
  match([{ symbol, last } as Ticker]);
  res.status(201).json({ order: orderJson(get<OrderRow>('SELECT * FROM orders WHERE id = ?', order.id)!), portfolio: portfolio(userId) });
});

tradingRouter.delete('/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const { changes } = run(
    "UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ? AND user_id = ? AND status = 'open'",
    Date.now(),
    id,
    req.userId!,
  );
  if (!changes) throw new HttpError(404, 'Open order not found');
  unindex(id);
  res.json(portfolio(req.userId!));
});

tradingRouter.post('/reset', (req, res) => {
  const userId = req.userId!;
  tx(() => {
    for (const o of all<OrderRow>("SELECT id FROM orders WHERE user_id = ? AND status = 'open'", userId)) unindex(o.id);
    run('DELETE FROM orders WHERE user_id = ?', userId);
    run('DELETE FROM positions WHERE user_id = ?', userId);
    run('UPDATE accounts SET cash = ?, realized_pnl = 0 WHERE user_id = ?', STARTING_CASH, userId);
  });
  notifyUser(userId, { type: 'portfolio' });
  res.json(portfolio(userId));
});
