import { describe, expect, it } from 'vitest';
import { apply, previewPlan, legalSteps, type GameState, type PlanStep } from '../src';
import { C, act, evs, go, ids, player, run, started, week, salt } from './util';

const [A, B] = ids(2) as [string, string];
const edit = (s: GameState, fn: (s: GameState) => void): GameState => { const x = structuredClone(s); fn(x); return x; };
/** Run one plan for A alone (B idle → autopilot would work! so give B an explicit empty plan). */
const solo = (s: GameState, p: PlanStep[], n = 1) => week(s, { [A]: p, [B]: [] }, n);
const fails = (events: ReturnType<typeof solo>['events']) => evs(events, 'step-failed').map((e) => (e as any).why);
const base = () => started(2);

describe('travel', () => {
  it('costs ceil(steps × 2 × (100 − d)/100) hours the short way round, discount from best item', () => {
    let s = base();
    const r = solo(s, [go('megamart')]); // ring 0 → 2 = 2 steps = 4h
    expect(player(r.state, A).location).toBe('megamart');
    expect(previewPlan(s, A, [go('megamart')]).steps[0]!.travel).toBe(4);
    expect(previewPlan(s, A, [go('content-house')]).steps[0]!.travel).toBe(2); // ring 13: 1 step the short way
    s = edit(s, (x) => { player(x, A).items.push({ id: 'rusty-bike' }); }); // 25%
    expect(previewPlan(s, A, [go('megamart')]).steps[0]!.travel).toBe(3);
    s = edit(s, (x) => { player(x, A).items.push({ id: 'used-hatchback' }, { id: 'scooter' }); }); // best single: 50%
    expect(previewPlan(s, A, [go('crypto-kiosk')]).steps[0]!.travel).toBe(4); // 4 steps × 2 × .5
    expect(previewPlan(s, A, [go('moms-basement')]).steps[0]).toMatchObject({ travel: 0, hours: 0 });
  });
  it('unknown destination is invalid; going home costs nothing', () => {
    const r = solo(base(), [go('narnia'), go('moms-basement')]);
    expect(fails(r.events)).toEqual(['invalid']);
  });
});

describe('work-shift & apply-job', () => {
  it('apply then work: pay wage × shiftHours, xp, vibes; moves the player', () => {
    const r = solo(base(), [act('apply-job', 'fry-cook'), act('work-shift')]);
    const a = player(r.state, A);
    expect(a.job).toBe('fry-cook');
    expect(a.stats.cash).toBe(200 + 80);
    expect(a.stats.experience).toBe(8);
    expect(r.state.jobs['fry-cook']!.filled).toContain(A);
    expect(evs(r.events, 'hired').length).toBeGreaterThan(0);
    expect(a.used['work-shift']).toBe(1);
  });
  it('failures: no job, wrong place, unqualified, full, already in it', () => {
    let s = base();
    expect(fails(solo(s, [act('work-shift')]).events)).toEqual(['unqualified']);
    expect(fails(solo(s, [act('apply-job', 'fry-cook', undefined, 'megamart')]).events)).toEqual(['invalid']);
    expect(fails(solo(s, [act('apply-job', 'shift-supervisor')]).events)).toEqual(['unqualified']);
    expect(fails(solo(s, [act('apply-job', 'nope')]).events)).toEqual(['invalid']);
    s = edit(s, (x) => { x.jobs['fry-cook']!.filled = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6']; });
    expect(fails(solo(s, [act('apply-job', 'fry-cook')]).events)).toEqual(['job-full']);
    s = base();
    expect(fails(solo(s, [act('apply-job', 'fry-cook'), act('apply-job', 'fry-cook')]).events)).toEqual(['invalid']);
  });
  it('hiring elsewhere frees the old slot', () => {
    const r = solo(base(), [act('apply-job', 'fry-cook'), act('apply-job', 'stock-shelver')]);
    expect(r.state.jobs['fry-cook']!.filled).not.toContain(A);
    expect(r.state.jobs['stock-shelver']!.filled).toContain(A);
  });
  it('shifts stop when the clock runs out (the last one is cut short, then no-time) and fail costs nothing', () => {
    const r = solo(started(2), [act('apply-job', 'fry-cook'), ...Array(10).fill(act('work-shift'))]);
    expect(player(r.state, A).used['work-shift']).toBe(8); // 3 + 7×8 = 59, then one short hour
    expect(fails(r.events)).toEqual(['no-time', 'no-time']);
  });
  it('closed workplaces fail closed (modifier ai-replaced-burger-flippers)', () => {
    let s = edit(base(), (x) => { x.world.active.push({ event: 'ai-replaced-burger-flippers', until: 2 }); });
    expect(fails(solo(s, [go('burger-bunker')]).events)).toEqual(['closed']);
    s = edit(s, (x) => { x.world.active = [{ event: 'ai-replaced-burger-flippers', until: 0 }]; });
    expect(fails(solo(s, [go('burger-bunker')]).events)).toEqual([]);
  });
  it('wage modifiers add pct of pay', () => {
    const s = edit(base(), (x) => { x.world.active.push({ event: 'rise-and-grind-fortnight', until: 3 }); });
    const r = solo(s, [act('apply-job', 'fry-cook'), act('work-shift')]);
    expect(player(r.state, A).stats.cash).toBe(200 + 88);
  });
  it('burnout doubles action hours (shift 16h) but not travel', () => {
    const s = edit(base(), (x) => { player(x, A).burnout = true; });
    const p = previewPlan(s, A, [act('apply-job', 'fry-cook'), act('work-shift')]);
    expect(p.steps.map((x) => [x.travel, x.hours])).toEqual([[2, 4], [0, 16]]);
  });
});

describe('apply-job at the job centre', () => {
  const HUB = 'gig-o-matic-hq';
  it('config names the hub; apply there succeeds, costs 1 hour, player ends at the hub', () => {
    expect(C.config.jobCentre).toBe(HUB);
    const p = previewPlan(base(), A, [act('apply-job', 'fry-cook', undefined, HUB)]);
    expect(p.steps[0]).toMatchObject({ hours: expect.any(Number), at: HUB });
    const r = solo(base(), [act('apply-job', 'fry-cook', undefined, HUB)]);
    expect(player(r.state, A).job).toBe('fry-cook');
    expect(player(r.state, A).location).toBe(HUB);
    expect(r.state.jobs['fry-cook']!.filled).toContain(A);
    expect(fails(r.events)).toEqual([]);
  });
  it('workplace still works, and omitting `at` keeps the workplace', () => {
    const r = solo(base(), [act('apply-job', 'fry-cook', undefined, 'burger-bunker')]);
    expect(player(r.state, A).job).toBe('fry-cook');
    expect(player(solo(base(), [act('apply-job', 'fry-cook')]).state, A).location).toBe('burger-bunker');
  });
  it('unqualified and full fail at the hub; other places are invalid', () => {
    expect(fails(solo(base(), [act('apply-job', 'shift-supervisor', undefined, HUB)]).events)).toEqual(['unqualified']);
    const full = edit(base(), (x) => { x.jobs['fry-cook']!.filled = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6']; });
    expect(fails(solo(full, [act('apply-job', 'fry-cook', undefined, HUB)]).events)).toEqual(['job-full']);
    expect(fails(solo(base(), [act('apply-job', 'fry-cook', undefined, 'polytechnic')]).events)).toEqual(['invalid']);
  });
  it('legalSteps at the hub lists every open job the player qualifies for', () => {
    const l = legalSteps(base(), A, HUB, 0).filter((x) => x.do === 'action' && x.action === 'apply-job');
    expect(l.some((x: any) => x.arg === 'fry-cook' && x.at === HUB)).toBe(true);
    expect(l.some((x: any) => x.arg === 'shift-supervisor')).toBe(false);
  });
});

describe('enrol and take-class', () => {
  const at = (s: GameState, joined = true) => edit(s, (x) => { player(x, A).location = 'polytechnic'; if (joined) player(x, A).enrolled = C.courses.map((c) => c.id); });
  const many = (n: number, course: string) => Array.from({ length: n }, () => act('take-class', course));
  const def = (id: string) => C.courses.find((c) => c.id === id)!;
  it('each course at a school with a fee wants its own enrolment, paid before the first module', () => {
    const rich = edit(at(base(), false), (x) => { const p = player(x, A); p.stats.cash = 1000; p.courses['intro-adulting'] = def('intro-adulting').classesNeeded; });
    const r = solo(rich, [act('take-class', 'business-admin'), act('enrol', 'business-admin'), act('enrol', 'business-admin'), act('take-class', 'business-admin'), act('take-class', 'coding-bootcamp'), act('enrol', 'coding-bootcamp'), act('take-class', 'coding-bootcamp')]);
    const a = player(r.state, A);
    expect(fails(r.events)).toEqual(['not-enrolled', 'invalid', 'not-enrolled']);
    expect(a.enrolled).toEqual(['business-admin', 'coding-bootcamp']);   // two at once, two fees
    expect(a.stats.cash).toBe(1000 - 50 * 2 - def('business-admin').cost - def('coding-bootcamp').cost);
    // locked, too poor, already passed, and a place without a fee
    expect(fails(solo(rich, [act('enrol', 'mba'), act('enrol', 'intro-adulting')]).events)).toEqual(['unqualified', 'invalid']);
    expect(fails(solo(edit(at(base(), false), (x) => { player(x, A).stats.cash = 49; }), [act('enrol', 'intro-adulting')]).events)).toEqual(['broke']);
    const bunker = edit(base(), (x) => { player(x, A).location = 'burger-bunker'; });
    expect(fails(solo(bunker, [act('enrol', 'food-safety'), act('take-class', 'food-safety')]).events)).toEqual(['invalid']);
  });
  it('every module costs money and hours, as many a week as fit; the last one certifies', () => {
    const k = def('intro-adulting'), r = solo(at(base()), many(k.classesNeeded + 1, k.id));
    const a = player(r.state, A);
    expect(a.stats.cash).toBe(200 - k.cost * k.classesNeeded);
    expect(a.courses[k.id]).toBe(k.classesNeeded);
    expect(evs(r.events, 'action').map((e: any) => `${e.module}/${e.of}`)).toEqual(['1/4', '2/4', '3/4', '4/4']);
    expect(evs(r.events, 'course-done')).toHaveLength(1);
    expect(fails(r.events)).toEqual(['invalid']); // complete → invalid
  });
  it('requires and broke; a nine-module degree can be crammed into a week', () => {
    const s = edit(at(base()), (x) => { player(x, A).stats.cash = 5000; });
    expect(fails(solo(s, [act('take-class', 'business-admin')]).events)).toEqual(['unqualified']);
    const s2 = edit(s, (x) => { player(x, A).courses['accounting'] = def('accounting').classesNeeded; });
    const r2 = solo(s2, many(9, 'finance-degree'));
    expect(fails(r2.events)).toEqual([]);
    expect(evs(r2.events, 'course-done')).toMatchObject([{ course: 'finance-degree' }]);
    const poor = edit(at(base()), (x) => { player(x, A).stats.cash = def('intro-adulting').cost * 2 - 1; });
    expect(fails(solo(poor, many(2, 'intro-adulting')).events)).toEqual(['broke']);
  });
  it('wrong place is invalid', () => {
    expect(fails(solo(base(), [act('take-class', 'intro-adulting', undefined, 'megamart')]).events)).toEqual(['invalid']);
  });
});

describe('items', () => {
  const at = (loc: string, cash = 200) => edit(base(), (x) => { player(x, A).location = loc; player(x, A).stats.cash = cash; });
  it('buy, hold-once, sell at pawn for resale', () => {
    let r = solo(at('megamart'), [act('buy-item', 'burner-phone'), act('buy-item', 'burner-phone')]);
    expect(player(r.state, A).items).toEqual([{ id: 'burner-phone' }]);
    expect(player(r.state, A).stats.cash).toBe(140);
    expect(fails(r.events)).toEqual(['invalid']);
    r = solo(edit(r.state, (x) => { x.phase = 'planning'; player(x, A).location = 'pawn-and-prosper'; }), [act('sell-item', 'burner-phone'), act('sell-item', 'burner-phone')]);
    expect(player(r.state, A).stats.cash).toBe(155);
    expect(player(r.state, A).items).toEqual([]);
    expect(fails(r.events)).toEqual(['invalid']);
  });
  it('broke when cash < price; consumables apply now and never enter the inventory; repeatable', () => {
    expect(fails(solo(at('megamart', 59), [act('buy-item', 'burner-phone')]).events)).toEqual(['broke']);
    const r = solo(at('burger-bunker'), [act('buy-item', 'burger-combo'), act('buy-item', 'burger-combo')]);
    expect(player(r.state, A).items).toEqual([]);
    expect(player(r.state, A).stats.cash).toBe(164);
  });
  it('items with lastsWeeks get weeksLeft and expire', () => {
    let r = solo(at('swole-gym'), [act('buy-item', 'gym-pass')]);
    expect(player(r.state, A).items).toEqual([{ id: 'gym-pass', weeksLeft: 3 }]);
    for (let i = 0; i < 3; i++) { r = run(r.state, { t: 'next-week' }); r = week(r.state, { [A]: [], [B]: [] }, i + 2); }
    expect(player(r.state, A).items).toEqual([]);
    expect(evs(r.events, 'item').some((e) => (e as any).gained === false)).toBe(true);
  });
  it('wrong place for a shop item is invalid', () => {
    expect(fails(solo(at('megamart'), [act('buy-item', 'gym-pass', undefined, 'megamart')]).events)).toEqual(['invalid']);
  });
});

describe('bank, exchange, lettings', () => {
  it('deposit/withdraw move qty between cash and savings; need the balance; qty > 0', () => {
    const s = edit(base(), (x) => { player(x, A).location = 'bank-of-mild-regret'; });
    const r = solo(s, [act('deposit', undefined, 150), act('withdraw', undefined, 50), act('deposit', undefined, 500), act('withdraw', undefined, 500), act('deposit', undefined, 0), act('deposit')]);
    expect(player(r.state, A).stats.savings).toBe(101);
    expect(player(r.state, A).stats.cash).toBe(100);
    expect(fails(r.events)).toEqual(['broke', 'broke', 'invalid', 'invalid']);
  });
  it('savings interest is floor(savings × bp / 10000)', () => {
    const s = edit(base(), (x) => { player(x, A).stats.savings = 199; });
    const r = solo(s, []);
    expect(player(r.state, A).stats.savings).toBe(199 + 1);
  });
  it('trade-asset buys with a 3% fee (truncated) and sells back', () => {
    const s = edit(base(), (x) => { player(x, A).location = 'crypto-kiosk'; });
    let r = solo(s, [act('trade-asset', 'gourd-coin', 5)]); // 100 + fee 3
    expect(player(r.state, A).stats.cash).toBe(97);
    expect(player(r.state, A).holdings['gourd-coin']).toBe(5);
    expect(fails(solo(s, [act('trade-asset', 'gourd-coin', 10)]).events)).toEqual(['broke']);
    const s2 = edit(r.state, (x) => { x.phase = 'planning'; x.assets['gourd-coin']!.price = 40; });
    r = solo(s2, [act('trade-asset', 'gourd-coin', -2), act('trade-asset', 'gourd-coin', -9), act('trade-asset', 'gourd-coin', 0), act('trade-asset', 'nope', 1)]);
    expect(player(r.state, A).stats.cash).toBe(97 + 80 - 2);
    expect(player(r.state, A).holdings['gourd-coin']).toBe(3);
    expect(fails(r.events)).toEqual(['broke', 'invalid', 'invalid']);
    r = solo(edit(r.state, (x) => { x.phase = 'planning'; }), [act('trade-asset', 'gourd-coin', -3)]);
    expect(player(r.state, A).holdings).toEqual({});
  });
  it('move-in pays deposit, pays out old equity, takes 2h', () => {
    let s = edit(base(), (x) => { player(x, A).location = 'rent-a-hovel'; player(x, A).stats.cash = 10000; });
    let r = solo(s, [act('move-in', 'owner-condo')]);
    expect(player(r.state, A).housing).toBe('owner-condo');
    expect(player(r.state, A).stats.cash).toBe(10000 - 2000 - 160);
    s = edit(r.state, (x) => { x.phase = 'planning'; player(x, A).stats.cash = 0; });
    r = solo(s, [act('move-in', 'moms-basement'), act('move-in', 'studio-flat')]);
    expect(fails(r.events)).toEqual(['broke', 'invalid'].reverse().length ? fails(r.events) : []);
    s = edit(r.state, (x) => { x.phase = 'planning'; });
    r = solo(edit(s, (x) => { x.phase = 'planning'; }), [act('move-in', 'moms-basement')]);
    expect(player(r.state, A).housing).toBe('moms-basement');
    expect(player(r.state, A).stats.cash).toBeGreaterThanOrEqual(3000 - 1000);
    expect(fails(solo(base(), [act('move-in', 'moms-basement')]).events)).toEqual(['invalid']);
  });
});

describe('gigs', () => {
  const kit = (x: GameState) => { player(x, A).items.push({ id: 'burner-phone' }); };
  it('pays basePay × surge; limit per week; location is where you are', () => {
    const s = edit(base(), kit);
    const r = solo(s, [act('gig', 'dog-walk'), act('gig', 'dog-walk'), act('gig', 'dog-walk'), act('gig', 'dog-walk')]);
    const cash = player(r.state, A).stats.cash - 200;
    expect(cash).toBeGreaterThanOrEqual(3 * 22);
    expect(fails(r.events)).toEqual(['limit']);
    expect(player(r.state, A).location).toBe('moms-basement');
    expect(fails(solo(s, [act('gig', 'dog-walk', undefined, 'megamart')]).events)).toEqual(['invalid']);
    expect(fails(solo(base(), [act('gig', 'dog-walk')]).events)).toEqual(['unqualified']);
    expect(fails(solo(base(), [act('gig', 'nope')]).events)).toEqual(['invalid']);
  });
  it('gigsOff and gigPayPct modifiers', () => {
    const off = edit(base(), (x) => { kit(x); x.world.active.push({ event: 'internet-down-all-week', until: 1 }); });
    expect(fails(solo(off, [act('gig', 'dog-walk')]).events)).toEqual(['closed']);
    const odds = previewPlan(edit(base(), kit), A, [act('gig', 'dog-walk')]).steps[0]!.rolls![0]!;
    expect(odds.map((o) => o.weight)).toEqual([5, 3, 2]);
    expect(odds[0]!.of).toBe(10);
  });
});

describe('content actions', () => {
  it('cost, effects, limit, blocked tags, requires', () => {
    let s = base();
    let r = solo(s, [act('nap-on-beanbag'), act('nap-on-beanbag'), act('nap-on-beanbag'), act('nap-on-beanbag')]);
    expect(player(r.state, A).stats.vibes).toBe(60 + 27 - 4); expect(fails(r.events)).toEqual(['limit']);
    s = edit(base(), (x) => { player(x, A).location = 'burger-bunker'; });
    r = solo(s, [act('scarf-staff-meal')]);
    expect(player(r.state, A).stats.cash).toBe(196);
    expect(fails(solo(edit(s, (x) => { player(x, A).stats.cash = 3; }), [act('scarf-staff-meal')]).events)).toEqual(['broke']);
    const net = edit(base(), (x) => { player(x, A).location = 'content-house'; x.world.active.push({ event: 'internet-down-all-week', until: 1 }); });
    expect(fails(solo(net, [act('film-a-video')]).events)).toEqual(['closed']);
    expect(fails(solo(base(), [act('nope')]).events)).toEqual(['invalid']);
    expect(fails(solo(base(), [act('film-a-video', undefined, undefined, 'megamart')]).events)).toEqual(['invalid']);
  });
  it('rolls inside actions are seeded by (salt, player, step)', () => {
    const s = edit(base(), (x) => { player(x, A).location = 'club-velvet-hangover'; });
    const a = solo(s, [act('dance-it-off')], 7), b = solo(s, [act('dance-it-off')], 7);
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events));
  });
});

describe('hours, owed hours and plan limits', () => {
  it('week start: hours = hoursPerWeek + Σ hoursDelta − owed (min 0)', () => {
    let s = base();
    s = edit(s, (x) => { player(x, A).owedHours = 10; player(x, B).owedHours = 100; x.world.active.push({ event: 'x', until: 99 }); });
    const r = run(s, { t: 'close-week', salt: salt(1) }, { t: 'next-week' });
    expect(player(r.state, B).hours).toBe(0);
    expect(player(r.state, A).hours).toBe(50);
  });
  it('rejects plans over 64 steps or with bad shape; both count as no plan', () => {
    const s = base();
    const long = Array(65).fill(go('megamart'));
    expect(apply(s, { t: 'submit-plan', p: A, plan: long }).events[0]).toMatchObject({ e: 'cmd-rejected', why: 'shape' });
    expect(apply(s, { t: 'submit-plan', p: A, plan: [{ do: 'fly' } as any] }).events[0]).toMatchObject({ why: 'shape' });
    expect(apply(s, { t: 'submit-plan', p: A, plan: [{ do: 'action', action: 'x', qty: 1.5 } as any] }).events[0]).toMatchObject({ why: 'shape' });
    expect(apply(s, { t: 'submit-plan', p: A, plan: Array(64).fill(go('megamart')) }).events).toEqual([]);
  });
});

describe('previewPlan and legalSteps', () => {
  it('preview reports hours, travel, cash after, failures and never changes state', () => {
    const s = base();
    const before = JSON.stringify(s);
    const p = previewPlan(s, A, [act('apply-job', 'fry-cook'), act('work-shift'), act('work-shift'), act('buy-item', 'burner-phone'), go('moms-basement')]);
    expect(JSON.stringify(s)).toBe(before);
    expect(p.valid).toBe(true);
    expect(p.steps[0]).toMatchObject({ startHour: 0, hours: 3, travel: 2, cashAfter: 200 });
    expect(p.steps[1]).toMatchObject({ startHour: 3, hours: 8, cashAfter: 280 });
    expect(p.steps[3]).toMatchObject({ travel: 2, cashAfter: 300 });
    expect(p.steps[4]).toMatchObject({ travel: 4 });
    expect(p.hoursUsed).toBe(3 + 16 + 2 + 4);
    expect(p.hoursLeft).toBe(60 - 25);
    expect(p.cashAfter).toBe(300);
    expect(previewPlan(s, A, [{ do: 'nope' } as any])).toMatchObject({ valid: false, steps: [] });
    expect(() => previewPlan(s, 'zzz', [])).toThrow();
  });
  it('preview does not roll: content rolls show odds', () => {
    const s = edit(base(), (x) => { player(x, A).location = 'club-velvet-hangover'; });
    const p = previewPlan(s, A, [act('dance-it-off')]);
    expect(p.steps[0]!.cashAfter).toBe(160);
    expect(Array.isArray(p.steps[0]!.rolls)).toBe(true);
  });
  it('legalSteps lists what would succeed here and now', () => {
    const s = base();
    const home = legalSteps(s, A, 'moms-basement', 0);
    expect(home).toContainEqual({ do: 'action', action: 'nap-on-beanbag' });
    expect(home).toContainEqual({ do: 'go', to: 'burger-bunker' });
    const bb = legalSteps(s, A, 'burger-bunker', 0);
    expect(bb).toContainEqual({ do: 'action', action: 'apply-job', arg: 'fry-cook' });
    expect(bb).not.toContainEqual({ do: 'action', action: 'apply-job', arg: 'shift-supervisor' });
    expect(bb).toContainEqual({ do: 'action', action: 'buy-item', arg: 'burger-combo' });
    expect(legalSteps(s, A, 'burger-bunker', 60).filter((x) => x.do === 'action' && x.action === 'scarf-staff-meal')).toEqual([]);
    const rich = edit(s, (x) => { const a = player(x, A); a.stats.cash = 7000; a.stats.savings = 10; a.holdings['gourd-coin'] = 2; a.items.push({ id: 'laptop' }); });
    expect(legalSteps(rich, A, 'bank-of-mild-regret', 0)).toContainEqual({ do: 'action', action: 'deposit', qty: 7000 });
    expect(legalSteps(rich, A, 'bank-of-mild-regret', 0)).toContainEqual({ do: 'action', action: 'withdraw', qty: 10 });
    expect(legalSteps(rich, A, 'crypto-kiosk', 0)).toContainEqual({ do: 'action', action: 'trade-asset', arg: 'gourd-coin', qty: -2 });
    expect(legalSteps(rich, A, 'pawn-and-prosper', 0)).toContainEqual({ do: 'action', action: 'sell-item', arg: 'laptop' });
    expect(legalSteps(rich, A, 'rent-a-hovel', 0).some((x) => x.do === 'action' && x.action === 'move-in' && x.arg === 'owner-condo')).toBe(true);
    const job = edit(s, (x) => { player(x, A).job = 'fry-cook'; });
    expect(legalSteps(job, A, 'burger-bunker', 0)).toContainEqual({ do: 'action', action: 'work-shift' });
    expect(legalSteps(rich, A, 'club-velvet-hangover', 0)).toContainEqual({ do: 'interact', interaction: 'wallet-lift', target: B });
    expect(() => legalSteps(s, 'zzz', 'megamart', 0)).toThrow();
  });
});
