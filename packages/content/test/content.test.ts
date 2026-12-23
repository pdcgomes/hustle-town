import { describe, expect, it } from 'vitest';
import { content as core, fullContent as content, rawContent, loadContent, ContentError, CORE_LENGTHS } from '../src';

const clone = () => structuredClone(rawContent) as any;
const problems = (raw: unknown): string => {
  try { loadContent(raw); } catch (e) { expect(e).toBeInstanceOf(ContentError); return (e as Error).message; }
  throw new Error('expected loadContent to fail');
};

describe('bundled content', () => {
  it('loads and has the expected shape', () => {
    expect(content.config.maxWeeks).toBe(16);
    expect(content.locations).toHaveLength(14);
    expect(content.goals.length).toBeGreaterThanOrEqual(content.config.goalOffer);
    expect(loadContent(rawContent)).toEqual(content);
  });
});

describe('broken fixtures fail with clear messages', () => {
  it('unknown fields are errors', () => {
    const r = clone(); r.jobs[0].bonus = 5;
    expect(problems(r)).toMatch(/jobs\.0.*bonus/);
  });
  it('non-integers fail', () => {
    const r = clone(); r.jobs[0].wage = 10.5;
    expect(problems(r)).toMatch(/jobs\.0\.wage/);
  });
  it('bad kebab id', () => {
    const r = clone(); r.items[0].id = 'Not_Kebab';
    expect(problems(r)).toMatch(/items\.0\.id: must be a kebab-case id/);
  });
  it('missing spicy text and bad placeholder', () => {
    const r = clone(); r.locations[0].name = { mild: 'x' };
    expect(problems(r)).toMatch(/locations\.0\.name\.spicy/);
    const r2 = clone(); r2.locations[0].blurb.spicy = 'hi {nobody}';
    expect(problems(r2)).toMatch(/unknown placeholder/);
  });
  it('unknown effect and condition', () => {
    const r = clone(); r.locations[0].actions[0].effects.push({ explode: 1 });
    expect(problems(r)).toMatch(/unknown effect/);
    const r2 = clone(); r2.jobs[0].requires.push({ stat: 'cash' });
    expect(problems(r2)).toMatch(/needs gte or lte/);
    const r3 = clone(); r3.jobs[0].requires.push(5);
    expect(problems(r3)).toMatch(/bad condition/);
    const r4 = clone(); r4.locations[0].actions[0].effects.push({ stat: 'netWorth', add: 1 });
    expect(problems(r4)).toMatch(/stored stats/);
  });
  it('dangling references', () => {
    const r = clone(); r.jobs[0].requires.push({ hasItem: 'nope' });
    expect(problems(r)).toMatch(/jobs\[0\]|jobs\.fry-cook.*unknown item nope/);
    const r2 = clone(); r2.locations[1].jobs.push('ghost-job');
    expect(problems(r2)).toMatch(/unknown job ghost-job/);
  });
  it('structural rules', () => {
    const r = clone(); r.locations[0].services = ['bank', 'pawn'];
    expect(problems(r)).toMatch(/service bank must be at exactly one/);
    const r2 = clone(); r2.locations[1].ring = 0;
    expect(problems(r2)).toMatch(/rings must be/);
    const r3 = clone(); r3.locations[0].actions[0].id = 'gig';
    expect(problems(r3)).toMatch(/built-in action id/);
    const r4 = clone(); r4.items.push({ ...r4.items[0] });
    expect(problems(r4)).toMatch(/duplicate id/);
    const r5 = clone(); r5.events.push({ ...r5.events.find((e: any) => e.pool === 'personal'), id: 'orphan', pool: 'orphan-pool', target: 'drawer' });
    expect(problems(r5)).toMatch(/pool orphan-pool has events but nothing draws it/);
    const r6 = clone(); r6.events[0].durationWeeks = 2; delete r6.events[0].modifiers;
    expect(problems(r6)).toMatch(/durationWeeks without modifiers/);
    const r7 = clone(); r7.assets[0].weeklyMove[0].effects = [{ assetPrice: 'stonkr-index', pct: 1 }];
    expect(problems(r7)).toMatch(/only move this asset/);
  });
  it('flags must be set and read; goals must offer a legal set', () => {
    const r = clone(); r.jobs[0].requires.push({ flag: 'lonely' });
    expect(problems(r)).toMatch(/flag lonely is read but never set/);
    const r2 = clone(); r2.config.goalKeep = 5; r2.goals = r2.goals.filter((g: any) => g.family === 'wealth' || g.family === 'clout');
    expect(problems(r2)).toMatch(/no family-legal set/);
  });
  it('reports several problems at once for cross-checks', () => {
    const r = clone(); r.locations[1].jobs.push('ghost-a'); r.locations[1].shop.push('ghost-b');
    const m = problems(r);
    expect(m).toMatch(/ghost-a/); expect(m).toMatch(/ghost-b/); expect(m).toMatch(/2 problems/);
  });
  it('ids sharing the used counters are unique across actions, gigs, courses and interactions', () => {
    const r = clone(); r.gigs[0].id = r.locations.flatMap((l: any) => l.actions)[0].id;
    expect(problems(r)).toMatch(/also a action|also a gig/);
    const r2 = clone(); r2.interactions[0].id = r2.courses[0].id;
    expect(problems(r2)).toMatch(/share one id space/);
  });
  it('built-in action ids are forbidden for gigs, courses and interactions', () => {
    const r = clone(); r.gigs[0].id = 'work-shift';
    expect(problems(r)).toMatch(/work-shift is a built-in action id/);
  });
  it('Object.prototype names are not ids', () => {
    const r = clone(); r.items[0].id = 'constructor';
    expect(problems(r)).toMatch(/constructor is an Object.prototype name/);
  });
  it('a world assetPrice may not sit inside a roll', () => {
    const r = clone(); const asset = r.assets[0].id;
    const w = r.events.find((e: any) => e.pool === 'world');
    w.effects = [{ roll: [{ weight: 1, effects: [{ assetPrice: asset, pct: 10 }], text: { spicy: 'x' } }] }];
    expect(problems(r)).toMatch(/may not put assetPrice inside a roll/);
  });
  it('loaded content is deep-frozen', () => {
    expect(Object.isFrozen(content)).toBe(true);
    expect(Object.isFrozen(content.locations[0]!.actions[0]!.label)).toBe(true);
  });
  it('rejects a non-object root and missing files', () => {
    expect(problems(null)).toMatch(/\(root\)|expected object/);
    const r = clone(); delete r.barks;
    expect(problems(r)).toMatch(/barks/);
  });
});

describe('the core game', () => {
  it('has the same town and people, four goals, and a number for everything it keeps', () => {
    expect(core.locations.map((l) => [l.id, l.ring, l.keeper.name])).toEqual(content.locations.map((l) => [l.id, l.ring, l.keeper.name]));
    expect(core.jobs.map((j) => j.id)).toEqual(content.jobs.map((j) => j.id));
    expect(core.goals).toHaveLength(4);
    expect(core.goals.flatMap((g) => g.target)).toEqual(['money', 'vibes', 'education', 'career'].map((level) => ({ level })));
    expect(content.config.core).toBeUndefined();
  });
  it('every course costs the same to join and has the same number of classes', () => {
    for (const k of core.courses) expect([k.cost, k.classHours, k.classesNeeded, core.locations.find((l) => l.id === k.location)?.enrolFee]).toEqual([0, 6, 6, 125]);
  });
  it('longer games ask for more of everything', () => {
    const g = (l: 'quick' | 'long') => CORE_LENGTHS[l].core!.goals;
    for (const k of ['money', 'vibes', 'education', 'career'] as const) { expect(g('quick')[k]).toBeLessThan(core.config.core!.goals[k]); expect(g('long')[k]).toBeGreaterThan(core.config.core!.goals[k]); }
  });
});
