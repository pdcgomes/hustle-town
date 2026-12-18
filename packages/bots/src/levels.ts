import { content as bundled } from '@hustle/content';
import type { Content } from '@hustle/content';
import { botGoals, rng, type GameState, type Id, type PlanStep, type PlayerId, type PlayerState } from '@hustle/engine';
import { DEFAULTS, planKernel, type Params } from './kernel';
import { bix, flat, holds, viewOf, type BIx } from './util';

export type Persona = 'gig-hustler' | 'influencer' | 'career-grinder' | 'crypto-degenerate' | 'balanced' | 'autopilot';
export type BotKind = 'easy' | 'sharp' | Persona;
export const PERSONAS: Persona[] = ['gig-hustler', 'influencer', 'career-grinder', 'crypto-degenerate', 'balanced', 'autopilot'];
export const isPersona = (k: string): k is Persona => (PERSONAS as string[]).includes(k);

/** Strategy personas from tools/econ/model.py: the life goals each plays for, and its knobs. */
export const PERSONA: Record<Persona, { hand: string[]; params: Partial<Params> }> = {
  'career-grinder': { hand: ['corner-office', 'comfortable', 'out-of-the-basement'], params: { jobPref: 'tier', maxShifts: 5, minShifts: 2, study: 'career', studyHrs: 12, house: 3, vmin: 40, bank: 400, bankFrom: 10 } },
  'gig-hustler': { hand: ['first-stack', 'cheap-thrills', 'out-of-the-basement'], params: { jobPref: 'none', gig: true, shop: ['burner-phone', 'laptop', 'rusty-bike'], house: 3, houseForce: true, vmin: 72, bank: 600 } },
  influencer: { hand: ['influencer', 'first-stack', 'bling-thing'], params: { jobPref: 'wage', maxShifts: 2, posts: 3, selfies: true, shop: ['burner-phone', 'ring-light', 'streetwear-drip', 'designer-sunglasses', 'gold-chain', 'espresso-machine'], study: 'list', courses: ['marketing-cert'], studyHrs: 4, house: 3, gig: true, vmin: 40 } },
  'crypto-degenerate': { hand: ['tycoon', 'quant-bro', 'bling-thing'], params: { jobPref: 'wage', maxShifts: 4, minShifts: 2, study: 'list', courses: ['trading-101'], studyHrs: 4, invest: { asset: 'gourd-coin', frac: 0.95 }, shop: ['interview-outfit', 'laptop', 'gold-chain', 'designer-sunglasses', 'espresso-machine'], house: 1, vmin: 40 } },
  balanced: { hand: ['renaissance', 'micro-famous', 'first-stack'], params: { jobPref: 'wage', maxShifts: 4, minShifts: 2, study: 'career', studyHrs: 8, posts: 1, selfies: true, shop: ['burner-phone', 'ring-light'], house: 3, bank: 400, bankFrom: 8, vmin: 55 } },
  autopilot: { hand: ['first-stack', 'steady-paycheck', 'out-of-the-basement'], params: { jobPref: 'wage', maxShifts: 5, reckless: true, vmin: 0, house: 1 } },
};

/** Rough weeks-to-finish for a focused player (from the economy model). Used by the sharp draft. */
const EST: Record<string, number> = {
  'rainy-day-fund': 11, 'first-stack': 12, comfortable: 15, tycoon: 22, 'big-brain': 14, professor: 22, 'steady-paycheck': 10,
  'corner-office': 15, 'top-brass': 24, 'micro-famous': 9, influencer: 12, megastar: 22, 'zen-master': 18, 'out-of-the-basement': 8,
  homeowner: 22, 'bling-thing': 16, renaissance: 11, 'gym-rat': 8, 'barista-baron': 10, 'cheap-thrills': 13, 'well-dressed': 7,
  'van-lifer': 15, 'suited-booted': 12, 'party-animal': 13, 'quant-bro': 14, 'verified-legend': 17, 'full-stack': 22,
  'hot-tub-time': 22, 'landlord-lite': 22, pillar: 20,
};

function legalTriples(ix: BIx, offered: Id[], keep: number): Id[][] {
  const out: Id[][] = [];
  const walk = (from: number, pick: Id[], fams: Set<string>) => {
    if (pick.length === keep) { out.push([...pick]); return; }
    for (let i = from; i < offered.length; i++) {
      const g = ix.goal.get(offered[i]!);
      if (!g) continue;
      if (g.family && fams.has(g.family)) continue;
      pick.push(g.id); if (g.family) fams.add(g.family);
      walk(i + 1, pick, fams);
      pick.pop(); if (g.family) fams.delete(g.family);
    }
  };
  walk(0, [], new Set());
  return out;
}
const handCost = (ids: Id[]) => {
  const e = ids.map((g) => EST[g] ?? 18).sort((a, b) => b - a);
  return e[0]! + 0.35 * e.slice(1).reduce((a, b) => a + b, 0);
};

export function pickGoals(state: GameState, playerId: PlayerId, level: BotKind, content: Content = bundled): Id[] {
  const ix = bix(content);
  const me = state.players.find((q) => q.id === playerId);
  if (!me) throw new Error(`unknown player ${playerId}`);
  const keep = state.config.goalKeep;
  const triples = legalTriples(ix, me.offered, keep);
  if (!triples.length) return botGoals(state, playerId, content);
  if (level === 'sharp') {
    let best = triples[0]!, bc = Infinity;
    for (const t of triples) { const k = handCost(t); if (k < bc) { bc = k; best = t; } }
    return best;
  }
  if (level === 'easy') {
    // loosely sensible: random among the easier half by Σ difficulty
    const diff = (t: Id[]) => t.reduce((a, g) => a + (ix.goal.get(g)?.difficulty ?? 2), 0);
    const sorted = [...triples].sort((a, b) => diff(a) - diff(b));
    const pool = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 2)));
    return pool[rng(state.seed, '', 0, 'bot', playerId, 'goals').next() % pool.length]!;
  }
  // persona: biggest overlap with its hand, then cheapest
  const hand = new Set(PERSONA[level].hand);
  let best = triples[0]!, bs = -Infinity;
  for (const t of triples) { const sc = t.filter((g) => hand.has(g)).length * 100 - handCost(t); if (sc > bs) { bs = sc; best = t; } }
  return best;
}

interface Needs { career: number; edu: number; clout: number; nw: number; sav: number; tier: number; vibes: number; items: string[]; courses: string[]; open: number }
function needs(ix: BIx, s: GameState, me: PlayerState): Needs {
  const v = viewOf(ix, me);
  const n: Needs = { career: 0, edu: 0, clout: 0, nw: 0, sav: 0, tier: 0, vibes: 0, items: [], courses: [], open: 0 };
  for (const gid of me.goals) {
    const g = ix.goal.get(gid);
    if (!g || me.met.includes(gid)) continue;
    for (const c0 of g.target.flatMap(flat)) {
      if (holds(ix, s, v, c0)) continue;
      n.open++;
      if ('stat' in c0 && c0.gte !== undefined) {
        const t = c0.gte;
        if (c0.stat === 'career') n.career = Math.max(n.career, t);
        else if (c0.stat === 'education') n.edu = Math.max(n.edu, t);
        else if (c0.stat === 'clout') n.clout = Math.max(n.clout, t);
        else if (c0.stat === 'netWorth') n.nw = Math.max(n.nw, t);
        else if (c0.stat === 'savings') n.sav = Math.max(n.sav, t);
        else if (c0.stat === 'vibes') n.vibes = Math.max(n.vibes, t);
      } else if ('hasItem' in c0) n.items.push(c0.hasItem);
      else if ('completedCourse' in c0) n.courses.push(c0.completedCourse);
      else if ('housingTierGte' in c0) n.tier = Math.max(n.tier, c0.housingTierGte);
    }
  }
  return n;
}

/** Goal-directed knobs: what my unmet life-goal conditions need this week. */
export function seekerParams(s: GameState, me: PlayerState, c: Content): Params {
  const ix = bix(c);
  const n = needs(ix, s, me);
  const weeksLeft = s.config.maxWeeks - s.week + 1;
  const P: Params = { ...DEFAULTS, shop: [], courses: [], maxShifts: 5, minShifts: 1, study: 'career', studyHrs: 8, gig: true, house: Math.max(1, n.tier), houseForce: n.tier > 1, rentFrac: 0.5 };
  P.jobPref = n.career >= 4 ? 'tier' : 'wage';
  if (n.edu && n.career) { P.study = 'mixed'; P.studyHrs = 12; } else if (n.edu) { P.study = 'edu'; P.studyHrs = n.edu >= 8 ? 12 : 8; }
  P.courses = n.courses;
  if (n.courses.length && P.studyHrs < 8) P.studyHrs = 8;
  if (weeksLeft <= 3 && !n.edu && !n.courses.length) P.studyHrs = 0;
  if (n.clout > 0) { P.posts = 3; P.selfies = n.clout < 1000; P.shop.push('ring-light'); P.maxShifts = 3; }
  P.shop.push('burner-phone');
  // goal items are bought late, once the rest of the hand is close, or when they are cheap
  const late = n.open <= n.items.length + 1 || s.week >= s.config.maxWeeks - 3 || n.items.every((i) => (ix.item.get(i)?.price ?? 1e9) <= 300);
  if (late) P.shop.push(...n.items);
  if (n.sav > 0 || n.nw > 3000) { P.bank = n.sav > 0 ? 150 : 600; P.bankFrom = 3; }
  const vibesOnly = n.open === (n.vibes > 0 ? 1 : 0) + 0;
  if (n.vibes > 0) P.vmin = vibesOnly || weeksLeft <= 4 ? Math.min(100, n.vibes + 3) : Math.max(40, Math.min(70, n.vibes - 20));
  return P;
}

/** Deliberately loose: random shifts, skipped study, no preview check, a few silly purchases, hours left on the table. */
function easyParams(s: GameState, me: PlayerState, c: Content): Params {
  const r = rng(s.seed, '', s.week, 'bot', me.id, 'easy');
  const roll = (n: number) => r.next() % n;
  const base = seekerParams(s, me, c);
  const P: Params = {
    ...base, prune: roll(3) !== 0, bank: undefined, bankFrom: undefined, gig: roll(2) === 0, sponsor: roll(2) === 0, vmin: 30, reserve: 30 + roll(100),
    maxShifts: 3 + roll(3), minShifts: 0, studyHrs: roll(2) === 0 ? 8 : 0, idle: roll(6) === 0 ? 8 + roll(10) : 0,
    jobPref: roll(6) === 0 ? 'none' : 'wage', house: roll(3) === 0 ? 2 : base.house, houseForce: false,
  };
  if (roll(4) === 0) P.shop = [...P.shop, ['streetwear-drip', 'rusty-bike', 'noise-cancelling-headphones', 'laptop', 'mini-fridge'][roll(5)]!];
  return P;
}

export function paramsFor(s: GameState, me: PlayerState, level: BotKind, c: Content): Params {
  if (level === 'sharp') return seekerParams(s, me, c);
  if (level === 'easy') return easyParams(s, me, c);
  const x = PERSONA[level].params; return { ...DEFAULTS, ...x, shop: [...(x.shop ?? [])], courses: [...(x.courses ?? [])] };
}

/** A plan for this week (start-of-week state). Deterministic: same state → same plan. */
export function planWeek(state: GameState, playerId: PlayerId, level: BotKind, content: Content = bundled): PlanStep[] {
  const me = state.players.find((q) => q.id === playerId);
  if (!me) throw new Error(`unknown player ${playerId}`);
  const plan = planKernel(state, me, paramsFor(state, me, level, content), content);
  return plan.slice(0, 64);
}
