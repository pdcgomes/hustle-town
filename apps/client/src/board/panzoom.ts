// Pan and zoom maths for the town on a phone held upright. Pure, so tests can drive it.
import type { Rect } from './data';

/** Where the map sits in a viewport: native point (x, y) lands at (px + x*z, py + y*z) CSS px. */
export interface View { z: number; px: number; py: number }
export const MAX_ZOOM = 4;

/** Smallest zoom: the whole frame (the part of the map every phone must show) fits the viewport. */
export const minZoom = (vw: number, vh: number, f: Rect): number => (vw > 0 && vh > 0 ? Math.min(vw / f.w, vh / f.h) : 1);
/** Zoom kept between "whole town" and 4x native. */
export function clampZoom(z: number, vw: number, vh: number, f: Rect): number {
  const lo = minZoom(vw, vh, f), hi = Math.max(lo, MAX_ZOOM);
  return Number.isFinite(z) ? Math.min(hi, Math.max(lo, z)) : lo;
}
/** One axis: content smaller than the viewport sits in the middle (or at the start); larger content always covers the viewport. */
export function clampAxis(p: number, content: number, viewport: number, start = false): number {
  if (content <= viewport) return start ? 0 : (viewport - content) / 2;
  return Math.min(0, Math.max(viewport - content, p));
}
/** Clamp zoom, then pan so the frame stays in view: centred across, at the top when there is height to spare (the woods below fill it). */
export function clampView(v: View, vw: number, vh: number, f: Rect): View {
  const z = clampZoom(v.z, vw, vh, f);
  return { z, px: clampAxis(v.px + f.x * z, f.w * z, vw) - f.x * z, py: clampAxis(v.py + f.y * z, f.h * z, vh, true) - f.y * z };
}
/** The whole town: how the map opens, and where it returns to. */
export const fitView = (vw: number, vh: number, f: Rect): View => clampView({ z: 0, px: 0, py: 0 }, vw, vh, f);
/** Viewport point (CSS px from the viewport's top-left) -> native map point. */
export const screenToNative = (x: number, y: number, v: View): { x: number; y: number } => ({ x: (x - v.px) / v.z, y: (y - v.py) / v.z });
/** Zoom to `z` keeping the map point under viewport point (fx, fy) where it is. */
export function zoomAt(v: View, z: number, fx: number, fy: number, vw: number, vh: number, f: Rect): View {
  const nz = clampZoom(z, vw, vh, f);
  const n = screenToNative(fx, fy, v);
  return clampView({ z: nz, px: fx - n.x * nz, py: fy - n.y * nz }, vw, vh, f);
}
/** Taps move less than this (CSS px) between press and release; more is a drag. */
export const TAP_SLOP = 8;
export const isTap = (dx: number, dy: number): boolean => Math.hypot(dx, dy) < TAP_SLOP;

/** Momentum after a swipe, iOS-like: velocity (CSS px/ms) decays by this factor per millisecond. */
export const FLING_DECAY = 0.996;
/** Below this speed (px/ms) a release is a plain drop, and a glide stops. */
export const FLING_MIN = 0.05;
/** Cap on release speed so a flick can't throw the map across the town in one frame. */
export const FLING_MAX = 5;
/** A finger held still this long (ms) before lifting cancels the fling. */
export const FLING_HOLD_MS = 80;
/** One glide step of `dt` ms: move, decay, and kill an axis that hit the edge. Returns null when the glide is over. */
export function flingStep(v: View, vx: number, vy: number, dt: number, vw: number, vh: number, f: Rect): { v: View; vx: number; vy: number } | null {
  const k = Math.pow(FLING_DECAY, dt);
  // distance covered while decaying over dt: the integral of v*decay^t
  const ln = Math.log(FLING_DECAY);
  const dist = (u: number) => (u * (k - 1)) / ln;
  const want = { ...v, px: v.px + dist(vx), py: v.py + dist(vy) };
  const got = clampView(want, vw, vh, f);
  const nx = Math.abs(got.px - want.px) > 0.01 ? 0 : vx * k;
  const ny = Math.abs(got.py - want.py) > 0.01 ? 0 : vy * k;
  if (Math.hypot(nx, ny) < FLING_MIN) return { v: got, vx: 0, vy: 0 };
  return { v: got, vx: nx, vy: ny };
}

/** Heights of the map and of the panel under it. The panel gets what the town leaves, but never less than the idle panel and a row of buttons need. */
export function split(vw: number, avail: number, f: Rect, idle: { w: number; h: number }): { map: number; dock: number } {
  const least = Math.round((vw / idle.w) * idle.h + 48);
  const dock = Math.round(Math.min(least + 86, Math.max(least, avail - (vw * f.h) / f.w)));
  return { map: Math.max(1, avail - dock), dock };
}
