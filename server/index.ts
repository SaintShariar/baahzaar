import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { alertsRouter, startAlertEngine } from './alerts';
import { attachUser, authRouter, purgeExpiredGuests } from './auth';
import { PORT, TRUST_PROXY } from './config';
import { errorHandler } from './http';
import { startFeed } from './market/feed';
import { attachRealtime } from './realtime';
import { ideasRouter, marketRouter, meRouter } from './routes';
import { startTradingEngine, tradingRouter } from './trading';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', TRUST_PROXY);
app.use(express.json({ limit: '200kb' }));
app.use(attachUser);

app.get('/healthz', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRouter);
app.use('/api/market', marketRouter);
app.use('/api/me', meRouter);
app.use('/api/alerts', alertsRouter);
app.use('/api/trading', tradingRouter);
app.use('/api/ideas', ideasRouter);
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

const dist = path.resolve('dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use(errorHandler);

const mode = await startFeed();
startAlertEngine();
startTradingEngine();
purgeExpiredGuests();
setInterval(purgeExpiredGuests, 6 * 60 * 60_000).unref();

const server = http.createServer(app);
attachRealtime(server);
server.listen(PORT, () => {
  console.log(`Baahzaar server listening on http://localhost:${PORT} (${mode} market data)`);
});
