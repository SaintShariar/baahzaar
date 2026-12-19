// End-to-end API check against a running server: node scripts/smoke-test.mjs [baseUrl]
const BASE = process.argv[2] ?? 'http://localhost:4000';
let cookie = '';

async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(data)}`);
  return data;
}

const check = (label, cond) => {
  if (!cond) throw new Error(`FAILED: ${label}`);
  console.log(`ok  ${label}`);
};

const { mode } = await call('GET', '/api/market/status');
console.log(`mode: ${mode}`);
const { candles } = await call('GET', '/api/market/candles?symbol=BTCUSDT&interval=1h');
check('candles load', candles.length > 100);
const { tickers } = await call('GET', '/api/market/tickers?symbols=BTCUSDT,ETHUSDT');
check('tickers load', tickers.length === 2);
const last = tickers[0].last;

const multi = ['AAPL', 'EURUSD=X', '^GSPC', 'GC=F', 'FRED:MORTGAGE30US'];
const { tickers: multiTickers } = await call('GET', `/api/market/tickers?symbols=${encodeURIComponent(multi.join(','))}`);
check('stock, forex, index, commodity and rate tickers load', multiTickers.length === multi.length);
check('rates carry a % unit', multiTickers.find((t) => t.symbol === 'FRED:MORTGAGE30US').unit === '%');
for (const [symbol, interval] of [['AAPL', '1d'], ['EURUSD=X', '1h'], ['FRED:MSPUS', '1d']]) {
  const r = await call('GET', `/api/market/candles?symbol=${encodeURIComponent(symbol)}&interval=${interval}`);
  check(`${symbol} candles load`, r.candles.length > 20);
}
check('tickers report market state', multiTickers.every((t) => typeof t.marketState === 'string'));
check('rates report economic state', multiTickers.find((t) => t.symbol === 'FRED:MORTGAGE30US').marketState === 'economic');

const sparkSymbols = ['AAPL', 'EURUSD=X', 'BTCUSDT', 'FRED:DGS10'];
const { sparklines: sparks } = await call('GET', `/api/market/sparklines?symbols=${encodeURIComponent(sparkSymbols.join(','))}`);
check('sparklines load for every asset class', sparkSymbols.every((s) => sparks[s]?.points.length > 1));

const calendar = await call('GET', '/api/market/calendar');
check('calendar loads', Array.isArray(calendar.events) && ['live', 'cache', 'sample'].includes(calendar.source));
check('calendar response is provider-neutral', !/:\/\//.test(JSON.stringify(calendar)));
check('calendar events are well formed', calendar.events.every((e) => e.id && e.title && e.country && Number.isFinite(e.ts)));
const sample = calendar.events.find((e) => e.country === 'USD') ?? calendar.events[0];
if (sample) {
  const q = `title=${encodeURIComponent(sample.title)}&country=${encodeURIComponent(sample.country)}`;
  check('calendar history loads', Array.isArray((await call('GET', `/api/market/calendar/history?${q}`)).events));
}

check('search finds stocks', (await call('GET', '/api/market/search?q=apple')).results.some((r) => r.symbol === 'AAPL'));
check('catalog lists real estate', (await call('GET', '/api/market/catalog')).catalog.some((e) => e.assetClass === 'realestate'));

const email = `smoke${Date.now()}@example.com`;
const { user } = await call('POST', '/api/auth/register', { name: 'Smoke Test', email, password: 'password123' });
check('register', user.email === email);
check('me', (await call('GET', '/api/auth/me')).user.id === user.id);

await call('PUT', '/api/me/settings', { settings: { symbol: 'ETHUSDT' } });
check('settings round-trip', (await call('GET', '/api/me/settings')).settings.symbol === 'ETHUSDT');
await call('PUT', '/api/me/drawings/BTCUSDT:1h', { drawings: [{ kind: 'hline', price: 1 }] });
check('drawings round-trip', (await call('GET', '/api/me/drawings/BTCUSDT:1h')).drawings.length === 1);

const { alert } = await call('POST', '/api/alerts', { symbol: 'BTCUSDT', price: last * 2 });
check('alert created above', alert.condition === 'above' && alert.status === 'active');
const { alert: instant } = await call('POST', '/api/alerts', { symbol: 'BTCUSDT', price: last * 2, condition: 'below' });
check('alert triggers immediately when already crossed', instant.status === 'triggered');

const buy = await call('POST', '/api/trading/orders', { symbol: 'BTCUSDT', side: 'buy', type: 'market', qty: 0.5 });
check('market buy filled', buy.order.status === 'filled' && buy.portfolio.positions[0].qty === 0.5);
const limit = await call('POST', '/api/trading/orders', { symbol: 'BTCUSDT', side: 'buy', type: 'limit', qty: 0.1, price: last / 2 });
check('limit order rests', limit.order.status === 'open');
const cancelled = await call('DELETE', `/api/trading/orders/${limit.order.id}`);
check('limit cancelled', cancelled.openOrders.length === 0);
const sell = await call('POST', '/api/trading/orders', { symbol: 'BTCUSDT', side: 'sell', type: 'market', qty: 0.5 });
check('market sell closes position', sell.portfolio.positions.length === 0);
const short = await call('POST', '/api/trading/orders', { symbol: 'BTCUSDT', side: 'sell', type: 'market', qty: 1 });
check('short opens from flat sell', short.portfolio.positions.some((p) => p.symbol === 'BTCUSDT' && p.qty < 0));
try {
  await call('POST', '/api/trading/orders', { symbol: 'BTCUSDT', side: 'sell', type: 'market', qty: 500 });
  check('excessive short margin rejected', false);
} catch (e) {
  check('excessive short margin rejected', String(e).includes('Insufficient margin'));
}
const stock = await call('POST', '/api/trading/orders', { symbol: 'AAPL', side: 'buy', type: 'market', qty: 3 });
check('stock market buy filled', stock.order.status === 'filled');
const fx = await call('POST', '/api/trading/orders', { symbol: 'EURUSD=X', side: 'buy', type: 'market', qty: 1000 });
check('forex market buy filled', fx.order.status === 'filled');
try {
  await call('POST', '/api/trading/orders', { symbol: 'FRED:MORTGAGE30US', side: 'buy', type: 'market', qty: 1 });
  check('economic series not tradable', false);
} catch (e) {
  check('economic series not tradable', String(e).includes("can't be traded"));
}
const reset = await call('POST', '/api/trading/reset');
check('reset account', reset.account.cash === reset.account.startingCash && reset.history.length === 0);

await call('POST', '/api/auth/logout');
cookie = '';
try {
  await call('GET', '/api/alerts');
  check('alerts require auth', false);
} catch (e) {
  check('alerts require auth', String(e).includes('401'));
}
console.log('\nAll smoke tests passed.');
