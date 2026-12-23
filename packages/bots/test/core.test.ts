import { describe, expect, it } from 'vitest';
import { coreContent as C, CORE_LENGTHS } from '@hustle/content';
import { apply, createGame, type GameEvent, type GameState } from '@hustle/engine';
import { planWeek, type BotKind } from '../src';

function play(seed: string, kinds: BotKind[], length: 'quick' | 'standard' | 'long'): { s: GameState; ev: GameEvent[] } {
  let s = createGame(C, { seed, mode: 'simultaneous', config: CORE_LENGTHS[length], players: kinds.map((_, i) => ({ id: `p${i}`, name: `B${i}`, avatar: 'x' })) });
  const ev: GameEvent[] = [];
  while (s.phase === 'planning') {
    kinds.forEach((k, i) => { s = apply(s, { t: 'submit-plan', p: `p${i}`, plan: planWeek(s, `p${i}`, k, C) }, C).state; });
    const r = apply(s, { t: 'close-week', salt: String(s.week).padStart(16, '0') }, C);
    ev.push(...r.events); s = r.state;
    if (s.phase === 'week-end') s = apply(s, { t: 'next-week' }, C).state;
  }
  return { s, ev };
}

describe('bots in the core game', () => {
  for (const length of ['quick', 'standard', 'long'] as const) it(`finish a ${length} game on goals`, () => {
    for (const seed of ['a', 'b', 'c']) {
      const { s } = play(seed, ['sharp', 'easy', 'sharp'], length);
      expect(s.players.some((p) => p.met.length === 4)).toBe(true);
      expect(s.week).toBeLessThan(s.config.maxWeeks);
    }
  });
  it('a lone planner never plans a step that fails, and plans the same week twice', () => {
    const { ev } = play('solo', ['sharp'], 'standard');
    expect(ev.filter((e) => e.e === 'step-failed')).toEqual([]);
    const s = createGame(C, { seed: 'x', mode: 'simultaneous', players: [{ id: 'p0', name: 'B', avatar: 'x' }] });
    for (const k of ['sharp', 'easy', 'autopilot'] as const) expect(planWeek(s, 'p0', k, C)).toEqual(planWeek(s, 'p0', k, C));
  });
});
