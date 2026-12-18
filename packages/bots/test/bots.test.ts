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
