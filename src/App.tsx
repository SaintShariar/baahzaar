import { useCallback, useEffect, useMemo, useState } from 'react';
import * as account from './api/account';
import { fetchMode, type Mode } from './api/market';
import AlertsPanel from './components/AlertsPanel';
import BottomPanel from './components/BottomPanel';
import { BrandLogo } from './components/Brand';
import Chart from './components/Chart';
import ConfirmDialog from './components/ConfirmDialog';
import EconomicCalendar from './components/EconomicCalendar';
import OrderTicket from './components/OrderTicket';
import LoansPanel from './components/LoansPanel';
import ResearchPanel from './components/ResearchPanel';
import RightRail from './components/RightRail';
import SymbolSearch from './components/SymbolSearch';
import Toolbar from './components/Toolbar';
import TopBar from './components/TopBar';
import Watchlist from './components/Watchlist';
import { displaySymbol, formatPrice, formatValue } from './format';
import { useAlerts, usePortfolio, useSettings, useSparklines, useTickers } from './hooks';
import { AuthProvider, useAuth } from './state/auth';
import { ToastProvider, useToast } from './state/toast';
import type { OrderSide, OrderType, PriceMarker, Tool } from './types';

const qtyFmt = (n: number) => String(Number(n.toFixed(8)));
const FX_KEY = 'baahzaar.fx';

function loadFx(): 'arcade' | 'clean' {
  try {
    return localStorage.getItem(FX_KEY) === 'clean' ? 'clean' : 'arcade';
  } catch {
    return 'arcade';
  }
}

function Terminal({ mode }: { mode: Mode }) {
  const { user, openAuth } = useAuth();
  const toast = useToast();
  const [settings, update] = useSettings(user);
  const { symbol, interval, chartType, indicators, watchlist, watchlistTabs, activeWatchlistId, magnet, panel, bottomOpen } = settings;
  const [tool, setTool] = useState<Tool>('cursor');
  const [clearSignal, setClearSignal] = useState(0);
  const [drawingCount, setDrawingCount] = useState(0);
  const [search, setSearch] = useState<string | null>(null);
  const [alertDraft, setAlertDraft] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [fx, setFx] = useState<'arcade' | 'clean'>(loadFx);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(() => location.hash === '#calendar');
  const { portfolio, setPortfolio } = usePortfolio(user);

  useEffect(() => {
    const onHash = () => setCalendarOpen(location.hash === '#calendar');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const url = `${location.pathname}${location.search}${calendarOpen ? '#calendar' : ''}`;
    if (url !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(null, '', url);
  }, [calendarOpen]);

  const closeCalendar = useCallback(() => setCalendarOpen(false), []);
  const toggleCalendar = useCallback(() => {
    if (!calendarOpen && window.innerWidth <= 1024) update('panel', null);
    setCalendarOpen(!calendarOpen);
  }, [calendarOpen, update]);
  const { alerts, refresh: refreshAlerts } = useAlerts(user);

  useEffect(() => {
    try {
      localStorage.setItem(FX_KEY, fx);
    } catch {
      /* ignore storage errors */
    }
  }, [fx]);

  const closeOverlayOnMobile = useCallback(() => {
    if (window.innerWidth <= 1024) update('panel', null);
  }, [update]);

  const tickerSymbols = useMemo(
    () => [
      ...watchlist,
      symbol,
      ...(portfolio?.positions.map((p) => p.symbol) ?? []),
      ...(portfolio?.openOrders.map((o) => o.symbol) ?? []),
    ],
    [watchlist, symbol, portfolio],
  );
  const tickers = useTickers(tickerSymbols);
  const sparks = useSparklines(panel === 'watchlist' ? [...watchlist, symbol] : []);
  const lastPrice = tickers[symbol]?.last;
  const unit = tickers[symbol]?.unit;

  const markers = useMemo<PriceMarker[]>(() => {
    const out: PriceMarker[] = [];
    for (const a of alerts) {
      if (a.symbol === symbol && a.status === 'active') out.push({ id: `a${a.id}`, price: a.price, color: '#f5a524', title: 'Alert', dashed: true });
    }
    for (const o of portfolio?.openOrders ?? []) {
      if (o.symbol === symbol && o.price) {
        out.push({ id: `o${o.id}`, price: o.price, color: o.side === 'buy' ? '#16b979' : '#ef4f5f', title: `${o.side.toUpperCase()} ${qtyFmt(o.qty)}`, dashed: true });
      }
    }
    const pos = portfolio?.positions.find((p) => p.symbol === symbol);
    if (pos) out.push({ id: 'pos', price: pos.avgPrice, color: '#42a5f5', title: `Position ${qtyFmt(pos.qty)}` });
    return out;
  }, [alerts, portfolio, symbol]);

  const onPrice = useCallback(
    (price: number) => {
      document.title = `${displaySymbol(symbol)} ${formatValue(price, unit)} · Baahzaar`;
    },
    [symbol, unit],
  );

  const resetTool = useCallback(() => setTool('cursor'), []);

  const onAlertAt = useCallback(
    (price: number) => {
      if (!user) {
        openAuth('register', 'Sign in to create price alerts.');
        return;
      }
      update('panel', 'alerts');
      setAlertDraft(price);
    },
    [user, openAuth, update],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (search !== null || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest('input, textarea, [role="dialog"], [role="alertdialog"]')) return;
      if (e.key === 'Escape') setTool('cursor');
      else if (/^[a-z0-9]$/i.test(e.key)) {
        e.preventDefault();
        setSearch(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [search]);

  const toggleWatch = (s: string) => {
    update('watchlistTabs', (tabs) =>
      tabs.map((t) =>
        t.id !== activeWatchlistId
          ? t
          : { ...t, symbols: t.symbols.includes(s) ? t.symbols.filter((x) => x !== s) : [...t.symbols, s] },
      ),
    );
    update('watchlist', (list) => (list.includes(s) ? list.filter((x) => x !== s) : [...list, s]));
  };

  const createAlert = async (input: { symbol: string; price: number; note: string }) => {
    try {
      const alert = await account.createAlert(input);
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
      if (alert.status === 'active') toast({ kind: 'success', title: 'Alert created', body: `${alert.symbol} ${alert.condition} ${formatPrice(alert.price)}` });
      refreshAlerts();
      return true;
    } catch (e) {
      toast({ kind: 'error', title: 'Could not create alert', body: (e as Error).message });
      return false;
    }
  };

  const deleteAlert = async (id: number) => {
    await account.deleteAlert(id).catch(() => {});
    refreshAlerts();
  };

  const placeOrder = async (input: { symbol: string; side: OrderSide; type: OrderType; qty: number; price?: number }) => {
    try {
      const { order, portfolio: next } = await account.placeOrder(input);
      setPortfolio(next);
      const verb = order.side === 'buy' ? 'Bought' : 'Sold';
      if (order.status === 'filled') {
        toast({ kind: 'success', title: `${verb} ${qtyFmt(order.qty)} ${order.symbol}`, body: `Filled at ${formatPrice(order.fillPrice ?? 0)}` });
      } else {
        toast({ kind: 'info', title: 'Limit order placed', body: `${order.side.toUpperCase()} ${qtyFmt(order.qty)} ${order.symbol} @ ${formatPrice(order.price ?? 0)}` });
      }
      return true;
    } catch (e) {
      toast({ kind: 'error', title: 'Order rejected', body: (e as Error).message });
      return false;
    }
  };

  const cancelOrder = async (id: number) => {
    try {
      setPortfolio(await account.cancelOrder(id));
      toast({ kind: 'info', title: 'Order cancelled' });
    } catch (e) {
      toast({ kind: 'error', title: 'Could not cancel order', body: (e as Error).message });
    }
  };

  const resetAccount = async () => {
    setConfirmReset(false);
    try {
      setPortfolio(await account.resetAccount());
      toast({ kind: 'success', title: 'Paper account reset', body: 'Your balance is back to $100,000.' });
    } catch (e) {
      toast({ kind: 'error', title: 'Reset failed', body: (e as Error).message });
    }
  };

  const activeAlerts = alerts.filter((a) => a.status === 'active').length;

  return (
    <div className="app" data-fx={fx}>
      <TopBar
        symbol={symbol}
        interval={interval}
        chartType={chartType}
        indicators={indicators}
        mode={mode}
        fx={fx}
        toolsOpen={toolsOpen}
        calendarOpen={calendarOpen}
        onToggleCalendar={toggleCalendar}
        onOpenSearch={() => setSearch('')}
        onInterval={(v) => update('interval', v)}
        onChartType={(v) => update('chartType', v)}
        onToggleIndicator={(k) => update('indicators', (prev) => ({ ...prev, [k]: !prev[k] }))}
        onToggleFx={() => setFx((prev) => (prev === 'arcade' ? 'clean' : 'arcade'))}
        onToggleTools={() => setToolsOpen((o) => !o)}
        onResetAccount={() => setConfirmReset(true)}
      />
      <div className="body">
        <Toolbar
          tool={tool}
          magnet={magnet}
          canUndo={false}
          canRedo={false}
          drawingCount={drawingCount}
          mobileOpen={toolsOpen}
          onTool={setTool}
          onToggleMagnet={() => update('magnet', (m) => !m)}
          onUndo={() => {}}
          onRedo={() => {}}
          onToggleObjects={() => setClearSignal((n) => n + 1)}
          onClear={() => setClearSignal((n) => n + 1)}
          onCloseMobile={() => setToolsOpen(false)}
        />
        <div className="center">
          <main className="main">
            <Chart
              symbol={symbol}
              interval={interval}
              chartType={chartType}
              indicators={indicators}
              tool={tool}
              fx={fx}
              clearSignal={clearSignal}
              userId={user?.id ?? null}
              markers={markers}
              ticker={tickers[symbol]}
              onToolUsed={resetTool}
              onPrice={onPrice}
              onAlertAt={onAlertAt}
              onDrawingsChange={setDrawingCount}
            />
          </main>
          <BottomPanel
            user={user}
            portfolio={portfolio}
            tickers={tickers}
            open={bottomOpen}
            onToggle={() => update('bottomOpen', (o) => !o)}
            onSelectSymbol={(s) => update('symbol', s)}
            onCancel={cancelOrder}
            onClosePosition={(s, qty) => placeOrder({ symbol: s, side: 'sell', type: 'market', qty })}
            onReset={() => setConfirmReset(true)}
          />
          {calendarOpen && (
            <EconomicCalendar
              onClose={closeCalendar}
              onSelectSymbol={(s) => {
                update('symbol', s);
                setCalendarOpen(false);
              }}
            />
          )}
        </div>
        {panel && <div className="sidebar-backdrop" onClick={() => update('panel', null)} aria-hidden="true" />}
        {panel && (
          <aside className="sidebar" key={panel}>
            <div className="drawer-bar">
              <span className="drawer-handle" aria-hidden="true" />
              <button className="icon-btn drawer-close" aria-label="Close panel" onClick={() => update('panel', null)}>
                ×
              </button>
            </div>
            {panel === 'watchlist' ? (
              <Watchlist
                tabs={watchlistTabs}
                activeTabId={activeWatchlistId}
                symbols={watchlist}
                tickers={tickers}
                sparks={sparks}
                active={symbol}
                onSelect={(s) => {
                  update('symbol', s);
                  closeOverlayOnMobile();
                }}
                onRemove={toggleWatch}
                onAdd={() => setSearch('')}
                onSelectTab={(id) => {
                  const tab = watchlistTabs.find((t) => t.id === id);
                  if (!tab) return;
                  update('activeWatchlistId', id);
                  update('watchlist', tab.symbols);
                }}
                onCreateTab={(name) => {
                  const id = `wl-${Date.now()}`;
                  update('watchlistTabs', (tabs) => [...tabs, { id, name: name.trim() || 'List', symbols: [] }]);
                  update('activeWatchlistId', id);
                  update('watchlist', []);
                }}
                onDeleteTab={(id) => {
                  if (watchlistTabs.length <= 1) return;
                  const next = watchlistTabs.filter((t) => t.id !== id);
                  const fallback = next[0]!;
                  update('watchlistTabs', next);
                  if (activeWatchlistId === id) {
                    update('activeWatchlistId', fallback.id);
                    update('watchlist', fallback.symbols);
                  }
                }}
              />
            ) : panel === 'alerts' ? (
              <AlertsPanel
                user={user}
                symbol={symbol}
                lastPrice={lastPrice}
                alerts={alerts}
                draftPrice={alertDraft}
                onCreate={createAlert}
                onDelete={deleteAlert}
                onClearTriggered={async () => {
                  await account.clearTriggeredAlerts().catch(() => {});
                  refreshAlerts();
                }}
                onSelectSymbol={(s) => {
                  update('symbol', s);
                  closeOverlayOnMobile();
                }}
              />
            ) : panel === 'trade' ? (
              <OrderTicket user={user} symbol={symbol} ticker={tickers[symbol]} portfolio={portfolio} onSubmit={placeOrder} />
            ) : panel === 'research' ? (
              <ResearchPanel
                user={user}
                symbol={symbol}
                onSelectSymbol={(s) => {
                  update('symbol', s);
                  closeOverlayOnMobile();
                }}
                onOpenCalendar={() => {
                  setCalendarOpen(true);
                  closeOverlayOnMobile();
                }}
              />
            ) : (
              <LoansPanel
                onSelectSymbol={(s) => {
                  update('symbol', s);
                  closeOverlayOnMobile();
                }}
              />
            )}
          </aside>
        )}
        <RightRail
          panel={panel}
          alertCount={activeAlerts}
          positionCount={portfolio?.positions.length ?? 0}
          calendarOpen={calendarOpen}
          onPanel={(p) => update('panel', (cur) => (cur === p ? null : p))}
          onClosePanel={() => {
            update('panel', null);
            setCalendarOpen(false);
          }}
          onToggleCalendar={toggleCalendar}
        />
      </div>
      <footer className="statusbar">
        <span>© {new Date().getFullYear()} Baahzaar, an OSRU Group company</span>
        <span className="statusbar-sep">·</span>
        <span>Market data: Binance, Yahoo Finance, FRED®. Quotes may be delayed. Paper trading uses virtual funds. Not investment advice.</span>
        <span className="spacer" />
        <span>
          Charts powered by{' '}
          <a href="https://www.tradingview.com/lightweight-charts/" target="_blank" rel="noreferrer">
            TradingView Lightweight Charts™
          </a>
        </span>
      </footer>
      {search !== null && (
        <SymbolSearch
          initialQuery={search}
          watchlist={watchlist}
          onToggleWatch={toggleWatch}
          onClose={() => setSearch(null)}
          onSelect={(s) => {
            update('symbol', s);
            setSearch(null);
          }}
        />
      )}
      {confirmReset && (
        <ConfirmDialog
          title="Reset paper account?"
          body="This closes all positions, cancels open orders, clears your trade history and restores your balance to $100,000. This cannot be undone."
          confirmLabel="Reset account"
          danger
          onConfirm={resetAccount}
          onCancel={() => setConfirmReset(false)}
        />
      )}
    </div>
  );
}

function Root() {
  const { ready } = useAuth();
  const [mode, setMode] = useState<Mode | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    fetchMode()
      .then(setMode)
      .catch(() => setFailed(true));
  }, []);

  useEffect(load, [load]);

  if (mode && ready) return <Terminal mode={mode} />;
  return (
    <div className="splash">
      <BrandLogo className="splash-logo" />
      <div className="splash-tagline">an OSRU Group company</div>
      {failed ? (
        <>
          <p className="muted">We can't reach the Baahzaar server right now.</p>
          <button className="btn primary" onClick={load}>
            Try again
          </button>
        </>
      ) : (
        <div className="splash-bar" />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Root />
      </AuthProvider>
    </ToastProvider>
  );
}
