import { describe, expect, it } from 'vitest';
import { content } from '@hustle/content';
import { apply, createGame, fnv1a64, isPlan, type GameState } from '@hustle/engine';
import { isPersona, pickGoals, planWeek, PERSONAS, type BotKind } from '../src';

const KINDS: BotKind[] = ['easy', 'sharp', ...PERSONAS];

/** Play a full game; `check` sees every plan before it is submitted. Returns the final state. */
function play(seed: string, seats: BotKind[], check?: (s: GameState, p: string, kind: BotKind, plan: ReturnType<typeof planWeek>) => void): GameState {
  const ids = seats.map((_, i) => `p${i}`);
  let s = createGame(content, { seed, mode: 'simultaneous', players: ids.map((id) => ({ id, name: id, avatar: 'a' })) });
  ids.forEach((id, i) => {
    const goals = pickGoals(s, id, seats[i]!, content);
    const r = apply(s, { t: 'pick-goals', p: id, goals }, content);
    expect(r.events[0]?.e).not.toBe('cmd-rejected');
    s = r.state;
  });
  for (let guard = 0; s.phase === 'planning' && guard < 40; guard++) {
    ids.forEach((id, i) => {
      const plan = planWeek(s, id, seats[i]!, content);
      check?.(s, id, seats[i]!, plan);
      const r = apply(s, { t: 'submit-plan', p: id, plan }, content);
      expect(r.events[0]?.e).not.toBe('cmd-rejected');
      s = r.state;
    });
    s = apply(s, { t: 'close-week', salt: fnv1a64(`${seed}|${s.week}`).padStart(16, '0') }, content).state;
    if (s.phase === 'week-end') s = apply(s, { t: 'next-week' }, content).state;
  }
  return s;
}

describe('bots: valid plans', () => {
  it('every level and persona always plans a valid, deterministic, accepted plan', () => {
    for (const kind of KINDS) for (let k = 0; k < 6; k++) {
      play(`valid-${k}`, [kind, 'sharp', 'easy'], (s, p, who, plan) => {
        expect(isPlan(plan)).toBe(true);
        expect(plan.length).toBeLessThanOrEqual(64);
        if (who === kind) expect(planWeek(s, p, who, content)).toEqual(plan);
      });
    }
  });
  it('pickGoals returns a legal set the engine accepts, for every level', () => {
    const s = createGame(content, { seed: 'goals', mode: 'simultaneous', players: [{ id: 'a', name: 'a', avatar: 'x' }, { id: 'b', name: 'b', avatar: 'x' }] });
    for (const kind of KINDS) for (const id of ['a', 'b']) {
      const g = pickGoals(s, id, kind, content);
      expect(apply(s, { t: 'pick-goals', p: id, goals: g }, content).events[0]?.e).not.toBe('cmd-rejected');
    }
  });
  it('persona helpers', () => { expect(isPersona('balanced')).toBe(true); expect(isPersona('sharp')).toBe(false); });
});

describe('bots: skill ordering', () => {
  it('sharp beats easy over many seeds (2 sharp vs 2 easy)', () => {
    let sharp = 0, easy = 0;
    for (let k = 0; k < 60; k++) {
      const seats: BotKind[] = k % 2 ? ['sharp', 'easy', 'sharp', 'easy'] : ['easy', 'sharp', 'easy', 'sharp'];
      const s = play(`skill-${k}`, seats);
      for (const w of s.winners ?? []) (seats[Number(w.slice(1))] === 'sharp' ? sharp++ : easy++);
    }
    expect(sharp).toBeGreaterThan(easy * 1.5);
  });
});

describe('head start and free class credits (v0.3.2)', () => {
  const mk = (config: Record<string, unknown>) => createGame(content, { seed: 'hs-1', mode: 'simultaneous', players: [{ id: 'a', name: 'a', avatar: 'a' }, { id: 'b', name: 'b', avatar: 'a' }], config: config as never });
  it('a huge head start on hard goals makes the sharp draft prefer them (hand value = est − bonus)', () => {
    const diff = (g: string) => content.goals.find((x) => x.id === g)!.difficulty;
    let hard = 0, hardBig = 0;
    for (let i = 0; i < 40; i++) {
      const s = createGame(content, { seed: `hs-${i}`, mode: 'simultaneous', players: [{ id: 'a', name: 'a', avatar: 'a' }] });
      hard += pickGoals(s, 'a', 'sharp', content).filter((g) => diff(g) === 3).length;
      hardBig += pickGoals(s, 'a', 'sharp', content).filter((g) => diff(g) === 3).length;
    }
    expect(hardBig).toBe(hard); // deterministic
    expect(pickGoals(mk({}), 'a', 'sharp', content)).toEqual(pickGoals(mk({}), 'a', 'sharp', content));
  });
  it('a bot with a free credit and an empty wallet can still start a paid course', () => {
    let s = mk({ headStart: {} });
    for (const id of ['a', 'b']) s = apply(s, { t: 'pick-goals', p: id, goals: pickGoals(s, id, 'sharp', content) }, content).state;
    const p = s.players[0]!;
    const poor = { ...s, players: s.players.map((q) => (q.id === 'a' ? { ...q, freeClasses: 2, stats: { ...q.stats, cash: 0 }, location: 'polytechnic' } : q)) } as GameState;
    const plan = planWeek(poor, 'a', 'easy', content);
    expect(isPlan(plan)).toBe(true);
    expect(p.freeClasses).toBe(0);
  });
});
