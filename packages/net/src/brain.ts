// A simulated player: plays a seat with the bot library through a RoomClient. Used by the network tests and
// the server integration test (and handy for soak runs). `afk` seats do nothing, so the room's bot fills in.
import { content } from '@hustle/content';
import { validate } from '@hustle/engine';
import { pickGoals, planWeek } from '@hustle/bots';
import type { RoomClient } from './client';
import type { Timers } from './transport';

export interface BrainOpts { level?: 'easy' | 'sharp'; thinkMs?: [number, number]; rand?: () => number; timers: Timers; afk?: () => boolean }

export function autoplay(c: RoomClient, o: BrainOpts): () => void {
  const level = o.level ?? 'easy';
  const [lo, hi] = o.thinkMs ?? [50, 800];
  const rand = o.rand ?? Math.random;
  let planned = '';       // `week` of the plan this brain has already produced
  let drafted = false;
  let pending = false;
  const act = (): void => {
    pending = false;
    if (o.afk?.()) return;
    const id = c.seatId, s = c.replica.state, v = c.view;
    if (!id || !s || !v || c.link !== 'live' || c.replica.lastSeq < v.seq) return;
    const me = s.players.find((p) => p.id === id);
    if (!me || me.bot) return;
    if (s.phase === 'goal-draft' && me.goals.length === 0 && !drafted) {
      drafted = true;
      c.pickGoals(pickGoals(s, id, level, content));
    } else if (s.phase === 'planning' && v.stage === 'planning' && v.week === s.week && !c.planSent && planned !== `${s.week}`) {
      planned = `${s.week}`;
      let plan = planWeek(s, id, level, content);
      if (validate(s, { t: 'submit-plan', p: id, plan }, content)) plan = [];
      c.submitPlan(plan);
    }
  };
  return c.onChange(() => {
    if (pending) return;
    pending = true;
    o.timers.later(act, lo + Math.floor(rand() * (hi - lo + 1)));
  });
}
