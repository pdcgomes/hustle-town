import { describe, expect, it } from 'vitest';
import { scores } from '../src';
import { C, act, edit, evs, ids, player, run, runC, started as startedRaw, variant, week, weekC, go } from './util';
import type { CreateOpts } from '../src';
// No random personal events and no underdog money unless a test asks for them.
const started = (n = 2, o: Partial<CreateOpts> = {}) => startedRaw(n, { ...o, config: { personalEventPct: 0, catchUpCredits: 0, catchUpNudgePct: 0, catchUpXp: 0, catchUpClasses: 0, catchUpNudges: 0, headStart: {}, ...(o.config ?? {}) } });

const [A, B, D] = ids(3) as [string, string, string];
const idle = (...p: string[]) => Object.fromEntries(p.map((x) => [x, []]));
const world = (...events: any[]) => (c: any) => { c.events = [...c.events.filter((e: any) => e.pool !== 'world'), ...events]; };
const wev = (o: any) => ({ id: 'test-event', pool: 'world', weight: 1, headline: { spicy: 'h' }, body: { spicy: 'b' }, target: 'all', effects: [], ...o });

describe('week resolution loop', () => {
  it('lowest clock acts first; ties go to priority (week 1: seat 1 first, week 2: seat 0)', () => {
    let s = edit(started(2), (x) => { x.jobs['stock-shelver']!.filled = ['1', '2', '3', '4', '5']; player(x, A).location = 'megamart'; player(x, B).location = 'megamart'; });
    // B (first in week 1) samples snacks (1h) first; A applies at clock 0.
    let r = week(s, { [A]: [act('apply-job', 'stock-shelver')], [B]: [act('sample-crawl'), act('apply-job', 'stock-shelver')] });
    expect(player(r.state, A).job).toBe('stock-shelver');
    expect(player(r.state, B).job).toBeUndefined();
    expect(evs(r.events, 'step-failed')).toMatchObject([{ p: B, step: 1, why: 'job-full', hour: 1 }]);
    // both apply at clock 0: priority decides. Week 1 → B first.
    r = week(s, { [A]: [act('apply-job', 'stock-shelver')], [B]: [act('apply-job', 'stock-shelver')] });
    expect(player(r.state, B).job).toBe('stock-shelver');
    expect(player(r.state, A).job).toBeUndefined();
    // Week 2 → A first.
    s = edit(s, (x) => { x.week = 2; });
    r = week(s, { [A]: [act('apply-job', 'stock-shelver')], [B]: [act('apply-job', 'stock-shelver')] });
    expect(player(r.state, A).job).toBe('stock-shelver');
  });
  it('events carry the step start hour and travel happens before effects', () => {
    const r = week(started(2), { [A]: [act('apply-job', 'fry-cook')], [B]: [] });
    const hired = evs(r.events, 'hired')[0]!;
    expect(hired.hour).toBe(0);
    expect(evs(r.events, 'moved')[0]).toMatchObject({ from: 'moms-basement', to: 'burger-bunker', hour: 0 });
  });
  it('a failed step costs 0 hours, the player does not move, the plan continues', () => {
    const r = week(started(2), { [A]: [act('apply-job', 'shift-supervisor'), go('megamart')], [B]: [] });
    expect(player(r.state, A).location).toBe('megamart');
    expect(evs(r.events, 'step-failed')).toMatchObject([{ step: 0, why: 'unqualified', hour: 0 }]);
    expect(evs(r.events, 'moved')[0]).toMatchObject({ hour: 0 });
  });
  it('seats without a plan get botPlan (autopilot) at close-week; plans are stored', () => {
    const r = week(started(2), { [A]: [] });
    expect(player(r.state, B).job).toBeDefined();
    expect(r.state.pending.plans[B]!.length).toBeGreaterThan(0);
    expect(r.state.pending.plans[A]).toEqual([]);
  });
  it('same seed + salt → same events; a different salt changes the rolls', () => {
    const s = edit(started(2), (x) => { player(x, A).location = 'club-velvet-hangover'; player(x, A).stats.cash = 999; });
    const plan = { [A]: [act('dance-it-off'), act('dance-it-off')], [B]: [] as any[] };
    const a = week(s, plan, 5), b = week(s, plan, 5);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const outcomes = new Set<string>();
    for (let n = 1; n <= 30; n++) outcomes.add(JSON.stringify(week(s, plan, n).events.filter((e) => e.e === 'world-event' || e.e === 'rolled')));
    expect(outcomes.size).toBeGreaterThan(3);
  });
});

describe('week end', () => {
  it('happens in the specified order', () => {
    const s = edit(started(2), (x) => { for (const p of x.players) { p.housing = 'roommate-room'; p.items.push({ id: 'mini-fridge' }); p.stats.savings = 100; } });
    const c = variant((x) => { x.config.personalEventPct = 100; world(wev({ id: 'w1' }))(x); x.events.push(...x.events.filter((e: any) => e.pool === 'personal').slice(0, 1)); });
    const r = weekC(c, s, idle(A, B));
    const kinds = r.events.map((e) => e.e === 'stat' ? `stat:${(e as any).reason}` : e.e);
    const order = ['rent-paid', 'stat:roommate-room', 'stat:mini-fridge', 'stat:interest', 'asset-moved', 'world-event', 'pool-event', 'week-summary'];
    let at = -1;
    for (const k of order) { const i = kinds.indexOf(k, at + 1); expect(i, `${k} in ${kinds.join(',')}`).toBeGreaterThan(at); at = i; }
  });
  it('rent is paid into debt, plus modifier pct; housing vibes apply', () => {
    let s = edit(started(2), (x) => { for (const p of x.players) { p.housing = 'studio-flat'; p.stats.cash = 10; } x.world.active.push({ event: 'rent-up-20', until: 1 }); });
    const r = weekC(variant((x) => { world(wev({ id: 'quiet' }))(x); x.events.push({ ...wev({ id: 'rent-up-20', pool: 'unused', durationWeeks: 3, modifiers: { rentPct: 20 } }) }); }), s, idle(A, B));
    expect(player(r.state, A).stats.cash).toBe(10 - 264);
    expect(evs(r.events, 'rent-paid')[0]).toMatchObject({ amount: 264 });
    expect(player(r.state, A).stats.vibes).toBe(60 + 3);
    s = edit(s, (x) => { x.world.active = []; });
    expect(evs(weekC(variant(world(wev({ id: 'quiet' }))), s, idle(A, B)).events, 'rent-paid')[0]).toMatchObject({ amount: 220 });
  });
  it('passive item effects, weeksLeft ticking, interest', () => {
    const s = edit(started(2), (x) => { const a = player(x, A); a.items.push({ id: 'streetwear-drip' }, { id: 'noise-cancelling-headphones' }); a.stats.savings = 1050; });
    const r = weekC(variant(world(wev({ id: 'quiet' }))), s, idle(A, B));
    const a = player(r.state, A);
    expect(a.stats.clout).toBe(20);
    expect(a.stats.vibes).toBe(60 - 4 + 2);
    expect(a.stats.savings).toBe(1050 + 10);
  });
  it('asset moves use the asset stream, respect the crash floor and report pct', () => {
    const c = variant((x) => { x.assets[0].weeklyMove = [{ weight: 1, effects: [{ assetPrice: 'gourd-coin', pct: -90 }], text: { spicy: 't' } }]; world(wev({ id: 'quiet' }))(x); });
    let s = started(2);
    let r = weekC(c, s, idle(A, B));
    expect(r.state.assets['gourd-coin']!.price).toBe(2);
    expect(evs(r.events, 'asset-moved')[0]).toMatchObject({ asset: 'gourd-coin', pct: -90 });
    r = runC(c, r.state, { t: 'next-week' });
    r = weekC(c, r.state, idle(A, B), 2);
    expect(r.state.assets['gourd-coin']!.price).toBe(2); // floor
  });
  it('idle jobs: two weeks without a shift → fired; a closed week is excused (no count, no reset); a shift resets', () => {
    let s = edit(started(2), (x) => { player(x, A).job = 'fry-cook'; x.jobs['fry-cook']!.filled = [A]; });
    const q = variant(world(wev({ id: 'quiet' })));
    let r = weekC(q, s, idle(A, B));
    expect(player(r.state, A).idleWeeks).toBe(1);
    r = runC(q, r.state, { t: 'next-week' });
    r = weekC(q, r.state, idle(A, B), 2);
    expect(player(r.state, A).job).toBeUndefined();
    expect(r.state.jobs['fry-cook']!.filled).toEqual([]);
    expect(evs(r.events, 'fired')).toMatchObject([{ p: A, job: 'fry-cook' }]);
    // closed → excused: neither counts nor resets
    const closedC = variant((x: any) => { world(wev({ id: 'quiet' }))(x); x.events.push(wev({ id: 'ai-replaced-burger-flippers', pool: 'unused', durationWeeks: 3, modifiers: { closed: [C.jobs.find((j) => j.id === 'fry-cook')!.location] } })); });
    s = edit(s, (x) => { player(x, A).idleWeeks = 1; x.world.active.push({ event: 'ai-replaced-burger-flippers', until: 1 }); });
    r = weekC(closedC, s, idle(A, B));
    expect(player(r.state, A).idleWeeks).toBe(1);
    expect(player(r.state, A).job).toBe('fry-cook');
    // working resets
    s = edit(s, (x) => { player(x, A).idleWeeks = 1; x.world.active = []; });
    r = weekC(q, s, { [A]: [act('work-shift')], [B]: [] });
    expect(player(r.state, A).idleWeeks).toBe(0);
    expect(player(r.state, A).job).toBe('fry-cook');
  });
});

describe('world events', () => {
  it('a drawn modifier joins active with until = w + durationWeeks', () => {
    const c = variant(world(wev({ id: 'mod', durationWeeks: 2, modifiers: { rentPct: 100 } })));
    const r = weekC(c, started(2), idle(A, B));
    expect(r.state.world.active).toEqual([{ event: 'mod', until: 3 }]);
  });
  it('modifiers apply in weeks ≤ until, then end at that week end', () => {
    const mod = { id: 'mod', pool: 'unused', weight: 1, headline: { spicy: 'h' }, body: { spicy: 'b' }, target: 'all', effects: [], durationWeeks: 2, modifiers: { rentPct: 100 } };
    const c = variant((x) => { world(wev({ id: 'quiet' }))(x); x.events.push(mod as any); });
    let s = edit(started(2), (x) => { for (const p of x.players) p.housing = 'studio-flat'; x.world.active.push({ event: 'mod', until: 2 }); });
    const rents: number[] = [];
    for (let w = 1; w <= 3; w++) {
      const r = weekC(c, s, idle(A, B), w);
      rents.push((evs(r.events, 'rent-paid')[0] as any).amount);
      expect(evs(r.events, 'modifier-ended').length).toBe(w === 2 ? 1 : 0);
      s = runC(c, r.state, { t: 'next-week' }).state;
    }
    expect(rents).toEqual([440, 440, 220]);
    expect(s.world.active).toEqual([]);
  });
  it('vibesPerWeek and hoursDelta modifiers', () => {
    const c = variant(world(wev({ id: 'party', durationWeeks: 1, modifiers: { vibesPerWeek: 5, hoursDelta: -10 } })));
    let r = weekC(c, started(2), idle(A, B));
    expect(player(r.state, A).stats.vibes).toBe(60 - 4);
    r = runC(c, r.state, { t: 'next-week' });
    expect(player(r.state, A).hours).toBe(50);
    r = weekC(c, r.state, idle(A, B), 2);
    expect(player(r.state, A).stats.vibes).toBe(60 - 4 - 4 + 5);
    expect(runC(c, r.state, { t: 'next-week' }).state.players[0]!.hours).toBe(50);
  });
  it('targets: all / richest / poorest / most-clout, with requires filtering (ties → priority)', () => {
    const fx = [{ stat: 'cash', add: 7 }];
    const base = edit(started(3), (x) => { player(x, A).stats.cash = 500; player(x, B).stats.cash = 100; player(x, D).stats.cash = 300; player(x, D).stats.clout = 50; });
    const cashAfter = (target: string, requires?: any) => {
      const c = variant(world(wev({ target, effects: fx, requires })));
      const r = weekC(c, base, idle(A, B, D));
      return [A, B, D].map((p) => player(r.state, p).stats.cash - player(base, p).stats.cash);
    };
    expect(cashAfter('all')).toEqual([7, 7, 7]);
    expect(cashAfter('richest')).toEqual([7, 0, 0]);
    expect(cashAfter('poorest')).toEqual([0, 7, 0]);
    expect(cashAfter('most-clout')).toEqual([0, 0, 7]);
    expect(cashAfter('all', [{ stat: 'cash', gte: 300 }])).toEqual([7, 0, 7]);
    expect(cashAfter('poorest', [{ stat: 'cash', gte: 300 }])).toEqual([0, 0, 7]);
    expect(cashAfter('richest', [{ stat: 'cash', gte: 9999 }])).toEqual([0, 0, 0]);
    const tie = edit(started(3), (x) => { for (const p of x.players) p.stats.cash = 100; });
    const r = weekC(variant(world(wev({ target: 'richest', effects: fx }))), tie, idle(A, B, D));
    // week 1 priority: B first
    expect(player(r.state, B).stats.cash - 100).toBe(7);
  });
  it('assetPrice in a world event applies once, not per target; rolls use per-target event streams', () => {
    const c = variant((x) => {
      x.assets[0].weeklyMove = [{ weight: 1, effects: [{ assetPrice: 'gourd-coin', pct: 0 }], text: { spicy: 't' } }];
      world(wev({ effects: [{ assetPrice: 'gourd-coin', pct: 50 }, { roll: [{ weight: 1, effects: [{ stat: 'cash', add: 1 }], text: { spicy: 'x' } }, { weight: 1, effects: [{ stat: 'cash', add: 2 }], text: { spicy: 'y' } }] }] }))(x);
    });
    const r = weekC(c, started(3), idle(A, B, D));
    expect(r.state.assets['gourd-coin']!.price).toBe(30);
    expect(evs(r.events, 'rolled')).toHaveLength(3);
  });
  it('pool draws do not repeat until the pool is exhausted', () => {
    const c = variant(world(wev({ id: 'e1' }), wev({ id: 'e2' }), wev({ id: 'e3' })));
    let s = started(2);
    const drawn: string[] = [];
    for (let w = 1; w <= 6; w++) {
      const r = weekC(c, s, idle(A, B), w);
      drawn.push((evs(r.events, 'world-event')[0] as any).event);
      s = runC(c, r.state, { t: 'next-week' }).state;
    }
    expect(new Set(drawn.slice(0, 3)).size).toBe(3);
    expect(new Set(drawn.slice(3, 6)).size).toBe(3);
  });
});

describe('pool events (personal, housing, nightlife)', () => {
  const quiet = (c: any) => world(wev({ id: 'quiet' }))(c);
  it('personal pool fires with personalEventPct per player', () => {
    const s = started(3, { config: { personalEventPct: 100 } });
    // only ungated personal events: gated ones (requires) are skipped for drawers who fail them
    const r = weekC(variant((x) => { quiet(x); x.events = x.events.filter((e: any) => e.pool !== 'personal' || !e.requires); }), s, idle(A, B, D));
    expect(evs(r.events, 'pool-event').filter((e) => (e as any).pool === 'personal')).toHaveLength(3);
    const none = weekC(variant(quiet), started(3, { config: { personalEventPct: 0 } }), idle(A, B, D));
    expect(evs(none.events, 'pool-event')).toHaveLength(0);
  });
  it('housing pool uses eventChancePct and applies to residents only', () => {
    const c = variant((x) => { quiet(x); x.config.personalEventPct = 0; x.housing.find((h: any) => h.id === 'roommate-room')!.eventChancePct = 100; });
    const s = edit(started(2, { config: { personalEventPct: 0 } }), (x) => { player(x, A).housing = 'roommate-room'; });
    const r = weekC(c, s, idle(A, B));
    expect(evs(r.events, 'pool-event')).toMatchObject([{ p: A, pool: 'roommates' }]);
  });
  it('drawer requires: failing drawers are skipped silently', () => {
    const c = variant((x) => { quiet(x); x.events = x.events.filter((e: any) => e.pool !== 'personal'); x.events.push({ id: 'picky', pool: 'personal', weight: 1, headline: { spicy: 'h' }, body: { spicy: 'b' }, target: 'drawer', requires: [{ stat: 'cash', gte: 1000 }], effects: [{ stat: 'cash', add: 5 }] }); });
    const r = weekC(c, started(2, { config: { personalEventPct: 100 } }), idle(A, B));
    expect(evs(r.events, 'pool-event')).toHaveLength(0);
  });
  it('drawEvent effects (nightlife) respect chancePct and use the step stream', () => {
    const s = edit(started(2), (x) => { player(x, A).location = 'club-velvet-hangover'; player(x, A).stats.cash = 999; });
    let hit = 0, miss = 0;
    for (let n = 1; n <= 40; n++) {
      const r = weekC(variant(quiet), s, { [A]: [act('dance-it-off')], [B]: [] }, n);
      const e = evs(r.events, 'pool-event').filter((x) => (x as any).pool === 'nightlife');
      if (e.length) { hit++; expect((e[0] as any).hour).toBe(0); } else miss++;
    }
    expect(hit).toBeGreaterThan(5); expect(miss).toBeGreaterThan(5);
  });
});

describe('effects: items, flags, say', () => {
  const c = () => variant((x) => {
    world(wev({ id: 'quiet' }))(x);
    const l = x.locations[0];
    l.actions.push(
      { id: 'test-give', label: { spicy: 'g' }, hours: 1, effects: [{ giveItem: 'laptop' }, { giveItem: 'laptop' }, { giveItem: 'gym-pass' }, { giveItem: 'burger-combo' }, { say: { spicy: 'hi' } }, { setFlag: 'hype', weeks: 2 }] },
      { id: 'test-take', label: { spicy: 't' }, hours: 1, requires: [{ flag: 'hype' }], effects: [{ takeItem: 'laptop' }, { takeItem: 'laptop' }, { stat: 'savings', add: -50 }, { stat: 'clout', add: 5 }] },
      { id: 'test-unflag', label: { spicy: 'u' }, hours: 1, requires: [{ flag: 'hype' }], effects: [{ setFlag: 'hype', value: false }] },
      { id: 'test-perm', label: { spicy: 'p' }, hours: 1, effects: [{ setFlag: 'forever' }] },
      { id: 'test-needs-no-flag', label: { spicy: 'n' }, hours: 1, requires: [{ flag: 'hype', is: false }], effects: [{ stat: 'vibes', add: 1 }] },
    );
  });
  it('giveItem is idempotent, consumables apply, lastsWeeks sets weeksLeft; takeItem; say', () => {
    const r = weekC(c(), started(2), { [A]: [act('test-give'), act('test-take')], [B]: [] });
    expect(player(r.state, A).items).toEqual([{ id: 'gym-pass', weeksLeft: 3 }]);
    expect(evs(r.events, 'say')).toMatchObject([{ text: { spicy: 'hi' } }]);
    expect(player(r.state, A).stats.clout).toBe(5);
    expect(player(r.state, A).stats.savings).toBe(0); // clamped at 0
  });
  it('flags: weeks expire at that week end; value 0 is permanent; value:false clears; is:false reads absence', () => {
    let r = weekC(c(), started(2), { [A]: [act('test-give'), act('test-perm')], [B]: [] });
    expect(player(r.state, A).flags).toEqual({ hype: 2, forever: 0 });
    r = runC(c(), r.state, { t: 'next-week' });
    r = weekC(c(), r.state, { [A]: [act('test-take')], [B]: [] }, 2);
    expect(player(r.state, A).flags).toEqual({ forever: 0 });
    let q = weekC(c(), started(2), { [A]: [act('test-needs-no-flag'), act('test-give'), act('test-needs-no-flag'), act('test-unflag'), act('test-needs-no-flag')], [B]: [] });
    expect(evs(q.events, 'step-failed').map((e: any) => e.why)).toEqual(['unqualified']);
    expect(player(q.state, A).flags).toEqual({});
  });
});

describe('burnout', () => {
  it('vibes below threshold at week start → burnout for the week; events on crossing', () => {
    const q = variant(world(wev({ id: 'quiet' })));
    let s = edit(started(2), (x) => { player(x, A).stats.vibes = 40; });
    let r = weekC(q, s, idle(A, B));
    expect(player(r.state, A).stats.vibes).toBe(36);
    expect(evs(r.events, 'burnout')).toHaveLength(0);
    r = runC(q, r.state, { t: 'next-week' });
    expect(player(r.state, A).burnout).toBe(false);
    r = weekC(q, r.state, idle(A, B), 2);
    expect(evs(r.events, 'burnout')).toMatchObject([{ p: A, on: true }]);
    r = runC(q, r.state, { t: 'next-week' });
    expect(player(r.state, A).burnout).toBe(true);
    expect(player(r.state, A).stats.vibes).toBe(32);
    s = edit(r.state, (x) => { player(x, A).stats.vibes = 100; });
    r = weekC(q, s, idle(A, B), 3);
    expect(evs(r.events, 'burnout')).toMatchObject([{ p: A, on: false }]);
  });
  it('vibes clamp to 0..100 after every effect', () => {
    const s = edit(started(2), (x) => { player(x, A).stats.vibes = 99; player(x, A).location = 'moms-basement'; });
    const r = week(s, { [A]: [act('nap-on-beanbag')], [B]: [] });
    expect(evs(r.events, 'stat').find((e: any) => e.p === A && e.reason === 'nap-on-beanbag')).toMatchObject({ delta: 1 });
  });
});

describe('goals, progress, winning, catch-up', () => {
  const quiet = variant(world(wev({ id: 'quiet' })));
  const goals = (s: any, p: string, g: string[]) => { player(s, p).goals = g; };
  it('progress scoring: stat, course, housing tier, any/all; met first', () => {
    const s = edit(started(2), (x) => {
      goals(x, A, ['first-stack', 'out-of-the-basement', 'barista-baron']);
      const a = player(x, A); a.stats.cash = 3900; a.housing = 'studio-flat'; a.courses['mixology'] = 1; a.met = ['out-of-the-basement'];
    });
    const sc = scores(s, C).find((r) => r.p === A)!;
    // first-stack 3900/5500; out-of-the-basement: held at an earlier week end, so it stays met (v0.3.7); barista: item 0, mixology 1/2 = 5000, savings 0 → trunc(10000/3)? (0+5000+0)/3 = 1666
    expect(sc.met).toBe(1);
    expect(sc.points).toBe(Math.trunc(3900 * 10000 / 5500) + 10000 + Math.trunc((0 + 5000 + 0) / 3));
    expect(sc.netWorth).toBe(3900);
    const t = edit(s, (x) => { player(x, A).housing = 'moms-basement'; });
    expect(scores(t, C)[0]).toMatchObject({ met: 1, points: sc.points });
    const u = edit(t, (x) => { player(x, A).met = []; });
    expect(scores(u, C)[0]).toMatchObject({ met: 0, points: Math.trunc(3900 * 10000 / 5500) + Math.trunc((Math.trunc(10000 / 3) + Math.trunc(3900 * 10000 / 4200)) / 2) + 1666 });
    const z = edit(s, (x) => { goals(x, A, ['steady-paycheck', 'big-brain', 'homeowner']); });
    expect(scores(z, C)[0]).toMatchObject({ met: 0, points: 6000 });
  });
  it('goal-met fires once, when the goal holds at a week end; all kept goals met wins', () => {
    const s = edit(started(2), (x) => { goals(x, A, ['rainy-day-fund']); goals(x, B, ['rainy-day-fund']); player(x, A).stats.savings = 7700; });
    const r = weekC(quiet, s, idle(A, B));
    expect(evs(r.events, 'goal-met')).toMatchObject([{ p: A, goal: 'rainy-day-fund' }]);
    expect(r.state.winners).toEqual([A]);
    expect(r.state.phase).toBe('game-over');
    expect(evs(r.events, 'game-won')).toMatchObject([{ winners: [A] }]);
    expect(evs(r.events, 'catch-up')).toHaveLength(0);
    expect(player(r.state, A).met).toEqual(['rainy-day-fund']);
    expect(run(r.state, { t: 'next-week' }).events[0]).toMatchObject({ e: 'cmd-rejected', why: 'phase' });
  });
  it('a met goal stays met: losing the money later does not undo it, and the last goal wins (v0.3.7)', () => {
    const s = edit(started(2), (x) => { goals(x, A, ['rainy-day-fund', 'megastar']); goals(x, B, ['rainy-day-fund']); player(x, A).stats.savings = 7700; });
    const one = weekC(quiet, s, idle(A, B));
    expect(one.state.winners).toBeUndefined();
    expect(player(one.state, A).met).toEqual(['rainy-day-fund']);
    const next = run(one.state, { t: 'next-week' }).state;
    const two = weekC(quiet, edit(next, (x) => { player(x, A).stats.savings = 0; player(x, A).stats.clout = 4000; }), idle(A, B));
    expect(evs(two.events, 'goal-met')).toMatchObject([{ p: A, goal: 'megastar' }]);
    expect(two.state.winners).toEqual([A]);
  });
  it('several winners → highest netWorth; still tied → shared', () => {
    const s0 = edit(started(3), (x) => { for (const p of x.players) { goals(x, p.id, ['rainy-day-fund']); p.stats.savings = 7800; } player(x, A).stats.cash = 1000; });
    let r = weekC(quiet, s0, idle(A, B, D));
    expect(r.state.winners).toEqual([A]);
    const s1 = edit(s0, (x) => { player(x, A).stats.cash = 200; });
    r = weekC(quiet, s1, idle(A, B, D));
    expect(r.state.winners).toEqual([A, B, D]);
  });
  it('at maxWeeks with no winner: rank by (met, points, netWorth); everyone tied at the top shares', () => {
    const base = edit(started(3, { config: { maxWeeks: 1 } }), (x) => { for (const p of x.players) goals(x, p.id, ['first-stack']); });
    let s = edit(base, (x) => { player(x, A).stats.cash = 4000; player(x, B).stats.cash = 3000; player(x, D).stats.cash = 3000; });
    let r = weekC(quiet, s, idle(A, B, D));
    expect(r.state.winners).toEqual([A]);
    s = edit(base, (x) => { for (const p of x.players) p.stats.cash = 1000; player(x, D).stats.cash = 1500; });
    expect(weekC(quiet, s, idle(A, B, D)).state.winners).toEqual([D]);
    s = edit(base, (x) => { for (const p of x.players) p.stats.cash = 1000; });
    r = weekC(quiet, s, idle(A, B, D));
    expect(r.state.winners).toEqual([A, B, D]);
    expect(r.state.phase).toBe('game-over');
  });
  it('met beats points at the end', () => {
    const base = edit(started(2, { config: { maxWeeks: 1 } }), (x) => { goals(x, A, ['rainy-day-fund', 'first-stack']); goals(x, B, ['first-stack', 'comfortable']); });
    const s = edit(base, (x) => { player(x, A).stats.savings = 7700; player(x, B).stats.cash = 4799; });
    const r = weekC(quiet, s, idle(A, B));
    expect(r.state.winners).toEqual([A]);
  });
  it('catch-up: lowest progress gets it from catchUpFromWeek; ties at the bottom all get it; none when all tied or before', () => {
    const cfg = { catchUpCredits: 1, catchUpCash: 150, catchUpVibes: 10, catchUpFromWeek: 3 };
    const base = edit(started(3, { config: cfg }), (x) => { x.week = 3; for (const p of x.players) goals(x, p.id, ['first-stack']); });
    let s = edit(base, (x) => { player(x, A).stats.cash = 3000; player(x, B).stats.cash = 3000; });
    let r = weekC(quiet, s, idle(A, B, D));
    expect(evs(r.events, 'catch-up')).toMatchObject([{ p: D, credits: 1, cash: 150, vibes: 10 }]);
    expect(player(r.state, D).stats.cash).toBe(350);
    expect(player(r.state, D).freeClasses).toBe(1);
    expect(player(r.state, A).stats.cash).toBe(3000);
    s = edit(base, (x) => { player(x, A).stats.cash = 3000; });
    r = weekC(quiet, s, idle(A, B, D));
    expect(evs(r.events, 'catch-up').map((e) => e.p).sort()).toEqual([B, D].sort());
    r = weekC(quiet, base, idle(A, B, D));
    expect(evs(r.events, 'catch-up')).toHaveLength(0);
    expect(evs(weekC(quiet, started(1), idle(A)).events, 'catch-up')).toHaveLength(0);
    s = edit(base, (x) => { x.week = 2; player(x, A).stats.cash = 3000; });
    expect(evs(weekC(quiet, s, idle(A, B, D)).events, 'catch-up')).toHaveLength(0);
  });
  it('week-summary reports netWorth for everyone (cash + savings + holdings + resale + equity)', () => {
    const s = edit(started(2), (x) => { const a = player(x, A); a.stats.cash = 100; a.stats.savings = 100; a.holdings['stonkr-index'] = 2; a.items.push({ id: 'laptop' }); a.housing = 'owner-condo'; });
    const r = weekC(quiet, s, idle(A, B));
    const nw = (evs(r.events, 'week-summary')[0] as any).netWorth;
    expect(nw[A]).toBe(player(r.state, A).stats.cash + player(r.state, A).stats.savings + 2 * r.state.assets['stonkr-index']!.price + 150 + 3000);
    expect(scores(r.state, C).find((x) => x.p === A)!.netWorth).toBe(nw[A]);
  });
});

describe('next-week', () => {
  it('opens week + 1 with fresh hours, used, burnout, deals', () => {
    let s = edit(started(2), (x) => { player(x, A).stats.vibes = 10; player(x, A).used = { foo: 1 }; });
    const q = variant(world(wev({ id: 'quiet' })));
    let r = weekC(q, s, idle(A, B));
    r = runC(q, r.state, { t: 'next-week' });
    expect(r.state).toMatchObject({ week: 2, phase: 'planning', pending: { plans: {}, deals: [] } });
    expect(player(r.state, A)).toMatchObject({ used: {}, burnout: true, hours: 60 });
  });
});

describe('v0.3.1 rule clarifications', () => {
  const wk = (o: any) => ({ id: 'flagger', pool: 'world', weight: 1, headline: { spicy: 'h' }, body: { spicy: 'b' }, target: 'all', effects: [{ setFlag: 'wf', weeks: 1 }], ...o });
  it('a weeks:1 flag set by a week-end event holds through the NEXT week, then expires', () => {
    const c = variant((x: any) => {
      x.events = [...x.events.filter((e: any) => e.pool !== 'world'), wk({})];
    });
    let r = weekC(c, started(2), idle(A, B));
    expect(player(r.state, A).flags.wf).toBe(2); // set at the end of week 1 → holds through week 2
    r = runC(c, r.state, { t: 'next-week' });
    expect(player(r.state, A).flags.wf).toBe(2); // still on during week 2 planning
  });
  it('a weeks:1 flag set during planning (a step) still holds through that week', () => {
    const c = variant((x: any) => {
      x.locations.find((l: any) => l.actions.length).actions[0] = { ...x.locations.find((l: any) => l.actions.length).actions[0], id: 'flag-act', cost: 0, hours: 1, requires: [], effects: [{ setFlag: 'wf', weeks: 1 }] };
    });
    const l = c.locations.find((q) => q.actions.some((a) => a.id === 'flag-act'))!;
    let s = edit(started(2), (x) => { player(x, A).location = l.id; });
    const r = weekC(c, s, { [A]: [act('flag-act')], [B]: [] });
    expect(player(r.state, A).flags.wf).toBeUndefined(); // set in week 1, expires at the end of week 1
  });
  it('the burnout event is decided after the catch-up bonus', () => {
    const s = edit(started(2, { config: { catchUpCredits: 0, catchUpNudgePct: 0, catchUpVibes: 30, catchUpFromWeek: 1, personalEventPct: 0 } }), (x) => {
      player(x, A).stats.vibes = 25; player(x, A).burnout = false; // goes under the threshold, but catch-up vibes lift it back
      player(x, B).stats.vibes = 80;
      player(x, A).goals = player(x, A).goals.slice(0, 1);
    });
    const r = weekC(C, s, idle(A, B));
    expect(player(r.state, A).stats.vibes).toBeGreaterThanOrEqual(r.state.config.burnoutThreshold);
    expect(evs(r.events, 'burnout').filter((e) => e.p === A)).toEqual([]);
  });
  it('a gte+lte stat condition scores 100% inside the range, and by distance outside it', () => {
    const c = variant((x: any) => { x.goals[0].target = [{ stat: 'cash', gte: 100, lte: 200 }]; });
    const g = c.goals[0]!.id;
    const at = (cash: number) => { const s = edit(started(2), (x) => { player(x, A).goals = [g]; player(x, A).stats.cash = cash; }); return scores(s, c).find((r) => r.p === A)!.points; };
    expect(at(150)).toBe(10000);
    expect(at(50)).toBe(5000);   // below: 50/100
    expect(at(300)).toBe(5000);  // above: 10000 − (300−200)/200
    expect(at(1000)).toBe(0);    // far above clamps at 0
  });
});
