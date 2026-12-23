import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { chooseScale, tapSize, uiUnit } from './scale';
import { useView } from '../view';
import { BOARD, TALL, type TownMap } from './data';
import { pointAlong, polyLength, type Pt } from './path';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Safe-area insets (notch, home bar) in CSS px, read from a probe element; zero where unsupported. */
function safeInsets(): { l: number; r: number; t: number; b: number } {
  if (typeof document === 'undefined' || !document.body) return { l: 0, r: 0, t: 0, b: 0 };
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(el);
  const cs = getComputedStyle(el);
  const n = (x: string) => parseFloat(x) || 0;
  const out = { l: n(cs.paddingLeft), r: n(cs.paddingRight), t: n(cs.paddingTop), b: n(cs.paddingBottom) };
  el.remove();
  return out;
}

/** Usable viewport size, live: the visual viewport (phone toolbars) minus safe areas, plus the device pixel ratio. */
export function useViewport(): { w: number; h: number; dpr: number } {
  const get = () => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const w = (vv?.width ?? window.innerWidth) || 1280;
    const h = (vv?.height ?? window.innerHeight) || 800;
    const i = safeInsets();
    return { w: Math.max(1, w - i.l - i.r), h: Math.max(1, h - i.t - i.b), dpr: window.devicePixelRatio || 1 };
  };
  const [v, setV] = useState(get);
  useLayoutEffect(() => {
    const on = () => setV((o) => { const n = get(); return n.w === o.w && n.h === o.h && n.dpr === o.dpr ? o : n; });
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    window.visualViewport?.addEventListener('resize', on);
    on();
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
      window.visualViewport?.removeEventListener('resize', on);
    };
  }, []);
  return v;
}
export const useStageScale = (fill: boolean): number => { const v = useViewport(); return chooseScale(v.w, v.h, fill, v.dpr); };

/** A phone held upright: it plays on the tall map. */
export const usePortraitPhone = (): boolean => { const v = useViewport(); return v.h > v.w && v.w < 700; };

/** The map to play on: phones held upright get the tall one. */
export const useTown = (): TownMap => { const portrait = usePortraitPhone(); return portrait && !useView().text ? TALL : BOARD; };

export const WALK_SPEED = 64; // native px per second

/**
 * Walk each polyline from its start to its end whenever `runKey` changes. Returns the current native position of each.
 * Reduced motion (or `animate` false) jumps straight to the ends.
 */
/** How long the longest walk takes; with `maxMs` a long week is walked faster so it still fits. */
export function walkTime(journeys: Record<string, Pt[]>, maxMs = Infinity): { total: number; speed: number } {
  const longest = Math.max(0, ...Object.values(journeys).map(polyLength));
  const total = Math.min(maxMs, (longest / WALK_SPEED) * 1000);
  return { total, speed: total > 0 ? (longest / total) * 1000 : WALK_SPEED };
}

/** `dist` = native px every pawn has covered (`sinceMs(d)` = how long ago it passed that mark); `tailMs` keeps the clock running a little after the last one arrives. */
export function useWalkers(journeys: Record<string, Pt[]>, runKey: string, animate: boolean, maxMs?: number, tailMs = 0): { pos: Record<string, Pt>; walking: boolean; /** 0–1 of the longest walk */ done: number; sinceMs: (d: number) => number } {
  const [st, setSt] = useState<{ key: string; ms: number }>({ key: runKey, ms: 0 });
  const instant = !animate || prefersReducedMotion();
  const { total, speed } = walkTime(journeys, maxMs);
  const raf = useRef(0);
  useEffect(() => {
    if (instant || total + tailMs <= 0) return;
    const t0 = performance.now();
    setSt({ key: runKey, ms: 0 });
    const tick = (now: number) => {
      const ms = now - t0;
      setSt({ key: runKey, ms });
      if (ms < total + tailMs) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey, instant, total, tailMs]);
  const ms = instant ? Infinity : st.key === runKey ? st.ms : 0;
  const pos: Record<string, Pt> = {};
  for (const [id, poly] of Object.entries(journeys)) {
    const p = pointAlong(poly, (ms / 1000) * speed);
    pos[id] = [Math.round(p[0]), Math.round(p[1])];
  }
  return { pos, walking: !instant && ms < total, done: total > 0 ? Math.min(1, ms / total) : 1, sinceMs: (d) => (instant ? Infinity : ms - (d / speed) * 1000) };
}

/** CSS variables every menu is sized from: `--u` one font pixel, `--a` one pixel of a sheet's frame and pictures, `--tap` the least height of a button. */
export function useMenuVars(): CSSProperties {
  const v = useViewport();
  const s = useStageScale(useView().fill);
  const portrait = usePortraitPhone();
  return { ['--u' as string]: `${uiUnit(s, v.dpr, portrait)}px`, ['--a' as string]: portrait ? 1.45 : s, ['--tap' as string]: `${tapSize(s, portrait)}px` };
}
