// Pawns stand on the road: one alone dead centre, several in a line along it, on both maps.
import { describe, expect, it } from 'vitest';
import { BOARD, TALL } from '../src/board/data';
import { PAWN_GAP, pointAlong, polyLength, standAt, type Pt } from '../src/board/path';

describe.each([['wide', BOARD], ['tall', TALL]] as const)('%s map', (_n, town) => {
  const loop = [...town.path.points, town.path.points[0]!] as Pt[];
  const total = polyLength(loop);
  const road = Array.from({ length: Math.ceil(total * 2) }, (_, i) => pointAlong(loop, i / 2));
  const off = ([x, y]: Pt) => Math.min(...road.map(([a, b]) => Math.hypot(a - x, b - y)));

  it('one pawn stands exactly on its stop', () => {
    for (const st of town.stops) expect(standAt(town.path.points, st.x, st.y, 0, 1)).toEqual([0, 0]);
  });
  it('up to six share a stop without leaving the road or hiding each other', () => {
    for (const st of town.stops) for (let n = 2; n <= 6; n++) {
      const at = Array.from({ length: n }, (_, k) => { const [dx, dy] = standAt(town.path.points, st.x, st.y, k, n); return [st.x + dx, st.y + dy] as Pt; });
      for (const p of at) expect(off(p)).toBeLessThanOrEqual(1.5);
      for (let k = 1; k < n; k++) expect(Math.hypot(at[k]![0] - at[k - 1]![0], at[k]![1] - at[k - 1]![1])).toBeGreaterThanOrEqual(PAWN_GAP - 2);
    }
  });
});
