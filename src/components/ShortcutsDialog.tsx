import { useEffect } from 'react';

const GROUPS: { title: string; rows: [string[], string][] }[] = [
  {
    title: 'Chart',
    rows: [
      [['Shift', 'F'], 'Fullscreen chart'],
      [['Esc'], 'Exit fullscreen, focus mode or the current tool'],
      [['Shift', 'Z'], 'Focus mode (hide panels)'],
      [['Shift', 'L'], 'Cycle chart layout (1, 2, 4)'],
      [['Shift', 'R'], 'Bar replay'],
      [['Shift', 'S'], 'Save chart as PNG'],
      [['Shift', 'G'], 'Go to date'],
      [['Shift', 'A'], 'Auto scale prices'],
      [['Home'], 'Reset chart view'],
      [['A–Z'], 'Search symbols'],
    ],
  },
  {
    title: 'Drawing',
    rows: [
      [['Ctrl', 'Z'], 'Undo'],
      [['Ctrl', 'Y'], 'Redo'],
      [['Ctrl', 'Shift', 'Z'], 'Redo'],
      [['Del'], 'Delete selected drawing'],
      [['Shift', 'M'], 'Toggle magnet and snap crosshair to candles'],
    ],
  },
  {
    title: 'General',
    rows: [[['?'], 'Show this help']],
  },
];

export default function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal shortcuts-modal" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>Keyboard shortcuts</span>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="shortcuts-body">
          {GROUPS.map((g) => (
            <section key={g.title} className="shortcuts-group flip-item">
              <h4>{g.title}</h4>
              <dl>
                {g.rows.map(([keys, label]) => (
                  <div key={label + keys.join()} className="shortcut-row">
                    <dt>
                      {keys.map((k, i) => (
                        <kbd key={i}>{k}</kbd>
                      ))}
                    </dt>
                    <dd>{label}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <p className="shortcuts-foot muted small">On a Mac, use ⌘ in place of Ctrl.</p>
      </div>
    </div>
  );
}
