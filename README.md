# Baahzaar

A real-time multi-asset charting and paper-trading terminal. Baahzaar is an OSRU Group company.

**Live site:** [baahzaar.store](https://baahzaar.store)

## Features

- Markets: stocks and ETFs, world indices, forex, crypto, commodities, real estate
  (home prices, housing starts, REITs, homebuilders) and interest rates (mortgage, auto,
  credit card, Treasuries)
- Live candlestick, bar, Heikin Ashi, line and area charts with 7 timeframes
- Indicators: Volume, SMA, EMA, Bollinger Bands, RSI, MACD
- Drawing tools: trend line, horizontal line, on-chart price alerts
- Watchlist grouped by asset class; search any listed symbol with asset-class filters
- Loans calculator for mortgages, auto loans and credit cards, prefilled with live
  national average rates, with payment breakdown and amortization schedule
- Accounts (email + password) with settings and drawings synced to the server
- Server-side price alerts on any market, delivered in real time
- Paper trading: $100,000 virtual balance across stocks, ETFs, USD forex pairs,
  futures and crypto; market and limit orders, positions and P&L

## Stack

- Front end: React, TypeScript, Vite, Lightweight Charts
- Back end: Node.js, Express, WebSocket (`ws`), SQLite (`node:sqlite`)

## Getting started

Requires Node.js 22.5 or newer.

```bash
npm install
npm run dev        # API on :4000, app on http://localhost:5173
```

Production:

```bash
npm run build
JWT_SECRET=<long-random-string> npm start   # serves API and app on :4000
```

Other commands:

```bash
npm run test:api   # end-to-end API smoke test against a running server
```

## Deploying to Railway (baahzaar.store)

`railway.json` configures the build (`npm run build`), start command (`npm start`) and a
`/healthz` health check.

1. In Railway, create a project from the `SaintShariar/baahzaar` GitHub repo.
2. Add a volume to the service mounted at `/data`. The server stores the SQLite database
   there automatically (via `RAILWAY_VOLUME_MOUNT_PATH`).
3. Under Variables, set `JWT_SECRET` to a long random string.
4. Under Settings → Networking, add the custom domains `baahzaar.store` and
   `www.baahzaar.store`. Railway shows a CNAME target and a TXT verification record for each.
5. In Namecheap → Domain List → Manage → Advanced DNS, delete the default parking records
   and add:

   | Type         | Host             | Value                             |
   | ------------ | ---------------- | --------------------------------- |
   | ALIAS        | `@`              | Railway's target for the apex     |
   | CNAME        | `www`            | Railway's target for `www`        |
   | TXT          | `_railway-verify` (as shown) | Railway's verification value |

HTTPS certificates are issued by Railway once DNS resolves (usually minutes, up to a few hours).

## Configuration

| Variable     | Default  | Purpose                                              |
| ------------ | -------- | ---------------------------------------------------- |
| `PORT`       | `4000`   | Server port                                          |
| `DATA_DIR`   | `./data` | Location of the SQLite database (Railway: the volume) |
| `TRUST_PROXY` | auto    | Express trust-proxy setting (1 hop on Railway)       |
| `JWT_SECRET` | generated | Session signing secret. Set this in production.     |

## Market data

| Source        | Used for                                         | Notes                                   |
| ------------- | ------------------------------------------------ | --------------------------------------- |
| Binance       | Crypto (streamed)                                | Falls back to simulated prices if down  |
| Yahoo Finance | Stocks, ETFs, indices, forex, futures (polled)   | Quotes may be delayed                   |
| FRED®         | Housing and loan-rate economic series            | Cached in SQLite for 6 hours            |
| Public economic release schedules | Economic calendar            | Archived in SQLite; some US actuals from FRED® |

Symbols use the provider's format: `BTCUSDT`, `AAPL`, `^GSPC`, `EURUSD=X`, `GC=F`,
`FRED:MORTGAGE30US`. Review each provider's terms before any commercial use.

## License

Copyright (c) 2026 Shariar Payer. All rights reserved. See [LICENSE](LICENSE).
