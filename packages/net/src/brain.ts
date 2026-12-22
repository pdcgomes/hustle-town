// A simulated player: plays a seat with the bot library through a RoomClient. Used by the network tests and
// the server integration test (and handy for soak runs). `afk` seats do nothing, so the room's bot fills in.
import { content } from '@hustle/content';
import { validate } from '@hustle/engine';
import type { Command } from '@hustle/engine';
import { dealMoves, pickGoals, planWeek } from '@hustle/bots';
import type { RoomClient } from './client';
import type { Timers } from './transport';

export interface BrainOpts { level?: 'easy' | 'sharp';
  /** true: trade deals as the bot library would; 'ring': also offer the first deal type to the next seat every week (a test script) */
  deals?: boolean | 'ring'; thinkMs?: [number, number]; rand?: () => number; timers: Timers; afk?: () => boolean }

export function autoplay(c: RoomClient, o: BrainOpts): () => void {
  const level = o.level ?? 'easy';
  const [lo, hi] = o.thinkMs ?? [50, 800];
  const rand = o.rand ?? Math.random;
  let planned = '';       // `week` of the plan this brain has already produced
  let drafted = false;
  let pending = false;
  const sentDeals = new Set<string>();
  const act = (): void => {
    pending = false;
    if (o.afk?.()) return;
    if (o.deals) {
      const id = c.seatId, ps = c.planningState(), v = c.view;
      if (id && ps && v && ps.phase === 'planning' && v.stage === 'planning' && v.week === ps.week && c.link === 'live' && c.replica.lastSeq >= v.seq) {
        const moves: Command[] = dealMoves(ps, id, level, content, { propose: true });
        if (o.deals === 'ring') {
          const i = ps.players.findIndex((p) => p.id === id), to = ps.players[(i + 1) % ps.players.length]!.id;
          const it = content.interactions.find((x) => x.kind === 'deal');
          const cmd: Command | null = it ? { t: 'propose-deal', p: id, deal: `${id.slice(0, 12)}-${to.slice(0, 12)}-${it.id}`.slice(0, 64), interaction: it.id, target: to } : null;
          if (cmd && !validate(ps, cmd, content)) moves.push(cmd);
        }
        for (const cmd of moves) {
          const k = `${ps.week}:${cmd.t}:${(cmd as { deal: string }).deal}`;
          if (sentDeals.has(k) || (cmd.t !== 'propose-deal' && cmd.t !== 'answer-deal')) continue;
          sentDeals.add(k);
          c.sendDeal(cmd);
        }
      }
    }
    const id = c.seatId, s = c.replica.state, v = c.view;
    if (!id || !s || !v || c.link !== 'live' || c.replica.lastSeq < v.seq) return;
    const me = s.players.find((p) => p.id === id);
    if (!me || me.bot) return;
    if (v.stage === 'between' && !c.readySent) c.readyNext();
    if (s.phase === 'goal-draft' && me.goals.length === 0 && !drafted) {
      drafted = true;
      c.pickGoals(pickGoals(s, id, level, content));
    } else if (s.phase === 'planning' && v.stage === 'planning' && v.week === s.week && !c.planSent && planned !== `${s.week}`) {
      planned = `${s.week}`;
      let plan = planWeek(s, id, level, content);
      if (validate(s, { t: 'submit-plan', p: id, plan }, content)) plan = [];
      if (plan.length) c.act(plan); else c.submitPlan([]);   // one thing at a time, like a person
    } else if (planned === `${s.week}` && s.phase === 'planning' && v.stage === 'planning' && v.week === s.week && !c.acting && !c.planSent) c.submitPlan([]);
  };
  return c.onChange(() => {
    if (pending) return;
    pending = true;
    o.timers.later(act, lo + Math.floor(rand() * (hi - lo + 1)));
  });
}

/**
 * The Host's bots: while a week is open, every bot seat answers the offers made to it and (once a week) makes its own,
 * through the room like anyone else. Whoever is Host drives; when the Host changes the new one picks up from what the room holds.
 */
export function driveBots(c: RoomClient, o: Pick<BrainOpts, 'thinkMs' | 'rand' | 'timers'>): () => void {
  const [lo, hi] = o.thinkMs ?? [100, 900];
  const rand = o.rand ?? Math.random;
  const sent = new Set<string>();
  let pending = false;
  const act = (): void => {
    pending = false;
    const v = c.view, ps = c.planningState();
    if (!c.isHost || !v || !ps || ps.phase !== 'planning' || v.stage !== 'planning' || v.week !== ps.week || c.link !== 'live' || c.replica.lastSeq < v.seq) return;
    for (const seat of v.seats) {
      if (seat.kind !== 'bot' || !seat.id) continue;
      const me = ps.players.find((p) => p.id === seat.id);
      if (!me) continue;
      for (const cmd of dealMoves(ps, me.id, me.bot ?? seat.bot ?? 'autopilot', content, { propose: true })) {
        if (cmd.t !== 'propose-deal' && cmd.t !== 'answer-deal') continue;
        const k = `${ps.week}:${cmd.t}:${cmd.p}:${cmd.deal}`;
        if (sent.has(k)) continue;
        sent.add(k);
        c.sendDeal(cmd, me.id);
      }
    }
  };
  return c.onChange(() => {
    if (pending) return;
    pending = true;
    o.timers.later(act, lo + Math.floor(rand() * (hi - lo + 1)));
  });
}
