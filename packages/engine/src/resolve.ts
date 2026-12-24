import type { Config, EventDef, HeadStart, LifeGoalDef, Rut } from '@hustle/content';
import {
  closedSet, cmpProgress, courseComplete, hasFridge, holdsAll, jobMin, netWorth, nudgesFor, pct, priority, progress, sumMod, tr,
} from './core';
import { applyAssetPrice, applyEffects, applyPoolEvent, changeStat, drawFromPool, emit, type Ctx } from './effects';
import { chance, pickIndex, rng } from './rng';
import { runStep } from './steps';
import type { GameState, PlanStep, PlayerState } from './types';

/** The head start a goal gives in this game (contract v0.3.8): the config entry for the goal itself, else the one for its difficulty. */
export function headStartFor(config: Config, goal: Pick<LifeGoalDef, 'id' | 'difficulty'>): HeadStart {
  const table = config.headStart ?? {};
  for (const k of [goal.id, String(goal.difficulty)]) if (Object.hasOwn(table, k)) return table[k]!;
  return {};
}

/** Head start: once per kept goal (`headStartFor`). Call right after a seat's goals are set. */
export function grantHeadStart(ctx: Ctx, p: PlayerState): void {
  const { s, ix } = ctx;
  for (const g of p.goals) {
    const def = ix.goal.get(g);
    if (!def) continue;
    const { cash = 0, vibes = 0, clout = 0, experience = 0, freeClasses = 0, courses = [] } = headStartFor(s.config, def);
    if (!(cash || vibes || clout || experience || freeClasses || courses.length)) continue;
    changeStat(ctx, p, 'cash', cash, 'head-start');
    changeStat(ctx, p, 'vibes', vibes, 'head-start');
    changeStat(ctx, p, 'clout', clout, 'head-start');
    changeStat(ctx, p, 'experience', experience, 'head-start');
    p.freeClasses = (p.freeClasses ?? 0) + freeClasses;
    for (const id of courses) p.courses[id] = ix.course.get(id)?.classesNeeded ?? 0;
    emit(ctx, { e: 'head-start', goal: g, grant: { ...(cash ? { cash } : {}), ...(vibes ? { vibes } : {}), ...(clout ? { clout } : {}), ...(experience ? { experience } : {}), ...(freeClasses ? { freeClasses } : {}), ...(courses.length ? { courses: [...courses] } : {}) } }, p.id);
  }
}

/** Week start: hours, burnout, used, deals. `s.week` must already be the new week. */
export function startWeek(ctx: Ctx): void {
  const { s, ix } = ctx;
  const delta = sumMod(ix, s, 'hoursDelta');
  for (const p of s.players) {
    p.hours = Math.max(0, s.config.hoursPerWeek + delta - p.owedHours);
    p.owedHours = 0;
    p.burnout = p.stats.vibes < s.config.burnoutThreshold;
    p.used = {}; p.clock = 0; p.acts = 0;
    p.ate = false;
  }
  s.pending = { plans: {}, deals: [] };
  s.phase = 'planning';
}

/** One step of a player's week, from where their clock stands. A step that fails costs no time. */
export function takeStep(ctx: Ctx, p: PlayerState, step: PlanStep): void {
  const out = runStep(ctx, p, step, p.acts, p.clock);
  p.acts += 1;
  if (out.ok) p.clock += out.hours;
}

/** The loop: lowest clock first, ties by priority. `plans` lists every player taking part, any order. */
export function runPlans(ctx: Ctx, plans: Map<string, PlanStep[]>): void {
  const order = priority(ctx.s).filter((p) => plans.has(p.id));
  const st = order.map((p) => ({ p, steps: plans.get(p.id) as PlanStep[], i: 0 }));
  for (;;) {
    let next: (typeof st)[number] | undefined;
    for (const x of st) if (x.i < x.steps.length && (!next || x.p.clock < next.p.clock)) next = x;
    if (!next) return;
    takeStep(ctx, next.p, next.steps[next.i++] as PlanStep);
  }
}

function settleDeals(ctx: Ctx): void {
  const { s, ix, c } = ctx;
  for (const d of s.pending.deals) if (d.status === 'open') d.status = 'lapsed';
  for (const d of s.pending.deals) {
    if (d.status !== 'accepted') continue;
    const it = ix.inter.get(d.interaction);
    const from = s.players.find((p) => p.id === d.from);
    const to = s.players.find((p) => p.id === d.to);
    if (!it || !from || !to) { d.status = 'failed'; continue; }
    const ok = holdsAll(ix, s, from, it.requires) && holdsAll(ix, s, to, it.requires) && from.stats.cash >= (it.cost ?? 0);
    if (ok) {
      const r = rng(s.seed, ctx.salt, s.week, 'weekend', from.id, `deal:${d.id}`);
      if (it.cost) changeStat(ctx, from, 'cash', -it.cost, it.id);
      applyEffects(ctx, from, it.selfEffects, it.id, r);
      applyEffects(ctx, to, it.targetEffects, it.id, r);
      from.owedHours += it.hours; to.owedHours += it.hours;
    }
    d.status = ok ? 'settled' : 'failed';
    emit(ctx, { e: 'deal-settled', deal: d.id, ok }, from.id);
  }
  void c;
}

function pickTargets(ctx: Ctx, ev: EventDef): PlayerState[] {
  const { s, ix } = ctx;
  const pr = priority(s).filter((p) => holdsAll(ix, s, p, ev.requires));
  if (ev.target === 'all') return pr;
  if (pr.length === 0) return [];
  const score = (p: PlayerState) => (ev.target === 'most-clout' ? p.stats.clout : netWorth(ix, s, p));
  let best = pr[0] as PlayerState;
  for (const p of pr) {
    const better = ev.target === 'poorest' ? score(p) < score(best) : score(p) > score(best);
    if (better) best = p;
  }
  return [best];
}

function worldEvent(ctx: Ctx): void {
  const { s } = ctx;
  const ev = drawFromPool(ctx, 'world', rng(s.seed, ctx.salt, s.week, 'world'));
  if (!ev) return;
  emit(ctx, { e: 'world-event', event: ev.id });
  if (ev.modifiers) s.world.active.push({ event: ev.id, until: s.week + (ev.durationWeeks ?? 1) });
  // a world assetPrice moves the market once, before targeting, whether or not anyone is hit
  const once = new Set<object>();
  for (const e of ev.effects) if ('assetPrice' in e) { once.add(e); applyAssetPrice(ctx, e.assetPrice, e.pct); }
  for (const p of pickTargets(ctx, ev)) {
    applyEffects(ctx, p, ev.effects, ev.id, rng(s.seed, ctx.salt, s.week, 'event', p.id, ev.id), undefined, once);
  }
}

/** What feeds a player at the week end: a meal eaten this week first, then the fridge. Shared with the plan preview. */
export function larder(ix: Ctx['ix'], p: PlayerState): { food: 'ate' | 'fridge' | 'hungry'; groceries: number; spoils: boolean } {
  const fridge = hasFridge(ix, p);
  const food = p.ate ? 'ate' : fridge && p.groceries > 0 ? 'fridge' : 'hungry';
  return { food, groceries: fridge ? p.groceries - (food === 'fridge' ? 1 : 0) : 0, spoils: !fridge && p.groceries > 0 };
}

/** Core game: where each rut would stand if the week ended now. Shared with the plan preview and the bots. */
export function ruts(ix: Ctx['ix'], s: GameState, p: PlayerState): { kind: Rut; weeks: number; vibes: number; soon: boolean }[] {
  const rules = s.config.core?.rut;
  if (!rules) return [];
  const was = p.rut ?? { home: 0, job: 0, meals: 0 }, stocked = hasFridge(ix, p) && p.groceries > 0;
  const weeks: Record<Rut, number> = {
    home: p.housing === ix.tier1.id ? was.home + 1 : 0,
    job: p.job && ix.job.get(p.job)?.tier === 1 ? was.job + 1 : 0, // back to 0 on being hired
    meals: stocked ? 0 : was.meals + (p.ate ? 1 : 0), // food at home ends it; going hungry doesn't
  };
  return (['home', 'job', 'meals'] as const).map((kind) => ({
    kind, weeks: weeks[kind], soon: weeks[kind] === rules[kind].after,
    vibes: weeks[kind] > rules[kind].after && (kind !== 'meals' || p.ate) ? rules[kind].vibes : 0,
  }));
}
function rutWeek(ctx: Ctx, p: PlayerState): void {
  const all = ruts(ctx.ix, ctx.s, p);
  if (!all.length) return;
  p.rut = { home: 0, job: 0, meals: 0 };
  for (const r of all) {
    p.rut[r.kind] = r.weeks;
    if (!r.vibes && !(r.soon && r.kind !== 'meals')) continue; // a first week of takeaway is a treat, not a warning
    emit(ctx, { e: 'rut', kind: r.kind, weeks: r.weeks, vibes: r.vibes }, p.id);
    changeStat(ctx, p, 'vibes', -r.vibes, `rut-${r.kind}`);
  }
}

/** Contract v0.3.9: eat or start next week short; groceries without a fridge spoil; either may end at the doctor's. */
function mealtime(ctx: Ctx, p: PlayerState): void {
  const { s, ix } = ctx, cfg = s.config;
  const m = larder(ix, p);
  p.hungry = m.food === 'hungry'; p.sick = false;
  if (m.spoils) {
    emit(ctx, { e: 'food-spoiled', weeks: p.groceries }, p.id);
    changeStat(ctx, p, 'vibes', -cfg.spoiledVibes, 'food-spoiled');
  }
  p.groceries = m.groceries;
  if (p.hungry) {
    p.owedHours += cfg.hungerHours;
    emit(ctx, { e: 'hungry', hours: cfg.hungerHours }, p.id);
    changeStat(ctx, p, 'vibes', -cfg.hungerVibes, 'hungry');
  }
  const core = cfg.core;
  const cause = m.spoils ? 'spoiled' : p.hungry ? 'hungry' : core && p.stats.vibes < core.runDownBelow ? 'run-down' : undefined;
  const odds = cause === 'spoiled' ? cfg.doctorSpoiledPct : cause === 'hungry' ? cfg.doctorHungryPct : core?.runDownPct ?? 0;
  if (!cause || !chance(rng(s.seed, ctx.salt, s.week, 'weekend', p.id, 'doctor'), odds)) return;
  p.sick = true;
  p.owedHours += cfg.doctorHours;
  const cost = Math.max(0, Math.min(p.stats.cash, cfg.doctorCost)); // the doctor takes what you have, never more
  emit(ctx, { e: 'doctor', cause, hours: cfg.doctorHours, cost }, p.id);
  changeStat(ctx, p, 'cash', -cost, 'doctor');
  changeStat(ctx, p, 'vibes', -cfg.doctorVibes, 'doctor');
}

/** Core game: rent (and what was owed) comes out of cash, then savings; the rest is owed, with a fee. Never into debt with cash. */
function payRent(ctx: Ctx, p: PlayerState, rent: number): void {
  const before = p.owed ?? 0, due = rent + before;
  if (due <= 0) return;
  const cash = Math.min(due, Math.max(0, p.stats.cash)), saved = Math.min(due - cash, p.stats.savings);
  p.stats.cash -= cash; p.stats.savings -= saved;
  if (cash + saved > 0) emit(ctx, { e: 'rent-paid', amount: cash + saved }, p.id);
  const short = due - cash - saved, fee = short > 0 ? ctx.s.config.core!.lateFee : 0;
  p.owed = short + fee;
  if (short > 0) emit(ctx, { e: 'rent-owed', short, fee, owed: p.owed }, p.id);
}

/** Core game, between the bills and the count: a weekend with a price tag, then a week's worth of being forgotten at work. */
function coreWeekend(ctx: Ctx, order: PlayerState[]): void {
  const { s, ix } = ctx, core = s.config.core!;
  for (const p of order) {
    const r = rng(s.seed, ctx.salt, s.week, 'weekend', p.id, 'weekend');
    const ev = drawFromPool(ctx, 'weekend', r);
    if (ev) applyPoolEvent(ctx, ev, p, r);
    changeStat(ctx, p, 'reliability', -core.reliabilityFade, 'fade');
    const job = p.job ? ix.job.get(p.job) : undefined;
    if (job && (p.stats.reliability ?? 0) < jobMin(job, 'reliability') - core.fireMargin) leaveJob(ctx, p, 'unreliable');
  }
}

function leaveJob(ctx: Ctx, p: PlayerState, why?: 'unreliable'): void {
  const job = p.job as string, slot = ctx.s.jobs[job];
  if (slot) slot.filled = slot.filled.filter((x) => x !== p.id);
  emit(ctx, { e: 'fired', job, ...(why ? { why } : {}) }, p.id);
  delete p.job; p.idleWeeks = 0;
}

/** Engine-api §Week end, steps 1–13. */
export function weekEnd(ctx: Ctx): void {
  const { s, ix, c } = ctx;
  const w = s.week;
  const order = priority(s);
  ctx.closing = true;

  settleDeals(ctx); // 1

  const rentPct = sumMod(ix, s, 'rentPct'); // 2
  const modVibes = sumMod(ix, s, 'vibesPerWeek');
  for (const p of order) {
    const h = ix.housing.get(p.housing);
    if (s.config.core) payRent(ctx, p, h?.rent ?? 0);
    else if (h && h.rent > 0) {
      const amount = h.rent + pct(h.rent, rentPct);
      p.stats.cash -= amount;
      emit(ctx, { e: 'rent-paid', amount }, p.id);
    }
    if (h?.vibesPerWeek) changeStat(ctx, p, 'vibes', h.vibesPerWeek, h.id);
    if (modVibes) changeStat(ctx, p, 'vibes', modVibes, 'world');
  }

  for (const p of order) { // 3
    for (const it of [...p.items]) {
      const d = ix.item.get(it.id);
      if (d?.passive?.vibesPerWeek) changeStat(ctx, p, 'vibes', d.passive.vibesPerWeek, d.id);
      if (d?.passive?.cloutPerWeek) changeStat(ctx, p, 'clout', d.passive.cloutPerWeek, d.id);
      if (it.weeksLeft !== undefined) {
        it.weeksLeft -= 1;
        if (d?.category === 'outfit' && it.weeksLeft > 0 && it.weeksLeft === s.config.wearWarnWeeks) emit(ctx, { e: 'wearing-out', item: it.id, weeks: it.weeksLeft }, p.id);
        if (it.weeksLeft <= 0) {
          p.items = p.items.filter((x) => x !== it);
          emit(ctx, { e: 'item', item: it.id, gained: false }, p.id);
        }
      }
    }
  }

  for (const p of order) { rutWeek(ctx, p); mealtime(ctx, p); } // 3b

  const closed = closedSet(ix, s); // 4
  for (const p of order) {
    if (!p.job) { p.idleWeeks = 0; continue; }
    const job = ix.job.get(p.job);
    if ((p.used['work-shift'] ?? 0) > 0) p.idleWeeks = 0;
    else if (job && closed.has(job.location)) continue; // closed week: excused (neither counts nor resets)
    else p.idleWeeks += 1;
    if (p.idleWeeks >= 2) {
      leaveJob(ctx, p);
    }
  }

  for (const p of order) { // 5
    const interest = Math.floor((p.stats.savings * s.config.savingsInterestBp) / 10000);
    if (interest) changeStat(ctx, p, 'savings', interest, 'interest');
  }

  for (const a of c.assets) { // 6
    const r = rng(s.seed, ctx.salt, w, 'asset', a.id);
    const o = a.weeklyMove[pickIndex(r, a.weeklyMove.map((x) => x.weight))]!;
    for (const e of o.effects) if ('assetPrice' in e) applyAssetPrice(ctx, e.assetPrice, e.pct);
  }

  for (const a of [...s.world.active]) { // 7
    if (a.until === w) emit(ctx, { e: 'modifier-ended', event: a.event });
  }
  s.world.active = s.world.active.filter((a) => a.until !== w);

  worldEvent(ctx); // 8

  for (const p of order) { // 9
    if (s.config.personalEventPct > 0 && ix.pool.has('personal')) {
      const r = rng(s.seed, ctx.salt, w, 'weekend', p.id, 'personal');
      if (chance(r, s.config.personalEventPct)) {
        const ev = drawFromPool(ctx, 'personal', r);
        if (ev) applyPoolEvent(ctx, ev, p, r);
      }
    }
    const h = ix.housing.get(p.housing);
    if (h?.eventPool && h.eventChancePct !== undefined) {
      const r = rng(s.seed, ctx.salt, w, 'weekend', p.id, h.eventPool);
      if (chance(r, h.eventChancePct)) {
        const ev = drawFromPool(ctx, h.eventPool, r);
        if (ev) applyPoolEvent(ctx, ev, p, r);
      }
    }
  }

  if (s.config.core) coreWeekend(ctx, order); // 9b

  for (const p of order) { // 10
    for (const [f, until] of Object.entries(p.flags)) if (until === w) delete p.flags[f];
  }

  for (const p of order) { // 11
    if (s.config.core) { // goals have to hold now: last week's can be lost again
      const now = p.goals.filter((g) => holdsAll(ix, s, p, ix.goal.get(g)?.target));
      for (const g of p.goals) {
        const had = p.met.includes(g), has = now.includes(g);
        if (had !== has) emit(ctx, { e: has ? 'goal-met' : 'goal-lost', goal: g }, p.id);
      }
      p.met = now;
      continue;
    }
    for (const g of p.goals) {
      if (!p.met.includes(g) && holdsAll(ix, s, p, ix.goal.get(g)?.target)) {
        p.met.push(g);
        emit(ctx, { e: 'goal-met', goal: g }, p.id);
      }
    }
  }
  const rows = s.players.map((p) => ({ p, ...progress(ix, s, p), nw: netWorth(ix, s, p) }));
  let winners: string[] = [];
  const done = rows.filter((r) => r.p.goals.length > 0 && r.met === r.p.goals.length);
  const best = (xs: typeof rows, key: (r: (typeof rows)[number]) => number[]) => {
    const cmp = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return (a[i] as number) - (b[i] as number); return 0; };
    let top = xs[0] as (typeof rows)[number];
    for (const x of xs) if (cmp(key(x), key(top)) > 0) top = x;
    return xs.filter((x) => cmp(key(x), key(top)) === 0);
  };
  if (done.length) winners = best(done, (r) => [r.nw]).map((r) => r.p.id);
  else if (w >= s.config.maxWeeks) winners = best(rows, (r) => [r.met, r.points, r.nw]).map((r) => r.p.id);
  if (winners.length) {
    s.winners = s.players.filter((p) => winners.includes(p.id)).map((p) => p.id);
    emit(ctx, { e: 'game-won', winners: s.winners });
  } else if (rows.length > 1 && w >= s.config.catchUpFromWeek) { // 12
    let low = rows[0] as (typeof rows)[number];
    for (const r of rows) if (cmpProgress(r, low) < 0) low = r;
    const lows = rows.filter((r) => cmpProgress(r, low) === 0);
    if (lows.length < rows.length) {
      for (const r of order.map((p) => lows.find((l) => l.p === p)).filter((x) => !!x)) {
        const p = (r as (typeof rows)[number]).p;
        const cfg = s.config;
        const credits = Math.max(0, Math.min(cfg.catchUpCredits, cfg.catchUpCreditCap - p.freeClasses));
        p.freeClasses += credits;
        const nudges = nudgesFor(ix, s, p);
        for (const nudge of nudges) {
          if ('stat' in nudge) changeStat(ctx, p, nudge.stat, nudge.delta, 'catch-up');
          else {
            const k = ix.course.get(nudge.course);
            p.courses[nudge.course] = Math.min(k?.classesNeeded ?? 0, (p.courses[nudge.course] ?? 0) + cfg.catchUpClasses);
            if (k && courseComplete(ix, p, k.id)) emit(ctx, { e: 'course-done', course: k.id }, p.id);
          }
        }
        changeStat(ctx, p, 'cash', cfg.catchUpCash, 'catch-up');
        changeStat(ctx, p, 'vibes', cfg.catchUpVibes, 'catch-up');
        emit(ctx, { e: 'catch-up', credits, nudges, cash: cfg.catchUpCash, vibes: cfg.catchUpVibes }, p.id);
      }
    }
  }

  for (const p of order) { // 13: after the underdog bonus, so it never announces a burnout that won't happen
    const low = p.stats.vibes < s.config.burnoutThreshold;
    if (low !== p.burnout) emit(ctx, { e: 'burnout', on: low }, p.id);
  }
  const nw: Record<string, number> = {};
  for (const p of s.players) nw[p.id] = netWorth(ix, s, p);
  emit(ctx, { e: 'week-summary', netWorth: nw });
  s.phase = winners.length ? 'game-over' : 'week-end';
  void tr;
}
