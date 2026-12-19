import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type ToastKind = 'success' | 'error' | 'info' | 'alert';
type Toast = { id: number; kind: ToastKind; title: string; body?: string };

const ToastContext = createContext<(t: Omit<Toast, 'id'>) => void>(() => {});

export const useToast = () => useContext(ToastContext);

let nextId = 1;

const ICONS: Record<ToastKind, ReactNode> = {
  success: <path d="M5 10.5l3.5 3.5L15 7" />,
  error: <path d="M10 6v5M10 14h.01" />,
  info: <path d="M10 9v5M10 6h.01" />,
  alert: <path d="M6 13V9a4 4 0 018 0v4l1.5 2h-11L6 13zM8.5 17a1.5 1.5 0 003 0" />,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = nextId++;
      setToasts((list) => [...list.slice(-4), { ...t, id }]);
      window.setTimeout(() => dismiss(id), t.kind === 'alert' ? 12_000 : 4500);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`} onClick={() => dismiss(t.id)}>
            <span className="toast-icon">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                {ICONS[t.kind]}
              </svg>
            </span>
            <div className="toast-text">
              <div className="toast-title">{t.title}</div>
              {t.body && <div className="toast-body">{t.body}</div>}
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
