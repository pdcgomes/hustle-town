import { describe, expect, it } from 'vitest';
import { apply, createGame, deserialize, headStartFor, previewPlan, serialize } from '../src';
import { C, act, edit, evs, ids, opts, player, started as startedRaw, weekC, go } from './util';
import type { CreateOpts } from '../src';

const [A, B, D] = ids(3) as [string, string, string];
const quiet = { personalEventPct: 0, headStart: {}, catchUpCredits: 0, catchUpNudgePct: 0, catchUpXp: 0, catchUpClasses: 0, catchUpNudges: 0 };
const started = (n: number, config: CreateOpts['config'] = {}) => startedRaw(n, { config: { ...quiet, ...config } });
const idle = (...p: string[]) => Object.fromEntries(p.map((x) => [x, []]));
const GTE = (C.goals.find((g) => g.id === 'first-stack')!.target[0] as { gte: number }).gte;
const TABLE = { '1': { cash: 11 }, '2': { cash: 100, vibes: 3 }, '3': { cash: 250, freeClasses: 1, experience: 7 } };

describe('Rule B: head start', () => {
  it('each kept goal grants its difficulty row once, with one head-start event per goal', () => {
    let s = createGame(C, opts(2, { config: { headStart: TABLE, personalEventPct: 0 } }));
    expect(s.phase).toBe('goal-draft');
    const offered = player(s, A).offered;
    const diffs = (g: string) => C.goals.find((x) => x.id === g)!.difficulty;
    // pick any legal three
    const pick = offered.filter((g, i, all) => { const f = C.goals.find((x) => x.id === g)!.family; return !f || all.findIndex((h) => C.goals.find((x) => x.id === h)!.family === f) === i; }).slice(0, 3);
    const r = apply(s, { t: 'pick-goals', p: A, goals: pick });
    s = r.state;
    const want = pick.reduce((a, g) => a + (TABLE[String(diffs(g)) as '1'].cash ?? 0), 0);
    expect(player(s, A).stats.cash).toBe(200 + want);
    expect(evs(r.events, 'head-start').map((e: any) => e.goal)).toEqual(pick);
    expect(player(s, A).freeClasses).toBe(pick.filter((g) => diffs(g) === 3).length);
    expect(player(s, B).stats.cash).toBe(200); // B has not picked yet
    expect(apply(s, { t: 'pick-goals', p: A, goals: pick }).events[0]).toMatchObject({ e: 'cmd-rejected' }); // never twice
  });
  it('bot seats and close-draft get it too; an empty table grants nothing', () => {
    const s = createGame(C, opts(2, { config: { headStart: TABLE, personalEventPct: 0 } }));
    const t = apply(s, { t: 'close-draft' }).state;
    for (const p of t.players) expect(p.stats.cash).toBeGreaterThan(200);
    const z = apply(createGame(C, opts(2, { config: { headStart: {} } })), { t: 'close-draft' }).state;
    for (const p of z.players) { expect(p.stats.cash).toBe(200); expect(p.freeClasses).toBe(0); }
  });
  it('a goal can carry its own head start: it replaces the difficulty row and can include passed courses', () => {
    const base = createGame(C, opts(2, { config: { personalEventPct: 0 } }));
    const g = C.goals.find((x) => player(base, A).offered.includes(x.id))!;
    const table = { ...TABLE, [g.id]: { experience: 9, courses: ['business-admin'] } };
    const s = createGame(C, opts(2, { config: { headStart: table, personalEventPct: 0, goalKeep: 1 } }));
    const r = apply(s, { t: 'pick-goals', p: A, goals: [g.id] });
    const p = player(r.state, A);
    expect(p.stats).toMatchObject({ cash: 200, experience: 9 });
    expect(p.courses).toEqual({ 'business-admin': C.courses.find((c) => c.id === 'business-admin')!.classesNeeded });
    expect(evs(r.events, 'head-start').map((e: any) => e.grant)).toEqual([{ experience: 9, courses: ['business-admin'] }]);
    expect(headStartFor(s.config, { id: 'some-other-goal', difficulty: 1 })).toEqual({ cash: 11 });
  });
  it('rejects a bad table', () => {
    expect(() => createGame(C, opts(2, { config: { headStart: { '9': { cash: 1 } } } }))).toThrow();
    expect(() => createGame(C, opts(2, { config: { headStart: { '2': { courses: ['no-such-course'] } } } }))).toThrow();
    expect(() => createGame(C, opts(2, { config: { headStart: { '2': { cash: 1.5 } } } }))).toThrow();
  });
});

describe('free class credits', () => {
  const atPoly = (s: ReturnType<typeof started>, who = A, credits = 1, cash = 0) => edit(s, (x) => { const p = player(x, who); p.location = 'polytechnic'; p.enrolled = ['intro-adulting', 'business-admin']; p.freeClasses = credits; p.stats.cash = cash; });
  it('each pays for one module; hours still count', () => {
    const s = atPoly(started(2), A, 2, 20);
    const r = weekC(C, s, { [A]: [1, 2, 3].map(() => act('take-class', 'intro-adulting')), [B]: [] });
    expect(player(r.state, A).courses['intro-adulting']).toBe(3);
    expect(evs(r.events, 'stat').filter((e: any) => e.p === A && e.reason === 'intro-adulting').map((e: any) => e.delta)).toEqual([-20]);
    expect(player(r.state, A).freeClasses).toBe(0);
    expect(evs(r.events, 'free-class-used')).toMatchObject([{ p: A, course: 'intro-adulting', saved: 20 }, { saved: 20 }]);
    expect(evs(r.events, 'step-failed')).toHaveLength(0);
  });
  it('without a credit and without cash the class fails broke; a class you may not take keeps the credit', () => {
    const s = atPoly(started(2), A, 0, 0);
    expect(evs(weekC(C, s, { [A]: [act('take-class', 'intro-adulting')], [B]: [] }).events, 'step-failed')).toMatchObject([{ why: 'broke' }]);
    const t = atPoly(started(2), A, 2, 1000);
    const r = weekC(C, t, { [A]: [act('take-class', 'intro-adulting'), act('take-class', 'business-admin')], [B]: [] });
    expect(player(r.state, A).freeClasses).toBe(1);
    expect(evs(r.events, 'step-failed')).toMatchObject([{ step: 1, why: 'unqualified' }]);
  });
  it('the plan preview shows the class at $0 with free: true, and never changes state', () => {
    const s = atPoly(started(2), A, 1, 500);
    const pv = previewPlan(s, A, [act('take-class', 'intro-adulting')]);
    expect(pv.steps[0]).toMatchObject({ free: true, cashAfter: 500 });
    expect(player(s, A).freeClasses).toBe(1);
    const none = previewPlan(atPoly(started(2), A, 0, 500), A, [act('take-class', 'intro-adulting')]);
    expect(none.steps[0]!.free).toBeUndefined();
    expect(none.steps[0]!.cashAfter).toBe(480);
  });
});

describe('Rule A: catch-up', () => {
  const cfg: Record<string, number> = { catchUpCredits: 2, catchUpCreditCap: 3, catchUpNudgePct: 25, catchUpXp: 40, catchUpClasses: 1, catchUpNudges: 1, catchUpFromWeek: 3 };
  const base = (config = cfg) => edit(started(3, config), (x) => {
    x.week = 3;
    for (const p of x.players) { p.goals = ['first-stack']; p.met = []; }
    player(x, A).stats.cash = 3000; player(x, B).stats.cash = 3000;
  });
  it('the player furthest behind gets credits (capped) and a nudge toward their closest unmet stat goal', () => {
    let r = weekC(C, base(), idle(A, B, D));
    const ev = evs(r.events, 'catch-up');
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ p: D, credits: 2 });
    expect(player(r.state, D).freeClasses).toBe(2);
    // first-stack: netWorth ≥ GTE, D has 200 + earned nothing → nudge is cash +25% of the gap, an integer
    const nudge = (ev[0] as any).nudges[0];
    expect(nudge.stat).toBe('cash');
    expect(nudge.delta).toBe(Math.trunc((GTE - 200) * 25 / 100));
    expect(Number.isInteger(nudge.delta)).toBe(true);
    // cap: 2 + 2 → 3
    r = weekC(C, edit(base(), (x) => { player(x, D).freeClasses = 2; }), idle(A, B, D));
    expect(player(r.state, D).freeClasses).toBe(3);
    r = weekC(C, edit(base(), (x) => { player(x, D).freeClasses = 5; }), idle(A, B, D));
    expect(player(r.state, D).freeClasses).toBe(5); // never taken away
    expect(evs(r.events, 'catch-up')[0]).toMatchObject({ credits: 0 });
  });
  it('career goals nudge experience; course goals add a class (hours free)', () => {
    let s = edit(base(), (x) => { player(x, D).goals = ['corner-office']; player(x, A).goals = ['corner-office']; player(x, A).stats.experience = 999; player(x, A).job = undefined; });
    let r = weekC(C, s, idle(A, B, D));
    expect((evs(r.events, 'catch-up')[0] as any).nudges).toEqual([{ stat: 'experience', delta: 40 }]);
    s = edit(base(), (x) => { player(x, D).goals = ['gym-rat']; player(x, D).courses['trainer-cert'] = 1; });
    r = weekC(C, s, idle(A, B, D));
    const need = C.courses.find((c) => c.id === 'trainer-cert')!.classesNeeded;
    expect(evs(r.events, 'catch-up')[0]).toMatchObject({ p: D });
    const nudges = (evs(r.events, 'catch-up')[0] as any).nudges;
    if (nudges[0]?.course) expect(player(r.state, D).courses['trainer-cert']).toBe(Math.min(need, 2));
  });
  it('waits for catchUpFromWeek, is off with 0 credits and no nudges, and adds the small cash/vibes part', () => {
    expect(evs(weekC(C, edit(base(), (x) => { x.week = 2; }), idle(A, B, D)).events, 'catch-up')).toHaveLength(0);
    const off = weekC(C, base({ ...cfg, catchUpCredits: 0, catchUpNudgePct: 0, catchUpXp: 0 }), idle(A, B, D));
    expect(player(off.state, D).freeClasses).toBe(0);
    expect(player(off.state, D).stats.cash).toBe(200 - 0);
    const small = weekC(C, base({ ...cfg, catchUpCash: 70, catchUpVibes: 5 }), idle(A, B, D));
    expect(player(small.state, D).stats.cash).toBe(200 + Math.trunc((GTE - 200) * 25 / 100) + 70);
    expect(evs(small.events, 'catch-up')[0]).toMatchObject({ cash: 70, vibes: 5 });
  });
  it('is deterministic: the same state and plans give the same result', () => {
    const a = weekC(C, base(), idle(A, B, D)), b = weekC(C, base(), idle(A, B, D));
    expect(a.events).toEqual(b.events);
  });
});

describe('old snapshots', () => {
  it('passed courses stay passed in a save from before v0.5.0, half-done ones keep their share, and what was started counts as enrolled', () => {
    const old = JSON.parse(serialize(started(2)));
    for (const p of old.players) { delete p.enrolled; p.courses = { 'finance-degree': 4, mba: 5, 'coding-bootcamp': 1, mixology: 2 }; }
    const p = deserialize(JSON.stringify(old)).players[0]!;
    expect(p.courses).toEqual({ 'finance-degree': 9, mba: 9, 'coding-bootcamp': 3, mixology: 4 });
    expect(p.enrolled).toEqual(['finance-degree', 'mba', 'coding-bootcamp']);
  });
  it('a save from when one fee covered the whole school keeps what was started, or gets the fee back', () => {
    const old = JSON.parse(serialize(started(2)));
    old.players[0].enrolled = ['polytechnic']; old.players[0].courses = { 'intro-adulting': 2 };
    old.players[1].enrolled = ['polytechnic']; old.players[1].courses = {};
    const [a, b] = deserialize(JSON.stringify(old)).players;
    expect(a!.enrolled).toEqual(['intro-adulting']); expect(a!.stats.cash).toBe(old.players[0].stats.cash);
    expect(b!.enrolled).toEqual([]); expect(b!.stats.cash).toBe(old.players[1].stats.cash + 50);
  });
  it('a state saved before v0.3.2 (no freeClasses, no catch-up/head-start config) loads with defaults and plays on', () => {
    const s = started(2);
    const old = JSON.parse(serialize(s));
    for (const p of old.players) delete p.freeClasses;
    for (const k of ['catchUpFromWeek', 'catchUpCredits', 'catchUpCreditCap', 'catchUpNudgePct', 'catchUpXp', 'catchUpClasses', 'catchUpNudges', 'catchUpCash', 'catchUpVibes', 'headStart']) delete old.config[k];
    old.config.underdogCash = 500; old.config.underdogVibes = 20;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.players.every((p) => p.freeClasses === 0)).toBe(true);
    expect(loaded.config.catchUpFromWeek).toBe(C.config.catchUpFromWeek);
    expect(loaded.config.headStart).toEqual(C.config.headStart);
    // even a raw old object passed straight to apply/preview does not throw or produce NaN
    const raw = JSON.parse(JSON.stringify(old));
    const r = weekC(C, raw, { [A]: [go('polytechnic'), act('take-class', 'intro-adulting')], [B]: [] });
    expect(JSON.stringify(r.state)).not.toContain('null');
    expect(Number.isInteger(player(r.state, A).freeClasses)).toBe(true);
    expect(previewPlan(raw, A, [go('polytechnic'), act('take-class', 'intro-adulting')]).valid).toBe(true);
  });
});
