import type { Drawing, DrawingKind, Tool } from './types';

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

export const DRAWING_COLORS = ['#f5a524', '#ffd166', '#00d9ff', '#16b979', '#ef4f5f', '#b388ff', '#e6e9f2'];

export const DRAWING_LABEL: Record<DrawingKind, string> = {
  hline: 'Horizontal line',
  vline: 'Vertical line',
  trend: 'Trend line',
  ray: 'Ray',
  fib: 'Fib retracement',
  rect: 'Zone',
  range: 'Price range',
  channel: 'Parallel channel',
  text: 'Text note',
  long: 'Long position',
  short: 'Short position',
};

/** Clicks needed to place each tool. */
export const TOOL_POINTS: Partial<Record<Tool, number>> = {
  hline: 1,
  vline: 1,
  text: 1,
  alert: 1,
  trend: 2,
  ray: 2,
  fib: 2,
  rect: 2,
  range: 2,
  ruler: 2,
  long: 2,
  short: 2,
  channel: 3,
};

export const TOOL_HINT: Partial<Record<Tool, string[]>> = {
  hline: ['Tap to place a horizontal line'],
  vline: ['Tap a bar to place a vertical line'],
  text: ['Tap where the note should go'],
  alert: ['Tap a price level to set an alert'],
  trend: ['Tap the first point of the trend line', 'Tap the second point'],
  ray: ['Tap the origin of the ray', 'Tap the direction point'],
  fib: ['Tap the swing start', 'Tap the swing end'],
  rect: ['Tap the first corner', 'Tap the opposite corner'],
  range: ['Tap the first price', 'Tap the second price'],
  ruler: ['Tap where to start measuring', 'Tap where to stop'],
  long: ['Tap the entry', 'Tap the target (stop mirrors it)'],
  short: ['Tap the entry', 'Tap the target (stop mirrors it)'],
  channel: ['Tap the first point of the base line', 'Tap the second point', 'Tap to set the channel width'],
};

export const newId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function withIds(list: Drawing[]): Drawing[] {
  return list.filter((d) => d && typeof d === 'object' && 'kind' in d).map((d) => (d.id ? d : { ...d, id: newId() }));
}

export const cloneDrawings = (list: Drawing[]): Drawing[] => list.map((d) => structuredClone(d));

const MAX_HISTORY = 100;

/** Snapshot-based undo/redo for a single chart's drawings. */
export class DrawingHistory {
  private past: Drawing[][] = [];
  private future: Drawing[][] = [];

  reset() {
    this.past = [];
    this.future = [];
  }

  /** Record the state before a change. */
  push(before: Drawing[]) {
    this.past.push(cloneDrawings(before));
    if (this.past.length > MAX_HISTORY) this.past.shift();
    this.future = [];
  }

  undo(current: Drawing[]): Drawing[] | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push(cloneDrawings(current));
    return prev;
  }

  redo(current: Drawing[]): Drawing[] | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(cloneDrawings(current));
    return next;
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }
}
