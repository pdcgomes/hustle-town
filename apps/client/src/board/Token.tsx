import { useScale } from './Pix';

export const PLAYER_COLOURS = ['#ff4fa3', '#38d6e0', '#f2b33d', '#4fd37a', '#ef4b4b', '#f1f1f1'];
const SPRITE = ['..XXX..', '.XXXXX.', '.XXXXX.', '..XXX..', '.XXXXX.', 'XXXXXXX', '.XXXXX.', '.XX.XX.', 'XX...XX'];
const rects = SPRITE.flatMap((row, y) => [...row].flatMap((c, x) => (c === 'X' ? [[x, y] as const] : [])));

/** A player's pawn: a 7×9 sprite with a 1 px ink outline, feet at (x, y). */
export function Token({ index, x, y, active, dataRef, label }: { index: number; x: number; y: number; active?: boolean; dataRef: string; label: string }) {
  const s = useScale();
  const col = PLAYER_COLOURS[index % PLAYER_COLOURS.length]!;
  return (
    <svg data-ref={dataRef} role="img" aria-label={label} className={`token${active ? ' active' : ''}`} shapeRendering="crispEdges" viewBox="-1 -1 9 11"
      style={{ left: (x - 4) * s, top: (y - 9) * s, width: 9 * s, height: 11 * s }}>
      {rects.flatMap(([px, py]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => <rect key={`o${px}${py}${dx}${dy}`} x={px! + dx!} y={py! + dy!} width="1" height="1" fill="#14081c" />))}
      {rects.map(([px, py]) => <rect key={`${px}${py}`} x={px} y={py} width="1" height="1" fill={col} />)}
      <rect x="2" y="1" width="1" height="1" fill="#fff8" />
    </svg>
  );
}
