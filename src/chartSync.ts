/** Shares the hovered time (UTC seconds) between charts in a multi-chart layout. */
type Listener = (source: string, utcTime: number | null) => void;

const listeners = new Set<Listener>();

export const crosshairSync = {
  publish(source: string, utcTime: number | null) {
    for (const l of listeners) l(source, utcTime);
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** Minimal observable counter used to re-render overlays when the chart viewport moves. */
export function createTicker() {
  let version = 0;
  const subs = new Set<() => void>();
  return {
    get: () => version,
    bump() {
      version++;
      for (const s of subs) s();
    },
    subscribe(fn: () => void) {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
  };
}

export type ViewTicker = ReturnType<typeof createTicker>;
