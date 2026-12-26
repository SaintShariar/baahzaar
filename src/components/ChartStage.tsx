import type { ReactNode, RefObject } from 'react';
import { LAYOUT_CELLS } from '../hooks';
import type { ChartCell, ChartLayout, ChartType, IndicatorKey, IndicatorParams, PriceMarker, ScaleMode, Ticker, Tool } from '../types';
import type { Theme } from '../theme';
import Chart, { type ChartHandle, type ChartStatus } from './Chart';

type Props = {
  stageRef: RefObject<HTMLDivElement | null>;
  fullscreen: boolean;
  fallback: boolean;
  layout: ChartLayout;
  cells: ChartCell[];
  activeCell: number;
  chartType: ChartType;
  scaleMode: ScaleMode;
  compareSymbols: string[];
  indicators: Record<IndicatorKey, boolean>;
  indicatorHidden: Record<IndicatorKey, boolean>;
  indicatorParams: IndicatorParams;
  magnet: boolean;
  syncCrosshair: boolean;
  tool: Tool;
  theme: Theme;
  userId: number | null;
  tickers: Record<string, Ticker>;
  objectsOpen: boolean;
  markersFor: (symbol: string) => PriceMarker[];
  handles: RefObject<(ChartHandle | null)[]>;
  onActivate: (i: number) => void;
  onToolUsed: () => void;
  onPrice: (price: number) => void;
  onAlertAt: (price: number) => void;
  onStatus: (i: number, s: ChartStatus) => void;
  onCloseObjects: () => void;
  onScaleMode: (m: ScaleMode) => void;
  onRemoveCompare: (s: string) => void;
  onToggleIndicator: (k: IndicatorKey) => void;
  onHideIndicator: (k: IndicatorKey) => void;
  onEditIndicator: (k: IndicatorKey) => void;
  children?: ReactNode;
};

/** Chart area: 1, 2 or 4 independent charts, fullscreen-able as one element. */
export default function ChartStage(props: Props) {
  const count = LAYOUT_CELLS[props.layout];
  const multi = count > 1;
  return (
    <div
      ref={props.stageRef}
      className={`chart-stage layout-${props.layout} ${props.fullscreen ? 'is-fullscreen' : ''} ${props.fallback ? 'stage-fs' : ''}`}
    >
      <div className="chart-grid">
        {props.cells.slice(0, count).map((cell, i) => {
          const active = i === props.activeCell;
          return (
            <div key={i} className={`chart-cell ${multi && active ? 'active' : ''}`} aria-label={multi ? `Chart ${i + 1}` : undefined}>
              <Chart
                ref={(h) => {
                  props.handles.current[i] = h;
                }}
                cellId={`cell-${i}`}
                symbol={cell.symbol}
                interval={cell.interval}
                chartType={props.chartType}
                scaleMode={props.scaleMode}
                compareSymbols={active ? props.compareSymbols : []}
                indicators={props.indicators}
                indicatorHidden={props.indicatorHidden}
                indicatorParams={props.indicatorParams}
                tool={props.tool}
                theme={props.theme}
                magnet={props.magnet}
                syncCrosshair={multi && props.syncCrosshair}
                active={active}
                objectsOpen={props.objectsOpen}
                userId={props.userId}
                markers={props.markersFor(cell.symbol)}
                ticker={props.tickers[cell.symbol]}
                onActivate={() => !active && props.onActivate(i)}
                onToolUsed={props.onToolUsed}
                onPrice={active ? props.onPrice : undefined}
                onAlertAt={props.onAlertAt}
                onStatus={(s) => props.onStatus(i, s)}
                onCloseObjects={props.onCloseObjects}
                onScaleMode={props.onScaleMode}
                onRemoveCompare={active ? props.onRemoveCompare : undefined}
                onToggleIndicator={active ? props.onToggleIndicator : undefined}
                onHideIndicator={active ? props.onHideIndicator : undefined}
                onEditIndicator={active ? props.onEditIndicator : undefined}
              />
            </div>
          );
        })}
      </div>
      {props.children}
    </div>
  );
}
