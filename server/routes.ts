import { Router } from 'express';
import { requireAuth } from './auth';
import { all, get, run } from './db';
import { HttpError, badRequest, parseInterval, parseSymbol, SYMBOL_PATTERN, SYMBOL_RE } from './http';
import { getCalendar, getEventHistory } from './market/calendar';
import { CATALOG } from './market/catalog';
import { getCandles, getCryptoSymbols, getMode, getSparklines, getTickers, search } from './market/feed';
import type { AssetClass } from './market/types';

const ASSET_CLASSES: AssetClass[] = ['crypto', 'stocks', 'indices', 'forex', 'commodities', 'realestate', 'rates'];

export const marketRouter = Router();

marketRouter.get('/status', (_req, res) => {
  res.json({ mode: getMode() });
});

marketRouter.get('/catalog', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=3600').json({ catalog: CATALOG });
});

marketRouter.get('/symbols', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300').json({ symbols: getCryptoSymbols() });
});

marketRouter.get('/search', async (req, res) => {
  const q = String(req.query.q ?? '').slice(0, 60);
  const cls = ASSET_CLASSES.includes(req.query.class as AssetClass) ? (req.query.class as AssetClass) : undefined;
  res.json({ results: await search(q, cls) });
});

marketRouter.get('/tickers', async (req, res) => {
  const symbols = String(req.query.symbols ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => SYMBOL_RE.test(s))
    .slice(0, 200);
  res.json({ tickers: await getTickers(symbols) });
});

marketRouter.get('/candles', async (req, res) => {
  const symbol = parseSymbol(req.query.symbol);
  const interval = parseInterval(req.query.interval);
  try {
    res.json({ candles: await getCandles(symbol, interval) });
  } catch {
    throw badRequest(`Could not load ${symbol}. Check the symbol and try again.`);
  }
});

marketRouter.get('/screener', async (_req, res) => {
  const symbols = CATALOG.map((c) => c.symbol).slice(0, 60);
  const tickers = await getTickers(symbols);
  res.json({ rows: tickers });
});

marketRouter.get('/sparklines', async (req, res) => {
  const symbols = [
    ...new Set(
      String(req.query.symbols ?? '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => SYMBOL_RE.test(s)),
    ),
  ].slice(0, 80);
  res.set('Cache-Control', 'private, max-age=30').json({ sparklines: await getSparklines(symbols) });
});

const WEEK_MS = 7 * 86_400_000;

marketRouter.get('/calendar', async (req, res) => {
  const now = Date.now();
  const from = Number(req.query.from ?? now - WEEK_MS);
  const to = Number(req.query.to ?? now + WEEK_MS);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 5 * WEEK_MS) throw badRequest('Invalid calendar range');
  res.set('Cache-Control', 'no-cache').json(await getCalendar(from, to));
});

marketRouter.get('/calendar/history', (req, res) => {
  const title = String(req.query.title ?? '').slice(0, 120);
  const country = String(req.query.country ?? '').slice(0, 8).toUpperCase();
  if (!title || !country) throw badRequest('title and country are required');
  res.json({ events: getEventHistory(title, country) });
});

function parseRssItems(xml: string, symbol: string) {
  const items: { title: string; link: string; source: string; publishedAt: string; symbol: string }[] = [];
  const blocks = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  for (const block of blocks.slice(0, 12)) {
    const title = (block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").trim();
    const link = (block.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '').trim();
    const pubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? '').trim();
    if (title && link) items.push({ title, link, source: 'Yahoo Finance', publishedAt: pubDate || new Date().toISOString(), symbol });
  }
  return items;
}

marketRouter.get('/news', async (req, res) => {
  const symbol = typeof req.query.symbol === 'string' && SYMBOL_RE.test(req.query.symbol.toUpperCase())
    ? req.query.symbol.toUpperCase()
    : 'SPY';
  const querySym = symbol.endsWith('USDT') ? `${symbol.replace(/USDT$/, '')}-USD` : symbol.startsWith('FRED:') ? 'SPY' : symbol;
  try {
    const r = await fetch(`https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(querySym)}&region=US&lang=en-US`, {
      signal: AbortSignal.timeout(4000),
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (r.ok) {
      const items = parseRssItems(await r.text(), symbol);
      if (items.length) {
        res.json({ items });
        return;
      }
    }
  } catch {
    /* fallback below when offline */
  }
  res.json({
    items: [
      { title: `${symbol} tracks key technical level as momentum shifts`, link: 'https://finance.yahoo.com/', source: 'Market Pulse', publishedAt: new Date().toISOString(), symbol },
      { title: 'Treasury yields steady ahead of upcoming macro inflation print', link: 'https://fred.stlouisfed.org/', source: 'Macro Wire', publishedAt: new Date(Date.now() - 3600_000).toISOString(), symbol: 'FRED:DGS10' },
      { title: 'Tech equities and crypto lead multi-asset intraday volume', link: 'https://finance.yahoo.com/', source: 'Desk Brief', publishedAt: new Date(Date.now() - 7200_000).toISOString(), symbol: '^IXIC' },
      { title: 'Housing affordability in focus as 30Y mortgage rates hover near key range', link: 'https://fred.stlouisfed.org/', source: 'Rates Daily', publishedAt: new Date(Date.now() - 10_800_000).toISOString(), symbol: 'FRED:MORTGAGE30US' },
    ],
  });
});

export const ideasRouter = Router();

type IdeaRow = {
  id: number;
  user_id: number;
  author_name: string;
  symbol: string;
  interval: string;
  bias: 'long' | 'short' | 'neutral';
  title: string;
  body: string;
  entry_price: number | null;
  target_price: number | null;
  stop_price: number | null;
  created_at: number;
};

const ideaJson = (r: IdeaRow) => ({
  id: r.id,
  userId: r.user_id,
  authorName: r.author_name,
  symbol: r.symbol,
  interval: r.interval,
  bias: r.bias,
  title: r.title,
  body: r.body,
  entryPrice: r.entry_price,
  targetPrice: r.target_price,
  stopPrice: r.stop_price,
  createdAt: r.created_at,
});

ideasRouter.get('/', (req, res) => {
  const sym = typeof req.query.symbol === 'string' && SYMBOL_RE.test(req.query.symbol.toUpperCase())
    ? req.query.symbol.toUpperCase()
    : null;
  const rows = sym
    ? all<IdeaRow>('SELECT * FROM ideas WHERE symbol = ? ORDER BY created_at DESC LIMIT 60', sym)
    : all<IdeaRow>('SELECT * FROM ideas ORDER BY created_at DESC LIMIT 60');
  res.json({ ideas: rows.map(ideaJson) });
});

ideasRouter.post('/', requireAuth, (req, res) => {
  const symbol = parseSymbol(req.body?.symbol);
  const interval = parseInterval(req.body?.interval ?? '1d');
  const bias = req.body?.bias;
  if (!['long', 'short', 'neutral'].includes(bias)) throw badRequest('Bias must be long, short, or neutral');
  const title = String(req.body?.title ?? '').trim().slice(0, 120);
  const body = String(req.body?.body ?? '').trim().slice(0, 1000);
  if (!title) throw badRequest('Title is required');
  const user = get<{ name: string }>('SELECT name FROM users WHERE id = ?', req.userId!)!;
  const num = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const { lastInsertRowid } = run(
    `INSERT INTO ideas (user_id, author_name, symbol, interval, bias, title, body, entry_price, target_price, stop_price, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    req.userId!,
    user.name,
    symbol,
    interval,
    bias,
    title,
    body,
    num(req.body?.entryPrice),
    num(req.body?.targetPrice),
    num(req.body?.stopPrice),
    Date.now(),
  );
  res.status(201).json({ idea: ideaJson(get<IdeaRow>('SELECT * FROM ideas WHERE id = ?', lastInsertRowid)!) });
});

ideasRouter.delete('/:id', requireAuth, (req, res) => {
  const { changes } = run('DELETE FROM ideas WHERE id = ? AND user_id = ?', Number(req.params.id), req.userId!);
  if (!changes) throw new HttpError(404, 'Idea not found');
  res.status(204).end();
});

export const meRouter = Router();
meRouter.use(requireAuth);

const MAX_JSON = 100_000;

function serialize(value: unknown): string {
  const json = JSON.stringify(value ?? null);
  if (json.length > MAX_JSON) throw badRequest('Payload too large');
  return json;
}

meRouter.get('/settings', (req, res) => {
  const row = get<{ data: string }>('SELECT data FROM settings WHERE user_id = ?', req.userId!);
  res.json({ settings: row ? JSON.parse(row.data) : null });
});

meRouter.put('/settings', (req, res) => {
  if (typeof req.body?.settings !== 'object' || req.body.settings === null) throw badRequest('Settings must be an object');
  run(
    `INSERT INTO settings (user_id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    req.userId!,
    serialize(req.body.settings),
    Date.now(),
  );
  res.status(204).end();
});

const CHART_KEY_RE = new RegExp(`^${SYMBOL_PATTERN}:(1m|5m|15m|30m|1h|4h|1d|1w|1M)$`);

meRouter.get('/drawings/:key', (req, res) => {
  if (!CHART_KEY_RE.test(req.params.key)) throw badRequest('Invalid chart key');
  const row = get<{ data: string }>('SELECT data FROM drawings WHERE user_id = ? AND chart_key = ?', req.userId!, req.params.key);
  res.json({ drawings: row ? JSON.parse(row.data) : [] });
});

meRouter.put('/drawings/:key', (req, res) => {
  if (!CHART_KEY_RE.test(req.params.key)) throw badRequest('Invalid chart key');
  const drawings = req.body?.drawings;
  if (!Array.isArray(drawings) || drawings.length > 200) throw badRequest('Drawings must be an array of at most 200 items');
  if (drawings.length) {
    run(
      `INSERT INTO drawings (user_id, chart_key, data) VALUES (?, ?, ?)
       ON CONFLICT (user_id, chart_key) DO UPDATE SET data = excluded.data`,
      req.userId!,
      req.params.key,
      serialize(drawings),
    );
  } else {
    run('DELETE FROM drawings WHERE user_id = ? AND chart_key = ?', req.userId!, req.params.key);
  }
  res.status(204).end();
});
