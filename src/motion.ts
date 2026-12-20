import { createContext, useContext, useEffect, useState, type RefObject } from 'react';
import type { FlipMotion } from './types';

/** Effective flip-motion level (already forced to 'off' under reduced motion). */
export const FlipContext = createContext<FlipMotion>('full');

export const useFlip = () => useContext(FlipContext);

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof matchMedia === 'function' && matchMedia(REDUCED_QUERY).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(REDUCED_QUERY);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

const scrollTimelines = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: view()');

/**
 * Stepped "page flip" entrance for list items (`.flip-item`) inside a scroll container.
 * Browsers with scroll-driven animations do this in CSS; elsewhere an IntersectionObserver
 * tags items with `.flip-seen` as they first scroll into view.
 */
export function useFlipList(ref: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  const level = useFlip();
  useEffect(() => {
    const root = ref.current;
    if (!root || level === 'off' || scrollTimelines || typeof IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('flip-seen');
          io.unobserve(e.target);
        }
      },
      { root, threshold: 0.15 },
    );
    root.querySelectorAll('.flip-item:not(.flip-seen)').forEach((el) => io.observe(el));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, ...deps]);
}

const POSE_STEP_PX: Record<FlipMotion, number> = { off: 0, subtle: 36, full: 28 };

/**
 * Hand-cranked flipbook: toggles `data-pose="a" | "b"` on the scroll container every few
 * pixels scrolled, so rows and sticky headers snap between two drawn poses tied to scroll
 * position. The pose is mirrored on `.app` so the open panel's rail icon flips along.
 */
export function useScrollPose(ref: RefObject<HTMLElement | null>) {
  const level = useFlip();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (level === 'off') {
      el.removeAttribute('data-pose');
      return;
    }
    const app = el.closest<HTMLElement>('.app');
    const step = POSE_STEP_PX[level];
    let frame = 0;
    let settle = 0;
    const apply = () => {
      frame = 0;
      const pose = Math.floor(el.scrollTop / step) % 2 === 0 ? 'a' : 'b';
      if (el.dataset.pose !== pose) el.dataset.pose = pose;
      el.dataset.scrolling = '1';
      if (app) {
        app.dataset.scrollPose = pose;
        app.dataset.listScrolling = '1';
      }
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        delete el.dataset.scrolling;
        if (app) delete app.dataset.listScrolling;
      }, 180);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    el.dataset.pose = 'a';
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      delete el.dataset.scrolling;
      if (app) delete app.dataset.listScrolling;
    };
  }, [ref, level]);
}
