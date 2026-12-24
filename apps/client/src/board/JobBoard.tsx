import { useMemo } from 'react';
import { content } from '@hustle/content';
import type { Condition } from '@hustle/content';
import { jobNeeds, meets } from '@hustle/engine';
import type { GameState, PlayerState } from '@hustle/engine';
import { CORE, shiftPay, courseName, itemName, locName, homeNeed, money, statName, describeCond, tx } from '../text';
import { useMode } from '../ui';
import { COL, PixelText, useScale } from './Pix';
import type { Rect } from './data';
import { fitText } from './pixfont';

/** Short requirement label in the board's small font. */
export function reqLabel(c: Condition, mode: 'spicy' | 'mild'): string {
  if ('stat' in c && c.gte !== undefined && c.lte === undefined) {
    const n = ['cash', 'savings', 'netWorth'].includes(c.stat) ? money(c.gte) : String(c.gte);
    return `${statName(c.stat)} ${n}`;
  }
  if ('completedCourse' in c) return courseName(c.completedCourse, mode);
  if ('hasItem' in c) return itemName(c.hasItem, mode);
  if ('housingTierGte' in c) return c.housingTierGte <= 2 ? 'Own place' : homeNeed(c.housingTierGte);
  return describeCond(c, mode);
}

const Mark = ({ ok }: { ok: boolean }) => {
  const s = useScale();
  // 5x5 pixel tick / cross, drawn as a crisp SVG
  return ok
    ? <svg width={6 * s} height={5 * s} viewBox="0 0 6 5" shapeRendering="crispEdges" aria-label="met" style={{ flex: 'none' }}><path d="M0 3h1v1h1v1h1V4h1V3h1V2h1V1h-1v1h-1v1h-1v1H3V3H2V2H0z" fill={COL.green2} /></svg>
    : <svg width={5 * s} height={5 * s} viewBox="0 0 5 5" shapeRendering="crispEdges" aria-label="not met" style={{ flex: 'none' }}><path d="M0 0h1v1h1v1h1V1h1V0h1v1H4v1H3v1h1v1h1v1H4V4H3V3H2v1H1v1H0V4h1V3h1V2H1V1H0z" fill={COL.coral3} /></svg>;
};

export interface JobBoardProps {
  state: GameState; me: PlayerState; rect: Rect; hub: string;
  onApply: (jobId: string) => void;
}

/** The job centre's list: every job grouped by employer, with its tier and a tick or cross per requirement; tap one to apply, or to hear why not. */
export function JobBoard({ state, me, rect, onApply }: JobBoardProps) {
  const s = useScale();
  const mode = useMode();
  const groups = useMemo(() => {
    const out: { loc: string; jobs: typeof content.jobs }[] = [];
    for (const l of [...content.locations].sort((a, b) => a.ring - b.ring)) {
      const jobs = content.jobs.filter((j) => j.location === l.id).sort((a, b) => a.tier - b.tier);
      if (jobs.length) out.push({ loc: l.id, jobs });
    }
    return out;
  }, []);
  return (
    <div className="bmenu jobboard" data-ref="panel:job-board" style={{ position: 'absolute', left: rect.x * s, top: rect.y * s, width: rect.w * s, height: rect.h * s, background: COL.ink1, boxShadow: `inset 0 0 0 ${s}px ${COL.ink5}` }}>
      {groups.map((g) => (
        <div key={g.loc} data-ref={`group:${g.loc}`}>
          <div className="jb-head" style={{ height: 11 * s, paddingLeft: 4 * s, paddingTop: 1 * s }}><PixelText text={fitText(locName(g.loc, mode), rect.w - 22)} color={COL.gold6} /></div>
          {g.jobs.map((j) => {
            const reqs = jobNeeds(state, j);
            const marks = reqs.map((c) => ({ c, ok: meets(state, me.id, c) }));
            const left = Math.max(0, j.openings - (state.jobs[j.id]?.filled.length ?? 0));
            const mine = me.job === j.id;
            const unq = marks.some((m) => !m.ok);
            const open = left > 0 && !unq && !mine;
            const why = mine ? 'Your job' : left === 0 ? 'Full' : unq ? 'Not qualified' : '';
            const title = tx(j.title, mode);
            return (
              <button key={j.id} type="button" className={`jb-row${open ? '' : ' locked'}${mine ? ' mine' : ''}`} data-ref={`option:action:apply-job job:${j.id}`}
                aria-disabled={mine} title={why || undefined} onClick={() => { if (!mine) onApply(j.id); }} style={{ padding: `${1 * s}px ${3 * s}px ${1 * s}px ${6 * s}px`, gap: 1 * s }}>
                <span className="jb-l1" style={{ height: 10 * s }}>
                  <PixelText text={fitText(title, rect.w - (mine ? 142 : 112))} color={open ? COL.stone3 : mine ? COL.gold7 : COL.stone2} />
                  <span className="jb-fill" />
                  {mine && <PixelText text="Your job" color={COL.gold6} style={{ marginRight: 4 * s }} />}
                  <PixelText text={CORE ? `$${shiftPay(j)}` : `$${j.wage}/h`} color={open ? COL.green2 : COL.stone2} style={{ marginRight: 4 * s }} />
                  <PixelText text={`${j.shiftHours}h`} color={open ? COL.stone3 : COL.stone2} style={{ marginRight: 4 * s }} />
                  <PixelText text={left === 0 ? 'Full' : `${left} open`} color={left === 0 ? COL.coral3 : open ? COL.cyan4 : COL.stone2} />
                </span>
                <span className="jb-l2" style={{ gap: `${1 * s}px ${5 * s}px` }}>
                  <PixelText text={`Tier ${j.tier}`} color={COL.stone1} />
                  {marks.length === 0 && <PixelText text="No requirements" color={COL.stone2} />}
                  {marks.map((m, i) => (
                    <span key={i} className="jb-req" style={{ gap: 2 * s }}>
                      <Mark ok={m.ok} /><PixelText text={fitText(reqLabel(m.c, mode), rect.w - 24)} color={m.ok ? COL.green2 : COL.coral3} />
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
