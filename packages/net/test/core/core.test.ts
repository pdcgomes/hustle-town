import { GAME_LENGTHS, content } from '@hustle/content';
import { hashState } from '@hustle/engine';
import { describe, expect, it } from 'vitest';
import { fullLog, makeTable, playOut, reference } from '../harness';

describe('the core game online', () => {
  for (const length of ['quick', 'standard', 'long'] as const) {
    it(`a ${length} room opens week 1 at once and ends on goals, the same on every device`, () => {
      const t = makeTable({ seed: 81, humans: 2, bots: 2, length });
      expect(t.net.room.stage).toBe('planning');
      expect(fullLog(t).filter((e) => e.t === 'DraftClosed' || e.t === 'GoalsPicked')).toEqual([]);
      expect(playOut(t)).toBe(true);
      const ref = reference(t), want = { ...content.config, ...GAME_LENGTHS[length] };
      expect(ref.state.config.core).toEqual(want.core);
      expect(ref.state.players.some((p) => p.met.length === 4)).toBe(true);
      expect(t.net.room.game!.week).toBeLessThan(want.maxWeeks);
      for (const c of t.clients) {
        expect(c.closedWeeks.map((w) => w.hash)).toEqual(ref.hashes);
        expect(hashState(c.replica.state!)).toBe(hashState(ref.state));
      }
    });
  }
});
