// Technical review (docs/reviews/engine-review.md): one test per bug, plus the review's missing tests
// (prototype ids, mid-week snapshot equivalence, command/state aliasing). All of them pass.
import { describe, expect, it } from 'vitest';
import {
  apply, createGame, deserialize, hashState, isStep, previewPlan, replay, serialize, snapshot, snapshotFromJson, snapshotToJson,
  viewFor, type Command, type GameState, type PlanStep,
} from '../../src';
import { C, SALT, edit, opts, player, run, runC, started, variant, weekC } from '../util';

const quiet = { personalEventPct: 0, catchUpCredits: 0, catchUpNudgePct: 0, catchUpXp: 0, catchUpClasses: 0, catchUpNudges: 0, headStart: {} };
const PROTO = ['constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty', 'isPrototypeOf', 'toLocaleString', 'spectator'];
const withIds = (ids: string[]) => ({ ...opts(2), players: ids.map((id) => ({ id, name: id, avatar: 'a' })) });

describe('review: player ids that are Object.prototype names', () => {
  it.each(PROTO)('createGame rejects the seat id %s', (id) => {
    expect(() => createGame(C, withIds(['ann-id1', id]))).toThrow(/bad or duplicate player id/);
  });
  it('createGame rejects ids outside [A-Za-z0-9_-]{1,32}', () => {
    for (const id of ['a|b', 'a b', '', 'x'.repeat(33)]) expect(() => createGame(C, withIds(['ann-id1', id]))).toThrow();
    expect(() => createGame(C, withIds(['ann-id1', 'p2']))).not.toThrow();
  });
  // Defence in depth: even a hostile state (deserialised, seat renamed) must not read through the prototype chain.
  const hostile = (id: string, mode: 'simultaneous' | 'sequential' = 'simultaneous'): GameState => {
    const s = createGame(C, { ...opts(2), mode, config: { personalEventPct: 0, catchUpCredits: 0, catchUpNudgePct: 0, catchUpXp: 0, catchUpClasses: 0, catchUpNudges: 0, headStart: {} } });
    return apply(edit(s, (x) => { x.players[1]!.id = id; x.players[1]!.offered = x.players[1]!.offered; }), { t: 'close-draft' }).state;
  };
  it('a seat named "constructor" does not crash close-week', () => {
    expect(() => apply(hostile('constructor'), { t: 'close-week', salt: SALT })).not.toThrow();
  });
  it('a seat named "toString" keeps state plain JSON', () => {
    const s = apply(hostile('toString'), { t: 'close-week', salt: SALT }).state;
    expect(() => deserialize(serialize(s))).not.toThrow();
    expect(hashState(JSON.parse(JSON.stringify(s)))).toBe(hashState(s));
  });
  it('a seat named "valueOf" can play in sequential mode', () => {
    const s = hostile('valueOf', 'sequential');
    const other = s.players.map((p) => p.id).find((i) => i !== 'valueOf') as string; // week 1 priority: valueOf, then the other seat
    const r = run(s, { t: 'submit-plan', p: 'valueOf', plan: [] }, { t: 'submit-plan', p: other, plan: [] });
    expect(r.events.filter((e) => e.e === 'cmd-rejected')).toEqual([]);
  });
});

describe('review: shared references', () => {
  it('submit-plan copies the plan: mutating the command afterwards does not change the state', () => {
    const s = started(2);
    const plan: PlanStep[] = [{ do: 'go', to: 'megamart' }];
    const r = apply(s, { t: 'submit-plan', p: s.players[0]!.id, plan });
    const h = hashState(r.state);
    plan.push({ do: 'go', to: 'bank-of-mild-regret' }); // e.g. a planner UI that keeps editing its array
    expect(hashState(r.state)).toBe(h);
  });
});

describe('review: contract conformance', () => {
  it('plans are public once the week is closed (Visibility: hidden "until WeekClosed")', () => {
    const s = started(2);
    const [a, b] = s.players.map((p) => p.id) as [string, string];
    const r = run(s, { t: 'submit-plan', p: a, plan: [] }, { t: 'submit-plan', p: b, plan: [] }, { t: 'close-week', salt: SALT });
    expect(r.state.phase).toBe('week-end');
    expect(Object.keys(viewFor(r.state, a).pending.plans).sort()).toEqual([a, b].sort());
  });
  it('a world assetPrice applies once per event even when requires leaves no target', () => {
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

describe('review: aliasing between commands, events, previews and state', () => {
  it('apply never mutates the input state or the command, and the new state shares nothing with either', () => {
    const s = started(2, { mode: 'sequential' });
    const [a] = s.players.map((p) => p.id) as [string];
    const first = s.players.find((p) => p.id !== a) as { id: string };
    const before = serialize(s);
    const plan: PlanStep[] = [{ do: 'go', to: 'megamart' }];
    const cmd: Command = { t: 'submit-plan', p: first.id, plan };
    const cmdBefore = JSON.stringify(cmd);
    const r = apply(s, cmd);
    expect(serialize(s)).toBe(before);
    expect(JSON.stringify(cmd)).toBe(cmdBefore);
    const h = hashState(r.state);
    plan[0] = { do: 'go', to: 'bank-of-mild-regret' };
    plan.push({ do: 'go', to: 'megamart' });
    expect(hashState(r.state)).toBe(h);
    expect(r.state.pending.plans[first.id]).not.toBe(plan);
    expect(r.state.players).not.toBe(s.players);
  });
  it('pick-goals does not keep the command\'s goals array', () => {
    const s = createGame(C, opts(2));
    const goals = s.players[0]!.offered.slice(0, s.config.goalKeep);
    const r = apply(s, { t: 'pick-goals', p: s.players[0]!.id, goals });
    const h = hashState(r.state);
    goals.length = 0;
    expect(hashState(r.state)).toBe(h);
  });
  it('content is deep-frozen: nothing a client is handed can change the ruleset', () => {
    const before = JSON.stringify(C);
    expect(Object.isFrozen(C)).toBe(true);
    expect(Object.isFrozen(C.goals[0]!.target)).toBe(true);
    expect(() => { (C.locations[0]!.name as { spicy: string }).spicy = 'x'; }).toThrow();
    expect(JSON.stringify(C)).toBe(before);
  });
  it('qty: -0 is normalised: stored plans hold 0 and the step is not a trade', () => {
    const s = started(2);
    const step = JSON.parse('{"do":"action","action":"deposit","qty":-0}') as PlanStep;
    expect(isStep(step)).toBe(true);
    const r = apply(s, { t: 'submit-plan', p: s.players[0]!.id, plan: [step] });
    expect(Object.is((r.state.pending.plans[s.players[0]!.id]![0] as { qty: number }).qty, -0)).toBe(false);
    expect(hashState(r.state)).toBe(hashState(deserialize(serialize(r.state))));
  });
});

describe('review: mid-week snapshot equivalence', () => {
  it.each(['simultaneous', 'sequential'] as const)('after every command (%s) a reloaded/snapshotted state hashes like the live one', (mode) => {
    const o = { ...opts(3, { mode }), config: quiet };
    let s = createGame(C, o);
    const ids = s.players.map((p) => p.id);
    const log: Command[] = [{ t: 'close-draft' }];
    const week = (w: number): Command[] => {
      const order = [...ids].sort((x, y) => (ids.indexOf(x) + w) % 3 - (ids.indexOf(y) + w) % 3);
      const cmds: Command[] = order.map((p) => ({ t: 'submit-plan', p, plan: [{ do: 'go', to: 'megamart' }, { do: 'action', action: 'gig', arg: C.gigs[0]!.id }] as PlanStep[] }));
      cmds.push({ t: 'close-week', salt: mode === 'simultaneous' ? SALT : undefined }, { t: 'next-week' });
      return cmds;
    };
    for (let w = 1; w <= 3; w++) log.push(...week(w));
    const opened: Command[] = [];
    for (const cmd of log) {
      s = apply(s, cmd).state;
      opened.push(cmd);
      const back = deserialize(serialize(s));
      expect(hashState(back)).toBe(hashState(s));
      expect(serialize(back)).toBe(serialize(s));
      const snap = snapshotFromJson(snapshotToJson(snapshot(o, opened, s)));
      expect(hashState(snap.state)).toBe(hashState(s));
      expect(hashState(replay(o, opened).state)).toBe(hashState(s)); // log replay agrees mid-week too
    }
  });
});

describe('review: contract fixes', () => {
  it('viewFor hides other seats\' plans only while the week is open', () => {
    const s = started(2);
    const [a, b] = s.players.map((p) => p.id) as [string, string];
    const mid = run(s, { t: 'submit-plan', p: a, plan: [] }, { t: 'submit-plan', p: b, plan: [] });
    expect(Object.keys(viewFor(mid.state, a).pending.plans)).toEqual([a]);
    expect(viewFor(mid.state, 'spectator').pending.plans).toEqual({});
    const closed = run(mid.state, { t: 'close-week', salt: SALT });
    expect(Object.keys(viewFor(closed.state, 'spectator').pending.plans).sort()).toEqual([a, b].sort());
  });
  it('previewPlan says gigs are valued at base pay', () => {
    const s = edit(started(2), (x) => { x.players[0]!.items.push({ id: 'burner-phone' }); });
    const p = previewPlan(s, s.players[0]!.id, [{ do: 'action', action: 'gig', arg: C.gigs[0]!.id }]);
    expect(p.gigPay).toBe('base');
    expect(p.steps[0]!.rolls?.[0]?.length).toBeGreaterThan(0);
  });
});
