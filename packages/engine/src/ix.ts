import type { ActionDef, AssetDef, Condition, Content, CourseDef, EventDef, GigDef, HousingDef, InteractionDef, ItemDef, JobDef, LifeGoalDef, LocationDef, Service } from '@hustle/content';

export interface Ix {
  c: Content;
  loc: Map<string, LocationDef>; locByRing: LocationDef[];
  job: Map<string, JobDef>; gig: Map<string, GigDef>; course: Map<string, CourseDef>; item: Map<string, ItemDef>;
  housing: Map<string, HousingDef>; asset: Map<string, AssetDef>; event: Map<string, EventDef>;
  goal: Map<string, LifeGoalDef>; inter: Map<string, InteractionDef>;
  action: Map<string, { def: ActionDef; at: string }>;
  shopAt: Map<string, string>; service: Map<Service, string>;
  pool: Map<string, EventDef[]>; tier1: HousingDef;
  /** actions a life goal counts */ counted: Set<string>;
}
const cache = new WeakMap<Content, Ix>();
const byId = <T extends { id: string }>(l: T[]) => new Map(l.map((x) => [x.id, x]));

/** Lookup tables for a content bundle (cached per object). */
export function ixOf(c: Content): Ix {
  const hit = cache.get(c);
  if (hit) return hit;
  const action = new Map<string, { def: ActionDef; at: string }>();
  const shopAt = new Map<string, string>();
  const service = new Map<Service, string>();
  for (const l of c.locations) {
    for (const a of l.actions) action.set(a.id, { def: a, at: l.id });
    for (const i of l.shop ?? []) shopAt.set(i, l.id);
    for (const s of l.services ?? []) service.set(s, l.id);
  }
  const pool = new Map<string, EventDef[]>();
  for (const e of c.events) { const l = pool.get(e.pool) ?? []; l.push(e); pool.set(e.pool, l); }
  const tier1 = c.housing.find((h) => h.tier === 1);
  if (!tier1) throw new Error('content has no tier-1 housing');
  const counted = new Set<string>();
  const walk = (x: Condition): void => {
    if ('did' in x) counted.add(x.did); else if ('all' in x) x.all.forEach(walk); else if ('any' in x) x.any.forEach(walk);
  };
  for (const g of c.goals) g.target.forEach(walk);
  const ix: Ix = {
    c, loc: byId(c.locations), locByRing: [...c.locations].sort((a, b) => a.ring - b.ring),
    job: byId(c.jobs), gig: byId(c.gigs), course: byId(c.courses), item: byId(c.items), housing: byId(c.housing),
    asset: byId(c.assets), event: byId(c.events), goal: byId(c.goals), inter: byId(c.interactions),
    action, shopAt, service, pool, tier1, counted,
  };
  cache.set(c, ix);
  return ix;
}
