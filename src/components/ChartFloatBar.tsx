import { displaySymbol, symbolColor, symbolInitial } from '../format';
import { CHART_TYPES, INTERVALS, type ChartLayout, type ChartType, type Interval } from '../types';
import { CameraIcon, ChartTypeIcon, FocusIcon, FullscreenIcon, LayoutIcon, PencilIcon, RedoIcon, ReplayIcon, UndoIcon } from './Icons';

type Props = {
  symbol: string;
  interval: Interval;
  chartType: ChartType;
  layout: ChartLayout;
  fullscreen: boolean;
  zen: boolean;
  toolsOpen: boolean;
  canUndo: boolean;
  canRedo: boolean;
  replay: boolean;
  onOpenSearch: () => void;
  onInterval: (i: Interval) => void;
  onChartType: (t: ChartType) => void;
  onLayout: (l: ChartLayout) => void;
  onToggleTools: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onScreenshot: () => void;
  onReplay: () => void;
  onToggleFullscreen: () => void;
  onExitZen: () => void;
};

/** Compact controls that stay available while the chart is fullscreen or in focus mode. */
export default function ChartFloatBar(p: Props) {
  const economic = p.symbol.startsWith('FRED:');
  return (
    <div className="float-bar" role="toolbar" aria-label="Chart controls">
      <button className="fb-btn fb-symbol" onClick={p.onOpenSearch} data-tip="Change symbol" data-tip-side="bottom">
        <span className="coin small" style={{ background: symbolColor(p.symbol) }}>
          {symbolInitial(p.symbol)}
        </span>
        <span className="fb-symbol-text">{displaySymbol(p.symbol)}</span>
      </button>
      <select className="fb-select" aria-label="Interval" value={p.interval} disabled={economic} onChange={(e) => p.onInterval(e.target.value as Interval)}>
        {INTERVALS.map((i) => (
          <option key={i.value} value={i.value}>
            {i.label}
          </option>
        ))}
      </select>
      <label className="fb-select-wrap" data-tip="Chart type" data-tip-side="bottom">
        <ChartTypeIcon type={p.chartType} />
        <select className="fb-select bare" aria-label="Chart type" value={p.chartType} onChange={(e) => p.onChartType(e.target.value as ChartType)}>
          {CHART_TYPES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <span className="fb-sep" />
      {(['1', '2', '4'] as ChartLayout[]).map((l) => (
        <button key={l} className={`fb-btn icon ${p.layout === l ? 'on' : ''}`} aria-label={`${l} chart layout`} aria-pressed={p.layout === l} data-tip={`${l} chart${l === '1' ? '' : 's'}`} data-tip-side="bottom" onClick={() => p.onLayout(l)}>
          <LayoutIcon layout={l} />
        </button>
      ))}
      <span className="fb-sep" />
      <button className={`fb-btn icon ${p.toolsOpen ? 'on' : ''}`} aria-label="Drawing tools" aria-pressed={p.toolsOpen} data-tip="Drawing tools" data-tip-side="bottom" onClick={p.onToggleTools}>
        <PencilIcon />
      </button>
      <button className="fb-btn icon" aria-label="Undo" data-tip="Undo (Ctrl+Z)" data-tip-side="bottom" disabled={!p.canUndo} onClick={p.onUndo}>
        <UndoIcon />
      </button>
      <button className="fb-btn icon" aria-label="Redo" data-tip="Redo (Ctrl+Y)" data-tip-side="bottom" disabled={!p.canRedo} onClick={p.onRedo}>
        <RedoIcon />
      </button>
      <button className={`fb-btn icon ${p.replay ? 'on' : ''}`} aria-label="Bar replay" aria-pressed={p.replay} data-tip="Bar replay (Shift+R)" data-tip-side="bottom" onClick={p.onReplay}>
        <ReplayIcon />
      </button>
      <button className="fb-btn icon" aria-label="Save chart image" data-tip="Save PNG (Shift+S)" data-tip-side="bottom" onClick={p.onScreenshot}>
        <CameraIcon />
      </button>
      <span className="fb-sep" />
      <div className="fb-exit">
        {p.zen && (
          <button className="fb-btn" onClick={p.onExitZen} data-tip="Leave focus mode (Shift+Z)" data-tip-side="bottom">
            <FocusIcon />
            <span className="fb-label">Exit focus</span>
          </button>
        )}
        <button className="fb-btn icon accent" aria-label={p.fullscreen ? 'Exit fullscreen' : 'Fullscreen'} data-tip={p.fullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen (Shift+F)'} data-tip-side="bottom" onClick={p.onToggleFullscreen}>
          <FullscreenIcon exit={p.fullscreen} />
        </button>
      </div>
    </div>
  );
}
