import { DRAWING_COLORS, DRAWING_LABEL } from '../drawings';
import type { Drawing } from '../types';

type Patch = Partial<Pick<Drawing, 'color' | 'width' | 'hidden' | 'locked'>>;

type TreeProps = {
  drawings: Drawing[];
  selectedId: string | null;
  defaultColor: string;
  onSelect: (id: string) => void;
  onPatch: (id: string, patch: Patch) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
};

export function EyeIcon({ off }: { off?: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z" />
      <circle cx="10" cy="10" r="2.4" />
      {off && <path d="M3.5 16.5l13-13" strokeLinecap="round" />}
    </svg>
  );
}

export function LockIcon({ open }: { open?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="4" y="9" width="12" height="8.5" rx="2" />
      <path d={open ? 'M7 9V6.5a3 3 0 015.8-1' : 'M7 9V6.5a3 3 0 016 0V9'} strokeLinecap="round" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M4 6h12M8 6V4h4v2M6 6l.8 10h6.4L14 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function describe(d: Drawing, index: number) {
  if (d.kind === 'text') return d.text || 'Text note';
  return `${DRAWING_LABEL[d.kind]} ${index + 1}`;
}

/** Drawings list for the active chart: select, recolor, hide, lock and delete. */
export default function ObjectTree(props: TreeProps) {
  const { drawings, selectedId, defaultColor } = props;
  return (
    <div className="object-tree" role="dialog" aria-label="Drawings">
      <div className="ot-head">
        <span>Drawings</span>
        <span className="ot-count">{drawings.length}</span>
        <span className="spacer" />
        <button className="ot-text-btn danger" disabled={!drawings.length} onClick={props.onClearAll}>
          Delete all
        </button>
        <button className="icon-btn" aria-label="Close drawings list" onClick={props.onClose}>
          ×
        </button>
      </div>
      {drawings.length === 0 ? (
        <p className="ot-empty">No drawings on this chart yet. Pick a tool on the left to start.</p>
      ) : (
        <ul className="ot-list">
          {drawings.map((d, i) => (
            <li key={d.id} className={`ot-row ${d.id === selectedId ? 'on' : ''} ${d.hidden ? 'is-hidden' : ''}`}>
              <label className="ot-swatch" style={{ background: d.color ?? defaultColor }} title="Color">
                <input type="color" value={d.color ?? defaultColor} onChange={(e) => props.onPatch(d.id!, { color: e.target.value })} />
              </label>
              <button className="ot-name" onClick={() => props.onSelect(d.id!)}>
                {describe(d, i)}
              </button>
              <select
                className="ot-width"
                aria-label="Line width"
                value={d.width ?? (d.kind === 'hline' ? 1 : 2)}
                onChange={(e) => props.onPatch(d.id!, { width: Number(e.target.value) })}
              >
                {[1, 2, 3, 4].map((w) => (
                  <option key={w} value={w}>
                    {w}px
                  </option>
                ))}
              </select>
              <button className={`ot-icon ${d.hidden ? 'on' : ''}`} data-tip={d.hidden ? 'Show' : 'Hide'} aria-label={d.hidden ? 'Show drawing' : 'Hide drawing'} onClick={() => props.onPatch(d.id!, { hidden: !d.hidden })}>
                <EyeIcon off={d.hidden} />
              </button>
              <button className={`ot-icon ${d.locked ? 'on' : ''}`} data-tip={d.locked ? 'Unlock' : 'Lock'} aria-label={d.locked ? 'Unlock drawing' : 'Lock drawing'} onClick={() => props.onPatch(d.id!, { locked: !d.locked })}>
                <LockIcon open={!d.locked} />
              </button>
              <button className="ot-icon danger" data-tip="Delete" aria-label="Delete drawing" onClick={() => props.onRemove(d.id!)}>
                <TrashIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type EditProps = {
  drawing: Drawing;
  defaultColor: string;
  onPatch: (patch: Patch) => void;
  onRemove: () => void;
  onClose: () => void;
};

/** Floating style bar for the selected drawing. */
export function DrawingEditBar({ drawing, defaultColor, onPatch, onRemove, onClose }: EditProps) {
  const color = drawing.color ?? defaultColor;
  const width = drawing.width ?? (drawing.kind === 'hline' ? 1 : 2);
  return (
    <div className="dw-editbar" role="toolbar" aria-label={`${DRAWING_LABEL[drawing.kind]} style`} onPointerDown={(e) => e.stopPropagation()}>
      <span className="dw-edit-title">{DRAWING_LABEL[drawing.kind]}</span>
      <span className="dw-edit-sep" />
      {DRAWING_COLORS.map((c) => (
        <button
          key={c}
          className={`dw-color ${c.toLowerCase() === color.toLowerCase() ? 'on' : ''}`}
          style={{ background: c }}
          aria-label={`Color ${c}`}
          disabled={drawing.locked}
          onClick={() => onPatch({ color: c })}
        />
      ))}
      <span className="dw-edit-sep" />
      {[1, 2, 3].map((w) => (
        <button key={w} className={`dw-width ${w === width ? 'on' : ''}`} aria-label={`Width ${w}`} disabled={drawing.locked} onClick={() => onPatch({ width: w })}>
          <span style={{ height: w }} />
        </button>
      ))}
      <span className="dw-edit-sep" />
      <button className={`ot-icon ${drawing.locked ? 'on' : ''}`} data-tip={drawing.locked ? 'Unlock' : 'Lock'} aria-label={drawing.locked ? 'Unlock drawing' : 'Lock drawing'} onClick={() => onPatch({ locked: !drawing.locked })}>
        <LockIcon open={!drawing.locked} />
      </button>
      <button className="ot-icon" data-tip="Hide" aria-label="Hide drawing" onClick={() => onPatch({ hidden: true })}>
        <EyeIcon off />
      </button>
      <button className="ot-icon danger" data-tip="Delete (Del)" aria-label="Delete drawing" disabled={drawing.locked} onClick={onRemove}>
        <TrashIcon />
      </button>
      <button className="icon-btn" aria-label="Deselect" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
