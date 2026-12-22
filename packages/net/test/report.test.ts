// The week report stays up: the next week waits for everyone online to tap Ready, 25 s at most.
import { describe, expect, it } from 'vitest';
import { fullLog, makeTable, playOut, type Table } from './harness';

/** A table whose players do nothing by themselves, sitting on the report of week 1. */
function atReport(o: { humans?: number; timed?: boolean } = {}): { t: Table; at: number } {
  const t = makeTable({ seed: 41, humans: o.humans ?? 2, bots: 1, afk: [0, 1, 2], ...(o.timed === false ? { timed: false } : {}) });
  const host = t.clients.find((c) => c.isHost)!;
  t.net.runUntil(() => t.clients.every((c) => c.replica.state?.phase === 'goal-draft'), 5_000);
  host.closeDraft();
  t.net.runUntil(() => t.clients.every((c) => c.view?.stage === 'planning' && c.replica.state?.phase === 'planning'), 5_000);
  t.clients.forEach((c) => c.submitPlan([]));
  t.net.runUntil(() => t.net.room.stage === 'between', 5_000);
  expect(t.net.room.stage).toBe('between');
  return { t, at: t.net.now };
}

describe('week report hold', () => {
  it('stays up 25 s when nobody taps Ready, then the planning clock starts in full', () => {
    const { t, at } = atReport();
    t.net.run(24_000);
    expect(t.net.room.stage).toBe('between');
    expect(t.clients[0]!.replica.state!.phase).toBe('week-end');
    expect(t.clients[0]!.secondsToNext).toBeLessThanOrEqual(2);
    t.net.run(3_000);
    expect(t.net.room.stage).toBe('planning');
    expect(t.net.room.game!.week).toBe(2);
    const opened = t.net.room.log.filter((e) => e.t === 'WeekOpened').pop()!;
    expect(opened.ts - at).toBeGreaterThanOrEqual(24_000);
    expect(t.net.room.game!.deadline! - opened.ts).toBe(180_000);
  });

  it('opens as soon as everyone is ready, not before', () => {
    const { t } = atReport();
    t.clients[0]!.readyNext();
    t.net.run(3_000);
    expect(t.net.room.stage).toBe('between');
    expect(t.clients[1]!.view!.seats.map((s) => s.ready)).toEqual(t.net.room.seats.map((_, i) => i === 0));
    expect(t.clients[0]!.readySent).toBe(true);
    t.clients[1]!.readyNext();
    t.net.run(1_000);
    expect(t.net.room.game!.week).toBe(2);
    expect(t.net.room.seats.every((s) => !s.ready)).toBe(true);
    expect(t.clients[0]!.readySent).toBe(false);
  });

  it('a dropped player does not hold the table up', () => {
    const { t } = atReport();
    t.clients[1]!.close();
    t.clients[0]!.readyNext();
    t.net.run(2_000);
    expect(t.net.room.game!.week).toBe(2);
  });

  it('an untimed room waits for everyone, or for the Host', () => {
    const { t } = atReport({ timed: false });
    t.net.run(180_000);
    expect(t.net.room.stage).toBe('between');
    expect(t.clients[0]!.secondsToNext).toBeNull();
    t.clients.find((c) => c.isHost)!.closeWeek();
    t.net.run(1_000);
    expect(t.net.room.game!.week).toBe(2);
  });

  it('the end of the game is not held', () => {
    const t = makeTable({ seed: 43, humans: 2, length: 'quick' });
    expect(playOut(t)).toBe(true);
    const log = fullLog(t);
    const end = log.filter((e) => e.t === 'GameEnded').pop()!, close = log.filter((e) => e.t === 'WeekClosed').pop()!;
    expect(end.ts - close.ts).toBeLessThan(5_000);
  });
});
