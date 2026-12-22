import { useEffect, useRef } from 'react';
import { movesOf, type TownMap } from './data';
import { prefersReducedMotion } from './hooks';

const TICK = 50;

/** The living town: water, wind and small events, drawn over the still map at native size. Rests when hidden or when motion is reduced. */
export function Ambient({ town }: { town: TownMap }) {
  const [W, H] = town.size;
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = typeof navigator !== 'undefined' && !/jsdom/i.test(navigator.userAgent) ? ref.current?.getContext('2d') : null;
    if (!ctx || prefersReducedMotion()) return;
    const MOVES = movesOf(town);
    const imgs = MOVES.map((m) => { const i = new Image(); i.src = m.src; return i; });
    const shown = MOVES.map(() => -1);
    const t0 = performance.now();
    const draw = () => {
      if (document.hidden) return;
      const t = performance.now() - t0;
      const next = MOVES.map((m, k) => (imgs[k]!.complete && imgs[k]!.naturalWidth ? m.order[Math.floor(t / m.ms) % m.order.length]! : -1));
      if (next.every((f, k) => f === shown[k])) return;
      ctx.clearRect(0, 0, W, H);
      MOVES.forEach((m, k) => { const f = next[k]!; shown[k] = f; if (f >= 0) ctx.drawImage(imgs[k]!, 0, f * m.h, m.w, m.h, m.x, m.y, m.w, m.h); });
    };
    const id = setInterval(draw, TICK);
    return () => clearInterval(id);
  }, [town, W, H]);
  return <canvas ref={ref} className="art ambient" data-ref="board:ambient" width={W} height={H} aria-hidden="true" />;
}
