import type { Condition, Effect } from '@hustle/content';
import {
  blockedTags, ceilDiv, closedSet, courseComplete, gigsOff, hasItem, holdsAll, jobCap, jobNeeds, missingOutfit, pct, sumMod, travelHours, wagePctFor,
} from './core';
import { applyEffects, changeStat, emit, type Ctx } from './effects';
import { pickIndex, rng, type Rng } from './rng';
import type { Odds, PlanStep, PlayerState, Why } from './types';

export type StepOut = { ok: true; hours: number; travel: number; at: string; rolls?: Odds[][]; free?: true; short?: true } | { ok: false; why: Why };

interface Prep {
  loc: string; work: number;
  closedX?: boolean; limitKey?: string; limit?: number; onceKey?: string;
  unenrolled?: boolean; unq?: boolean; full?: boolean; broke?: boolean; free?: boolean;
  rolls?: Odds[][]; act?: { action: string; arg?: string; module?: number; of?: number };
  /** Can be cut short to the hours left (a shift). */
  flex?: true;
  /** `part` = share of the full job done: `of` is the full length in this player's hours. */
  run: (r: Rng, hour: number, part: { did: number; of: number }) => void;
}
type PrepResult = { fail: Why } | Prep;
const INVALID: PrepResult = { fail: 'invalid' };
const noop = () => {};

const oddsOf = (os: { weight: number; text?: { spicy: string; mild?: string } }[]): Odds[] => {
  const of = os.reduce((a, o) => a + o.weight, 0);
  return os.map((o) => ({ weight: o.weight, of, ...(o.text ? { text: o.text } : {}) }));
};
const rollGroups = (effects: Effect[]): Odds[][] => effects.flatMap((e) => ('roll' in e ? [oddsOf(e.roll)] : []));
const use = (p: PlayerState, key: string) => { p.used[key] = (p.used[key] ?? 0) + 1; };

function prep(ctx: Ctx, p: PlayerState, step: PlanStep): PrepResult {
  const { ix, s } = ctx;
  const gigOff = gigsOff(ix, s);
  const blocked = blockedTags(ix, s);

  if (step.do === 'go') return ix.loc.has(step.to) ? { loc: step.to, work: 0, run: noop } : INVALID;

  if (step.do === 'interact') {
    const it = ix.inter.get(step.interaction);
    const target = s.players.find((x) => x.id === step.target);
    if (!it || it.kind !== 'sabotage' || !target || target.id === p.id) return INVALID;
    return {
      loc: it.location, work: it.hours, limitKey: it.id, limit: 1, onceKey: `@hit:${target.id}`, unq: !holdsAll(ix, s, p, it.requires),
      broke: p.stats.cash < (it.cost ?? 0),
      run(r, hour) {
        if (it.cost) changeStat(ctx, p, 'cash', -it.cost, it.id, hour);
        const blockedByItem = !!it.counteredBy && hasItem(target, it.counteredBy);
        emit(ctx, { e: 'interacted', interaction: it.id, target: target.id, blocked: blockedByItem }, p.id, hour);
        use(p, it.id);
        use(p, `@hit:${target.id}`);
        if (!blockedByItem) {
          applyEffects(ctx, p, it.selfEffects, it.id, r, hour);
          applyEffects(ctx, target, it.targetEffects, it.id, r, hour);
        }
      },
    };
  }

  const atOk = (loc: string | undefined): loc is string => loc !== undefined && (step.at === undefined || step.at === loc);
  const arg = step.arg;
  const qty = step.qty;

  switch (step.action) {
    case 'work-shift': {
      const job = p.job ? ix.job.get(p.job) : undefined;
      if (!job) return { fail: 'unqualified' };
      if (!atOk(job.location)) return INVALID;
      return {
        loc: job.location, work: job.shiftHours, flex: true, act: { action: 'work-shift' }, unq: missingOutfit(ix, p, job) !== undefined, // no outfit, no shift
        run(_r, hour, { did, of }) {
          const share = (n: number): number => Math.trunc((n * did) / of) || 0; // a short shift pays, teaches and tires in proportion
          let pay = job.wage * (job.paidHours ?? job.shiftHours);
          pay += pct(pay, wagePctFor(ix, s, job.id));
          const core = s.config.core, earned = share(pay);
          const docked = core && p.owed ? Math.min(p.owed, pct(earned, core.dockPct)) : 0; // rent owed comes off the top
          changeStat(ctx, p, 'cash', earned - docked, 'work-shift', hour);
          if (docked) { p.owed = p.owed! - docked; emit(ctx, { e: 'rent-docked', amount: docked, owed: p.owed }, p.id, hour); }
          if (core) { // turning up is what counts, for however long
            if (p.stats.experience < jobCap(ix, s, p, job, 'experience')) changeStat(ctx, p, 'experience', job.xpPerShift, 'work-shift', hour);
            if ((p.stats.reliability ?? 0) < jobCap(ix, s, p, job, 'reliability')) changeStat(ctx, p, 'reliability', 1, 'work-shift', hour);
          } else changeStat(ctx, p, 'experience', share(job.xpPerShift), 'work-shift', hour);
          changeStat(ctx, p, 'vibes', share(job.vibesPerShift), 'work-shift', hour);
          use(p, 'work-shift');
        },
      };
    }
    case 'apply-job': {
      const job = arg ? ix.job.get(arg) : undefined;
      if (!job || p.job === job.id) return INVALID;
      // valid at the job's own workplace or at the job centre; no `at` keeps the workplace
      const hub = ix.loc.has(ctx.c.config.jobCentre) ? ctx.c.config.jobCentre : undefined;
      if (!(step.at === undefined || step.at === job.location || step.at === hub)) return INVALID;
      return {
        loc: step.at ?? job.location, work: s.config.core?.applyHours ?? 1, act: { action: 'apply-job', arg: job.id },
        unq: !holdsAll(ix, s, p, jobNeeds(s, job)),
        full: (s.jobs[job.id]?.filled.length ?? 0) >= job.openings,
        run(_r, hour) {
          if (p.job) { const old = s.jobs[p.job]; if (old) old.filled = old.filled.filter((x) => x !== p.id); }
          s.jobs[job.id]?.filled.push(p.id);
          p.job = job.id; p.idleWeeks = 0;
          if (p.rut) p.rut = { ...p.rut, job: 0 };
          emit(ctx, { e: 'hired', job: job.id }, p.id, hour);
          if (s.config.core) changeStat(ctx, p, 'vibes', s.config.core.hiredVibes, 'hired', hour);
        },
      };
    }
    case 'enrol': {
      const c = arg ? ix.course.get(arg) : undefined, fee = c && ix.loc.get(c.location)?.enrolFee;
      if (!c || fee === undefined || !atOk(c.location) || p.enrolled.includes(c.id) || courseComplete(ix, p, c.id)) return INVALID;
      return {
        loc: c.location, work: 0, act: { action: 'enrol', arg: c.id }, unq: !holdsAll(ix, s, p, c.requires), broke: p.stats.cash < fee,
        run(_r, hour) {
          if (fee) changeStat(ctx, p, 'cash', -fee, 'enrol', hour);
          p.enrolled.push(c.id);
        },
      };
    }
    case 'take-class': {
      const c = arg ? ix.course.get(arg) : undefined;
      if (!c || !atOk(c.location) || courseComplete(ix, p, c.id)) return INVALID;
      const free = c.cost > 0 && (p.freeClasses ?? 0) > 0; // a credit pays for one module
      const nth = (p.courses[c.id] ?? 0) + 1;
      return {
        loc: c.location, work: c.classHours, limitKey: c.id, ...(c.limitPerWeek ? { limit: c.limitPerWeek } : {}), act: { action: 'take-class', arg: c.id, module: nth, of: c.classesNeeded },
        unenrolled: ix.loc.get(c.location)?.enrolFee !== undefined && !p.enrolled.includes(c.id),
        unq: !holdsAll(ix, s, p, c.requires), broke: !free && p.stats.cash < c.cost, free,
        run(_r, hour) {
          if (free) { p.freeClasses -= 1; emit(ctx, { e: 'free-class-used', course: c.id, saved: c.cost }, p.id, hour); }
          else if (c.cost) changeStat(ctx, p, 'cash', -c.cost, c.id, hour);
          p.courses[c.id] = nth;
          use(p, c.id);
          if (courseComplete(ix, p, c.id)) {
            emit(ctx, { e: 'course-done', course: c.id }, p.id, hour);
            const core = s.config.core;
            if (core) { changeStat(ctx, p, 'vibes', core.courseVibes, c.id, hour); changeStat(ctx, p, 'reliability', core.courseReliability, c.id, hour); }
          }
        },
      };
    }
    case 'buy-item': {
      const it = arg ? ix.item.get(arg) : undefined;
      const at = it ? ix.shopAt.get(it.id) : undefined;
      const held = it && p.items.find((i) => i.id === it.id);
      const worn = held?.weeksLeft !== undefined && held.weeksLeft <= s.config.wearWarnWeeks;
      if (!it || !atOk(at) || (held && !worn)) return INVALID;
      const food = (it.consumable?.effects ?? []).reduce((a, e) => a + ('groceries' in e ? e.groceries : 0), 0);
      return {
        loc: at, work: 0, act: { action: 'buy-item', arg: it.id }, broke: p.stats.cash < it.price,
        ...(it.limitPerWeek ? { limitKey: `@buy:${it.id}`, limit: it.limitPerWeek } : {}),
        ...(food > 0 && p.groceries + food > s.config.foodWeeks ? { limitKey: '@food', limit: 0 } : {}), // no more room
        run(r, hour) {
          changeStat(ctx, p, 'cash', -it.price, it.id, hour);
          if (it.limitPerWeek) use(p, `@buy:${it.id}`);
          applyEffects(ctx, p, [{ giveItem: it.id }], it.id, r, hour);
        },
      };
    }
    case 'sell-item': {
      const it = arg ? ix.item.get(arg) : undefined;
      if (!it || !atOk(ix.service.get('pawn')) || !hasItem(p, it.id)) return INVALID;
      return {
        loc: ix.service.get('pawn') as string, work: 0, act: { action: 'sell-item', arg: it.id },
        run(r, hour) {
          changeStat(ctx, p, 'cash', it.resale, it.id, hour);
          applyEffects(ctx, p, [{ takeItem: it.id }], it.id, r, hour);
        },
      };
    }
    case 'deposit':
    case 'withdraw': {
      const at = ix.service.get('bank');
      if (!atOk(at) || qty === undefined || qty <= 0) return INVALID;
      const dep = step.action === 'deposit';
      return {
        loc: at, work: 0, act: { action: step.action }, broke: dep ? p.stats.cash < qty : p.stats.savings < qty,
        run(_r, hour) {
          changeStat(ctx, p, 'cash', dep ? -qty : qty, step.action, hour);
          changeStat(ctx, p, 'savings', dep ? qty : -qty, step.action, hour);
        },
      };
    }
    case 'trade-asset': {
      const a = arg ? ix.asset.get(arg) : undefined;
      const at = ix.service.get('exchange');
      if (!a || !atOk(at) || qty === undefined || qty === 0) return INVALID;
      const price = s.assets[a.id]?.price ?? 0;
      const value = price * Math.abs(qty);
      const fee = pct(value, s.config.assetFeePct);
      return {
        loc: at, work: 0, act: { action: 'trade-asset', arg: a.id },
        broke: qty > 0 ? p.stats.cash < value + fee : (p.holdings[a.id] ?? 0) < -qty,
        run(_r, hour) {
          changeStat(ctx, p, 'cash', qty > 0 ? -(value + fee) : value - fee, a.id, hour);
          const n = (p.holdings[a.id] ?? 0) + qty;
          if (n === 0) delete p.holdings[a.id]; else p.holdings[a.id] = n;
        },
      };
    }
    case 'move-in': {
      const h = arg ? ix.housing.get(arg) : undefined;
      const at = ix.service.get('lettings');
      if (!h || !atOk(at) || h.id === p.housing) return INVALID;
      return {
        loc: at, work: 2, act: { action: 'move-in', arg: h.id }, broke: p.stats.cash < h.deposit,
        run(_r, hour) {
          const old = ix.housing.get(p.housing);
          changeStat(ctx, p, 'cash', -h.deposit, h.id, hour);
          if (old?.equity) changeStat(ctx, p, 'cash', old.equity, old.id, hour);
          p.housing = h.id;
        },
      };
    }
    case 'gig': {
      const g = arg ? ix.gig.get(arg) : undefined;
      if (!g || !atOk(p.location)) return INVALID;
      return {
        loc: p.location, work: g.hours, closedX: gigOff, limitKey: g.id, limit: g.limitPerWeek,
        act: { action: 'gig', arg: g.id }, unq: !holdsAll(ix, s, p, g.requires), rolls: [oddsOf(g.surge)],
        run(r, hour) {
          let surgePct = 100;
          if (!ctx.dry) {
            const k = pickIndex(r, g.surge.map((x) => x.weight));
            const sg = g.surge[k]!;
            surgePct = sg.pct;
            if (sg.text) emit(ctx, { e: 'rolled', outcome: k, text: sg.text }, p.id, hour);
          }
          let pay = pct(g.basePay, surgePct);
          pay += pct(pay, sumMod(ix, s, 'gigPayPct'));
          changeStat(ctx, p, 'cash', pay, g.id, hour);
          if (g.vibes) changeStat(ctx, p, 'vibes', g.vibes, g.id, hour);
          if (g.xp) changeStat(ctx, p, 'experience', g.xp, g.id, hour);
          use(p, g.id);
        },
      };
    }
    default: {
      const a = ix.action.get(step.action);
      if (!a || !atOk(a.at)) return INVALID;
      const d = a.def;
      return {
        loc: a.at, work: d.hours, closedX: (d.tags ?? []).some((t) => blocked.has(t)), limitKey: d.id, limit: d.limitPerWeek,
        act: { action: d.id }, unq: !holdsAll(ix, s, p, d.requires as Condition[] | undefined), broke: p.stats.cash < (d.cost ?? 0),
        rolls: rollGroups(d.effects),
        run(r, hour) {
          if (d.cost) changeStat(ctx, p, 'cash', -d.cost, d.id, hour);
          applyEffects(ctx, p, d.effects, d.id, r, hour);
          use(p, d.id);
          if (ix.counted.has(d.id)) p.did[d.id] = (p.did[d.id] ?? 0) + 1;
        },
      };
    }
  }
}

/**
 * Check (and, with exec, run) one plan step for player p whose clock reads `clock`.
 * Fail → emits step-failed, costs 0 hours, the player stays put.
 */
export function runStep(ctx: Ctx, p: PlayerState, step: PlanStep, idx: number, clock: number, exec = true): StepOut {
  const { ix, s } = ctx;
  const fail = (why: Why): StepOut => {
    if (exec) emit(ctx, { e: 'step-failed', step: idx, why }, p.id, clock);
    return { ok: false, why };
  };
  const pr = prep(ctx, p, step);
  if ('fail' in pr) return fail(pr.fail);
  if (closedSet(ix, s).has(pr.loc) || pr.closedX) return fail('closed');
  if (pr.limitKey !== undefined && pr.limit !== undefined && (p.used[pr.limitKey] ?? 0) >= pr.limit) return fail('limit');
  if (pr.onceKey !== undefined && (p.used[pr.onceKey] ?? 0) >= 1) return fail('limit');
  if (pr.unq) return fail('unqualified');
  if (pr.unenrolled) return fail('not-enrolled');
  if (pr.full) return fail('job-full');
  if (pr.broke) return fail('broke');
  const travel = pr.loc === p.location ? 0 : travelHours(ix, s, p, pr.loc);
  const full = p.burnout && pr.work > 0 ? ceilDiv(pr.work * s.config.burnoutHoursPct, 100) : pr.work;
  const room = p.hours - clock - travel;
  const short = !!pr.flex && room >= 1 && room < full;
  const work = short ? room : full;
  const hours = travel + work;
  if (clock + hours > p.hours) return fail('no-time');
  const out: StepOut = { ok: true, hours, travel, at: pr.loc, ...(pr.rolls ? { rolls: pr.rolls } : {}), ...(pr.free ? { free: true as const } : {}), ...(short ? { short: true as const } : {}) };
  if (!exec) return out;
  if (pr.loc !== p.location) {
    emit(ctx, { e: 'moved', from: p.location, to: pr.loc }, p.id, clock);
    p.location = pr.loc;
  }
  if (pr.act) emit(ctx, { e: 'action', action: pr.act.action, at: pr.loc, ...(pr.act.arg ? { arg: pr.act.arg } : {}), ...(short ? { short: work } : {}), ...(pr.act.of ? { module: pr.act.module, of: pr.act.of } : {}) }, p.id, clock);
  const r = ctx.dry ? { next: () => 0 } : rng(s.seed, ctx.salt, s.week, 'step', p.id, idx);
  pr.run(r, clock, { did: work, of: full });
  return out;
}
