import { describe, expect, it } from 'vitest';
import { hashState } from '@hustle/engine';
import { alive, makeTable, playOut, reference } from './harness';

describe('a full game through the Sequencer on SimNet (clean link)', () => {
  it('four humans and two bots play to the end with equal hashes every week', () => {
    const t = makeTable({ seed: 1, humans: 4, bots: 2 });
    expect(t.net.room.stage).not.toBe('lobby');
    expect(playOut(t)).toBe(true);
    const ref = reference(t);
    expect(ref.hashes.length).toBeGreaterThanOrEqual(1);
    for (const c of alive(t)) {
      // let the final entries arrive
      expect(c.replica.lastSeq).toBe(t.net.room.seq);
      expect(c.closedWeeks.map((w) => w.hash)).toEqual(ref.hashes);
      expect(hashState(c.replica.state!)).toBe(hashState(ref.state));
    }
  });
});
