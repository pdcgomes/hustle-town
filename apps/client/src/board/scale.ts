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
export const chooseScale = (w: number, h: number, fill: boolean): number => (fill ? fillScale(w, h) : fitScale(w, h));

export interface Box { left: number; top: number; width: number; height: number }
/** Client (CSS pixel) coordinates → native board coordinates (floats). */
export function toNative(clientX: number, clientY: number, box: Box, nw = NATIVE_W, nh = NATIVE_H): { x: number; y: number } {
  return { x: ((clientX - box.left) * nw) / box.width, y: ((clientY - box.top) * nh) / box.height };
}
