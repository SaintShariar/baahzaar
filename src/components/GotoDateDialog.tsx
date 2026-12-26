import { useEffect, useState } from 'react';

type Props = {
  onGo: (utcSeconds: number) => void;
  onClose: () => void;
};

const toLocalInput = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function GotoDateDialog({ onGo, onClose }: Props) {
  const [value, setValue] = useState(() => toLocalInput(new Date()));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal goto-modal" role="dialog" aria-modal="true" aria-label="Go to date" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>Go to date</span>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <form
          className="ind-settings-body"
          onSubmit={(e) => {
            e.preventDefault();
            const ms = new Date(value).getTime();
            if (Number.isFinite(ms)) onGo(Math.floor(ms / 1000));
            onClose();
          }}
        >
          <label className="field compact">
            <span>Jump the chart to this time</span>
            <input type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
          </label>
          <p className="muted small">The nearest loaded bar is centred. If that date is outside the downloaded history, the chart stays on the closest available bar.</p>
          <div className="ind-settings-actions">
            <button type="button" className="btn ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn primary">
              Go
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
