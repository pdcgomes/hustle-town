// Token walking along the board's closed footpath.
export type Pt = [number, number];

/** Indices from a to b along a closed loop, the short way round (ties go clockwise). */
export function indexRun(n: number, a: number, b: number): number[] {
  const fwd = (b - a + n) % n;
  const back = (a - b + n) % n;
  const out = [a];
  if (fwd <= back) for (let i = 1; i <= fwd; i++) out.push((a + i) % n);
  else for (let i = 1; i <= back; i++) out.push((a - i + n) % n);
  return out;
}

export interface StopRef { id: string; x: number; y: number }

/** Index of the path vertex nearest a point (stops sit on the path, so this is exact for them). */
export function nearestIndex(points: Pt[], x: number, y: number): number {
  let best = 0, bd = Infinity;
  points.forEach(([px, py], i) => { const d = (px - x) ** 2 + (py - y) ** 2; if (d < bd) { bd = d; best = i; } });
  return best;
}

/** Polyline for one move between two stops. */
export function legPolyline(points: Pt[], a: StopRef, b: StopRef): Pt[] {
  if (a.id === b.id || points.length < 2) return [[a.x, a.y]];
  const run = indexRun(points.length, nearestIndex(points, a.x, a.y), nearestIndex(points, b.x, b.y)).map((i) => points[i]!);
  return [[a.x, a.y], ...run, [b.x, b.y]];
}

/** Polyline through several stops in order. */
export function journeyPolyline(points: Pt[], stops: StopRef[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < stops.length; i++) {
    if (i === 0) { out.push([stops[0]!.x, stops[0]!.y]); continue; }
    out.push(...legPolyline(points, stops[i - 1]!, stops[i]!).slice(1));
  }
  return out;
}

export function polyLength(poly: Pt[]): number {
  let L = 0;
  for (let i = 1; i < poly.length; i++) L += Math.hypot(poly[i]![0] - poly[i - 1]![0], poly[i]![1] - poly[i - 1]![1]);
  return L;
}

/** Point `dist` px along a polyline (clamped to its ends). */
export function pointAlong(poly: Pt[], dist: number): Pt {
  if (poly.length === 0) return [0, 0];
  let left = Math.max(0, dist);
  for (let i = 1; i < poly.length; i++) {
    const [x0, y0] = poly[i - 1]!, [x1, y1] = poly[i]!;
    const seg = Math.hypot(x1 - x0, y1 - y0);
    if (left <= seg) return seg === 0 ? [x1, y1] : [x0 + ((x1 - x0) * left) / seg, y0 + ((y1 - y0) * left) / seg];
    left -= seg;
  }
  return poly[poly.length - 1]!;
}

/** Pixels between pawns that share a stop. */
export const PAWN_GAP = 6;
/** Where pawn `k` of `n` at a stop stands, relative to it: spread evenly along the road either side, so everyone stays on it; alone means dead centre. */
export function standAt(loop: Pt[], x: number, y: number, k: number, n: number): Pt {
  const d = (k - (n - 1) / 2) * PAWN_GAP;
  if (d === 0 || loop.length < 2) return [0, 0];
  const i = nearestIndex(loop, x, y), step = d > 0 ? 1 : -1;
  const way: Pt[] = [[x, y]];
  for (let j = 1; j < loop.length && polyLength(way) < Math.abs(d); j++) way.push(loop[(i + step * j + loop.length * j) % loop.length]!);
  const p = pointAlong(way, Math.abs(d));
  return [Math.round(p[0] - x), Math.round(p[1] - y)];
}
