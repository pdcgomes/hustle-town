// Contract v0.3.9: meals, the fridge, spoiled food, the doctor, work outfits that wear out, and goals that count visits.
import { describe, expect, it } from 'vitest';
import { apply, createGame, legalSteps, previewPlan, scores, type GameState } from '../src';
import { C, act, evs, go, opts, player, run, started, variant, week, runC, salt } from './util';

const A = 'ann-id1', B = 'bob-id1';
const edit = (s: GameState, f: (s: GameState) => void): GameState => { const x = structuredClone(s); f(x); return x; };
const cfg = C.config;
/** Two players, real food rules, no random personal events, no doctor unless asked. */
const base = (over: Record<string, number> = {}) => started(2, { config: { hungerHours: cfg.hungerHours, hungerVibes: cfg.hungerVibes, doctorHungryPct: 0, doctorSpoiledPct: 0, personalEventPct: 0, ...over } });
const quiet = variant((c: any) => { c.events = c.events.filter((e: any) => e.pool !== 'world').concat({ id: 'quiet', pool: 'world', weight: 1, headline: { spicy: 'h' }, body: { spicy: 'b' }, target: 'all', effects: [] }); });
const live = (s: GameState, plan: any[], n = 1) => runC(quiet, s, { t: 'submit-plan', p: A, plan }, { t: 'submit-plan', p: B, plan: [go('burger-bunker'), act('buy-item', 'sad-fries')] }, { t: 'close-week', salt: salt(n) });
const fridge = (s: GameState, weeks: number) => edit(s, (x) => { player(x, A).items.push({ id: 'mini-fridge' }); player(x, A).groceries = weeks; });

describe('meals', () => {
  it('not eating costs hours next week and vibes; eating costs neither', () => {
    const r = live(base(), []);
    expect(evs(r.events, 'hungry')).toMatchObject([{ p: A, hours: cfg.hungerHours }]);
    const s = runC(quiet, r.state, { t: 'next-week' }).state;
    expect(player(s, A).hours).toBe(60 - cfg.hungerHours);
    expect(player(s, B).hours).toBe(60);
    expect(player(s, B).stats.vibes - player(s, A).stats.vibes).toBe(cfg.hungerVibes);
  });
  it('a meal covers its own week only', () => {
    let r = live(base(), [go('burger-bunker'), act('buy-item', 'sad-fries')]);
    expect(evs(r.events, 'hungry')).toHaveLength(0);
    r = live(runC(quiet, r.state, { t: 'next-week' }).state, [], 2);
    expect(evs(r.events, 'hungry')).toMatchObject([{ p: A }]);
  });
  it('dearer food lifts vibes more, once a week', () => {
    const v = (...xs: string[]) => previewPlan(edit(base(), (x) => { player(x, A).stats.cash = 500; }), A, [go('burger-bunker'), ...xs.map((i) => act('buy-item', i))]).outlook.vibes;
    expect(v('burger-combo')).toBeGreaterThan(v('sad-fries'));
    expect(v('regret-platter')).toBeGreaterThan(v('burger-combo'));
    expect(v('regret-platter', 'regret-platter')).toBe(v('regret-platter'));
  });
});

describe('groceries', () => {
  it('with a fridge they last a week each, and are kept when you eat out', () => {
    let r = live(fridge(base(), 2), []);
    expect(player(r.state, A).groceries).toBe(1);
    expect(evs(r.events, 'hungry')).toHaveLength(0);
    r = live(runC(quiet, r.state, { t: 'next-week' }).state, [go('burger-bunker'), act('buy-item', 'sad-fries')], 2);
    expect(player(r.state, A).groceries).toBe(1);
  });
  it('without a fridge they spoil: gone, vibes down, and not a meal', () => {
    const r = live(edit(base(), (x) => { player(x, A).stats.cash = 500; }), [go('megamart'), act('buy-item', 'groceries-small')]);
    expect(evs(r.events, 'food-spoiled')).toMatchObject([{ p: A, weeks: 2 }]);
    expect(evs(r.events, 'hungry')).toHaveLength(1);
    expect(player(r.state, A).groceries).toBe(0);
  });
  it('the fridge has a limit', () => {
    const s = edit(fridge(base(), cfg.foodWeeks - 1), (x) => { player(x, A).stats.cash = 500; });
    expect(previewPlan(s, A, [go('megamart'), act('buy-item', 'groceries-small')]).steps[1]!.fail).toBe('limit');
  });
});

describe('the doctor', () => {
  it('takes hours and what you can pay, never more; only after hunger or spoiled food', () => {
    const s = edit(base({ doctorHungryPct: 100, doctorSpoiledPct: 100 }), (x) => { player(x, A).stats.cash = 30; });
    const r = live(s, []);
    expect(evs(r.events, 'doctor')).toMatchObject([{ p: A, cause: 'hungry', hours: cfg.doctorHours, cost: 30 }]);
    expect(player(r.state, A).stats.cash).toBe(0);
    expect(player(runC(quiet, r.state, { t: 'next-week' }).state, A).hours).toBe(60 - cfg.hungerHours - cfg.doctorHours);
    // low vibes and a full stomach: no doctor
    const low = edit(fridge(s, 2), (x) => { player(x, A).stats.vibes = 5; });
    expect(evs(live(low, []).events, 'doctor')).toHaveLength(0);
  });
});

describe('work outfits', () => {
  const need = C.jobs.find((j) => j.requires?.some((c) => 'hasItem' in c && c.hasItem === 'interview-outfit'))!;
  const hired = (weeksLeft?: number) => edit(fridge(base(), 6), (x) => {
    const p = player(x, A); p.job = need.id; p.location = need.location; p.stats.cash = 5000; x.jobs[need.id]!.filled.push(A);
    if (weeksLeft) p.items.push({ id: 'interview-outfit', weeksLeft });
  });
  it('no outfit, no shift', () => {
    expect(previewPlan(hired(), A, [act('work-shift')]).steps[0]!.fail).toBe('unqualified');
    expect(previewPlan(hired(5), A, [act('work-shift')]).steps[0]!.fail).toBeUndefined();
    expect(legalSteps(hired(), A, need.location, 0).some((x) => x.do === 'action' && x.action === 'work-shift')).toBe(false);
  });
  it('warns when it is nearly worn, and only then can it be replaced', () => {
    const r = live(hired(cfg.wearWarnWeeks + 1), []);
    expect(evs(r.events, 'wearing-out')).toMatchObject([{ p: A, item: 'interview-outfit', weeks: cfg.wearWarnWeeks }]);
    const at = C.locations.find((l) => l.shop?.includes('interview-outfit'))!.id;
    const buy = [go(at), act('buy-item', 'interview-outfit')];
    expect(previewPlan(hired(cfg.wearWarnWeeks + 1), A, buy).steps.at(-1)!.fail).toBe('invalid');
    const n = live(hired(cfg.wearWarnWeeks), buy);
    expect(player(n.state, A).items.filter((i) => i.id === 'interview-outfit')).toHaveLength(1);
    expect(player(n.state, A).items.find((i) => i.id === 'interview-outfit')!.weeksLeft).toBeGreaterThan(cfg.wearWarnWeeks);
  });
});

describe('goals that count visits', () => {
  it('each visit adds up over the weeks and moves the goal', () => {
    const at = C.locations.find((l) => l.actions.some((a) => a.id === 'lift-heavy'))!.id;
    const s0 = edit(fridge(base(), 6), (x) => { const p = player(x, A); p.goals = ['gym-rat']; p.met = []; p.items.push({ id: 'gym-pass', weeksLeft: 4 }); });
    const pts = (s: GameState) => scores(s).find((r) => r.p === A)!.points;
    const r = live(s0, [go(at), act('lift-heavy')]);
    expect(player(r.state, A).did['lift-heavy']).toBe(1);
    expect(pts(r.state)).toBeGreaterThan(pts(s0));
    const r2 = live(runC(quiet, r.state, { t: 'next-week' }).state, [go(at), act('lift-heavy')], 2);
    expect(player(r2.state, A).did['lift-heavy']).toBe(2);
  });
});

describe('outlook', () => {
  it('matches what the week end then does, when nothing random happens', () => {
    for (const [s, plan] of [[base(), []], [fridge(base(), 3), []], [base(), [go('burger-bunker'), act('buy-item', 'burger-combo')]], [base(), [go('megamart'), act('buy-item', 'groceries-small')]]] as [GameState, any[]][]) {
      const o = previewPlan(s, A, plan, quiet).outlook, r = live(s, plan);
      expect(player(r.state, A).stats.vibes).toBe(o.vibes);
      expect(player(r.state, A).hungry).toBe(o.food === 'hungry');
      expect(player(r.state, A).groceries).toBe(o.groceries);
    }
  });
});

it('games saved before v0.3.9 carry on', () => {
  const old = edit(base(), (x) => { for (const p of x.players as any[]) for (const k of ['ate', 'groceries', 'hungry', 'sick', 'did']) delete p[k]; for (const k of ['hungerHours', 'hungerVibes', 'spoiledVibes', 'foodWeeks', 'doctorHungryPct', 'doctorSpoiledPct', 'doctorHours', 'doctorCost', 'doctorVibes', 'wearWarnWeeks']) delete (x.config as any)[k]; });
  const r = week(old, { [A]: [go('burger-bunker'), act('buy-item', 'sad-fries')], [B]: [] });
  expect(evs(r.events, 'cmd-rejected')).toEqual([]);
  expect(run(r.state, { t: 'next-week' }).state.week).toBe(2);
  expect(JSON.stringify(r.state)).not.toContain('null,null');
  expect(Number.isFinite(player(r.state, B).stats.vibes)).toBe(true);
});
