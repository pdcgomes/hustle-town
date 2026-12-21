// Scaling maths for the native 384×216 board. Pure, so tests can drive it.
export const NATIVE_W = 384;
export const NATIVE_H = 216;

/** Largest whole-number scale that fits (never below 1: a tiny window crops rather than going fractional). */
export function fitScale(w: number, h: number, nw = NATIVE_W, nh = NATIVE_H): number {
  return Math.max(1, Math.floor(Math.min(w / nw, h / nh)));
}
/** "Fill screen": the largest scale that fits, not necessarily whole. */
export function fillScale(w: number, h: number, nw = NATIVE_W, nh = NATIVE_H): number {
  const s = Math.min(w / nw, h / nh);
  return s > 0 && Number.isFinite(s) ? s : 1;
}
/**
 * Default scale. Big screens (3× or more fits) stay whole-number crisp. Small screens (phones) would drop to 1× or 2× and
 * leave the board tiny, so they fit the space instead: snapped to whole device pixels when that loses under 8%, else exact.
 * Never crops: below 1× it shrinks.
 */
export function autoScale(w: number, h: number, dpr = 1, nw = NATIVE_W, nh = NATIVE_H): number {
  const fit = Math.min(w / nw, h / nh);
  if (!(fit > 0) || !Number.isFinite(fit)) return 1;
  if (fit >= 3) return Math.floor(fit);
  const d = dpr > 0 && Number.isFinite(dpr) ? dpr : 1;
  const snapped = Math.floor(fit * d) / d;
  return snapped >= fit * 0.92 ? snapped : fit;
}
export const chooseScale = (w: number, h: number, fill: boolean, dpr = 1): number => (fill ? fillScale(w, h) : autoScale(w, h, dpr));

export interface Box { left: number; top: number; width: number; height: number }
/** Client (CSS pixel) coordinates → native board coordinates (floats). */
export function toNative(clientX: number, clientY: number, box: Box, nw = NATIVE_W, nh = NATIVE_H): { x: number; y: number } {
  return { x: ((clientX - box.left) * nw) / box.width, y: ((clientY - box.top) * nh) / box.height };
}
