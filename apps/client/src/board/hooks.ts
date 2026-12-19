import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { chooseScale } from './scale';
import { pointAlong, polyLength, type Pt } from './path';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Viewport size, live. */
export function useViewport(): { w: number; h: number } {
  const get = () => ({ w: window.innerWidth || 1280, h: window.innerHeight || 800 });
  const [v, setV] = useState(get);
  useLayoutEffect(() => {
    const on = () => setV(get());
    window.addEventListener('resize', on);
    on();
    return () => window.removeEventListener('resize', on);
  }, []);
  return v;
}
export const useStageScale = (fill: boolean): number => { const v = useViewport(); return chooseScale(v.w, v.h, fill); };

export const WALK_SPEED = 64; // native px per second

/**
 * Walk each polyline from its start to its end whenever `runKey` changes. Returns the current native position of each.
 * Reduced motion (or `animate` false) jumps straight to the ends.
 */
export function useWalkers(journeys: Record<string, Pt[]>, runKey: string, animate: boolean): { pos: Record<string, Pt>; walking: boolean } {
  const [st, setSt] = useState<{ key: string; ms: number }>({ key: runKey, ms: 0 });
  const instant = !animate || prefersReducedMotion();
  const longest = Math.max(0, ...Object.values(journeys).map(polyLength));
  const total = (longest / WALK_SPEED) * 1000;
  const raf = useRef(0);
  useEffect(() => {
    if (instant || total <= 0) return;
    const t0 = performance.now();
    setSt({ key: runKey, ms: 0 });
    const tick = (now: number) => {
      const ms = now - t0;
      setSt({ key: runKey, ms });
      if (ms < total) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey, instant, total]);
  const ms = instant ? Infinity : st.key === runKey ? st.ms : 0;
  const pos: Record<string, Pt> = {};
  for (const [id, poly] of Object.entries(journeys)) {
    const p = pointAlong(poly, (ms / 1000) * WALK_SPEED);
    pos[id] = [Math.round(p[0]), Math.round(p[1])];
  }
  return { pos, walking: !instant && ms < total };
}
