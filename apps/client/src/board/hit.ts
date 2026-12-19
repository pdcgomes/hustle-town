import type { Rect, Stop } from './data';

export const inRect = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** The stop whose hit rect holds the native point. Overlaps go to the smaller rect, then the nearer door. */
export function hitStop(stops: Stop[], x: number, y: number): Stop | null {
  const hits = stops.filter((s) => inRect(s.hit, x, y));
  if (hits.length <= 1) return hits[0] ?? null;
  return hits.sort((a, b) => a.hit.w * a.hit.h - b.hit.w * b.hit.h || Math.hypot(a.door.x - x, a.door.y - y) - Math.hypot(b.door.x - x, b.door.y - y))[0]!;
}
