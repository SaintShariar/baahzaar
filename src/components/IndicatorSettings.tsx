import { useEffect, useState } from 'react';
import { DEFAULT_INDICATOR_PARAMS, INDICATORS, type IndicatorKey, type IndicatorParams } from '../types';

type Field = { key: keyof IndicatorParams; label: string; min: number; max: number; step?: number };

const FIELDS: Partial<Record<IndicatorKey, Field[]>> = {
  sma: [{ key: 'smaPeriod', label: 'Length', min: 2, max: 400 }],
  ema: [{ key: 'emaPeriod', label: 'Length', min: 2, max: 400 }],
  bb: [
    { key: 'bbPeriod', label: 'Length', min: 2, max: 200 },
    { key: 'bbMult', label: 'Std. deviation', min: 0.5, max: 5, step: 0.1 },
  ],
  rsi: [{ key: 'rsiPeriod', label: 'Length', min: 2, max: 100 }],
  macd: [
    { key: 'macdFast', label: 'Fast length', min: 2, max: 100 },
    { key: 'macdSlow', label: 'Slow length', min: 3, max: 200 },
    { key: 'macdSignal', label: 'Signal length', min: 2, max: 50 },
  ],
  stoch: [
    { key: 'stochK', label: '%K length', min: 2, max: 100 },
    { key: 'stochD', label: '%D length', min: 1, max: 50 },
  ],
  atr: [{ key: 'atrPeriod', label: 'Length', min: 2, max: 100 }],
  supertrend: [
    { key: 'stPeriod', label: 'ATR length', min: 2, max: 100 },
    { key: 'stMult', label: 'Multiplier', min: 0.5, max: 10, step: 0.1 },
  ],
  ichimoku: [
    { key: 'ichiConv', label: 'Conversion', min: 2, max: 60 },
    { key: 'ichiBase', label: 'Base', min: 3, max: 120 },
    { key: 'ichiSpan', label: 'Span B', min: 4, max: 200 },
    { key: 'ichiDisp', label: 'Displacement', min: 0, max: 60 },
  ],
};

type Props = {
  indicator: IndicatorKey;
  params: IndicatorParams;
  onApply: (next: IndicatorParams) => void;
  onClose: () => void;
};

export default function IndicatorSettings({ indicator, params, onApply, onClose }: Props) {
  const meta = INDICATORS.find((i) => i.key === indicator);
  const fields = FIELDS[indicator] ?? [];
  const [draft, setDraft] = useState(params);

  useEffect(() => setDraft(params), [params, indicator]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const set = (key: keyof IndicatorParams, raw: string) => {
    const n = Number(raw);
    setDraft((d) => ({ ...d, [key]: Number.isFinite(n) ? n : d[key] }));
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal indicator-settings" role="dialog" aria-modal="true" aria-label={`${meta?.label ?? 'Indicator'} settings`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{meta?.label ?? 'Indicator'} settings</span>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <form
          className="ind-settings-body"
          onSubmit={(e) => {
            e.preventDefault();
            const next = { ...draft };
            for (const f of fields) {
              const v = next[f.key];
              next[f.key] = Math.min(f.max, Math.max(f.min, Number.isFinite(v) ? v : DEFAULT_INDICATOR_PARAMS[f.key]));
            }
            onApply(next);
            onClose();
          }}
        >
          {fields.length === 0 ? (
            <p className="muted">This study has no inputs. Hide or remove it from the legend or the Indicators menu.</p>
          ) : (
            fields.map((f) => (
              <label key={f.key} className="field compact">
                <span>{f.label}</span>
                <input
                  type="number"
                  min={f.min}
                  max={f.max}
                  step={f.step ?? 1}
                  value={draft[f.key]}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              </label>
            ))
          )}
          <div className="ind-settings-actions">
            <button type="button" className="btn ghost" onClick={() => setDraft({ ...DEFAULT_INDICATOR_PARAMS })}>
              Reset defaults
            </button>
            <button type="submit" className="btn primary">
              Apply
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
