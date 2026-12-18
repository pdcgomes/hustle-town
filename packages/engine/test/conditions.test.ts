import { describe, expect, it } from 'vitest';
import type { Condition } from '@hustle/content';
import { holdsAll, condScore, goalScore, goalMet, statValue, netWorth } from '../src/core';
import { ixOf } from '../src/ix';
import { C, edit, ids, player, started } from './util';

const ix = ixOf(C);
const [A] = ids(1) as [string];

describe('conditions', () => {
  const s = edit(started(2), (x) => {
    const a = player(x, A);
    a.stats.cash = 500; a.stats.clout = 40; a.items.push({ id: 'laptop' }); a.courses['intro-adulting'] = 2; a.courses['business-admin'] = 1;
    a.housing = 'studio-flat'; a.flags = { hype: 3 }; a.job = 'stock-shelver';
  });
  const me = player(s, A);
  const t = (c: Condition) => holdsAll(ix, s, me, [c]);
  it('evaluates every kind', () => {
    expect(t({ stat: 'cash', gte: 500 })).toBe(true);
    expect(t({ stat: 'cash', gte: 501 })).toBe(false);
    expect(t({ stat: 'cash', lte: 500 })).toBe(true);
    expect(t({ stat: 'cash', gte: 100, lte: 400 })).toBe(false);
    expect(t({ stat: 'education', gte: 1 })).toBe(true);
    expect(t({ stat: 'education', gte: 2 })).toBe(false);
    expect(t({ stat: 'career', gte: 1 })).toBe(true);
    expect(t({ stat: 'netWorth', gte: 500 + 50 })).toBe(true);
    expect(t({ hasItem: 'laptop' })).toBe(true);
    expect(t({ lacksItem: 'laptop' })).toBe(false);
    expect(t({ completedCourse: 'intro-adulting' })).toBe(true);
    expect(t({ completedCourse: 'business-admin' })).toBe(false);
    expect(t({ completedCourse: 'nope' })).toBe(false);
    expect(t({ housingTierGte: 3 })).toBe(true);
    expect(t({ housingTierGte: 4 })).toBe(false);
    expect(t({ housingIs: 'studio-flat' })).toBe(true);
    expect(t({ flag: 'hype' })).toBe(true);
    expect(t({ flag: 'hype', is: false })).toBe(false);
    expect(t({ flag: 'other', is: false })).toBe(true);
    expect(t({ any: [{ hasItem: 'nope-item' }, { stat: 'clout', gte: 40 }] })).toBe(true);
    expect(t({ all: [{ hasItem: 'laptop' }, { stat: 'clout', gte: 41 }] })).toBe(false);
    expect(holdsAll(ix, s, me, undefined)).toBe(true);
    expect(statValue(ix, s, player(started(2), A), 'career')).toBe(0);
  });
  it('scores progress for each kind', () => {
    expect(condScore(ix, s, me, { stat: 'clout', gte: 80 })).toBe(5000);
    expect(condScore(ix, s, me, { stat: 'clout', gte: 40 })).toBe(10000);
    expect(condScore(ix, s, me, { stat: 'clout', gte: 3 * 40 })).toBe(3333);
    expect(condScore(ix, s, me, { stat: 'clout', lte: 10 })).toBe(0);
    expect(condScore(ix, s, me, { completedCourse: 'business-admin' })).toBe(3333);
    expect(condScore(ix, s, me, { completedCourse: 'nope' })).toBe(0);
    expect(condScore(ix, s, me, { housingTierGte: 4 })).toBe(7500);
    expect(condScore(ix, s, me, { all: [{ stat: 'clout', gte: 80 }, { hasItem: 'x' }] })).toBe(2500);
    expect(condScore(ix, s, me, { any: [{ stat: 'clout', gte: 80 }, { stat: 'clout', gte: 400 }] })).toBe(5000);
    expect(condScore(ix, s, me, { hasItem: 'nope' })).toBe(0);
    expect(goalScore(ix, s, me, 'nope')).toBe(0);
    expect(goalMet(ix, s, me, 'nope')).toBe(false);
    expect(goalScore(ix, s, edit(s, (x) => { player(x, A).stats.cash = 0; }).players[0]!, 'first-stack')).toBeLessThan(10000);
  });
  it('netWorth: cash + savings + holdings × price + resale + equity; negative cash counts', () => {
    const x = edit(s, (y) => { const a = player(y, A); a.stats.cash = -100; a.stats.savings = 50; a.holdings['gourd-coin'] = 3; a.housing = 'owner-condo'; });
    expect(netWorth(ix, x, player(x, A))).toBe(-100 + 50 + 60 + 150 + 4500);
  });
});
