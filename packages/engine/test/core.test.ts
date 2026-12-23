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
    expect(A(s).stats).toMatchObject({ cash: 75, vibes: 20 + core.courseVibes, reliability: 20 + core.courseReliability });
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
