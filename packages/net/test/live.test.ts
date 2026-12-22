// Contract v0.4.0 online: everyone acts live, in the order the room heard them, with the room's dice.
import { describe, expect, it } from 'vitest';
import { hashState, type PlanStep } from '@hustle/engine';
import { NASTY_LINK, type RoomClient } from '../src';
import { makeTable, type Table } from './harness';

const go = (to: string): PlanStep => ({ do: 'go', to });
/** Two people at the table with the first week open; nobody plays for them. */
function table(seed: number, over = {}): Table {
  const t = makeTable({ seed, humans: 2, timed: false, afk: [0, 1], ...over });
  for (let i = 0; i < 60 && t.net.room.stage !== 'planning'; i++) { t.clients.find((c) => c.isHost)?.closeDraft(); t.net.run(1_500); }
  t.net.runUntil(() => t.clients.every((c) => c.view?.stage === 'planning' && c.replica.state?.phase === 'planning'), 60_000);
  return t;
}
const seat = (c: RoomClient, id: string) => c.replica.state!.players.find((p) => p.id === id)!;
const acted = (t: Table) => t.net.room.log.flatMap((e) => (e.t === 'Acted' ? [e.body] : []));

describe('live play', () => {
  it('what one player does is on every device straight away, and stops once their week has ended', () => {
    const t = table(71), [a, b] = t.clients as [RoomClient, RoomClient], id = a.seatId!;
    a.act([go('megamart'), go('burger-bunker')]);
    expect(a.acting).toBe(true);
    t.net.run(1_000);
    expect(a.acting).toBe(false);
    for (const c of [a, b]) expect(seat(c, id)).toMatchObject({ location: 'burger-bunker', acts: 2 });
    a.submitPlan([]);
    t.net.run(1_000);
    a.act([go('megamart')]);
    t.net.run(5_000);
    expect(seat(b, id).acts).toBe(2);
    expect(t.net.room.stage).toBe('planning');   // the other one is still playing
    b.submitPlan([]);
    t.net.run(5_000);
    expect(t.net.room.log.find((e) => e.t === 'WeekClosed')).toMatchObject({ body: { botted: [] } });
    expect(hashState(a.replica.state!)).toBe(hashState(b.replica.state!));
  });
  it('on a bad link everything lands exactly once and in order, each with its own dice', () => {
    const t = table(72, { link: NASTY_LINK }), [a, b] = t.clients as [RoomClient, RoomClient];
    a.act([go('megamart'), go('burger-bunker'), go('megamart')]);
    b.act([go('burger-bunker')]);
    expect(t.net.runUntil(() => !a.acting && !b.acting, 120_000)).toBe(true);
    t.net.run(30_000);
    const mine = acted(t).filter((x) => x.p === a.seatId);
    expect(mine.map((x) => x.n)).toEqual([0, 1, 2]);
    expect(acted(t)).toHaveLength(4);
    expect(new Set(acted(t).map((x) => x.salt)).size).toBe(4);
    expect(hashState(a.replica.state!)).toBe(hashState(b.replica.state!));
  });
  it('the host closing a week leaves a half-played one as it is', () => {
    const t = table(73), [a, b] = t.clients as [RoomClient, RoomClient];
    a.act([go('megamart')]);
    t.net.run(1_000);
    t.clients.find((c) => c.isHost)!.closeWeek();
    t.net.run(3_000);
    expect(t.net.room.log.find((e) => e.t === 'WeekClosed')).toMatchObject({ body: { botted: [b.seatId] } });
    expect(seat(b, a.seatId!).location).toBe('megamart');
  });
});
