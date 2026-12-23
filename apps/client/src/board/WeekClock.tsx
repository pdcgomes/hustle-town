// The town clock: one turn is a full week of hours. What has gone fills in red, hours lost before the week began (hunger, the doctor) in grey, and the board says what is left.
import { memo, useEffect, useRef } from 'react';
import type { ClockRect } from './data';
import { COL, PixelText, canvasOk, useScale } from './Pix';
import { textWidth } from './pixfont';

/** Hours: `total` once round, `lost` before the week began, `left` still to spend. */
export interface WeekTime { total: number; lost: number; left: number; low?: boolean }

const R2 = 7 * 7 + .6 * 7; // the face as painted (board_v2b.py: disc)
const FACE = Array.from({ length: 15 * 15 }, (_, i) => [i % 15 - 7, Math.floor(i / 15) - 7] as const).filter(([x, y]) => (x || y) && x * x + y * y <= R2)
  .map(([x, y]) => ({ x, y, at: ((Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI) }));
const MARKS = [[3, 5], [5, 3]].flatMap(([x, y]) => [[x, y], [x, -y!], [-x!, y], [-x!, -y!]] as [number, number][]);
const DASHES = [6, 7].flatMap((k) => [[k, 0], [-k, 0], [0, k], [0, -k]] as [number, number][]);

/** Which face pixels are grey, red or still white, `lost` and `spent` as parts of a turn. */
export const wedge = (lost: number, gone: number): { x: number; y: number; c: 'lost' | 'gone' }[] =>
  FACE.filter((p) => p.at < Math.max(lost, gone)).map(({ x, y, at }) => ({ x, y, c: at < lost ? 'lost' : 'gone' }));

/** Pixels of the hand, from the middle to just short of the dashes, pointing at a part of a turn. */
export const hand = (at: number): [number, number][] =>
  Array.from({ length: 6 }, (_, r) => [Math.round(r * Math.sin(at * 2 * Math.PI)), -Math.round(r * Math.cos(at * 2 * Math.PI))]);

/** `size`: the whole map's. The face is painted on a canvas as big as the map, so both are scaled on the same pixel grid and no seams show. */
export const WeekClock = memo(function WeekClock({ at, size, total, lost, left, low, week }: { at: ClockRect; size: [number, number]; week: number } & WeekTime) {
  const s = useScale();
  const ref = useRef<HTMLCanvasElement>(null);
  const [W, H] = size, turn = Math.max(1, total), gone = Math.min(1, Math.max(0, (turn - left) / turn)), before = Math.min(gone, lost / turn);
  useEffect(() => {
    const ctx = canvasOk() ? ref.current?.getContext('2d') : null;
    if (!ctx) return;
    const px = (x: number, y: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(at.dial.x + x, at.dial.y + y, 1, 1); };
    const filled = wedge(before, gone);
    ctx.clearRect(at.x, at.y, at.w, at.h);
    for (const p of filled) px(p.x, p.y, p.c === 'lost' ? COL.stone1 : COL.coral2);
    for (const [x, y] of MARKS) px(x, y, filled.some((p) => p.x === x && p.y === y) ? COL.stone4 : COL.stone1);
    for (const [x, y] of DASHES) px(x, y, COL.ink1);
    for (const [x, y] of hand(gone)) px(x, y, COL.ink0);
  }, [at, W, H, before, gone]);
  const text = `${left}H`;
  return (
    <div className="weekclock" data-ref="board:clock" role="img" aria-label={`Week ${week}: ${left} of ${total} hours left`}>
      <canvas ref={ref} className="art ambient" width={W} height={H} aria-hidden="true" />
      <div style={{ position: 'absolute', left: (at.num.x + Math.floor((at.num.w - textWidth(text)) / 2)) * s, top: at.num.y * s }}><PixelText text={text} color={low ? COL.coral3 : COL.gold7} dataRef="text:hours-left" /></div>
    </div>
  );
});
