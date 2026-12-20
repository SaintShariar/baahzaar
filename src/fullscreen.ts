import { useCallback, useEffect, useState, type RefObject } from 'react';

type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => void };
type WebkitDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };

const fsElement = () => document.fullscreenElement ?? (document as WebkitDocument).webkitFullscreenElement ?? null;

/**
 * Element fullscreen with a CSS fallback (fixed overlay) for browsers without the
 * Fullscreen API on arbitrary elements, such as iPhone Safari.
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const [native, setNative] = useState(false);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const onChange = () => setNative(!!ref.current && fsElement() === ref.current);
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, [ref]);

  const enter = useCallback(async () => {
    const el = ref.current as WebkitElement | null;
    if (!el) return;
    try {
      if (document.fullscreenEnabled && el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' });
        return;
      }
      if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
        return;
      }
    } catch {
      /* fall through to the CSS overlay */
    }
    setFallback(true);
  }, [ref]);

  const exit = useCallback(() => {
    setFallback(false);
    if (!fsElement()) return;
    const doc = document as WebkitDocument;
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    else doc.webkitExitFullscreen?.();
  }, []);

  const active = native || fallback;
  const toggle = useCallback(() => (active ? exit() : enter()), [active, enter, exit]);

  return { active, native, fallback, enter, exit, toggle };
}
