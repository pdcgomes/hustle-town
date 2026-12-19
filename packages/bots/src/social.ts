// Deals and sabotage for bots. Pure, deterministic (seeded streams `bot`/week/player), public information only:
// a bot never reads another player's goals or plan, only stats, items and jobs everybody can see.
import { content as bundled } from '@hustle/content';
import type { Content, Effect, InteractionDef } from '@hustle/content';
import { apply, rng, validate, type Command, type GameState, type PlayerId, type PlayerState } from '@hustle/engine';
import { bix, discount, holdsAll, travel, viewOf, worth, type BIx } from './util';
import type { BotKind } from './levels';

export type ProposeMode = 'none' | 'smart' | 'rare' | 'all';
export type AnswerMode = 'none' | 'smart' | 'easy' | 'all';
export type SabotageMode = 'none' | 'smart' | 'rare' | 'always';
export interface Social { propose: ProposeMode; answer: AnswerMode; sabotage: SabotageMode }

/** What each seat type does socially. Economy-only personas stay out of it, so their numbers don't move. */
export const SOCIAL: Record<string, Social> = {
  sharp: { propose: 'smart', answer: 'smart', sabotage: 'smart' },
  easy: { propose: 'rare', answer: 'easy', sabotage: 'rare' },
  dealmaker: { propose: 'all', answer: 'all', sabotage: 'none' },
  saboteur: { propose: 'none', answer: 'smart', sabotage: 'always' },
};
const NONE: Social = { propose: 'none', answer: 'none', sabotage: 'none' };
export const socialOf = (kind: BotKind): Social => SOCIAL[kind] ?? NONE;

interface W { cash: number; clout: number; vibes: number; xp: number }
/** How much a point of each stat is worth to me, in dollars. Clout is only worth much when a goal wants it. */
function weights(ix: BIx, me: PlayerState): W {
  let wantsClout = false;
  for (const gid of me.goals) {
    if (me.met.includes(gid)) continue;
    for (const c of ix.goal.get(gid)?.target ?? []) {
      const f = [c];
      for (let i = 0; i < f.length; i++) { const x = f[i]!; if ('all' in x) f.push(...x.all); else if ('any' in x) f.push(...x.any); }
      if (f.some((x) => 'stat' in x && x.stat === 'clout' && x.gte !== undefined)) wantsClout = true;
    }
  }
  return { cash: 1, clout: wantsClout ? 0.8 : 0.08, vibes: me.stats.vibes < 55 ? 3 : 1.5, xp: 1.5 };
}
const GENERIC: W = { cash: 1, clout: 0.1, vibes: 2, xp: 1.5 };
/** Dollar value of a list of stat effects to someone with these weights (stat floors respected). */
function val(effects: Effect[], w: W, p: PlayerState): number {
  let t = 0;
  for (const e of effects) {
    if (!('stat' in e)) continue;
    const have = e.stat === 'clout' ? p.stats.clout : e.stat === 'experience' ? p.stats.experience : Infinity;
    const d = e.add < 0 && have < -e.add ? -have : e.add;
    t += d * (e.stat === 'cash' ? w.cash : e.stat === 'clout' ? w.clout : e.stat === 'vibes' ? w.vibes : e.stat === 'experience' ? w.xp : 0);
  }
  return t;
}
/** What an hour of my time is worth: about what my job pays. */
function hourValue(ix: BIx, p: PlayerState): number {
  const j = p.job ? ix.job.get(p.job) : undefined;
  return Math.max(10, Math.round((j?.wage ?? 12) * 0.8));
}
const seatNet = (ix: BIx, s: GameState, p: PlayerState) => worth(ix, s, viewOf(ix, p));
const roll = (s: GameState, p: PlayerId, tag: string, n: number) => rng(s.seed, '', s.week, 'bot', p, tag).next() % n;
const dealId = (from: PlayerId, to: PlayerId, it: string) => `${from.slice(0, 12)}-${to.slice(0, 12)}-${it}`.slice(0, 64);

interface Opt { it: InteractionDef; to: PlayerState; mine: number; theirs: number }
function dealOptions(ix: BIx, s: GameState, me: PlayerState, c: Content, canAnswer: (id: PlayerId) => boolean): Opt[] {
  const out: Opt[] = [];
  const w = weights(ix, me), hv = hourValue(ix, me);
  for (const it of c.interactions) {
    if (it.kind !== 'deal') continue;
    for (const to of s.players) {
      if (to.id === me.id || !canAnswer(to.id)) continue;
      if (!holdsAll(ix, s, viewOf(ix, me), it.requires) || !holdsAll(ix, s, viewOf(ix, to), it.requires)) continue;
      if (me.stats.cash < (it.cost ?? 0) + 60) continue;
      out.push({
        it, to,
        mine: val(it.selfEffects, w, me) - (it.cost ?? 0) - it.hours * hv,
        theirs: val(it.targetEffects, GENERIC, to) - it.hours * hourValue(ix, to),
      });
    }
  }
  return out;
}

export interface DealOpts { propose?: boolean; canAnswer?: (id: PlayerId) => boolean }

/** The commands this bot wants to send now: answers to open offers first, then (once a week, before any plan) new offers. */
export function dealMoves(state: GameState, p: PlayerId, kind: BotKind, c: Content = bundled, o: DealOpts = {}): Command[] {
  const soc = socialOf(kind);
  const me = state.players.find((q) => q.id === p);
  if (!me || state.phase !== 'planning') return [];
  const ix = bix(c);
  const moves: Command[] = [];
  let st = state;
  const push = (cmd: Command): void => {
    if (validate(st, cmd, c)) return;
    moves.push(cmd);
    st = apply(st, cmd, c).state;
  };
  if (soc.answer !== 'none') {
    const w = weights(ix, me), hv = hourValue(ix, me);
    const top = [...state.players].sort((a, b) => seatNet(ix, state, b) - seatNet(ix, state, a))[0];
    for (const d of state.pending.deals) {
      if (d.status !== 'open' || d.to !== p) continue;
      const it = c.interactions.find((x) => x.id === d.interaction);
      if (!it) continue;
      const gain = val(it.targetEffects, w, me) - it.hours * hv;
      const from = state.players.find((q) => q.id === d.from);
      let yes: boolean;
      if (soc.answer === 'all') yes = true;
      else if (soc.answer === 'smart') yes = gain >= 5 && !(from && top && from.id === top.id && seatNet(ix, state, from) > seatNet(ix, state, me) * 1.15);
      else yes = roll(state, p, `ans-${d.id}`, 100) < (gain > 0 ? 60 : 20);
      const cmd: Command = { t: 'answer-deal', p, deal: d.id, accept: yes };
      if (yes && validate(st, cmd, c)) push({ ...cmd, accept: false }); else push(cmd);
    }
  }
  const fresh = o.propose && soc.propose !== 'none' && Object.keys(state.pending.plans).length === 0;
  if (fresh) {
    const canAnswer = o.canAnswer ?? ((id: PlayerId) => !Object.hasOwn(state.pending.plans, id));
    const opts = dealOptions(ix, state, me, c, canAnswer);
    let chosen: Opt[] = [];
    const net = seatNet(ix, state, me), top = Math.max(...state.players.map((q) => seatNet(ix, state, q)));
    if (soc.propose === 'all') chosen = opts.slice(0, 3);
    else if (soc.propose === 'smart') {
      const good = opts.filter((x) => x.mine >= 8 && x.theirs > 0 && !(seatNet(ix, state, x.to) === top && top > net * 1.15))
        .sort((a, b) => b.mine - a.mine || (a.to.id < b.to.id ? -1 : 1));
      chosen = good.slice(0, 2);
    } else if (opts.length && roll(state, p, 'prop', 5) === 0) chosen = [opts[roll(state, p, 'prop-pick', opts.length)]!];
    for (const x of chosen) push({ t: 'propose-deal', p, deal: dealId(p, x.to.id, x.it.id), interaction: x.it.id, target: x.to.id });
  }
  return moves;
}

/**
 * Let every bot seat answer (and, with `propose`, make) deals. `exec` applies one command to the caller's state
 * and returns the new state (the caller logs it). Two passes: offers go out, then the answers come back.
 */
export function dealPass(state: GameState, kinds: Record<PlayerId, BotKind>, c: Content, exec: (s: GameState, cmd: Command) => GameState, o: { propose?: boolean; humans?: PlayerId[] } = {}): GameState {
  let s = state;
  const ids = s.players.map((q) => q.id).filter((id) => Object.hasOwn(kinds, id));
  const canAnswer = (id: PlayerId) => (o.humans ?? []).includes(id) || (Object.hasOwn(kinds, id) && socialOf(kinds[id]!).answer !== 'none');
  for (let pass = 0; pass < 2; pass++) {
    for (const id of ids) {
      for (const cmd of dealMoves(s, id, kinds[id]!, c, { propose: !!o.propose && pass === 0, canAnswer })) s = exec(s, cmd);
    }
  }
  return s;
}

// ---------------------------------------------------------------- sabotage
/** Rough hours to get to the scene of the crime. */
const TRIP = 3;
export interface Sabotage { interaction: string; target: PlayerId; hours: number; value: number }

/** Sabotage this bot would like to plan this week (best first). Needs spare hours: the planner reserves them. */
export function pickSabotage(state: GameState, p: PlayerId, kind: BotKind, c: Content = bundled): Sabotage[] {
  const soc = socialOf(kind);
  const me = state.players.find((q) => q.id === p);
  if (!me || soc.sabotage === 'none' || state.players.length < 2) return [];
  if (soc.sabotage === 'rare' && roll(state, p, 'sab', 8) !== 0) return [];
  const ix = bix(c);
  const hv = hourValue(ix, me), w = weights(ix, me);
  const myNet = seatNet(ix, state, me);
  const others = state.players.filter((q) => q.id !== p).sort((a, b) => seatNet(ix, state, b) - seatNet(ix, state, a) || (a.id < b.id ? -1 : 1));
  const lead = others[0];
  if (!lead) return [];
  const disc = discount(ix, viewOf(ix, me));
  /** Real detour: there and back along the ring (the old flat TRIP undersold it, a far trip costs most of a day). */
  const trip = (it: InteractionDef) => Math.max(TRIP, 2 * travel(ix, state, disc, me.location, it.location));
  const out: Sabotage[] = [];
  for (const it of c.interactions) {
    if (it.kind !== 'sabotage' || !holdsAll(ix, state, viewOf(ix, me), it.requires)) continue;
    if (me.stats.cash < (it.cost ?? 0) + 120) continue;
    const pool = soc.sabotage === 'rare' ? others : soc.sabotage === 'smart' ? [lead] : others.slice(0, 2);
    for (const t of pool) {
      if (it.counteredBy && t.items.some((x) => x.id === it.counteredBy)) continue;
      if (soc.sabotage === 'smart' && !(seatNet(ix, state, t) > myNet)) continue;
      const dmg = -val(it.targetEffects, GENERIC, t);
      const value = 0.5 * dmg + val(it.selfEffects, w, me) - (it.cost ?? 0) - (it.hours + trip(it)) * hv;
      if (soc.sabotage === 'smart' && value < 10) continue;
      if (dmg <= 0) continue;
      out.push({ interaction: it.id, target: t.id, hours: it.hours, value });
    }
  }
  out.sort((a, b) => b.value - a.value || (a.interaction < b.interaction ? -1 : 1));
  const seen = new Set<string>(), best: Sabotage[] = [];
  const hit = new Set<string>(); // one sabotage per target per week (engine rule)
  for (const x of out) if (!seen.has(x.interaction) && !hit.has(x.target)) { seen.add(x.interaction); hit.add(x.target); best.push(x); }
  if (soc.sabotage === 'always') {
    // rotate so every mischief gets tried, up to two a week
    const k = best.length ? (state.week + p.length) % best.length : 0;
    return [...best.slice(k), ...best.slice(0, k)].slice(0, 2);
  }
  return best.slice(0, 1);
}
