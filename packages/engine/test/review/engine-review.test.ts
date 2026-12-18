// Technical review (docs/reviews/engine-review.md): each `it.fails` demonstrates a real bug and passes once it is fixed
// (then vitest reports it as failing, so flip it to `it`).
import { describe, expect, it } from 'vitest';
import { apply, createGame, deserialize, hashState, serialize, viewFor, type GameState, type PlanStep } from '../../src';
import { C, SALT, edit, player, run, runC, started, variant, weekC } from '../util';

const quiet = { personalEventPct: 0, underdogCash: 0, underdogVibes: 0 };
const table = (ids: string[], mode: 'simultaneous' | 'sequential' = 'simultaneous'): GameState => {
  const s = createGame(C, { seed: 'rv', mode, players: ids.map((id) => ({ id, name: id, avatar: 'a' })), config: quiet });
  return apply(s, { t: 'close-draft' }).state;
};

describe('review: player ids that are Object.prototype names', () => {
  // The contract's id pattern [A-Za-z0-9_-]{6,32} admits these, and a hostile client chooses its own playerId.
  it.fails('a seat named "constructor" does not crash close-week (pending.plans[id] reads Object.prototype)', () => {
    const s = table(['ann-id1', 'constructor']);
    expect(() => apply(s, { t: 'close-week', salt: SALT })).not.toThrow();
  });
  it.fails('a seat named "toString" keeps state plain JSON (a function lands in pending.plans → hash drift on reload)', () => {
    const s = apply(table(['ann-id1', 'toString']), { t: 'close-week', salt: SALT }).state;
    expect(() => deserialize(serialize(s))).not.toThrow();
    expect(hashState(JSON.parse(JSON.stringify(s)))).toBe(hashState(s));
  });
  it.fails('a seat named "valueOf" can play in sequential mode (seen as "already played")', () => {
    const s = table(['valueOf', 'ann-id1'], 'sequential'); // week 1 priority: ann-id1, valueOf
    const r = run(s, { t: 'submit-plan', p: 'ann-id1', plan: [] }, { t: 'submit-plan', p: 'valueOf', plan: [] });
    expect(r.events.filter((e) => e.e === 'cmd-rejected')).toEqual([]);
  });
  it.fails('a seat named "__proto__" has its submitted plan used, not botted', () => {
    const s = table(['ann-id1', '__proto__']);
    const r = run(s, { t: 'submit-plan', p: '__proto__', plan: [{ do: 'go', to: 'megamart' }] }, { t: 'close-week', salt: SALT });
    expect(player(r.state, '__proto__').location).toBe('megamart');
  });
});

describe('review: shared references', () => {
  it.fails('submit-plan copies the plan: mutating the command afterwards does not change the state', () => {
    const s = started(2);
    const plan: PlanStep[] = [{ do: 'go', to: 'megamart' }];
    const r = apply(s, { t: 'submit-plan', p: s.players[0]!.id, plan });
    const h = hashState(r.state);
    plan.push({ do: 'go', to: 'bank-of-mild-regret' }); // e.g. a planner UI that keeps editing its array
    expect(hashState(r.state)).toBe(h);
  });
});

describe('review: contract conformance', () => {
  it.fails('plans are public once the week is closed (Visibility: hidden "until WeekClosed")', () => {
    const s = started(2);
    const [a, b] = s.players.map((p) => p.id) as [string, string];
    const r = run(s, { t: 'submit-plan', p: a, plan: [] }, { t: 'submit-plan', p: b, plan: [] }, { t: 'close-week', salt: SALT });
    expect(r.state.phase).toBe('week-end');
    expect(Object.keys(viewFor(r.state, a).pending.plans).sort()).toEqual([a, b].sort());
  });
  it.fails('a world assetPrice applies once per event even when requires leaves no target', () => {
    const c = variant((x: any) => {
      x.assets[0].weeklyMove = [{ weight: 1, effects: [{ assetPrice: x.assets[0].id, pct: 0 }], text: { spicy: 't' } }];
      x.events = [...x.events.filter((e: any) => e.pool !== 'world'), {
        id: 'pump', pool: 'world', weight: 1, headline: { spicy: 'h' }, body: { spicy: 'b' }, target: 'all',
        requires: [{ stat: 'cash', gte: 999999 }], effects: [{ assetPrice: x.assets[0].id, pct: 50 }],
      }];
    });
    const s = edit(started(2, { config: quiet }), () => {});
    const id = c.assets[0]!.id;
    const r = weekC(c, s, Object.fromEntries(s.players.map((p) => [p.id, []])));
    expect(r.state.assets[id]!.price).toBe(s.assets[id]!.price + Math.trunc((s.assets[id]!.price * 50) / 100));
    void runC;
  });
});
