import { content as bundled } from '@hustle/content';
import type { Content } from '@hustle/content';
import { apply, createGame, fnv1a64, nextToPlay, scores, type Command, type GameEvent, type GameState } from '@hustle/engine';
import { dealPass, pickGoals, planWeek, type BotKind } from '@hustle/bots';

export interface SeatRec {
  kind: BotKind; offered: string[]; kept: string[]; met: string[];
  underdog: number; freeUsed: number; burnoutWeeks: number; hungryWeeks: number; doctorVisits: number; groceryWeeks: number; stepFails: number; nw: number[]; firstWin?: number;
  /** deals this seat proposed / accepted as target / that settled (as proposer or target) */
  dealsProposed: number; dealsAccepted: number; dealsSettled: number;
  /** net cash and clout this seat got through settled deals (cost included) */
  dealCash: number; dealClout: number;
  /** sabotage this seat ran (landed / blocked), times it was the victim of a landed one, net cash from sabotage (both ways) */
  ixLanded: number; ixBlocked: number; ixVictim: number; ixCash: number;
}
export interface GameRec {
  weeks: number; won: number[]; byGoals: boolean; seats: SeatRec[];
}
export interface GameOpts { /** deals and sabotage on (default true) */ social?: boolean; seed: string; seats: BotKind[]; content?: Content; mode?: 'simultaneous' | 'sequential'; config?: Record<string, unknown>; /** force each seat's kept goals (tools only) */ goals?: string[][] }

/** One headless game through the real engine, every seat played by its bot. */
export function playGame(o: GameOpts): GameRec {
  const c = o.content ?? bundled;
  const n = o.seats.length;
  const ids = o.seats.map((_, i) => `p${i}`);
  let s: GameState = createGame(c, { seed: o.seed, mode: o.mode ?? 'simultaneous', players: ids.map((id, i) => ({ id, name: `Bot ${i}`, avatar: 'default' + i })), ...(o.config && Object.keys(o.config).length ? { config: o.config as Record<string, number> } : {}) });
  const rec: SeatRec[] = o.seats.map((kind, i) => ({
    kind, offered: [...s.players[i]!.offered], kept: [], met: [], underdog: 0, freeUsed: 0, burnoutWeeks: 0, hungryWeeks: 0, doctorVisits: 0, groceryWeeks: 0, stepFails: 0, nw: [],
    dealsProposed: 0, dealsAccepted: 0, dealsSettled: 0, dealCash: 0, dealClout: 0, ixLanded: 0, ixBlocked: 0, ixVictim: 0, ixCash: 0,
  }));
  if (s.phase === 'goal-draft') for (let i = 0; i < n; i++) {
    const goals = o.goals?.[i] ?? pickGoals(s, ids[i]!, o.seats[i]!, c);
    rec[i]!.kept = goals;
    s = apply(s, { t: 'pick-goals', p: ids[i]!, goals }, c).state;
  }
  if (s.phase === 'goal-draft') s = apply(s, { t: 'close-draft' }, c).state;
  const social = o.social !== false;
  const kindOf = new Map(c.interactions.map((x) => [x.id, x.kind]));
  const tally = (events: GameEvent[]): void => {
    for (const e of events) {
      if (e.e === 'week-summary') { ids.forEach((id, j) => rec[j]!.nw.push(e.netWorth[id] ?? 0)); continue; }
      const k = e.p ? ids.indexOf(e.p) : -1;
      if (k < 0) continue;
      const r = rec[k]!;
      if (e.e === 'catch-up') r.underdog++;
      else if (e.e === 'free-class-used') r.freeUsed++;
      else if (e.e === 'hungry') r.hungryWeeks++;
      else if (e.e === 'doctor') r.doctorVisits++;
      else if (e.e === 'step-failed') r.stepFails++;
      else if (e.e === 'deal-offered') r.dealsProposed++;
      else if (e.e === 'deal-answered' && e.accept) r.dealsAccepted++;
      else if (e.e === 'interacted') { if (e.blocked) r.ixBlocked++; else { r.ixLanded++; const v = rec[ids.indexOf(e.target)]; if (v) v.ixVictim++; } }
      else if (e.e === 'stat') {
        const kind = kindOf.get(e.reason);
        if (kind === 'deal') { if (e.stat === 'cash') r.dealCash += e.delta; else if (e.stat === 'clout') r.dealClout += e.delta; }
        else if (kind === 'sabotage' && e.stat === 'cash') r.ixCash += e.delta;
      }
    }
  };
  const exec = (st: GameState, cmd: Command): GameState => { const r = apply(st, cmd, c); tally(r.events); return r.state; };
  let guard = 0;
  while (s.phase === 'planning' && guard++ < 100) {
    for (let i = 0; i < n; i++) { if (s.players[i]!.burnout) rec[i]!.burnoutWeeks++; if (s.players[i]!.groceries > 0) rec[i]!.groceryWeeks++; }
    if (social) s = dealPass(s, Object.fromEntries(ids.map((id, i) => [id, o.seats[i]!])), c, exec, { propose: true });
    if (o.mode === 'sequential') {
      for (let who = nextToPlay(s); who; who = nextToPlay(s)) {
        const i = ids.indexOf(who);
        s = apply(s, { t: 'submit-plan', p: who, plan: planWeek(s, who, o.seats[i]!, c, { social }) }, c).state;
      }
    } else for (let i = 0; i < n; i++) s = apply(s, { t: 'submit-plan', p: ids[i]!, plan: planWeek(s, ids[i]!, o.seats[i]!, c, { social }) }, c).state;
    const salt = fnv1a64(`${o.seed}|salt|${s.week}`).padStart(16, '0').slice(-16);
    const r = apply(s, o.mode === 'sequential' ? { t: 'close-week' } : { t: 'close-week', salt }, c);
    s = r.state;
    tally(r.events);
    for (const e of r.events) if (e.e === 'deal-settled' && e.ok) {
      const d = s.pending.deals.find((x) => x.id === e.deal);
      for (const id of d ? [d.from, d.to] : []) rec[ids.indexOf(id)]!.dealsSettled++;
    }
    if (s.phase === 'week-end') s = apply(s, { t: 'next-week' }, c).state;
  }
  const won = (s.winners ?? []).map((w) => ids.indexOf(w));
  const sc = scores(s, c);
  s.players.forEach((p, i) => { rec[i]!.met = [...p.met]; });
  const byGoals = won.some((i) => (s.players[i]?.met.length ?? 0) >= s.config.goalKeep);
  void sc;
  return { weeks: s.week, won, byGoals, seats: rec };
}
