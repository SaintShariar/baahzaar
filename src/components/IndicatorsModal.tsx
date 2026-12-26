import { useState } from 'react';
import { INDICATORS, type CustomScript, type IndicatorKey, type IndicatorParams } from '../types';

type Props = {
  indicators: Record<IndicatorKey, boolean>;
  params: IndicatorParams;
  scripts: CustomScript[];
  onToggleIndicator: (k: IndicatorKey) => void;
  onChangeParams: (p: IndicatorParams) => void;
  onChangeScripts: (s: CustomScript[]) => void;
  onClose: () => void;
};

const SCRIPT_PRESETS = [
  { name: 'EMA Spread (9-21)', formula: 'ema(close, 9) - ema(close, 21)', pane: 'separate' as const, color: '#22d3ee' },
  { name: 'Midline HLC3', formula: 'hlc3', pane: 'overlay' as const, color: '#fbbf24' },
  { name: 'Price vs SMA20 %', formula: '(close - sma(close, 20)) / sma(close, 20) * 100', pane: 'separate' as const, color: '#f472b6' },
  { name: 'Donchian Mid (20)', formula: '(highest(high, 20) + lowest(low, 20)) / 2', pane: 'overlay' as const, color: '#a78bfa' },
];

export default function IndicatorsModal(props: Props) {
  const { indicators, params, scripts } = props;
  const [tab, setTab] = useState<'list' | 'params' | 'scripts'>('list');
  const [name, setName] = useState('');
  const [formula, setFormula] = useState('sma(close, 10) - sma(close, 30)');
  const [pane, setPane] = useState<'overlay' | 'separate'>('separate');
  const [color, setColor] = useState('#00d9ff');

  const setNum = (key: keyof IndicatorParams, val: string) => {
    const n = Number(val);
    if (Number.isFinite(n) && n > 0) props.onChangeParams({ ...params, [key]: n });
  };

  const addScript = () => {
    const cleanName = name.trim() || `Script ${scripts.length + 1}`;
    if (!formula.trim()) return;
    props.onChangeScripts([
      ...scripts,
      { id: `sc-${Date.now()}`, name: cleanName, formula: formula.trim(), color, enabled: true, pane },
    ]);
    setName('');
  };

  return (
    <div className="modal-backdrop" onMouseDown={props.onClose}>
      <div className="modal ind-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>Indicators & Scripts</span>
          <button className="icon-btn" onClick={props.onClose} aria-label="Close">×</button>
        </div>

        <div className="search-tabs">
          <button className={tab === 'list' ? 'on' : ''} onClick={() => setTab('list')}>Built-in ({INDICATORS.length})</button>
          <button className={tab === 'params' ? 'on' : ''} onClick={() => setTab('params')}>Parameters</button>
          <button className={tab === 'scripts' ? 'on' : ''} onClick={() => setTab('scripts')}>Custom Scripts ({scripts.length})</button>
        </div>

        <div className="ind-modal-body">
          {tab === 'list' && (
            <div className="ind-grid">
              {INDICATORS.map((ind) => (
                <label key={ind.key} className={`ind-card ${indicators[ind.key] ? 'on' : ''}`}>
                  <input type="checkbox" checked={indicators[ind.key]} onChange={() => props.onToggleIndicator(ind.key)} />
                  <span className="legend-dot" style={{ background: ind.color }} />
                  <span className="ind-card-name">{ind.label}</span>
                  <span className="muted small">{ind.group === 'overlay' ? 'Overlay' : 'Pane'}</span>
                </label>
              ))}
            </div>
          )}

          {tab === 'params' && (
            <div className="params-grid">
              {(
                [
                  ['smaPeriod', 'SMA Period'],
                  ['emaPeriod', 'EMA Period'],
                  ['bbPeriod', 'Bollinger Period'],
                  ['bbMult', 'Bollinger StdDev'],
                  ['rsiPeriod', 'RSI Period'],
                  ['macdFast', 'MACD Fast'],
                  ['macdSlow', 'MACD Slow'],
                  ['macdSignal', 'MACD Signal'],
                  ['stochK', 'Stochastic %K'],
                  ['stochD', 'Stochastic %D'],
                  ['atrPeriod', 'ATR Period'],
                  ['stPeriod', 'Supertrend ATR'],
                  ['stMult', 'Supertrend Mult'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="field compact">
                  <span>{label}</span>
                  <input
                    type="number"
                    min="1"
                    step={key.includes('Mult') ? '0.5' : '1'}
                    value={params[key]}
                    onChange={(e) => setNum(key, e.target.value)}
                  />
                </label>
              ))}
            </div>
          )}

          {tab === 'scripts' && (
            <div className="scripts-wrap">
              <div className="script-presets">
                {SCRIPT_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    className="chip-btn"
                    onClick={() => {
                      setName(p.name);
                      setFormula(p.formula);
                      setPane(p.pane);
                      setColor(p.color);
                    }}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="script-editor">
                <div className="bracket-grid">
                  <label className="field compact">
                    <span>Script name</span>
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="My signal" />
                  </label>
                  <label className="field compact">
                    <span>Pane</span>
                    <select className="ui-select" value={pane} onChange={(e) => setPane(e.target.value as 'overlay' | 'separate')}>
                      <option value="overlay">Overlay on chart</option>
                      <option value="separate">Separate pane</option>
                    </select>
                  </label>
                </div>
                <label className="field compact">
                  <span>Formula (close, open, high, low, volume, sma, ema, rsi, atr, highest, lowest, abs)</span>
                  <textarea className="code-input" rows={2} value={formula} onChange={(e) => setFormula(e.target.value)} />
                </label>
                <div className="script-actions">
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Plot color" />
                  <button className="btn primary sm" onClick={addScript}>Add to chart</button>
                </div>
              </div>

              <div className="script-list">
                {scripts.map((sc) => (
                  <div key={sc.id} className="script-item">
                    <input
                      type="checkbox"
                      checked={sc.enabled}
                      onChange={() =>
                        props.onChangeScripts(scripts.map((x) => (x.id === sc.id ? { ...x, enabled: !x.enabled } : x)))
                      }
                    />
                    <span className="legend-dot" style={{ background: sc.color }} />
                    <div className="scr-left">
                      <span className="strong">{sc.name}</span>
                      <code className="muted small">{sc.formula}</code>
                    </div>
                    <span className="tag">{sc.pane}</span>
                    <button
                      className="icon-btn"
                      aria-label="Delete script"
                      onClick={() => props.onChangeScripts(scripts.filter((x) => x.id !== sc.id))}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
