import type { Condition, Content, CourseDef, GigDef, HousingDef, ItemDef, JobDef, LifeGoalDef, LocationDef } from '@hustle/content';
import type { GameState, PlayerState } from '@hustle/engine';

/** Bot-side lookup tables (the engine's own index isn't exported). Cached per content object. */
export interface BIx {
  c: Content;
  loc: Map<string, LocationDef>;
  ringN: number;
  job: Map<string, JobDef>; course: Map<string, CourseDef>; item: Map<string, ItemDef>;
  housing: Map<string, HousingDef>; goal: Map<string, LifeGoalDef>; gig: Map<string, GigDef>;
  shopAt: Map<string, string>; service: Map<string, string>;
  tiers: HousingDef[];
}
const cache = new WeakMap<Content, BIx>();
export function bix(c: Content): BIx {
  const hit = cache.get(c);
  if (hit) return hit;
  const m = <T extends { id: string }>(l: T[]) => new Map(l.map((x) => [x.id, x]));
  const shopAt = new Map<string, string>(), service = new Map<string, string>();
  for (const l of c.locations) {
    for (const i of l.shop ?? []) shopAt.set(i, l.id);
    for (const s of l.services ?? []) service.set(s, l.id);
  }
  const x: BIx = {
    c, loc: m(c.locations), ringN: c.locations.length, job: m(c.jobs), course: m(c.courses), item: m(c.items),
    housing: m(c.housing), goal: m(c.goals), gig: m(c.gigs), shopAt, service,
    tiers: [...c.housing].sort((a, b) => a.tier - b.tier),
  };
  cache.set(c, x);
  return x;
}

/** A player's stats as the bot sees them (can be projected forward within a week). */
export interface V {
  cash: number; savings: number; vibes: number; clout: number; xp: number;
  job?: string; items: Set<string>; done: Set<string>; housing: string; units: Record<string, number>; did: Record<string, number>;
}
export function viewOf(ix: BIx, p: PlayerState): V {
  const done = new Set<string>();
  for (const [k, n] of Object.entries(p.courses)) if (n >= (ix.course.get(k)?.classesNeeded ?? 1e9)) done.add(k);
  return {
    cash: p.stats.cash, savings: p.stats.savings, vibes: p.stats.vibes, clout: p.stats.clout, xp: p.stats.experience,
    ...(p.job ? { job: p.job } : {}), items: new Set(p.items.map((i) => i.id)), done, housing: p.housing, units: { ...p.holdings }, did: p.did ?? {},
  };
}
export function worth(ix: BIx, s: GameState, v: V): number {
  let n = v.cash + v.savings;
  for (const [a, u] of Object.entries(v.units)) n += u * (s.assets[a]?.price ?? 0);
  for (const i of v.items) n += ix.item.get(i)?.resale ?? 0;
  return n + (ix.housing.get(v.housing)?.equity ?? 0);
}
export function statOf(ix: BIx, s: GameState, v: V, stat: string): number {
  switch (stat) {
    case 'education': return v.done.size;
    case 'career': return v.job ? ix.job.get(v.job)?.tier ?? 0 : 0;
    case 'netWorth': return worth(ix, s, v);
    case 'cash': return v.cash; case 'savings': return v.savings; case 'vibes': return v.vibes;
    case 'clout': return v.clout; case 'experience': return v.xp;
    default: return 0;
  }
}
export function holds(ix: BIx, s: GameState, v: V, c: Condition): boolean {
  if ('level' in c) return false; // core goals: core.ts
  if ('stat' in c) {
    const x = statOf(ix, s, v, c.stat);
    return (c.gte === undefined || x >= c.gte) && (c.lte === undefined || x <= c.lte);
  }
  if ('hasItem' in c) return v.items.has(c.hasItem);
  if ('lacksItem' in c) return !v.items.has(c.lacksItem);
  if ('completedCourse' in c) return v.done.has(c.completedCourse);
  if ('did' in c) return (v.did[c.did] ?? 0) >= c.times;
  if ('housingTierGte' in c) return (ix.housing.get(v.housing)?.tier ?? 0) >= c.housingTierGte;
  if ('housingIs' in c) return v.housing === c.housingIs;
  if ('flag' in c) return false;
  if ('any' in c) return c.any.some((k) => holds(ix, s, v, k));
  return c.all.every((k) => holds(ix, s, v, k));
}
export const holdsAll = (ix: BIx, s: GameState, v: V, cs: Condition[] | undefined): boolean => !cs || cs.every((c) => holds(ix, s, v, c));

export function ringDist(ix: BIx, a: string, b: string): number {
  const ra = ix.loc.get(a)?.ring ?? 0, rb = ix.loc.get(b)?.ring ?? 0;
  const d = Math.abs(ra - rb);
  return Math.min(d, ix.ringN - d);
}
/** Travel hours a→b given the best travel discount (percent) among held items. */
export function travel(ix: BIx, s: GameState, disc: number, a: string, b: string): number {
  return Math.floor((ringDist(ix, a, b) * s.config.hoursPerStep * (100 - disc) + 99) / 100);
}
export function discount(ix: BIx, v: V): number {
  let d = 0;
  for (const i of v.items) d = Math.max(d, ix.item.get(i)?.passive?.travelDiscount ?? 0);
  return d;
}
/** Flatten a goal's conditions (all → inline, any → first branch). */
export function flat(c: Condition): Condition[] {
  if ('all' in c) return c.all.flatMap(flat);
  if ('any' in c) return c.any.length ? flat(c.any[0] as Condition) : [];
  return [c];
}
/** Missing prerequisite chain for a course, in order (prereqs first), skipping completed ones. */
export function closure(ix: BIx, id: string, done: Set<string>, out: string[] = []): string[] {
  if (done.has(id) || out.includes(id)) return out;
  for (const r of ix.course.get(id)?.requires ?? []) if ('completedCourse' in r) closure(ix, r.completedCourse, done, out);
  out.push(id);
  return out;
}
