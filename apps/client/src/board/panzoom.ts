// Pan and zoom maths for the board on a phone held upright. Pure, so tests can drive it.
import { NATIVE_H, NATIVE_W } from './scale';

/** Where the native board sits in a viewport: native point (x, y) lands at (px + x*z, py + y*z) CSS px. */
export interface View { z: number; px: number; py: number }
export const MAX_ZOOM = 4;

/** Smallest zoom: the board's width fits the viewport. */
export const minZoom = (vw: number, nw = NATIVE_W): number => (vw > 0 ? vw / nw : 1);
/** Zoom kept between width-fit and 4× native (never below width-fit, even on a very wide viewport). */
export function clampZoom(z: number, vw: number, nw = NATIVE_W): number {
  const lo = minZoom(vw, nw), hi = Math.max(lo, MAX_ZOOM);
  return Number.isFinite(z) ? Math.min(hi, Math.max(lo, z)) : lo;
}
/** How far (CSS px) a zoomed board may be dragged past its edge, so a building under the zoom buttons can be pulled clear. */
export const EDGE_SLACK = 56;
/** One axis: content smaller than the viewport is centred; larger content may leave at most `slack` px of gap at an edge. */
export function clampAxis(p: number, content: number, viewport: number, slack = EDGE_SLACK): number {
  if (content <= viewport) return (viewport - content) / 2;
  return Math.min(slack, Math.max(viewport - content - slack, p));
}
/** Clamp zoom, then pan so the board stays in view (centred on an axis where it is smaller than the viewport). */
export function clampView(v: View, vw: number, vh: number, slack = EDGE_SLACK): View {
  const z = clampZoom(v.z, vw);
  return { z, px: clampAxis(v.px, NATIVE_W * z, vw, slack), py: clampAxis(v.py, NATIVE_H * z, vh, slack) };
}
/** Viewport point (CSS px from the viewport's top-left) → native board point. */
export const screenToNative = (x: number, y: number, v: View): { x: number; y: number } => ({ x: (x - v.px) / v.z, y: (y - v.py) / v.z });
/** Zoom to `z` keeping the board point under viewport point (fx, fy) where it is. */
export function zoomAt(v: View, z: number, fx: number, fy: number, vw: number, vh: number): View {
  const nz = clampZoom(z, vw);
  const n = screenToNative(fx, fy, v);
  return clampView({ z: nz, px: fx - n.x * nz, py: fy - n.y * nz }, vw, vh);
}
/** A view at zoom `z` with native point (nx, ny) as near the viewport centre as the board's edges allow (no gap past an edge). */
export const centreOn = (nx: number, ny: number, z: number, vw: number, vh: number): View => {
  const cz = clampZoom(z, vw);
  return clampView({ z: cz, px: vw / 2 - nx * cz, py: vh / 2 - ny * cz }, vw, vh, 0);
};
/** The opening view: about twice width-fit (more if needed to fill the viewport's height), so buildings are comfortably tappable, centred on (nx, ny). */
export const startView = (nx: number, ny: number, vw: number, vh: number, nh = NATIVE_H): View => centreOn(nx, ny, Math.max(2 * minZoom(vw), vh / nh), vw, vh);
/** Taps move less than this (CSS px) between press and release; more is a drag. */
export const TAP_SLOP = 8;
export const isTap = (dx: number, dy: number): boolean => Math.hypot(dx, dy) < TAP_SLOP;

/** Momentum after a swipe, iOS-like: velocity (CSS px/ms) decays by this factor per millisecond. */
export const FLING_DECAY = 0.996;
/** Below this speed (px/ms) a release is a plain drop, and a glide stops. */
export const FLING_MIN = 0.05;
/** Cap on release speed so a flick can't throw the board across the town in one frame. */
export const FLING_MAX = 5;
/** A finger held still this long (ms) before lifting cancels the fling. */
export const FLING_HOLD_MS = 80;
/** One glide step of `dt` ms: move, decay, and kill an axis that hit the edge. Returns null when the glide is over. */
export function flingStep(v: View, vx: number, vy: number, dt: number, vw: number, vh: number): { v: View; vx: number; vy: number } | null {
  const k = Math.pow(FLING_DECAY, dt);
  // distance covered while decaying over dt: ∫ v·decay^t dt
  const ln = Math.log(FLING_DECAY);
  const dist = (u: number) => (Math.abs(ln) > 1e-9 ? (u * (k - 1)) / ln : u * dt);
  const want = { ...v, px: v.px + dist(vx), py: v.py + dist(vy) };
  const got = clampView(want, vw, vh);
  const nx = Math.abs(got.px - want.px) > 0.01 ? 0 : vx * k;
  const ny = Math.abs(got.py - want.py) > 0.01 ? 0 : vy * k;
  if (Math.hypot(nx, ny) < FLING_MIN) return { v: got, vx: 0, vy: 0 };
  return { v: got, vx: nx, vy: ny };
}
