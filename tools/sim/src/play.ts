import { content as bundled } from '@hustle/content';
import type { Content } from '@hustle/content';
import { apply, createGame, fnv1a64, nextToPlay, scores, type GameState } from '@hustle/engine';
import { pickGoals, planWeek, type BotKind } from '@hustle/bots';

export interface SeatRec {
  kind: BotKind; offered: string[]; kept: string[]; met: string[];
  underdog: number; freeUsed: number; burnoutWeeks: number; stepFails: number; nw: number[]; firstWin?: number;
}
export interface GameRec {
  weeks: number; won: number[]; byGoals: boolean; seats: SeatRec[];
}
export interface GameOpts { seed: string; seats: BotKind[]; content?: Content; mode?: 'simultaneous' | 'sequential'; config?: Record<string, unknown>; /** force each seat's kept goals (tools only) */ goals?: string[][] }

/** One headless game through the real engine, every seat played by its bot. */
export function playGame(o: GameOpts): GameRec {
  const c = o.content ?? bundled;
  const n = o.seats.length;
  const ids = o.seats.map((_, i) => `p${i}`);
  let s: GameState = createGame(c, { seed: o.seed, mode: o.mode ?? 'simultaneous', players: ids.map((id, i) => ({ id, name: `Bot ${i}`, avatar: 'default' + i })), ...(o.config && Object.keys(o.config).length ? { config: o.config as Record<string, number> } : {}) });
  const rec: SeatRec[] = o.seats.map((kind, i) => ({
    kind, offered: [...s.players[i]!.offered], kept: [], met: [], underdog: 0, freeUsed: 0, burnoutWeeks: 0, stepFails: 0, nw: [],
  }));
  for (let i = 0; i < n; i++) {
    const goals = o.goals?.[i] ?? pickGoals(s, ids[i]!, o.seats[i]!, c);
    rec[i]!.kept = goals;
    s = apply(s, { t: 'pick-goals', p: ids[i]!, goals }, c).state;
  }
  if (s.phase === 'goal-draft') s = apply(s, { t: 'close-draft' }, c).state;
  let guard = 0;
  while (s.phase === 'planning' && guard++ < 100) {
    for (let i = 0; i < n; i++) if (s.players[i]!.burnout) rec[i]!.burnoutWeeks++;
    if (o.mode === 'sequential') {
      for (let who = nextToPlay(s); who; who = nextToPlay(s)) {
        const i = ids.indexOf(who);
        s = apply(s, { t: 'submit-plan', p: who, plan: planWeek(s, who, o.seats[i]!, c) }, c).state;
      }
    } else for (let i = 0; i < n; i++) s = apply(s, { t: 'submit-plan', p: ids[i]!, plan: planWeek(s, ids[i]!, o.seats[i]!, c) }, c).state;
    const salt = fnv1a64(`${o.seed}|salt|${s.week}`).padStart(16, '0').slice(-16);
    const r = apply(s, o.mode === 'sequential' ? { t: 'close-week' } : { t: 'close-week', salt }, c);
    s = r.state;
    for (const e of r.events) {
      const k = e.p ? ids.indexOf(e.p) : -1;
      if (e.e === 'catch-up' && k >= 0) rec[k]!.underdog++;
      else if (e.e === 'free-class-used' && k >= 0) rec[k]!.freeUsed++;
      else if (e.e === 'step-failed' && k >= 0) rec[k]!.stepFails++;
      else if (e.e === 'week-summary') ids.forEach((id, j) => rec[j]!.nw.push(e.netWorth[id] ?? 0));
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
