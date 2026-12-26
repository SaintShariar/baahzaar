import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as account from './api/account';
import { fetchMode, type Mode } from './api/market';
import AlertsPanel from './components/AlertsPanel';
import BottomPanel from './components/BottomPanel';
import { BrandLogo } from './components/Brand';
import Celebration from './components/Celebration';
import { chartPalette, type ChartHandle, type ChartStatus } from './components/Chart';
import ChartFloatBar from './components/ChartFloatBar';
import ChartStage from './components/ChartStage';
import ConfirmDialog from './components/ConfirmDialog';
import DetailsPanel from './components/DetailsPanel';
import DownloadsDialog from './components/DownloadsDialog';
import EconomicCalendar from './components/EconomicCalendar';
import { FullscreenIcon } from './components/Icons';
import IndicatorSettings from './components/IndicatorSettings';
import OrderTicket from './components/OrderTicket';
import LoansPanel from './components/LoansPanel';
import ResearchPanel from './components/ResearchPanel';
import RightRail from './components/RightRail';
import ShortcutsDialog from './components/ShortcutsDialog';
import SymbolSearch from './components/SymbolSearch';
import Toolbar from './components/Toolbar';
import TopBar from './components/TopBar';
import Tour from './components/Tour';
import Watchlist from './components/Watchlist';
import { displaySymbol, formatPrice, formatValue } from './format';
import { useFullscreen } from './fullscreen';
import { LAYOUT_CELLS, useAlerts, usePortfolio, useSettings, useSparklines, useTickers } from './hooks';
import { FlipContext, useReducedMotion } from './motion';
import { AuthProvider, useAuth } from './state/auth';
import { ToastProvider, useToast } from './state/toast';
import { applyTheme, loadTheme, saveTheme, type Theme } from './theme';
import type { ChartLayout, IndicatorKey, Interval, OrderSide, OrderType, PriceMarker, Tool } from './types';

const qtyFmt = (n: number) => String(Number(n.toFixed(8)));
const NO_MARKERS: PriceMarker[] = [];
const IDLE_STATUS: ChartStatus = { count: 0, canUndo: false, canRedo: false, replay: false };
const LAYOUT_ORDER: ChartLayout[] = ['1', '2', '4'];
const TOUR_SEEN_KEY = 'baahzaar.tourSeen';

function tourSeen() {
  try {
    return localStorage.getItem(TOUR_SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

function markTourSeen() {
  try {
    localStorage.setItem(TOUR_SEEN_KEY, '1');
  } catch {
    /* ignore storage errors */
  }
}

type Overlay = 'tour' | 'calendar' | 'downloads' | null;

const overlayFromHash = (): Overlay =>
  location.hash === '#tour' ? 'tour' : location.hash === '#calendar' ? 'calendar' : location.hash === '#downloads' ? 'downloads' : null;

type SearchState = { query: string; purpose: 'symbol' | 'compare' };

function Terminal({ mode }: { mode: Mode }) {
  const { user, openAuth } = useAuth();
  const toast = useToast();
  const [settings, update] = useSettings(user);
  const { symbol, interval, chartType, indicators, indicatorHidden, indicatorParams, watchlist, watchlistTabs, activeWatchlistId, magnet, panel, bottomOpen } = settings;
  const { layout, cells, activeCell, syncCrosshair, zen, scaleMode, compareSymbols } = settings;
  const [tool, setTool] = useState<Tool>('cursor');
  const [search, setSearch] = useState<SearchState | null>(null);
  const [alertDraft, setAlertDraft] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [floatToolsOpen, setFloatToolsOpen] = useState(() => window.innerWidth > 767);
  const [objectsOpen, setObjectsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [editingInd, setEditingInd] = useState<IndicatorKey | null>(null);
  const [celebrate, setCelebrate] = useState(0);
  const [statuses, setStatuses] = useState<ChartStatus[]>([]);
  const [calendarOpen, setCalendarOpen] = useState(() => overlayFromHash() === 'calendar');
  const [downloadsOpen, setDownloadsOpen] = useState(() => overlayFromHash() === 'downloads');
  const [tourOpen, setTourOpen] = useState(() => overlayFromHash() === 'tour' || (!user && !tourSeen() && overlayFromHash() !== 'downloads'));
  const { portfolio, setPortfolio } = usePortfolio(user);
  const handles = useRef<(ChartHandle | null)[]>([]);
  const stageRef = useRef<HTMLDivElement>(null);
  const fs = useFullscreen(stageRef);
  const reducedMotion = useReducedMotion();
  const flipLevel = reducedMotion ? 'off' : settings.flipMotion;
  const cellCount = LAYOUT_CELLS[layout];
  const visibleCells = cells.slice(0, cellCount);
  const status = statuses[activeCell] ?? IDLE_STATUS;
  const activeHandle = () => handles.current[activeCell] ?? null;

  useEffect(() => {
    const onHash = () => {
      const overlay = overlayFromHash();
      setTourOpen(overlay === 'tour');
      setDownloadsOpen(overlay === 'downloads');
      if (overlay !== 'tour' && overlay !== 'downloads') setCalendarOpen(overlay === 'calendar');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const hash = tourOpen ? '#tour' : downloadsOpen ? '#downloads' : calendarOpen ? '#calendar' : '';
    const url = `${location.pathname}${location.search}${hash}`;
    if (url !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(null, '', url);
  }, [calendarOpen, tourOpen, downloadsOpen]);

  const closeDownloads = useCallback(() => setDownloadsOpen(false), []);

  const closeTour = useCallback(() => {
    markTourSeen();
    setTourOpen(false);
  }, []);

  const closeCalendar = useCallback(() => setCalendarOpen(false), []);
  const toggleCalendar = useCallback(() => {
    if (!calendarOpen && window.innerWidth <= 1024) update('panel', null);
    setCalendarOpen(!calendarOpen);
  }, [calendarOpen, update]);
  const { alerts, refresh: refreshAlerts } = useAlerts(user);

  useEffect(() => {
    saveTheme(theme);
    applyTheme(theme);
  }, [theme]);

  const closeOverlayOnMobile = useCallback(() => {
    if (window.innerWidth <= 1024) update('panel', null);
  }, [update]);

  /** Symbol and interval always edit the active chart cell. */
  const setSymbol = useCallback(
    (s: string) => {
      update('symbol', s);
      update('cells', (list) => list.map((c, i) => (i === activeCell ? { ...c, symbol: s } : c)));
      update('compareSymbols', (list) => list.filter((x) => x !== s));
    },
    [update, activeCell],
  );

  const setChartInterval = useCallback(
    (v: Interval) => {
      update('interval', v);
      update('cells', (list) => list.map((c, i) => (i === activeCell ? { ...c, interval: v } : c)));
    },
    [update, activeCell],
  );

  const activateCell = useCallback(
    (i: number) => {
      const cell = cells[i];
      if (!cell) return;
      update('activeCell', i);
      update('symbol', cell.symbol);
      update('interval', cell.interval);
    },
    [cells, update],
  );

  const changeLayout = useCallback(
    (l: ChartLayout) => {
      update('layout', l);
      if (activeCell >= LAYOUT_CELLS[l]) activateCell(0);
    },
    [update, activeCell, activateCell],
  );

  const toggleZen = useCallback(() => {
    update('zen', (z) => !z);
    setToolsOpen(false);
  }, [update]);

  const tickerSymbols = useMemo(
    () => [
      ...watchlist,
      symbol,
      ...visibleCells.map((c) => c.symbol),
      ...(portfolio?.positions.map((p) => p.symbol) ?? []),
      ...(portfolio?.openOrders.map((o) => o.symbol) ?? []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [watchlist, symbol, visibleCells.map((c) => c.symbol).join(','), portfolio],
  );
  const tickers = useTickers(tickerSymbols);
  const sparks = useSparklines(panel === 'watchlist' ? [...watchlist, symbol] : []);
  const lastPrice = tickers[symbol]?.last;
  const unit = tickers[symbol]?.unit;

  const markersBySymbol = useMemo(() => {
    const pal = chartPalette(theme);
    const out: Record<string, PriceMarker[]> = {};
    const push = (s: string, m: PriceMarker) => (out[s] ??= []).push(m);
    for (const a of alerts) {
      if (a.status === 'active') push(a.symbol, { id: `a${a.id}`, price: a.price, color: theme === 'clean' ? '#f5a524' : pal.bbMid, title: 'Alert', dashed: true });
    }
    for (const o of portfolio?.openOrders ?? []) {
      if (o.price) {
        push(o.symbol, { id: `o${o.id}`, price: o.price, color: o.side === 'buy' ? pal.up : pal.down, title: `${o.side.toUpperCase()} ${qtyFmt(o.qty)}`, dashed: true });
      }
    }
    for (const p of portfolio?.positions ?? []) push(p.symbol, { id: `pos-${p.symbol}`, price: p.avgPrice, color: pal.accent, title: `Position ${qtyFmt(p.qty)}` });
    return out;
  }, [alerts, portfolio, theme]);
  const markersFor = useCallback((s: string) => markersBySymbol[s] ?? NO_MARKERS, [markersBySymbol]);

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
      if (zen) update('zen', false);
      fs.exit();
      update('panel', 'alerts');
      setAlertDraft(price);
    },
    [user, openAuth, update, zen, fs],
  );

  const onStatus = useCallback((i: number, s: ChartStatus) => {
    setStatuses((prev) => {
      const cur = prev[i];
      if (cur && cur.count === s.count && cur.canUndo === s.canUndo && cur.canRedo === s.canRedo && cur.replay === s.replay) return prev;
      const next = [...prev];
      next[i] = s;
      return next;
    });
  }, []);

  const screenshot = useCallback(() => {
    activeHandle()
      ?.screenshot()
      .then(() => toast({ kind: 'success', title: 'Chart image saved', body: `${displaySymbol(symbol)} · ${interval.toUpperCase()}` }))
      .catch(() => toast({ kind: 'error', title: 'Could not save the chart image' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCell, symbol, interval, toast]);

  const keyState = { search, helpOpen, tourOpen, downloadsOpen, tool, objectsOpen, zen, fs, activeCell, layout, screenshot, toggleZen, changeLayout };
  const keyRef = useRef(keyState);
  keyRef.current = keyState;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keyRef.current;
      if (k.search !== null || k.helpOpen || k.tourOpen || k.downloadsOpen) return;
      const target = e.target instanceof Element ? e.target : document.body;
      const typing = !!target.closest('input, textarea, select, [contenteditable="true"]');
      const handle = handles.current[k.activeCell];
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (typing) return;
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          handle?.undo();
        } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          handle?.redo();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || typing || target.closest('[role="alertdialog"], .modal')) return;
      if (e.key === 'Escape') {
        if (k.tool !== 'cursor') setTool('cursor');
        else if (k.objectsOpen) setObjectsOpen(false);
        else if (k.fs.fallback) k.fs.exit();
        else if (k.zen) k.toggleZen();
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setHelpOpen(true);
        return;
      }
      if (e.shiftKey) {
        const actions: Record<string, () => void> = {
          F: () => k.fs.toggle(),
          Z: k.toggleZen,
          L: () => k.changeLayout(LAYOUT_ORDER[(LAYOUT_ORDER.indexOf(k.layout) + 1) % LAYOUT_ORDER.length]),
          R: () => handle?.toggleReplay(),
          S: k.screenshot,
          M: () => update('magnet', (m) => !m),
        };
        const action = actions[e.key.toUpperCase()];
        if (action) {
          e.preventDefault();
          action();
          return;
        }
      }
      if (/^[a-z0-9]$/i.test(e.key)) {
        e.preventDefault();
        setSearch({ query: e.key.toUpperCase(), purpose: 'symbol' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [update]);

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
        setCelebrate((n) => n + 1);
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
  const chartOnly = zen || fs.active;
  // Modals must live inside the fullscreen element to be visible there.
  const inStage = (node: ReactNode) => (fs.active && stageRef.current ? createPortal(node, stageRef.current) : node);

  const toolbarProps = {
    tool,
    magnet,
    canUndo: status.canUndo,
    canRedo: status.canRedo,
    drawingCount: status.count,
    objectsOpen,
    onTool: setTool,
    onToggleMagnet: () => update('magnet', (m) => !m),
    onUndo: () => activeHandle()?.undo(),
    onRedo: () => activeHandle()?.redo(),
    onToggleObjects: () => setObjectsOpen((o) => !o),
    onClear: () => activeHandle()?.clearAll(),
  };

  const activeTk = tickers[symbol];
  const moodClass = activeTk && activeTk.open ? (activeTk.last >= activeTk.open ? 'mood-up' : 'mood-down') : 'mood-up';

  return (
    <FlipContext.Provider value={flipLevel}>
      <div className={`app ${zen ? 'zen' : ''} ${moodClass}`} data-fx={theme === 'clean' ? 'clean' : 'arcade'} data-theme={theme} data-flip={flipLevel}>
        <Celebration trigger={celebrate} />
        <TopBar
          symbol={symbol}
          interval={interval}
          chartType={chartType}
          indicators={indicators}
          mode={mode}
          theme={theme}
          flipMotion={settings.flipMotion}
          reducedMotion={reducedMotion}
          layout={layout}
          syncCrosshair={syncCrosshair}
          compareCount={compareSymbols.length}
          zen={zen}
          fullscreen={fs.active}
          replay={status.replay}
          toolsOpen={toolsOpen}
          calendarOpen={calendarOpen}
          onToggleCalendar={toggleCalendar}
          onOpenSearch={() => setSearch({ query: '', purpose: 'symbol' })}
          onInterval={setChartInterval}
          onChartType={(v) => update('chartType', v)}
          onToggleIndicator={(k) => update('indicators', (prev) => ({ ...prev, [k]: !prev[k] }))}
          onSetTheme={setTheme}
          onOpenTour={() => setTourOpen(true)}
          onOpenDownloads={() => setDownloadsOpen(true)}
          onFlipMotion={(m) => update('flipMotion', m)}
          onLayout={changeLayout}
          onToggleSync={() => update('syncCrosshair', (v) => !v)}
          onCompare={() => setSearch({ query: '', purpose: 'compare' })}
          onReplay={() => activeHandle()?.toggleReplay()}
          onScreenshot={screenshot}
          onToggleZen={toggleZen}
          onToggleFullscreen={fs.toggle}
          onShowHelp={() => setHelpOpen(true)}
          onToggleTools={() => setToolsOpen((o) => !o)}
          onResetAccount={() => setConfirmReset(true)}
        />
        <div className="body">
          <Toolbar {...toolbarProps} mobileOpen={toolsOpen} onCloseMobile={() => setToolsOpen(false)} />
          <div className="center">
            <main className="main">
              <ChartStage
                stageRef={stageRef}
                fullscreen={fs.active}
                fallback={fs.fallback}
                layout={layout}
                cells={cells}
                activeCell={activeCell}
                chartType={chartType}
                scaleMode={scaleMode}
                compareSymbols={compareSymbols}
                indicators={indicators}
                indicatorHidden={indicatorHidden}
                indicatorParams={indicatorParams}
                magnet={magnet}
                syncCrosshair={syncCrosshair}
                tool={tool}
                theme={theme}
                userId={user?.id ?? null}
                tickers={tickers}
                objectsOpen={objectsOpen}
                markersFor={markersFor}
                handles={handles}
                onActivate={activateCell}
                onToolUsed={resetTool}
                onPrice={onPrice}
                onAlertAt={onAlertAt}
                onStatus={onStatus}
                onCloseObjects={() => setObjectsOpen(false)}
                onScaleMode={(m) => update('scaleMode', m)}
                onRemoveCompare={(s) => update('compareSymbols', (list) => list.filter((x) => x !== s))}
                onToggleIndicator={(k) => update('indicators', (prev) => ({ ...prev, [k]: !prev[k] }))}
                onHideIndicator={(k) => update('indicatorHidden', (prev) => ({ ...prev, [k]: !prev[k] }))}
                onEditIndicator={(k) => setEditingInd(k)}
              >
                {!chartOnly && (
                  <button className="stage-fs-btn" onClick={fs.toggle} aria-label="Enter fullscreen">
                    <FullscreenIcon />
                  </button>
                )}
                {chartOnly && (
                  <>
                    <ChartFloatBar
                      symbol={symbol}
                      interval={interval}
                      chartType={chartType}
                      layout={layout}
                      fullscreen={fs.active}
                      zen={zen}
                      toolsOpen={floatToolsOpen}
                      canUndo={status.canUndo}
                      canRedo={status.canRedo}
                      replay={status.replay}
                      onOpenSearch={() => setSearch({ query: '', purpose: 'symbol' })}
                      onInterval={setChartInterval}
                      onChartType={(v) => update('chartType', v)}
                      onLayout={changeLayout}
                      onToggleTools={() => setFloatToolsOpen((o) => !o)}
                      onUndo={toolbarProps.onUndo}
                      onRedo={toolbarProps.onRedo}
                      onScreenshot={screenshot}
                      onReplay={() => activeHandle()?.toggleReplay()}
                      onToggleFullscreen={fs.toggle}
                      onExitZen={toggleZen}
                    />
                    {floatToolsOpen && <Toolbar {...toolbarProps} floating />}
                  </>
                )}
              </ChartStage>
            </main>
            <BottomPanel
              user={user}
              portfolio={portfolio}
              tickers={tickers}
              open={bottomOpen}
              onToggle={() => update('bottomOpen', (o) => !o)}
              onSelectSymbol={setSymbol}
              onCancel={cancelOrder}
              onClosePosition={(s, qty) => placeOrder({ symbol: s, side: 'sell', type: 'market', qty })}
              onReset={() => setConfirmReset(true)}
            />
            {calendarOpen && !zen && (
              <EconomicCalendar
                onClose={closeCalendar}
                onSelectSymbol={(s) => {
                  setSymbol(s);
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
                    setSymbol(s);
                    closeOverlayOnMobile();
                  }}
                  onRemove={toggleWatch}
                  onAdd={() => setSearch({ query: '', purpose: 'symbol' })}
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
              ) : panel === 'details' ? (
                <DetailsPanel symbol={symbol} ticker={tickers[symbol]} spark={sparks[symbol]} />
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
                    setSymbol(s);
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
                    setSymbol(s);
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
                    setSymbol(s);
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
        {search !== null &&
          inStage(
            <SymbolSearch
              initialQuery={search.query}
              title={search.purpose === 'compare' ? 'Compare with…' : undefined}
              watchlist={watchlist}
              onToggleWatch={toggleWatch}
              onClose={() => setSearch(null)}
              onSelect={(s) => {
                if (search.purpose === 'compare') {
                  if (s !== symbol) update('compareSymbols', (list) => (list.includes(s) ? list : [...list, s].slice(-3)));
                } else setSymbol(s);
                setSearch(null);
              }}
            />,
          )}
        {editingInd && (
          <IndicatorSettings
            indicator={editingInd}
            params={indicatorParams}
            onApply={(next) => update('indicatorParams', next)}
            onClose={() => setEditingInd(null)}
          />
        )}
        {helpOpen && inStage(<ShortcutsDialog onClose={() => setHelpOpen(false)} />)}
        {downloadsOpen && <DownloadsDialog onClose={closeDownloads} />}
        {tourOpen && (
          <Tour
            signedIn={!!user}
            onClose={closeTour}
            onRegister={() => {
              closeTour();
              openAuth('register');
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
    </FlipContext.Provider>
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
