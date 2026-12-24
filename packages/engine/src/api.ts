import { content as bundled } from '@hustle/content';
import type { Condition, Content } from '@hustle/content';
import { botGoals, botPlan } from './bots';
import { canonical, clone, hashOf } from './canon';
import { clampVibes, holds, holdsAll, netWorth, priority, progress, sumMod } from './core';
import type { Ctx } from './effects';
import { emit } from './effects';
import { ixOf, type Ix } from './ix';
import { MAX_ACTS, isPlan, isStep } from './plan';
import { rng } from './rng';
import { grantHeadStart, larder, runPlans, ruts, startWeek, takeStep, weekEnd } from './resolve';
import { derivedSalt, derivedSaltFor } from './salt';
import { runStep } from './steps';
import type {
  BotLevel, Command, CreateOpts, EngineError, GameEvent, GameState, Id, Outlook, PlanPreview, PlanStep, PlayerState, PlayerView,
  StepPreview,
} from './types';

const LEVELS = ['autopilot', 'easy', 'sharp'];
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const DEAL_ID = /^[A-Za-z0-9_-]{1,64}$/;
const SALT = /^[0-9a-f]{16}$/;
const PLAYER_ID = /^[A-Za-z0-9_-]{1,32}$/;
/** Ids that can never be seats: names living on Object.prototype (`constructor`, `__proto__`, …) and the viewer 'spectator'. */
const reserved = (id: string): boolean => id === 'spectator' || id in Object.prototype;
const HEAD_KEYS = ['cash', 'vibes', 'clout', 'experience', 'freeClasses'];
const has = (o: object, k: string): boolean => Object.hasOwn(o, k);

// ---------------------------------------------------------------- creation
function offerFor(c: Content, goalOffer: number, goalKeep: number, seed: string, p: string): Id[] {
  for (let attempt = 0; ; attempt++) {
    const r = rng(seed, '', 0, 'goals', p, attempt);
    const pool = c.goals.map((g) => g.id);
    const offer: Id[] = [];
    for (let k = 0; k < goalOffer; k++) offer.push(pool.splice(r.next() % pool.length, 1)[0] as Id);
    const fams = new Set<string>();
    let free = 0;
    for (const id of offer) {
      const f = c.goals.find((g) => g.id === id)?.family;
      if (f) fams.add(f); else free++;
    }
    if (free + fams.size >= goalKeep) return offer;
    if (attempt > 10_000) throw new Error('content admits no family-legal goal offer');
  }
}

export function createGame(c: Content, opts: CreateOpts): GameState {
  const ix = ixOf(c);
  if (!isStr(opts.seed) || opts.seed.includes('|')) throw new Error('seed must be a non-empty string without "|"');
  if (opts.mode !== 'simultaneous' && opts.mode !== 'sequential') throw new Error('bad mode');
  if (opts.players.length < 1 || opts.players.length > 6) throw new Error('1–6 players');
  const config = { ...c.config, ...(opts.config ?? {}) };
  for (const [k, v] of [...Object.entries(config), ...Object.entries({ ...config.core, ...config.core?.goals }), ...Object.values(config.core?.rut ?? {}).flatMap((r) => Object.entries(r)), ...Object.entries(config.core?.address ?? {})]) if (k !== 'headStart' && k !== 'jobCentre' && k !== 'core' && k !== 'goals' && k !== 'rut' && k !== 'address' && !Number.isSafeInteger(v)) throw new Error(`config.${k} must be an integer`);
  for (const [d, grant] of Object.entries(config.headStart ?? {})) {
    if (!(['1', '2', '3'].includes(d) || c.goals.some((g) => g.id === d)) || !isObj(grant) || Object.entries(grant).some(([k, v]) => (k === 'courses' ? !Array.isArray(v) || !v.every((x) => ix.course.has(x as Id)) : !HEAD_KEYS.includes(k) || !Number.isSafeInteger(v) || (v as number) < 0))) throw new Error(`config.headStart.${d} is not a valid grant`);
  }
  if (config.goalOffer > c.goals.length || config.goalKeep > config.goalOffer) throw new Error('bad goalOffer/goalKeep');
  const ids = new Set<string>();
  const players: PlayerState[] = opts.players.map((o) => {
    if (!isStr(o.id) || !PLAYER_ID.test(o.id) || reserved(o.id) || ids.has(o.id)) throw new Error(`bad or duplicate player id ${String(o.id)}`);
    ids.add(o.id);
    return {
      id: o.id, name: o.name, avatar: o.avatar, ...(o.bot ? { bot: o.bot } : {}),
      location: ix.tier1.homeLocation,
      stats: { cash: config.startCash, savings: 0, vibes: config.startVibes, clout: 0, experience: config.core?.startExperience ?? 0, ...(config.core ? { reliability: config.core.startReliability } : {}) },
      ...(config.core ? { owed: 0 } : {}),
      idleWeeks: 0, housing: ix.tier1.id, items: [], courses: {}, holdings: {},
      offered: offerFor(c, config.goalOffer, config.goalKeep, opts.seed, o.id), goals: [], met: [], flags: {},
      hours: config.hoursPerWeek, clock: 0, acts: 0, burnout: false, owedHours: 0, freeClasses: 0, enrolled: [], used: {},
      ate: false, groceries: 0, hungry: false, sick: false, did: {},
    };
  });
  const s: GameState = {
    v: 3, seed: opts.seed, mode: opts.mode, week: 0, phase: 'goal-draft', config, players,
    jobs: Object.fromEntries(c.jobs.map((j) => [j.id, { filled: [] }])),
    assets: Object.fromEntries(c.assets.map((a) => [a.id, { price: a.startPrice }])),
    world: { active: [] }, pending: { plans: {}, deals: [] },
    pools: Object.fromEntries([...ix.pool.keys()].map((k) => [k, { drawn: [] }])),
  };
  const ctx: Ctx = { c, ix, s, ev: [], salt: '', dry: false };
  if (allGoals(s)) for (const p of s.players) p.goals = c.goals.map((g) => g.id);
  else for (const p of s.players) if (p.bot) { p.goals = botGoals(s, p.id, c); grantHeadStart(ctx, p); }
  finishDraft(ctx);
  return s;
}

function finishDraft(ctx: Ctx): void {
  const { s } = ctx;
  if (s.phase !== 'goal-draft' || s.players.some((p) => p.goals.length === 0)) return;
  s.week = 1;
  startWeek(ctx);
}

// ---------------------------------------------------------------- validation
export function validate(state: GameState, cmd: Command, c: Content = bundled): EngineError | null {
  const e = (why: EngineError['why'], detail: string): EngineError => ({ why, detail });
  if (!isObj(cmd) || typeof (cmd as { t?: unknown }).t !== 'string') return e('shape', 'not a command');
  const x = cmd as unknown as Record<string, unknown>;
  const ix = ixOf(c);
  const seat = (id: unknown) => state.players.find((p) => p.id === id);
  const planning = () => (state.phase === 'planning' ? null : e('phase', `needs planning, is ${state.phase}`));

  switch (x.t) {
    case 'pick-goals': {
      if (!isStr(x.p) || !Array.isArray(x.goals) || !x.goals.every(isStr)) return e('shape', 'pick-goals');
      if (state.phase !== 'goal-draft') return e('phase', 'needs goal-draft');
      const me = seat(x.p);
      if (!me) return e('player', 'not seated');
      if (me.goals.length > 0) return e('rule', 'already picked');
      const goals = x.goals as string[];
      if (goals.length !== state.config.goalKeep || new Set(goals).size !== goals.length) return e('rule', 'wrong number of goals');
      if (!goals.every((g) => me.offered.includes(g))) return e('rule', 'goal not offered');
      const fams = goals.map((g) => ix.goal.get(g)?.family).filter((f) => f);
      if (new Set(fams).size !== fams.length) return e('rule', 'two goals share a family');
      return null;
    }
    case 'close-draft':
      return state.phase === 'goal-draft' ? null : e('phase', 'needs goal-draft');
    case 'propose-deal': {
      if (!isStr(x.p) || !isStr(x.deal) || !isStr(x.interaction) || !isStr(x.target) || !DEAL_ID.test(x.deal)) return e('shape', 'propose-deal');
      const bad = planning();
      if (bad) return bad;
      const me = seat(x.p), them = seat(x.target);
      if (!me || !them) return e('player', 'not seated');
      const it = ix.inter.get(x.interaction);
      if (!it || it.kind !== 'deal') return e('rule', 'not a deal interaction');
      if (me === them) return e('rule', 'self-target');
      if (!holdsAll(ix, state, me, it.requires) || !holdsAll(ix, state, them, it.requires)) return e('rule', 'requires not met');
      const ds = state.pending.deals;
      if (ds.some((d) => d.id === x.deal)) return e('rule', 'deal id taken');
      if (ds.some((d) => d.from === me.id && d.to === them.id && d.interaction === it.id && (d.status === 'open' || d.status === 'accepted'))) return e('rule', 'duplicate deal');
      return null;
    }
    case 'answer-deal': {
      if (!isStr(x.p) || !isStr(x.deal) || typeof x.accept !== 'boolean') return e('shape', 'answer-deal');
      const bad = planning();
      if (bad) return bad;
      if (!seat(x.p)) return e('player', 'not seated');
      const d = state.pending.deals.find((q) => q.id === x.deal);
      if (!d || d.status !== 'open' || d.to !== x.p) return e('rule', 'no such open deal for you');
      const n = (who: string) => state.pending.deals.filter((q) => q.status === 'accepted' && (q.from === who || q.to === who)).length;
      if (x.accept && (n(d.from) >= 2 || n(d.to) >= 2)) return e('rule', 'too many accepted deals');
      return null;
    }
    case 'act': case 'submit-plan': {
      if (!isStr(x.p) || !(x.t === 'act' ? isStep(x.step) : isPlan(x.plan))) return e('shape', x.t === 'act' ? 'step' : 'plan');
      const bad = planning();
      if (bad) return bad;
      const who = seat(x.p);
      if (!who) return e('player', 'not seated');
      if (x.t === 'act') {
        if (state.mode === 'simultaneous' && !SALT.test((x.salt as string) ?? '')) return e('shape', 'salt must be 16 hex chars');
        if (has(state.pending.plans, x.p)) return e('rule', 'already played this week');
        if (who.acts >= MAX_ACTS) return e('rule', 'too many steps this week');
      }
      if (state.mode === 'sequential') {
        if (has(state.pending.plans, x.p)) return e('rule', 'already played this week');
        for (const q of priority(state)) {
          if (q.id === x.p) break;
          if (!has(state.pending.plans, q.id) && !q.bot) return e('rule', `${q.id} goes first`);
        }
      }
      return null;
    }
    case 'close-week': {
      if (x.salt !== undefined && typeof x.salt !== 'string') return e('shape', 'salt');
      const bad = planning();
      if (bad) return bad;
      if (state.mode === 'simultaneous' && !SALT.test((x.salt as string) ?? '')) return e('shape', 'salt must be 16 hex chars');
      return null;
    }
    case 'next-week':
      return state.phase === 'week-end' ? null : e('phase', 'needs week-end');
    case 'set-bot': {
      if (!isStr(x.p) || !(x.bot === null || (typeof x.bot === 'string' && LEVELS.includes(x.bot)))) return e('shape', 'set-bot');
      return seat(x.p) ? null : e('player', 'not seated');
    }
    default:
      return e('shape', `unknown command ${String(x.t)}`);
  }
}

// ---------------------------------------------------------------- apply
/** Fill what states saved before v0.3.2 lack: players' `freeClasses` and the catch-up / head-start config keys (from `c`). Mutates and returns x. */
export function normalize(x: GameState, c: Content = bundled): GameState {
  for (const p of x.players) {
    if (!Number.isSafeInteger(p.freeClasses)) p.freeClasses = 0;
    if (!Array.isArray(p.enrolled)) { // before v0.5.0: 1-5 long classes a course, now 2-9 modules; passed stays passed
      p.enrolled = [];
      for (const [id, n] of Object.entries(p.courses)) {
        const k = c.courses.find((x) => x.id === id);
        if (!k || n <= 0) continue;
        p.courses[id] = Math.min(k.classesNeeded, Math.ceil(n * 2.25));
        if (c.locations.find((l) => l.id === k.location)?.enrolFee !== undefined) p.enrolled.push(id);
      }
    }
    for (const l of c.locations) if (p.enrolled.includes(l.id)) { // v0.5.0 charged once per school: what was started there stays paid for, an unused fee comes back
      const begun = c.courses.filter((k) => k.location === l.id && (p.courses[k.id] ?? 0) > 0).map((k) => k.id);
      p.enrolled = [...p.enrolled.filter((x) => x !== l.id), ...begun];
      if (!begun.length) p.stats.cash += l.enrolFee ?? 0;
    }
    if (!Number.isSafeInteger(p.clock)) { p.clock = 0; p.acts = 0; } // before v0.4.0
    if (!Number.isSafeInteger(p.groceries)) Object.assign(p, { ate: false, groceries: 0, hungry: false, sick: false, did: {} }); // before v0.3.9
  }
  const d = c.config as unknown as Record<string, unknown>, cf = x.config as unknown as Record<string, unknown>;
  for (const k of ['catchUpFromWeek', 'catchUpCredits', 'catchUpCreditCap', 'catchUpNudgePct', 'catchUpXp', 'catchUpClasses', 'catchUpNudges', 'catchUpCash', 'catchUpVibes', 'headStart',
    'hungerHours', 'hungerVibes', 'spoiledVibes', 'foodWeeks', 'doctorHungryPct', 'doctorSpoiledPct', 'doctorHours', 'doctorCost', 'doctorVibes', 'wearWarnWeeks']) {
    if (cf[k] === undefined) cf[k] = clone(d[k]);
  }
  return x;
}

export function apply(state: GameState, cmd: Command, c: Content = bundled): { state: GameState; events: GameEvent[] } {
  const err = validate(state, cmd, c);
  if (err) {
    const t = (cmd as { t?: unknown } | null)?.t;
    return { state, events: [{ week: state.week, e: 'cmd-rejected', cmd: typeof t === 'string' ? t.slice(0, 32) : '?', why: err.why }] };
  }
  const s = normalize(clone(state), c);
  const ctx: Ctx = { c, ix: ixOf(c), s, ev: [], salt: '', dry: false };
  const me = (id: string) => s.players.find((p) => p.id === id) as PlayerState;

  switch (cmd.t) {
    case 'pick-goals':
      me(cmd.p).goals = [...cmd.goals];
      grantHeadStart(ctx, me(cmd.p));
      finishDraft(ctx);
      break;
    case 'close-draft':
      for (const p of s.players) if (p.goals.length === 0) { p.goals = botGoals(s, p.id, c); grantHeadStart(ctx, p); }
      finishDraft(ctx);
      break;
    case 'propose-deal':
      s.pending.deals.push({ id: cmd.deal, interaction: cmd.interaction, from: cmd.p, to: cmd.target, status: 'open' });
      emit(ctx, { e: 'deal-offered', deal: cmd.deal }, cmd.p);
      break;
    case 'answer-deal': {
      const k = s.pending.deals.findIndex((d) => d.id === cmd.deal);
      const [d] = s.pending.deals.splice(k, 1);
      d!.status = cmd.accept ? 'accepted' : 'declined';
      // accepted deals settle in acceptance order, so an accepted deal moves to the back of the list
      if (cmd.accept) s.pending.deals.push(d!); else s.pending.deals.splice(k, 0, d!);
      emit(ctx, { e: 'deal-answered', deal: cmd.deal, accept: cmd.accept }, cmd.p);
      break;
    }
    case 'act':
      if (s.mode === 'simultaneous') ctx.salt = cmd.salt as string;
      else { ctx.salt = derivedSalt(s); botsBefore(ctx, cmd.p); }
      takeStep(ctx, me(cmd.p), clone(cmd.step));
      break;
    case 'submit-plan': {
      const plan = clone(cmd.plan); // never keep a reference to the caller's array
      if (s.mode === 'simultaneous') s.pending.plans[cmd.p] = plan;
      else {
        ctx.salt = derivedSalt(s);
        botsBefore(ctx, cmd.p);
        s.pending.plans[cmd.p] = plan;
        runPlans(ctx, new Map([[cmd.p, plan]]));
      }
      break;
    }
    case 'close-week':
      if (s.mode === 'simultaneous') {
        ctx.salt = cmd.salt as string;
        const plans = new Map<string, PlanStep[]>();
        for (const q of priority(s)) {
          const stored = has(s.pending.plans, q.id) ? s.pending.plans[q.id] : undefined;
          // out of time: someone who already did something keeps it at that; an empty chair gets the autopilot
          const plan = stored ?? (q.acts > 0 && !q.bot ? [] : botPlan(s, q.id, q.bot ?? 'autopilot', c, ctx.salt));
          s.pending.plans[q.id] = plan;
          plans.set(q.id, plan);
        }
        runPlans(ctx, plans);
      } else {
        ctx.salt = derivedSaltFor(s.seed, s.week);
        for (const q of priority(s)) if (!has(s.pending.plans, q.id)) { if (q.acts > 0 && !q.bot) s.pending.plans[q.id] = []; else playBot(ctx, q); }
      }
      weekEnd(ctx);
      break;
    case 'next-week':
      s.week += 1;
      startWeek(ctx);
      break;
    case 'set-bot':
      if (cmd.bot) me(cmd.p).bot = cmd.bot; else delete me(cmd.p).bot;
      if (s.phase === 'goal-draft' && cmd.bot && me(cmd.p).goals.length === 0) {
        me(cmd.p).goals = botGoals(s, cmd.p, c);
        grantHeadStart(ctx, me(cmd.p));
        finishDraft(ctx);
      }
      break;
  }
  return { state: s, events: ctx.ev };
}

/** Hot seat: engine bots ahead of `p` in the week's order play before `p` does anything. */
function botsBefore(ctx: Ctx, p: string): void {
  for (const q of priority(ctx.s)) {
    if (q.id === p) return;
    if (!has(ctx.s.pending.plans, q.id)) playBot(ctx, q);
  }
}

function playBot(ctx: Ctx, q: PlayerState): void {
  const plan = botPlan(ctx.s, q.id, q.bot ?? 'autopilot', ctx.c, ctx.salt);
  ctx.s.pending.plans[q.id] = plan;
  runPlans(ctx, new Map([[q.id, plan]]));
}

// ---------------------------------------------------------------- planning helpers
export function previewPlan(state: GameState, p: string, plan: PlanStep[], c: Content = bundled): PlanPreview {
  const me0 = state.players.find((q) => q.id === p);
  if (!me0) throw new Error(`unknown player ${p}`);
  if (!isPlan(plan)) return { valid: false, steps: [], hoursUsed: me0.clock, hoursLeft: me0.hours - me0.clock, cashAfter: me0.stats.cash, gigPay: 'base', outlook: outlook(ixOf(c), state, me0) };
  const s = normalize(clone(state), c);
  const ctx: Ctx = { c, ix: ixOf(c), s, ev: [], salt: '', dry: true };
  const me = s.players.find((q) => q.id === p) as PlayerState;
  const steps: StepPreview[] = [];
  let clock = me.clock;
  plan.forEach((step, i) => {
    const out = runStep(ctx, me, step, i, clock);
    if (out.ok) {
      steps.push({ i, startHour: clock, hours: out.hours, travel: out.travel, at: me.location, cashAfter: me.stats.cash, ...(out.rolls ? { rolls: out.rolls } : {}), ...(out.free ? { free: true as const } : {}), ...(out.short ? { short: true as const } : {}) });
      clock += out.hours;
    } else steps.push({ i, startHour: clock, hours: 0, travel: 0, at: me.location, cashAfter: me.stats.cash, fail: out.why });
  });
  return { valid: true, steps, hoursUsed: clock, hoursLeft: me.hours - clock, cashAfter: me.stats.cash, gigPay: 'base', outlook: outlook(ctx.ix, s, me) };
}

/** The certain part of the week end for a player whose plan has run: food, and vibes after home, belongings and hunger. */
function outlook(ix: Ix, s: GameState, me: PlayerState): Outlook {
  const m = larder(ix, me);
  let v = clampVibes(clampVibes(me.stats.vibes + (ix.housing.get(me.housing)?.vibesPerWeek ?? 0)) + sumMod(ix, s, 'vibesPerWeek'));
  for (const i of me.items) v = clampVibes(v + (ix.item.get(i.id)?.passive?.vibesPerWeek ?? 0));
  const stuck = ruts(ix, s, me).filter((r) => r.vibes).map(({ kind, vibes }) => ({ kind, vibes }));
  for (const r of stuck) v = clampVibes(v - r.vibes);
  if (m.spoils) v = clampVibes(v - s.config.spoiledVibes);
  if (m.food === 'hungry') v = clampVibes(v - s.config.hungerVibes);
  return { ...m, vibes: v, ...(stuck.length ? { ruts: stuck } : {}) };
}

/** Does player `p` meet one condition right now (for requirement ticks in the UI)? */
export function meets(state: GameState, p: string, cond: Condition, c: Content = bundled): boolean {
  const me = state.players.find((q) => q.id === p);
  if (!me) throw new Error(`unknown player ${p}`);
  return holds(ixOf(c), state, me, cond);
}

/** Steps that would succeed for p standing at `at` with `hourUsed` hours spent (state as it is now). */
export function legalSteps(state: GameState, p: string, at: Id, hourUsed: number, c: Content = bundled): PlanStep[] {
  const ix = ixOf(c);
  const real = state.players.find((q) => q.id === p);
  if (!real) throw new Error(`unknown player ${p}`);
  const me: PlayerState = { ...real, location: at };
  const ctx: Ctx = { c, ix, s: state, ev: [], salt: '', dry: true };
  const loc = ix.loc.get(at);
  const cands: PlanStep[] = [];
  const act = (action: string, arg?: string, qty?: number): void => {
    cands.push({ do: 'action', action, ...(arg ? { arg } : {}), ...(qty !== undefined ? { qty } : {}) });
  };
  for (const l of ix.locByRing) if (l.id !== at) cands.push({ do: 'go', to: l.id });
  if (loc) {
    if (me.job && ix.job.get(me.job)?.location === at) act('work-shift');
    for (const j of loc.jobs ?? []) act('apply-job', j);
    if (at === c.config.jobCentre) for (const j of c.jobs) if (j.location !== at) cands.push({ do: 'action', action: 'apply-job', at, arg: j.id });
    for (const k of loc.courses ?? []) { act('enrol', k); act('take-class', k); }
    for (const i of loc.shop ?? []) act('buy-item', i);
    if (loc.services?.includes('pawn')) for (const i of me.items) act('sell-item', i.id);
    if (loc.services?.includes('bank')) {
      if (me.stats.cash > 0) act('deposit', undefined, me.stats.cash);
      if (me.stats.savings > 0) act('withdraw', undefined, me.stats.savings);
    }
    if (loc.services?.includes('exchange')) {
      for (const a of c.assets) {
        act('trade-asset', a.id, 1);
        if ((me.holdings[a.id] ?? 0) > 0) act('trade-asset', a.id, -(me.holdings[a.id] as number));
      }
    }
    if (loc.services?.includes('lettings')) for (const h of c.housing) act('move-in', h.id);
    for (const a of loc.actions) act(a.id);
    for (const it of c.interactions) {
      if (it.kind === 'sabotage' && it.location === at) {
        for (const q of state.players) if (q.id !== p) cands.push({ do: 'interact', interaction: it.id, target: q.id });
      }
    }
  }
  for (const g of c.gigs) act('gig', g.id);
  return cands.filter((st) => runStep(ctx, me, st, 0, hourUsed, false).ok);
}

// ---------------------------------------------------------------- views
export function viewFor(state: GameState, viewer: string): PlayerView {
  const over = state.phase === 'game-over';
  const planning = state.phase === 'planning';
  const v = clone(state) as unknown as PlayerView;
  v.players = v.players.map((p) => {
    if (over || p.id === viewer) return p;
    if (allGoals(state)) return p; // everyone has the same goals: nothing to hide
    const { offered: _o, goals: _g, met: _m, ...rest } = p as PlayerState;
    return rest;
  });
  // plans are hidden only while the week is open (contract: "until WeekClosed")
  if (planning) v.pending.plans = has(v.pending.plans, viewer) ? { [viewer]: v.pending.plans[viewer] as PlanStep[] } : {};
  return v;
}
/** Every life goal is everyone's goal, so there is nothing to pick and nothing to hide. */
const allGoals = (s: GameState): boolean => !!s.config.core && s.config.goalKeep === s.config.goalOffer;
export function eventsFor(events: GameEvent[], viewer: string, c: Content = bundled): GameEvent[] {
  if (c.config.core) return events; // everyone has the same goals
  return events.map((e) => {
    if (e.e === 'goal-met' && e.p !== viewer) { const { goal: _g, ...rest } = e; return rest as GameEvent; }
    return e;
  });
}
export function scores(state: GameState, c: Content = bundled): { p: string; met: number; points: number; netWorth: number }[] {
  const ix = ixOf(c);
  return state.players.map((p) => ({ p: p.id, ...progress(ix, state, p), netWorth: netWorth(ix, state, p) }));
}

// ---------------------------------------------------------------- hashing / serialization
export const hashState = (s: GameState): string => hashOf(s);
export const rulesetHash = (c: Content): string => hashOf(c);
export const serialize = (s: GameState): string => canonical(s);
export function deserialize(str: string): GameState {
  const o = JSON.parse(str) as GameState;
  if (!isObj(o) || o.v !== 3 || !Array.isArray(o.players) || !isObj(o.pending) || !isObj(o.config)) throw new Error('corrupt state');
  return normalize(o);
}
export type { Ix, BotLevel };
