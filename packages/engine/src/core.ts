import type { Condition, EventDef, JobDef, Level, Modifiers, StatId } from '@hustle/content';
import type { Ix } from './ix';
import type { GameState, PlayerState } from './types';

export const tr = (x: number): number => Math.trunc(x) + 0; // integer toward zero, never -0
export const pct = (x: number, p: number): number => tr((x * p) / 100);
export const ceilDiv = (a: number, b: number): number => Math.floor((a + b - 1) / b);
export const clampVibes = (v: number): number => Math.min(100, Math.max(0, v));

export function netWorth(ix: Ix, s: GameState, p: PlayerState): number {
  let n = p.stats.cash + p.stats.savings - (p.owed ?? 0);
  for (const [a, u] of Object.entries(p.holdings)) n += u * (s.assets[a]?.price ?? 0);
  for (const it of p.items) n += ix.item.get(it.id)?.resale ?? 0;
  n += ix.housing.get(p.housing)?.equity ?? 0;
  return n;
}
export const classesDone = (p: PlayerState, course: string): number => p.courses[course] ?? 0;
export function courseComplete(ix: Ix, p: PlayerState, course: string): boolean {
  const d = ix.course.get(course);
  return !!d && classesDone(p, course) >= d.classesNeeded;
}
export function statValue(ix: Ix, s: GameState, p: PlayerState, stat: StatId): number {
  switch (stat) {
    case 'education': return ix.c.courses.filter((c) => courseComplete(ix, p, c.id)).length;
    case 'career': return p.job ? (ix.job.get(p.job)?.tier ?? 0) : 0;
    case 'netWorth': return netWorth(ix, s, p);
    default: return p.stats[stat] ?? 0;
  }
}
/** Core game: how a player stands on one of the four goals, in the goal's own unit. */
export function levelValue(ix: Ix, s: GameState, p: PlayerState, l: Level): number {
  switch (l) {
    case 'money': {
      let n = p.stats.cash + p.stats.savings - (p.owed ?? 0);
      for (const [a, u] of Object.entries(p.holdings)) n += u * (s.assets[a]?.price ?? 0);
      return n;
    }
    case 'vibes': return p.stats.vibes;
    case 'education': return statValue(ix, s, p, 'education');
    case 'career': return p.job ? (p.stats.reliability ?? 0) : 0;
  }
}
export const levelNeed = (s: Pick<GameState, 'config'>, l: Level): number => s.config.core?.goals[l] ?? Infinity;
/** The least of a stat a job asks for (0 if it doesn't say). */
export const jobMin = (job: JobDef | undefined, stat: StatId): number =>
  Math.max(0, ...(job?.requires ?? []).map((r) => ('stat' in r && r.stat === stat ? r.gte ?? 0 : 0)));
/** Core game: a job teaches (and builds trust) only so far; courses stretch it. */
export function jobCap(ix: Ix, s: GameState, p: PlayerState, job: JobDef, stat: 'experience' | 'reliability'): number {
  const r = s.config.core;
  return r ? jobMin(job, stat) + r.room + r.roomPerCourse * statValue(ix, s, p, 'education') : Infinity;
}
export const hasItem = (p: PlayerState, id: string): boolean => p.items.some((i) => i.id === id);
export const hasFridge = (ix: Ix, p: PlayerState): boolean => p.items.some((i) => ix.item.get(i.id)?.keepsFood === true);
/** The work outfit this job asks for that the player does not own (worn out, pawned, never bought). */
export const missingOutfit = (ix: Ix, p: PlayerState, job: JobDef): string | undefined => {
  for (const r of job.requires) if ('hasItem' in r && ix.item.get(r.hasItem)?.category === 'outfit' && !hasItem(p, r.hasItem)) return r.hasItem;
  return undefined;
};
export const flagOn = (p: PlayerState, id: string): boolean => p.flags[id] !== undefined;

export function holds(ix: Ix, s: GameState, p: PlayerState, c: Condition): boolean {
  if ('stat' in c) {
    const v = statValue(ix, s, p, c.stat);
    return (c.gte === undefined || v >= c.gte) && (c.lte === undefined || v <= c.lte);
  }
  if ('level' in c) return levelValue(ix, s, p, c.level) >= levelNeed(s, c.level);
  if ('hasItem' in c) return hasItem(p, c.hasItem);
  if ('lacksItem' in c) return !hasItem(p, c.lacksItem);
  if ('completedCourse' in c) return courseComplete(ix, p, c.completedCourse);
  if ('did' in c) return (p.did[c.did] ?? 0) >= c.times;
  if ('housingTierGte' in c) return (ix.housing.get(p.housing)?.tier ?? 0) >= c.housingTierGte;
  if ('housingIs' in c) return p.housing === c.housingIs;
  if ('flag' in c) return flagOn(p, c.flag) === (c.is ?? true);
  if ('any' in c) return c.any.some((x) => holds(ix, s, p, x));
  return c.all.every((x) => holds(ix, s, p, x));
}
export const holdsAll = (ix: Ix, s: GameState, p: PlayerState, cs: Condition[] | undefined): boolean =>
  (cs ?? []).every((c) => holds(ix, s, p, c));

/** What a job asks of an applicant: its own requirements plus, in the core game, a proper address. */
export function jobNeeds(s: GameState, job: JobDef): Condition[] {
  const home = s.config.core?.address?.[job.tier];
  return home === undefined ? job.requires : [...job.requires, { housingTierGte: home }];
}

/** 0..10000 progress toward one condition (engine-api §Goal progress). */
export function condScore(ix: Ix, s: GameState, p: PlayerState, c: Condition): number {
  if (holds(ix, s, p, c)) return 10000;
  if ('stat' in c && c.lte !== undefined && c.gte !== undefined) {
    // a range [gte, lte]: inside = 10000 (handled above); below → distance to gte; above → 10000 minus the overshoot relative to lte
    const v = statValue(ix, s, p, c.stat);
    if (v > c.lte) return Math.max(0, 10000 - tr(((v - c.lte) * 10000) / Math.max(1, c.lte)));
    return c.gte > 0 ? Math.min(10000, tr((Math.max(0, v) * 10000) / c.gte)) : 0;
  }
  if ('stat' in c && c.gte !== undefined && c.gte > 0) {
    return Math.min(10000, tr((Math.max(0, statValue(ix, s, p, c.stat)) * 10000) / c.gte));
  }
  if ('level' in c) return tr((Math.max(0, levelValue(ix, s, p, c.level)) * 10000) / levelNeed(s, c.level));
  if ('completedCourse' in c) {
    const d = ix.course.get(c.completedCourse);
    return d ? tr((classesDone(p, d.id) * 10000) / d.classesNeeded) : 0;
  }
  if ('did' in c) return tr(((p.did[c.did] ?? 0) * 10000) / c.times);
  if ('housingTierGte' in c) return tr(((ix.housing.get(p.housing)?.tier ?? 0) * 10000) / c.housingTierGte);
  if ('all' in c) return tr(c.all.reduce((a, x) => a + condScore(ix, s, p, x), 0) / c.all.length);
  if ('any' in c) return Math.max(0, ...c.any.map((x) => condScore(ix, s, p, x)));
  return 0;
}
export function goalScore(ix: Ix, s: GameState, p: PlayerState, goal: string): number {
  const g = ix.goal.get(goal);
  if (!g) return 0;
  if (holdsAll(ix, s, p, g.target)) return 10000;
  return tr(g.target.reduce((a, c) => a + condScore(ix, s, p, c), 0) / g.target.length);
}
export const goalMet = (ix: Ix, s: GameState, p: PlayerState, goal: string): boolean => {
  const g = ix.goal.get(goal);
  return !!g && holdsAll(ix, s, p, g.target);
};
export function progress(ix: Ix, s: GameState, p: PlayerState): { met: number; points: number } {
  let met = 0, points = 0;
  for (const g of p.goals) { // full game: a goal that held at a week end stays met (contract v0.3.7). Core: it has to hold now.
    if (s.config.core ? goalMet(ix, s, p, g) : p.met.includes(g)) { met++; points += 10000; } else points += goalScore(ix, s, p, g);
  }
  return { met, points };
}
/** Compare (met, points); >0 when a is ahead. */
export const cmpProgress = (a: { met: number; points: number }, b: { met: number; points: number }): number =>
  a.met - b.met || a.points - b.points;

/** priority[k] = seats[(w + k) mod N]. */
export function priority(s: GameState, week = s.week): PlayerState[] {
  const n = s.players.length;
  return s.players.map((_, k) => s.players[(week + k) % n] as PlayerState);
}

/** Modifiers of world events still active this week (until ≥ week). */
export function activeMods(ix: Ix, s: GameState): { ev: EventDef; m: Modifiers }[] {
  const out: { ev: EventDef; m: Modifiers }[] = [];
  for (const a of s.world.active) {
    if (a.until < s.week) continue;
    const ev = ix.event.get(a.event);
    if (ev?.modifiers) out.push({ ev, m: ev.modifiers });
  }
  return out;
}
export function sumMod(ix: Ix, s: GameState, key: 'rentPct' | 'gigPayPct' | 'hoursDelta' | 'vibesPerWeek'): number {
  let t = 0;
  for (const { m } of activeMods(ix, s)) t += m[key] ?? 0;
  return t;
}
export function wagePctFor(ix: Ix, s: GameState, job: string): number {
  let t = 0;
  for (const { m } of activeMods(ix, s)) if (m.wagePct && (!m.wageJobs || m.wageJobs.includes(job))) t += m.wagePct;
  return t;
}
export const closedSet = (ix: Ix, s: GameState): Set<string> => new Set(activeMods(ix, s).flatMap(({ m }) => m.closed ?? []));
export const blockedTags = (ix: Ix, s: GameState): Set<string> => new Set(activeMods(ix, s).flatMap(({ m }) => m.blockedTags ?? []));
export const gigsOff = (ix: Ix, s: GameState): boolean => activeMods(ix, s).some(({ m }) => m.gigsOff === true);

/** Travel hours A→B: ceil(steps × hoursPerStep × (100 − d) / 100). */
export function travelHours(ix: Ix, s: GameState, p: PlayerState, to: string): number {
  const a = ix.loc.get(p.location), b = ix.loc.get(to);
  if (!a || !b) return 0;
  const n = ix.locByRing.length;
  const d = Math.abs(a.ring - b.ring);
  const steps = Math.min(d, n - d);
  const disc = Math.max(0, ...p.items.map((i) => ix.item.get(i.id)?.passive?.travelDiscount ?? 0));
  return ceilDiv(steps * s.config.hoursPerStep * (100 - disc), 100);
}

type Cand = { c: Condition; stat?: StatId; gte?: number; course?: string };
/** Nudge candidates inside a condition tree (`all` and `any` walked in order): `stat ≥ n` conditions and `completedCourse`. */
function cands(c: Condition, out: Cand[]): void {
  if ('stat' in c) { if (c.gte !== undefined) out.push({ c, stat: c.stat, gte: c.gte }); } else if ('completedCourse' in c) out.push({ c, course: c.completedCourse });
  else if ('all' in c) c.all.forEach((x) => cands(x, out));
  else if ('any' in c) c.any.forEach((x) => cands(x, out));
}
export type Nudge = { stat: 'cash' | 'savings' | 'vibes' | 'clout' | 'experience'; delta: number } | { course: string };
/**
 * Catch-up nudges (contract v0.3.2): rank the unmet `stat ≥ n` / `completedCourse` conditions of the player's unmet kept
 * goals by score (highest first; ties: goal order, then condition order) and take the first `catchUpNudges` with distinct
 * targets. career → +`catchUpXp` experience; netWorth → cash; another stored stat → `max(1, trunc(gap × catchUpNudgePct / 100))`
 * on that stat; education / a course → `catchUpClasses` classes in the course (the named one; for education the started
 * course closest to done). Hours are not charged.
 */
export function nudgesFor(ix: Ix, s: GameState, p: PlayerState): Nudge[] {
  const ranked: (Cand & { score: number })[] = [];
  for (const g of p.goals) {
    if (p.met.includes(g)) continue;
    const found: Cand[] = [];
    for (const c of ix.goal.get(g)?.target ?? []) cands(c, found);
    for (const f of found) if (!holds(ix, s, p, f.c)) ranked.push({ ...f, score: condScore(ix, s, p, f.c) });
  }
  ranked.sort((a, b) => b.score - a.score); // stable: ties keep goal and condition order
  const cfg = s.config;
  const out: Nudge[] = [];
  const seen = new Set<string>();
  for (const f of ranked) {
    if (out.length >= cfg.catchUpNudges) break;
    let n: Nudge | undefined;
    if (f.course !== undefined) n = cfg.catchUpClasses > 0 ? { course: f.course } : undefined;
    else if (f.stat === 'education') {
      let pick: { id: string; left: number } | undefined;
      for (const k of ix.c.courses) {
        const done = classesDone(p, k.id);
        if (done <= 0 || done >= k.classesNeeded) continue;
        const left = k.classesNeeded - done;
        if (!pick || left < pick.left) pick = { id: k.id, left };
      }
      n = pick && cfg.catchUpClasses > 0 ? { course: pick.id } : undefined;
    } else if (f.stat === 'career') n = cfg.catchUpXp > 0 ? { stat: 'experience', delta: cfg.catchUpXp } : undefined;
    else if (cfg.catchUpNudgePct > 0) {
      const gap = Math.max(0, (f.gte as number) - statValue(ix, s, p, f.stat as StatId));
      n = { stat: f.stat === 'netWorth' ? 'cash' : (f.stat as 'cash'), delta: Math.max(1, pct(gap, cfg.catchUpNudgePct)) };
    }
    const key = n ? ('course' in n ? 'c:' + n.course : 's:' + n.stat) : '';
    if (n && !seen.has(key)) { seen.add(key); out.push(n); }
  }
  return out;
}
