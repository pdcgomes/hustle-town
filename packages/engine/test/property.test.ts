import { describe, expect, it } from 'vitest';
import {
  apply, createGame, deserialize, hashState, replay, rulesetHash, serialize, snapshot, snapshotFromJson, snapshotToJson,
  botGoals, botPlan, nextToPlay, seatsWithoutPlan, sequentialSalt, type Command, type GameState,
} from '../src';
import { C, allIntegers, edit, ids, opts, salt, started } from './util';
import { mulberry, playScript, randomPlan } from './play';

const checkState = (s: GameState) => {
  expect(allIntegers(s)).toBeNull();
  for (const p of s.players) {
    expect(p.stats.vibes).toBeGreaterThanOrEqual(0);
    expect(p.stats.vibes).toBeLessThanOrEqual(100);
    for (const k of ['savings', 'clout', 'experience'] as const) expect(p.stats[k]).toBeGreaterThanOrEqual(0);
    expect(p.hours).toBeGreaterThanOrEqual(0);
  }
  for (const [id, a] of Object.entries(s.assets)) expect(a.price).toBeGreaterThanOrEqual(C.assets.find((x) => x.id === id)!.crashFloor);
  for (const j of C.jobs) expect(s.jobs[j.id]!.filled.length).toBeLessThanOrEqual(j.openings);
};

describe('determinism', () => {
  const sc = { name: 'det', strategySeed: 5, opts: { seed: 'det-seed', mode: 'simultaneous' as const, players: opts(3).players } };
  it('same seed and commands → same hashes; replay matches live play', () => {
    const a = playScript(sc), b = playScript(sc);
    expect(a.hashes).toEqual(b.hashes);
    expect(a.log).toEqual(b.log);
    expect(replay(a.opts, a.log).hashes).toEqual(a.hashes);
  });
  it('a different seed gives a different game', () => {
    const a = playScript(sc), b = playScript({ ...sc, opts: { ...sc.opts, seed: 'other-seed' } });
    expect(a.hashes[0]).not.toBe(b.hashes[0]);
  });
  it('salt: same salt → same week; different salt → different rolls', () => {
    const s = started(2);
    const w = (n: string): string => { const r = apply(apply(s, { t: 'close-week', salt: n }).state, { t: 'next-week' }); return hashState(r.state); };
    expect(w(salt(3))).toBe(w(salt(3)));
    const hs = new Set(Array.from({ length: 12 }, (_, i) => w(salt(i + 1))));
    expect(hs.size).toBeGreaterThan(6);
  });
  it('rulesetHash is stable and changes with content', () => {
    expect(rulesetHash(C)).toMatch(/^[0-9a-f]{16}$/);
    expect(rulesetHash(C)).toBe(rulesetHash(structuredClone(C)));
    const c2 = structuredClone(C); c2.config.maxWeeks = 15;
    expect(rulesetHash(c2)).not.toBe(rulesetHash(C));
  });
  it('apply never mutates its input', () => {
    const s = started(3);
    const frozen = JSON.stringify(s);
    apply(s, { t: 'submit-plan', p: ids(3)[0]!, plan: [{ do: 'go', to: 'megamart' }] });
    apply(s, { t: 'close-week', salt: salt(1) });
    expect(JSON.stringify(s)).toBe(frozen);
  });
});

describe('properties', () => {
  it('random legal plans never throw, keep vibes in 0–100 and every number an integer', () => {
    for (let g = 0; g < 8; g++) {
      const rnd = mulberry(100 + g);
      const n = 2 + (g % 5);
      let s = createGame(C, opts(n, { seed: 'prop-' + g, mode: g % 3 === 2 ? 'sequential' : 'simultaneous' }));
      s = apply(s, { t: 'close-draft' }).state;
      for (let w = 0; w < 16 && s.phase === 'planning'; w++) {
        for (const p of s.players) {
          if (s.mode === 'sequential') break;
          const r = apply(s, { t: 'submit-plan', p: p.id, plan: randomPlan(s, p.id, rnd, 20) });
          expect(r.events.filter((e) => e.e === 'cmd-rejected')).toEqual([]);
          s = r.state;
        }
        for (let who = nextToPlay(s); who; who = nextToPlay(s)) s = apply(s, { t: 'submit-plan', p: who, plan: randomPlan(s, who, rnd, 20) }).state;
        s = apply(s, { t: 'close-week', ...(s.mode === 'simultaneous' ? { salt: salt(w * 7919 + g) } : {}) }).state;
        checkState(s);
        if (s.phase === 'week-end') s = apply(s, { t: 'next-week' }).state;
      }
      expect(s.phase).toBe('game-over');
    }
  });
  it('random garbage commands only produce cmd-rejected (or valid transitions) and never throw', () => {
    const rnd = mulberry(7);
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)] as T;
    const [A, B] = ids(2) as [string, string];
    const junk = (): unknown => pick([null, undefined, 0, -1, 1.5, '', 'x', A, B, 'collab-video', 'megamart', [], {}, [{ do: 'go', to: 'megamart' }], [{ do: 'x' }], true, false, { t: 'close-week' }, salt(1), 'nope']);
    const ts = ['pick-goals', 'close-draft', 'propose-deal', 'answer-deal', 'submit-plan', 'close-week', 'next-week', 'set-bot', 'bogus', 5];
    const keys = ['p', 'goals', 'deal', 'interaction', 'target', 'accept', 'plan', 'salt', 'bot'];
    const phases: GameState[] = [createGame(C, opts(2)), started(2), apply(apply(started(2), { t: 'close-week', salt: salt(1) }).state, { t: 'close-week', salt: salt(1) }).state];
    phases.push(edit(started(2), (x) => { x.phase = 'game-over'; }));
    for (let i = 0; i < 4000; i++) {
      const s = pick(phases);
      const cmd: Record<string, unknown> = { t: pick(ts) };
      for (const k of keys) if (rnd() < 0.5) cmd[k] = junk();
      const r = apply(s, cmd as unknown as Command);
      if (r.events.length === 1 && r.events[0]!.e === 'cmd-rejected') expect(r.state).toBe(s);
      else checkState(r.state);
    }
  });
});

describe('serialization and the feedback-mode hook', () => {
  it('serialize/deserialize is lossless and canonical', () => {
    const g = playScript({ name: 's', strategySeed: 9, opts: { seed: 's-seed', mode: 'simultaneous', players: opts(3).players, config: { maxWeeks: 4 } } });
    const r = replay(g.opts, g.log.slice(0, 20));
    const text = serialize(r.state);
    expect(deserialize(text)).toEqual(r.state);
    expect(hashState(deserialize(text))).toBe(hashState(r.state));
    expect(serialize(deserialize(text))).toBe(text);
    expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(r.state)));
    expect(() => deserialize('{"v":2}')).toThrow();
    expect(() => deserialize('[]')).toThrow();
    expect(() => deserialize('nonsense')).toThrow();
  });
  it('state + seed + log round-trip through JSON and replay to the same state', () => {
    const g = playScript({ name: 'f', strategySeed: 3, opts: { seed: 'fb-seed', mode: 'sequential', players: opts(3).players, config: { maxWeeks: 5 } } });
    for (const cut of [0, 7, 21, g.log.length]) {
      const log = g.log.slice(0, cut);
      const live = replay(g.opts, log).state;
      const json = snapshotToJson(snapshot(g.opts, log, live));
      const { snapshot: back, state } = snapshotFromJson(json);
      expect(state).toEqual(live);
      expect(back.seed).toBe('fb-seed');
      expect(back.log).toEqual(log);
      expect(hashState(replay(back.opts, back.log).state)).toBe(hashState(state));
      // and the restored state can keep playing identically
      const next: Command = { t: 'close-week', ...(live.mode === 'simultaneous' ? { salt: salt(1) } : {}) };
      expect(hashState(apply(state, next).state)).toBe(hashState(apply(live, next).state));
    }
    expect(() => snapshotFromJson('{"v":2}')).toThrow();
  });
  it('states hold no undefined, NaN or -0 (JSON-lossless)', () => {
    const g = playScript({ name: 'z', strategySeed: 4, opts: { seed: 'z', mode: 'simultaneous', players: opts(2).players, config: { maxWeeks: 3 } } });
    const s = replay(g.opts, g.log).state;
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('bot fallbacks and helpers', () => {
  it('botPlan gives a legal, deterministic plan; only a meal when no job is available', () => {
    const s = started(2);
    const [A] = ids(2) as [string];
    const plan = botPlan(s, A, 'autopilot', C);
    expect(plan[0]).toMatchObject({ do: 'action', action: 'apply-job' });
    expect(plan.filter((x) => x.do === 'action' && x.action === 'work-shift').length).toBeGreaterThan(4);
    expect(botPlan(s, A, 'sharp', C)).toEqual(plan);
    const stuck = edit(s, (x) => { for (const j of Object.values(x.jobs)) j.filled = Array(99).fill('z'); });
    const meal = (x: any) => x.do === 'action' && x.action === 'buy-item';
    expect(botPlan(stuck, A).every(meal)).toBe(true);
    expect(botPlan(stuck, A)).toHaveLength(1);
    const employed = edit(s, (x) => { x.players[0]!.job = 'fry-cook'; x.players[0]!.burnout = true; for (const j of Object.keys(x.jobs)) if (j !== 'fry-cook') x.jobs[j]!.filled = Array(99).fill('z'); });
    const p2 = botPlan(employed, A);
    expect(p2.every((x) => meal(x) || (x.do === 'action' && x.action === 'work-shift'))).toBe(true);
    expect(p2.filter((x) => !meal(x)).length).toBe(Math.floor((60 - 2) / 16));
    expect(() => botPlan(s, 'ghost')).toThrow();
    expect(() => botGoals(s, 'ghost')).toThrow();
  });
  it('sequential helpers', () => {
    const s = started(3, { mode: 'sequential' });
    expect(nextToPlay(s)).toBe(ids(3)[1]);
    expect(seatsWithoutPlan(s)).toEqual([ids(3)[1], ids(3)[2], ids(3)[0]]);
    expect(sequentialSalt(s)).toMatch(/^[0-9a-f]{16}$/);
    expect(nextToPlay(started(2))).toBeUndefined();
  });
});
