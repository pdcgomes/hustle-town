import { describe, expect, it } from 'vitest';
import { coreContent as C, CORE_LENGTHS } from '@hustle/content';
import {
  apply, createGame, eventsFor, holdsAll, ixOf, levelValue, previewPlan, scores, viewFor, type CreateOpts, type GameEvent, type GameState, type PlanStep, type PlayerState,
} from '../src';

const ix = ixOf(C), core = C.config.core!;
const act = (action: string, arg?: string): PlanStep => ({ do: 'action', action, ...(arg ? { arg } : {}) });
const W = act('work-shift');
const game = (over: Partial<CreateOpts> = {}): GameState => createGame(C, { seed: 'core', mode: 'simultaneous', players: [{ id: 'a', name: 'A', avatar: 'x' }, { id: 'b', name: 'B', avatar: 'y' }], ...over });
const set = (s: GameState, over: Partial<PlayerState>, stats: Partial<PlayerState['stats']> = {}): GameState =>
  ({ ...s, players: s.players.map((p) => (p.id === 'a' ? { ...p, ...over, stats: { ...p.stats, ...stats } } : p)) });
const A = (s: GameState): PlayerState => s.players[0]!;
const week = (s: GameState, plan: PlanStep[] = [], n = 1): { s: GameState; ev: GameEvent[] } => {
  for (const [p, x] of [['a', plan], ['b', []]] as [string, PlanStep[]][]) s = apply(s, { t: 'submit-plan', p, plan: x }, C).state;
  const r = apply(s, { t: 'close-week', salt: String(n).padStart(16, '0') }, C);
  return { s: r.state, ev: r.events.filter((e) => e.p === 'a' || e.e === 'game-won') };
};
const has = (ev: GameEvent[], e: string): boolean => ev.some((x) => x.e === e);

describe('core game: start', () => {
  it('everyone gets the same four goals, nothing to pick, and week 1 is open', () => {
    const s = game();
    expect(s.phase).toBe('planning');
    expect(s.week).toBe(1);
    for (const p of s.players) expect(p.goals).toEqual(C.goals.map((g) => g.id));
    expect(A(s).stats).toMatchObject({ cash: 200, reliability: 20, experience: 10 });
    expect(viewFor(s, 'b').players[0]!.goals).toHaveLength(4); // public
    expect(eventsFor([{ week: 1, e: 'goal-met', goal: 'core-money', p: 'a' }], 'b', C)[0]).toHaveProperty('goal');
  });
  it('a length sets how high the goals are', () => {
    const need = (l: 'quick' | 'long'): number => game({ config: CORE_LENGTHS[l] }).config.core!.goals.money;
    expect(need('quick')).toBeLessThan(core.goals.money);
    expect(need('long')).toBeGreaterThan(core.goals.money);
  });
  it('leaves the extras out', () => {
    expect([C.gigs, C.interactions].flat()).toEqual([]);
    expect(new Set(C.events.map((e) => e.pool))).toEqual(new Set(['weekend']));
    expect(JSON.stringify([C.jobs, C.locations, C.items])).not.toContain('"clout"');
  });
});

describe('core game: work', () => {
  it('a shift takes 6 hours, pays 8, and builds experience and reliability', () => {
    const s = set(game(), { job: 'stock-shelver', location: 'megamart' });
    const r = apply(s, { t: 'act', p: 'a', step: W, salt: '0'.repeat(16) }, C).state;
    expect(A(r).clock).toBe(6);
    expect(A(r).stats).toMatchObject({ cash: 200 + 88, experience: 11, reliability: 21 });
  });
  it('a job stops teaching at its own ceiling, and a course lifts it', () => {
    const at = (n: number, courses = {}): number => A(apply(set(game(), { job: 'stock-shelver', location: 'megamart', courses }, { reliability: n }), { t: 'act', p: 'a', step: W, salt: '0'.repeat(16) }, C).state).stats.reliability!;
    expect(at(core.room)).toBe(core.room);
    expect(at(core.room, { 'food-safety': 6 })).toBe(core.room + 1);
  });
  it('reliability fades every week; too low for the job and you are fired', () => {
    const job = ix.job.get('loan-officer')!, min = 35;
    expect(job.requires).toContainEqual({ stat: 'reliability', gte: min });
    const jobs = { ...game().jobs, 'loan-officer': { filled: ['a'] } };
    const ok = week({ ...set(game(), { job: job.id }, { reliability: min }), jobs });
    expect(A(ok.s).stats.reliability).toBe(min - core.reliabilityFade);
    expect(A(ok.s).job).toBe(job.id);
    const out = week({ ...set(game(), { job: job.id }, { reliability: min - 1 }), jobs });
    expect(out.ev).toContainEqual(expect.objectContaining({ e: 'fired', job: job.id, why: 'unreliable' }));
    expect(A(out.s).job).toBeUndefined();
    expect(out.s.jobs[job.id]!.filled).toEqual([]);
  });
});

describe('core game: rent', () => {
  it('Mum charges; what you cannot pay is owed with a fee, and cash never goes below zero', () => {
    const rent = ix.tier1.rent;
    expect(rent).toBeGreaterThan(0);
    const r = week(set(game(), {}, { cash: 40, savings: 10 }));
    expect(A(r.s).owed).toBe(rent - 50 + core.lateFee);
    expect(A(r.s).stats).toMatchObject({ cash: 0, savings: 0 });
    expect(r.ev).toContainEqual(expect.objectContaining({ e: 'rent-owed', short: rent - 50 }));
  });
  it('half of each shift goes to the debt until it is gone', () => {
    let s = set(game(), { job: 'stock-shelver', location: 'megamart', owed: 60 }, { cash: 0 });
    const go = (): void => { s = apply(s, { t: 'act', p: 'a', step: W, salt: '0'.repeat(16) }, C).state; };
    go(); expect(A(s)).toMatchObject({ owed: 16, stats: { cash: 44 } });
    go(); expect(A(s)).toMatchObject({ owed: 0, stats: { cash: 44 + 72 } });
    go(); expect(A(s).stats.cash).toBe(44 + 72 + 88);
  });
  it('the preview knows about docked pay', () => {
    const s = set(game(), { job: 'stock-shelver', location: 'megamart', owed: 60 }, { cash: 0 });
    expect(previewPlan(s, 'a', [W], C).cashAfter).toBe(44);
  });
  it('rent owed counts against the Money goal and net worth', () => {
    const s = set(game(), { owed: 150 });
    expect(levelValue(ix, s, A(s), 'money')).toBe(50);
    expect(scores(s, C)[0]!.netWorth).toBe(50);
  });
});

describe('core game: goals', () => {
  const g = core.goals;
  const courses = Object.fromEntries(C.courses.slice(0, g.education).map((k) => [k.id, k.classesNeeded]));
  const rich = (vibes = 90): GameState => set(game(), { job: 'stock-shelver', courses, ate: true }, { cash: g.money + 2000, vibes, reliability: g.career + 10 });
  it('all four at once wins, and they are checked after the weekend', () => {
    const r = week(rich());
    expect(r.s.phase).toBe('game-over');
    expect(r.s.winners).toEqual(['a']);
  });
  it('three is not enough', () => {
    const r = week(rich(g.vibes - 10));
    expect(r.s.phase).toBe('week-end');
    expect(A(r.s).met).toEqual(['core-money', 'core-education', 'core-career']);
  });
  it('a goal that slips is lost', () => {
    const one = week(rich(g.vibes - 10)).s;
    const next = apply(set(one, {}, { cash: 100 }), { t: 'next-week' }, C).state;
    const r = week(next, [], 2);
    expect(r.ev).toContainEqual(expect.objectContaining({ e: 'goal-lost', goal: 'core-money' }));
    expect(A(r.s).met).not.toContain('core-money');
  });
  it('Career needs a job, however reliable you are', () => {
    const s = rich();
    expect(levelValue(ix, s, A(s), 'career')).toBe(g.career + 10);
    expect(levelValue(ix, s, { ...A(s), job: undefined } as unknown as PlayerState, 'career')).toBe(0);
  });
});

describe('core game: courses and weekends', () => {
  it('enrol once, then classes are free; passing pays in vibes and reliability', () => {
    let s = set(game(), { location: 'polytechnic' });
    for (const step of [act('enrol', 'intro-adulting'), ...Array<PlanStep>(6).fill(act('take-class', 'intro-adulting'))]) s = apply(s, { t: 'act', p: 'a', step, salt: '0'.repeat(16) }, C).state;
    expect(A(s).clock).toBe(36);
    expect(A(s).stats).toMatchObject({ cash: 75, vibes: C.config.startVibes + core.courseVibes, reliability: 20 + core.courseReliability });
  });
  it('every weekend has a line, and never takes more than you have', () => {
    for (let n = 1; n < 30; n++) {
      const r = week(set(game(), { housing: 'x' }, { cash: 10 }), [], n);
      expect(r.ev.filter((e) => e.e === 'pool-event' && e.pool === 'weekend')).toHaveLength(1);
      expect(A(r.s).stats.cash).toBeGreaterThanOrEqual(0);
    }
  });
  it('running yourself down can end at the doctor\'s', () => {
    let seen = 0;
    for (let n = 1; n < 60; n++) seen += +week(set(game(), { ate: true }, { vibes: 5 }), [], n).ev.some((e) => e.e === 'doctor' && e.cause === 'run-down');
    expect(seen).toBeGreaterThan(5);
    expect(has(week(set(game(), { ate: true }, { vibes: 60 })).ev, 'doctor')).toBe(false);
  });
  it('every job can be reached and every goal set can be held', () => {
    const p = set(game(), { items: C.items.map((i) => ({ id: i.id })), courses: Object.fromEntries(C.courses.map((k) => [k.id, k.classesNeeded])) }, { experience: 90, reliability: 90 });
    for (const j of C.jobs) expect(holdsAll(ix, p, A(p), j.requires), j.id).toBe(true);
  });
});

describe('core game: stuck in a rut', () => {
  const rut = core.rut!, cost = (ev: GameEvent[], kind: string): number => ev.reduce((a, e) => a + (e.e === 'stat' && e.reason === `rut-${kind}` ? e.delta : 0), 0);
  const weeks = (s: GameState, n: number, each: (s: GameState, i: number) => GameState = (x) => x): GameEvent[][] => {
    const out: GameEvent[][] = [];
    for (let i = 1; i <= n; i++) {
      const r = week(each(set(s, {}, { vibes: 60, cash: 900, reliability: 50 }), i), [], i);
      out.push(r.ev); s = apply(r.s, { t: 'next-week' }, C).state;
    }
    return out;
  };
  it("Mum's: a warning in week 3, extra from week 4, nothing anywhere else", () => {
    const ev = weeks(game(), 5);
    expect(ev.map((e) => cost(e, 'home'))).toEqual([0, 0, 0, -rut.home.vibes, -rut.home.vibes]);
    expect(ev[2]).toContainEqual(expect.objectContaining({ e: 'rut', kind: 'home', weeks: 3, vibes: 0 }));
    expect(weeks(set(game(), { housing: 'roommate-room' }), 5).map((e) => cost(e, 'home'))).toEqual([0, 0, 0, 0, 0]);
  });
  it('a bottom job wears you down from week 4; a better one never does, and a new one starts the count again', () => {
    const job = (id: string) => (s: GameState): GameState => ({ ...set(s, { job: id, idleWeeks: 0 }), jobs: { ...s.jobs, [id]: { filled: ['a'] } } });
    expect(weeks(game(), 5, job('stock-shelver')).map((e) => cost(e, 'job'))).toEqual([0, 0, 0, -rut.job.vibes, -rut.job.vibes]);
    expect(weeks(game(), 5, job('loan-officer')).map((e) => cost(e, 'job'))).toEqual([0, 0, 0, 0, 0]);
    const other = C.jobs.find((j) => j.tier === 1 && j.id !== 'stock-shelver' && !j.requires.length)!;
    const s = set(game(), { job: 'stock-shelver', location: other.location, rut: { home: 5, job: 5, meals: 0 } });
    expect(A(apply(s, { t: 'act', p: 'a', step: act('apply-job', other.id), salt: '0'.repeat(16) }, C).state).rut).toEqual({ home: 5, job: 0, meals: 0 });
  });
  it('takeaway: the first week is free, groceries in a fridge end it, going hungry does not', () => {
    const ate = (on: number[]) => (s: GameState, i: number): GameState => set(s, { ate: on.includes(i) });
    expect(weeks(game(), 3, ate([1, 2, 3])).map((e) => cost(e, 'meals'))).toEqual([0, -rut.meals.vibes, -rut.meals.vibes]);
    expect(weeks(game(), 3, ate([1, 3])).map((e) => cost(e, 'meals'))).toEqual([0, 0, -rut.meals.vibes]);
    const stocked = (s: GameState, i: number): GameState => (i === 2 ? set(s, { groceries: 2, items: [{ id: 'mini-fridge' }] }) : set(s, { ate: true, groceries: 0 }));
    expect(weeks(game(), 3, stocked).map((e) => cost(e, 'meals'))).toEqual([0, 0, 0]);
  });
  it('the week outlook counts it, and a game saved before the rule still plays', () => {
    const s = set(game(), { ate: true, rut: { home: 3, job: 0, meals: 1 } }, { vibes: 50 });
    const o = previewPlan(s, 'a', [], C).outlook;
    expect(o.ruts).toEqual([{ kind: 'home', vibes: rut.home.vibes }, { kind: 'meals', vibes: rut.meals.vibes }]);
    expect(o.vibes).toBe(50 + ix.housing.get('moms-basement')!.vibesPerWeek - rut.home.vibes - rut.meals.vibes);
    const { rut: _gone, ...old } = core;
    expect(weeks(game({ config: { core: old } }), 5).map((e) => cost(e, 'home'))).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('core game: a ladder worth climbing', () => {
  const salt = '0'.repeat(16), pass = Object.fromEntries(C.courses.map((k) => [k.id, k.classesNeeded]));
  const ready = (over: object = {}, config = {}): GameState => set(game({ config }), { location: 'bank-of-mild-regret', courses: pass, items: [{ id: 'interview-outfit' }, { id: 'power-suit' }], ...over }, { reliability: 60, experience: 60, cash: 900 });
  const apply1 = (s: GameState, job: string): string | undefined => { const r = apply(s, { t: 'act', p: 'a', step: act('apply-job', job), salt }, C); const f = r.events.find((e) => e.e === 'step-failed'); return f && 'why' in f ? f.why : A(r.state).job ?? undefined; };
  it("better jobs want a proper address: not Mum's for tier 4, a studio for the top", () => {
    expect(apply1(ready(), 'bank-teller')).toBe('bank-teller');
    expect(apply1(ready(), 'loan-officer')).toBe('unqualified');
    expect(apply1(ready({ housing: 'roommate-room' }), 'loan-officer')).toBe('loan-officer');
    expect(apply1(ready({ housing: 'roommate-room' }), 'vp-of-regret')).toBe('unqualified');
    expect(apply1(ready({ housing: 'studio-flat' }), 'vp-of-regret')).toBe('vp-of-regret');
    expect(apply1(ready({ housing: 'roommate-room' }, CORE_LENGTHS.quick), 'vp-of-regret')).toBe('vp-of-regret');
  });
  it('is only asked when hiring, and a game saved before the rule never asks', () => {
    const s = { ...ready({ job: 'loan-officer', housing: 'moms-basement' }), jobs: { ...game().jobs, 'loan-officer': { filled: ['a'] } } };
    expect(A(week(s, [act('work-shift')]).s).job).toBe('loan-officer');
    const { address: _gone, ...old } = core;
    expect(apply1(ready({}, { core: old }), 'vp-of-regret')).toBe('vp-of-regret');
  });
  it('each step up pays more than the last, and from tier 4 every job hires two', () => {
    const pay = (t: number): number[] => C.jobs.filter((j) => j.tier === t).map((j) => j.wage);
    for (const t of [1, 2, 3, 4, 5]) expect(Math.max(...pay(t)), `tier ${t}`).toBeLessThanOrEqual(Math.min(...pay(t + 1)));
    for (const j of C.jobs) if (j.tier >= 4) expect(j.openings, j.id).toBe(2);
  });
  it('two kombucha shots a week, two more the week after', () => {
    let s = set(game(), { location: 'kombucha-loft' }, { cash: 900, vibes: 20 });
    const shot = (): string | undefined => { const r = apply(s, { t: 'act', p: 'a', step: act('buy-item', 'kombucha-shot'), salt }, C); s = r.state; const f = r.events.find((e) => e.e === 'step-failed'); return f && 'why' in f ? f.why : undefined; };
    expect([shot(), shot(), shot()]).toEqual([undefined, undefined, 'limit']);
    expect(A(s).stats).toMatchObject({ vibes: 26, cash: 780 });
    s = apply(week(s).s, { t: 'next-week' }, C).state;
    expect(A(s).used).toEqual({});
  });
});
