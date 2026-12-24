import { content as bundled } from '@hustle/content';
import type { Content } from '@hustle/content';
import { ceilDiv, hasFridge, holdsAll, jobNeeds, missingOutfit, travelHours } from './core';
import { derivedSalt } from './salt';
import { ixOf } from './ix';
import type { BotLevel, GameState, Id, PlanStep, PlayerId } from './types';

const pl = (s: GameState, p: PlayerId) => {
  const x = s.players.find((q) => q.id === p);
  if (!x) throw new Error(`unknown player ${p}`);
  return x;
};

/** Legal goal set (≤ 1 per family) with the lowest Σ difficulty; ties go to content order. */
export function botGoals(state: GameState, p: PlayerId, c: Content = bundled): Id[] {
  const player = pl(state, p);
  const offered = c.goals.filter((g) => player.offered.includes(g.id));
  const keep = state.config.goalKeep;
  let best: { ids: Id[]; sum: number } | undefined;
  const walk = (from: number, ids: Id[], fams: Set<string>, sum: number) => {
    if (ids.length === keep) { if (!best || sum < best.sum) best = { ids: [...ids], sum }; return; }
    for (let i = from; i < offered.length; i++) {
      const g = offered[i]!;
      if (g.family && fams.has(g.family)) continue;
      ids.push(g.id);
      if (g.family) fams.add(g.family);
      walk(i + 1, ids, fams, sum + g.difficulty);
      if (g.family) fams.delete(g.family);
      ids.pop();
    }
  };
  walk(0, [], new Set(), 0);
  return best ? (best as { ids: Id[] }).ids : offered.slice(0, keep).map((g) => g.id);
}

/**
 * Minimal built-in fallback used to fill in for AFK seats. Every level plays the same simple "autopilot":
 * take the best job it qualifies for, then work shifts. Real easy/sharp logic lives in packages/bots.
 */
export function botPlan(state: GameState, p: PlayerId, _level: BotLevel = 'autopilot', c: Content = bundled, _salt: string = derivedSalt(state)): PlanStep[] {
  const ix = ixOf(c);
  const me = pl(state, p);
  const held = me.job ? ix.job.get(me.job) : undefined;
  const cur = held && missingOutfit(ix, me, held) ? undefined : held; // no outfit, no shift
  let target = cur;
  for (const j of c.jobs) {
    if (j.id === me.job || j.tier <= (target?.tier ?? 0)) continue;
    if ((state.jobs[j.id]?.filled.length ?? 0) < j.openings && holdsAll(ix, state, me, jobNeeds(state, j))) target = j;
  }
  // eat on the way home: the cheapest ready meal in town, unless the fridge covers it
  let meal: { id: Id; at: Id; price: number } | undefined;
  if (!(me.groceries > 0 && hasFridge(ix, me))) for (const i of c.items) {
    const at = ix.shopAt.get(i.id);
    if (at && i.consumable?.effects.some((e) => 'eat' in e) && (!meal || i.price < meal.price)) meal = { id: i.id, at, price: i.price };
  }
  const eat: PlanStep[] = meal ? [{ do: 'action', action: 'buy-item', arg: meal.id }] : [];
  if (!target) return eat;
  const plan: PlanStep[] = [];
  let used = 0;
  if (target !== cur) { plan.push({ do: 'action', action: 'apply-job', arg: target.id }); used += 1; }
  used += travelHours(ix, state, me, target.location);
  const shift = me.burnout ? ceilDiv(target.shiftHours * state.config.burnoutHoursPct, 100) : target.shiftHours;
  const n = Math.max(0, Math.floor((me.hours - me.clock - used - (meal ? travelHours(ix, state, { ...me, location: target.location }, meal.at) : 0)) / shift));
  for (let i = 0; i < n; i++) plan.push({ do: 'action', action: 'work-shift' });
  return [...plan, ...eat];
}
