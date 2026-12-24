import { ContentSchema } from './schema';
import { BUILTIN_ACTIONS, type Condition, type Content, type Effect } from './types';

export class ContentError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(`invalid content (${issues.length} problem${issues.length === 1 ? '' : 's'}):\n  ` + issues.join('\n  '));
    this.name = 'ContentError';
    this.issues = issues;
  }
}

const ENGINE_EVENTS = new Set(['cmd-rejected', 'moved', 'action', 'rolled', 'stat', 'item', 'hired', 'fired', 'course-done',
  'step-failed', 'burnout', 'interacted', 'deal-offered', 'deal-answered', 'deal-settled', 'world-event', 'pool-event',
  'modifier-ended', 'asset-moved', 'rent-paid', 'say', 'goal-met', 'catch-up', 'head-start', 'free-class-used', 'hungry', 'food-spoiled', 'doctor', 'wearing-out', 'week-summary', 'game-won', 'rent-owed', 'rent-docked', 'goal-lost', 'rut']);
const QUALIFIERS: Record<string, string[]> = {
  'asset-moved': ['moon', 'crash'], interacted: ['landed', 'blocked'], 'deal-answered': ['accepted', 'declined'],
  'step-failed': ['broke', 'unqualified', 'closed', 'no-time', 'job-full', 'limit', 'invalid'],
  rut: ['home', 'job', 'meals', 'home-soon', 'job-soon'],
};
const CLIENT_TRIGGERS = new Set(['game-start', 'player-last', 'job-board']);

/** Freeze a whole value tree so clients handed content (event text, previews) cannot mutate it. */
function deepFreeze<T>(x: T): T {
  if (typeof x === 'object' && x !== null && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x)) deepFreeze(v);
  }
  return x;
}

/** Validate raw JSON (shape via zod, references via cross-checks). Throws ContentError listing every problem. */
export function loadContent(raw: unknown): Content {
  const parsed = ContentSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ContentError(parsed.error.issues.map((i) => `${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`));
  }
  const c = parsed.data as unknown as Content;
  const errs: string[] = [];
  const err = (where: string, msg: string) => errs.push(`${where}: ${msg}`);

  const table = <T extends { id: string }>(name: string, list: T[]): Map<string, T> => {
    const m = new Map<string, T>();
    list.forEach((r, i) => { if (m.has(r.id)) err(`${name}[${i}]`, `duplicate id ${r.id}`); m.set(r.id, r); });
    return m;
  };
  const LOC = table('locations', c.locations), JOB = table('jobs', c.jobs), GIG = table('gigs', c.gigs);
  const CRS = table('courses', c.courses), ITEM = table('items', c.items), HOUSE = table('housing', c.housing);
  const ASSET = table('assets', c.assets), EVT = table('events', c.events), GOAL = table('goals', c.goals);
  const INTER = table('interactions', c.interactions);

  // ids that share the engine's per-week `used` counters must be unique across actions, gigs, courses and interactions
  const usedIds = new Map<string, string>();
  const claim = (kind: string, id: string) => {
    if (kind !== 'action' && (BUILTIN_ACTIONS as readonly string[]).includes(id)) err(`${kind}.${id}`, `${id} is a built-in action id`);
    const other = usedIds.get(id);
    if (other !== undefined && other !== kind) err(`${kind}.${id}`, `id ${id} is also a ${other} (actions, gigs, courses and interactions share one id space)`);
    usedIds.set(id, kind);
  };
  for (const l of c.locations) for (const a of l.actions) claim('action', a.id);
  for (const g of c.gigs) claim('gig', g.id);
  for (const k of c.courses) claim('course', k.id);
  for (const i of c.interactions) claim('interaction', i.id);
  // ids and pool/flag names become object keys in game state: never a name that lives on Object.prototype
  const protoName = (where: string, id: string) => { if (id in Object.prototype) err(where, `${id} is an Object.prototype name`); };
  for (const [kind, list] of Object.entries({ locations: c.locations, jobs: c.jobs, gigs: c.gigs, courses: c.courses, items: c.items,
    housing: c.housing, assets: c.assets, events: c.events, goals: c.goals, interactions: c.interactions })) {
    for (const r of list as { id: string }[]) protoName(`${kind}.${r.id}`, r.id);
  }
  for (const l of c.locations) for (const a of l.actions) protoName(`locations.${l.id}.actions.${a.id}`, a.id);
  for (const e of c.events) protoName(`events.${e.id}.pool`, e.pool);

  const poolsWithEvents = new Set(c.events.map((e) => e.pool));
  const poolsDrawn = new Set(['world']);
  const poolsReferenced = new Set<string>();
  const flagsSet = new Set<string>(), flagsRead = new Set<string>();
  const need = (w: string, v: string, t: Map<string, unknown>, what: string) => { if (!t.has(v)) err(w, `unknown ${what} ${v}`); };

  const cond = (w: string, x: Condition): void => {
    if ('hasItem' in x) need(w, x.hasItem, ITEM, 'item');
    else if ('lacksItem' in x) need(w, x.lacksItem, ITEM, 'item');
    else if ('completedCourse' in x) need(w, x.completedCourse, CRS, 'course');
    else if ('did' in x) { if (usedIds.get(x.did) !== 'action') err(w, `unknown action ${x.did}`); }
    else if ('housingIs' in x) need(w, x.housingIs, HOUSE, 'housing');
    else if ('flag' in x) flagsRead.add(x.flag);
    else if ('any' in x) x.any.forEach((y, i) => cond(`${w}.any[${i}]`, y));
    else if ('all' in x) x.all.forEach((y, i) => cond(`${w}.all[${i}]`, y));
  };
  const conds = (w: string, l?: Condition[]) => (l ?? []).forEach((x, i) => cond(`${w}[${i}]`, x));
  const eff = (w: string, x: Effect): void => {
    if ('giveItem' in x) need(w, x.giveItem, ITEM, 'item');
    else if ('takeItem' in x) need(w, x.takeItem, ITEM, 'item');
    else if ('setFlag' in x) { flagsSet.add(x.setFlag); protoName(w, x.setFlag); }
    else if ('roll' in x) x.roll.forEach((o, i) => effs(`${w}.roll[${i}].effects`, o.effects));
    else if ('drawEvent' in x) { poolsDrawn.add(x.drawEvent); poolsReferenced.add(x.drawEvent); }
    else if ('assetPrice' in x) need(w, x.assetPrice, ASSET, 'asset');
  };
  const effs = (w: string, l: Effect[]) => l.forEach((x, i) => eff(`${w}[${i}]`, x));

  if (!LOC.has(c.config.jobCentre)) err('config.jobCentre', `unknown location ${c.config.jobCentre}`);
  if (c.config.goalKeep > c.config.goalOffer) err('config', 'goalKeep > goalOffer');
  if (c.config.core) { poolsDrawn.add('weekend'); poolsReferenced.add('weekend'); }
  if (c.config.personalEventPct > 0) { poolsDrawn.add('personal'); poolsReferenced.add('personal'); }

  // locations
  const rings = c.locations.map((l) => l.ring).sort((a, b) => a - b);
  if (rings.some((r, i) => r !== i)) err('locations', `rings must be 0..${c.locations.length - 1} once each, got [${rings}]`);
  const actionAt = new Map<string, string>();
  const sold = new Map<string, string>();
  for (const l of c.locations) {
    const w = `locations.${l.id}`;
    for (const j of l.jobs ?? []) {
      need(`${w}.jobs`, j, JOB, 'job');
      if (JOB.has(j) && JOB.get(j)?.location !== l.id) err(`${w}.jobs`, `${j} is hired at ${JOB.get(j)?.location}`);
    }
    for (const i of l.shop ?? []) {
      need(`${w}.shop`, i, ITEM, 'item');
      if (sold.has(i)) err(`${w}.shop`, `${i} also sold at ${sold.get(i)}`);
      sold.set(i, l.id);
    }
    for (const k of l.courses ?? []) {
      need(`${w}.courses`, k, CRS, 'course');
      if (CRS.has(k) && CRS.get(k)?.location !== l.id) err(`${w}.courses`, `${k} is taught at ${CRS.get(k)?.location}`);
    }
    l.actions.forEach((a, i) => {
      const aw = `${w}.actions[${i}]`;
      if ((BUILTIN_ACTIONS as readonly string[]).includes(a.id)) err(aw, `${a.id} is a built-in action id`);
      if (actionAt.has(a.id)) err(aw, `action id ${a.id} also at ${actionAt.get(a.id)}`);
      actionAt.set(a.id, l.id);
      conds(`${aw}.requires`, a.requires); effs(`${aw}.effects`, a.effects);
    });
  }
  for (const sv of ['bank', 'pawn', 'exchange', 'lettings']) {
    const at = c.locations.filter((l) => l.services?.includes(sv as 'bank')).map((l) => l.id);
    if (at.length !== 1) err('locations', `service ${sv} must be at exactly one location, found [${at}]`);
  }
  // jobs, gigs, courses, items
  for (const j of c.jobs) {
    need(`jobs.${j.id}.location`, j.location, LOC, 'location');
    if (LOC.has(j.location) && !LOC.get(j.location)?.jobs?.includes(j.id)) err(`jobs.${j.id}`, 'not listed in its location.jobs');
    conds(`jobs.${j.id}.requires`, j.requires);
  }
  for (const g of c.gigs) conds(`gigs.${g.id}.requires`, g.requires);
  for (const k of c.courses) {
    need(`courses.${k.id}.location`, k.location, LOC, 'location');
    if (LOC.has(k.location) && !LOC.get(k.location)?.courses?.includes(k.id)) err(`courses.${k.id}`, 'not listed in its location.courses');
    conds(`courses.${k.id}.requires`, k.requires);
  }
  for (const it of c.items) {
    if (!sold.has(it.id)) err(`items.${it.id}`, 'not sold at any location');
    if (it.consumable) effs(`items.${it.id}.consumable.effects`, it.consumable.effects);
  }
  // housing, assets
  for (const h of c.housing) {
    need(`housing.${h.id}.homeLocation`, h.homeLocation, LOC, 'location');
    if (h.eventPool) { poolsDrawn.add(h.eventPool); poolsReferenced.add(h.eventPool); }
  }
  if (c.housing.length && Math.min(...c.housing.map((h) => h.tier)) !== 1) err('housing', 'needs a tier-1 starting home');
  if (new Set(c.housing.map((h) => h.tier)).size !== c.housing.length) err('housing', 'tiers must be unique');
  for (const a of c.assets) {
    if (a.crashFloor > a.startPrice) err(`assets.${a.id}`, 'crashFloor above startPrice');
    a.weeklyMove.forEach((o, i) => {
      for (const e of o.effects) if (!('assetPrice' in e) || e.assetPrice !== a.id) err(`assets.${a.id}.weeklyMove[${i}]`, 'outcomes may only move this asset (assetPrice)');
    });
  }
  // events
  for (const e of c.events) {
    const w = `events.${e.id}`;
    if (e.pool !== 'world' && e.target !== 'drawer') err(w, 'non-world events target the drawer');
    if (e.pool === 'world' && e.target === 'drawer') err(w, 'world events have no drawer');
    conds(`${w}.requires`, e.requires); effs(`${w}.effects`, e.effects);
    // a world event's assetPrice moves the market once, so it may not sit inside a roll (it would move once per outcome)
    if (e.pool === 'world') {
      const inRoll = (l: Effect[], nested: boolean): boolean => l.some((x) =>
        ('assetPrice' in x && nested) || ('roll' in x && x.roll.some((o) => inRoll(o.effects, true))));
      if (inRoll(e.effects, false)) err(w, 'world events may not put assetPrice inside a roll');
    }
    if (e.modifiers) {
      if (e.pool !== 'world') err(w, 'only world events carry modifiers');
      if (e.durationWeeks === undefined) err(w, 'modifiers need durationWeeks');
      for (const j of e.modifiers.wageJobs ?? []) need(`${w}.modifiers.wageJobs`, j, JOB, 'job');
      for (const l of e.modifiers.closed ?? []) need(`${w}.modifiers.closed`, l, LOC, 'location');
    }
    if (e.durationWeeks !== undefined && !e.modifiers) err(w, 'durationWeeks without modifiers does nothing');
  }
  // goals
  for (const g of c.goals) {
    conds(`goals.${g.id}.target`, g.target);
    if (g.target.some((t) => 'stat' in t && t.gte === undefined)) err(`goals.${g.id}`, 'goal stat conditions use gte (progress is measured toward it)');
  }
  const fams = new Set(c.goals.flatMap((g) => (g.family ? [g.family] : [])));
  const free = c.goals.filter((g) => !g.family).length;
  if (c.goals.length < c.config.goalOffer) err('goals', 'fewer life goals than goalOffer');
  if (free + fams.size < c.config.goalKeep) err('goals', 'no family-legal set of goalKeep exists');
  // interactions
  for (const i of c.interactions) {
    const w = `interactions.${i.id}`;
    need(`${w}.location`, i.location, LOC, 'location');
    conds(`${w}.requires`, i.requires); effs(`${w}.targetEffects`, i.targetEffects); effs(`${w}.selfEffects`, i.selfEffects);
    if (i.counteredBy !== undefined) {
      need(`${w}.counteredBy`, i.counteredBy, ITEM, 'item');
      if (i.kind === 'deal') err(w, 'deals are countered by declining, not by an item');
    }
  }
  // barks
  const seen = new Set<string>();
  c.barks.forEach((b, n) => {
    const w = `barks[${n}]`;
    if (seen.has(b.trigger)) err(w, `duplicate trigger ${b.trigger}`);
    seen.add(b.trigger);
    const [e = '', q] = b.trigger.split(':') as [string, string | undefined];
    if (CLIENT_TRIGGERS.has(b.trigger)) return;
    if (!ENGINE_EVENTS.has(e)) err(w, `unknown trigger ${b.trigger}`);
    else if (q !== undefined && !(QUALIFIERS[e] ?? []).includes(q)) err(w, `unknown qualifier ${b.trigger}`);
  });
  // pools and flags
  for (const p of [...poolsWithEvents].sort()) if (!poolsDrawn.has(p)) err('pools', `pool ${p} has events but nothing draws it`);
  for (const p of [...poolsReferenced].sort()) if (!poolsWithEvents.has(p)) err('pools', `pool ${p} is drawn but has no events`);
  if (!c.config.core && !poolsWithEvents.has('world')) err('pools', 'world pool is empty');
  for (const f of [...flagsRead].sort()) if (!flagsSet.has(f)) err('flags', `flag ${f} is read but never set`);
  for (const f of [...flagsSet].sort()) if (!flagsRead.has(f)) err('flags', `flag ${f} is set but never read`);

  if (errs.length) throw new ContentError(errs);
  return deepFreeze(c);
}
