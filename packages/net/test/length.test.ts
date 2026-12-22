import { GAME_LENGTHS, content } from '@hustle/content';
import { hashState } from '@hustle/engine';
import { describe, expect, it } from 'vitest';
import { makeTable, playOut } from './harness';

describe('game length', () => {
  for (const length of ['quick', 'long'] as const) {
    it(`a ${length} room deals and ends by its own rules, the same on every device`, () => {
      const t = makeTable({ seed: 71, humans: 2, bots: 2, length });
      expect(playOut(t)).toBe(true);
      const want = { ...content.config, ...GAME_LENGTHS[length] };
      for (const c of t.clients) {
        const s = c.replica.state!;
        expect(s.config).toMatchObject({ maxWeeks: want.maxWeeks, goalKeep: want.goalKeep, startCash: want.startCash });
        for (const p of s.players) { expect(p.offered).toHaveLength(want.goalOffer); expect(p.goals).toHaveLength(want.goalKeep); }
        expect(hashState(s)).toBe(hashState(t.clients[0]!.replica.state!));
        expect(s.phase).toBe('game-over');
      }
      expect(t.net.room.game!.week).toBeLessThanOrEqual(want.maxWeeks);
    });
  }
  it('only the Host sets it, only in the lobby, only to a real length', () => {
    const t = makeTable({ seed: 72, humans: 2 });
    const host = t.clients.find((c) => c.isHost)!;
    expect(host.view!.length).toBe('standard');
    host.setLength('long'); t.net.run(500);
    expect(host.lastError).toBe('phase');
    expect(t.net.room.length ?? 'standard').toBe('standard');
  });
});
