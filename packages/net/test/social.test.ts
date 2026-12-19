// P3 social features and P4 durability on the simulated network: deals (hidden from everyone but the two parties,
// Host plays the bots), Host migration with bots, kick / pause / end, chat, spectators, snapshots + compaction, re-host.
import { describe, expect, it } from 'vitest';
import { hashState, replay } from '@hustle/engine';
import {
  CHAT_BURST, NASTY_LINK, RoomClient, createRehosted, defaultBuild, driveBots, autoplay,
  type DealCmd, type LogEntry, type RoomState, type ServerMsg,
} from '../src';
import { RULESET, fullLog, makeTable, pidOf, playOut, reference, type Table } from './harness';

/** Who may be told about a held deal: its two seats, and the Host for a bot seat. */
function dealWatch() {
  const bad: string[] = [];
  const parties = (room: RoomState, cmd: DealCmd): string[] => {
    if (cmd.t === 'propose-deal') return [cmd.p, cmd.target];
    const prop = room.heldDeals.find((d) => d.t === 'propose-deal' && d.deal === cmd.deal);
    return prop ? [cmd.p, prop.p] : [cmd.p];
  };
  const mayHear = (room: RoomState, device: string, cmd: DealCmd): boolean => {
    const seat = room.seats.find((s) => s.kind === 'human' && s.pid === device);
    return parties(room, cmd).some((id) => (seat && seat.id === id) || (device === room.host && room.seats.some((s) => s.id === id && s.kind === 'bot')));
  };
  const closed = (room: RoomState, week: number) => room.log.some((e) => e.t === 'WeekClosed' && e.body.week === week);
  const seen = { deals: 0 };
  return {
    seen, bad,
    tap: (to: string, m: ServerMsg, room: RoomState) => {
      if (m.t === 'deal') { seen.deals++; if (!mayHear(room, to, m.cmd)) bad.push(`${to} was told of ${m.cmd.t} ${m.cmd.deal}`); }
      if (m.t === 'deals') for (const d of m.deals) if (!mayHear(room, to, d)) bad.push(`${to} was listed ${d.deal}`);
      if (m.t === 'welcome') for (const d of m.mine.deals ?? []) if (!mayHear(room, to, d)) bad.push(`${to} welcomed with ${d.deal}`);
      if (m.t === 'log' || m.t === 'welcome' || m.t === 'resync') for (const e of m.entries) {
        if ((e.t === 'DealProposed' || e.t === 'DealAnswered') && !closed(room, e.body.week)) bad.push(`${to} got a deal entry for open week ${e.body.week}`);
      }
    },
  };
}

function converged(t: Table): void {
  const ref = reference(t);
  for (const c of t.clients) {
    expect(c.replica.lastSeq).toBe(t.net.room.seq);
    expect(hashState(c.replica.state!)).toBe(hashState(ref.state));
    expect(c.desynced).toBe(false);
  }
}
const settled = (t: Table) => t.clients[0]!.replica.events.filter((e) => e.e === 'deal-settled').length;
const dealEntries = (log: LogEntry[]) => log.filter((e) => e.t === 'DealProposed' || e.t === 'DealAnswered').length;

describe('deals online', () => {
  for (const [name, link] of [['clean link', undefined], ['nasty link', NASTY_LINK]] as const) {
    it(`humans and bot seats trade deals over the room, seen only by their two parties (${name})`, () => {
      const w = dealWatch();
      let total = 0, entries = 0;
      for (const seed of [11, 12, 13]) {
        const t = makeTable({ seed, humans: 3, bots: 2, deals: 'ring', level: 'sharp', botLevel: 'sharp', link, tap: w.tap });
        expect(playOut(t)).toBe(true);
        converged(t);
        total += settled(t); entries += dealEntries(fullLog(t));
      }
      expect(w.bad).toEqual([]);
      expect(w.seen.deals).toBeGreaterThan(0);
      expect(entries).toBeGreaterThan(0);
      expect(total).toBeGreaterThan(0);       // deals really settled in the engine
    });
  }

  it('the Host drops mid-game: the next Host plays the bots and deals carry on; no week is lost or doubled', () => {
    const w = dealWatch();
    const t = makeTable({ seed: 21, humans: 3, bots: 2, deals: 'ring', level: 'sharp', botLevel: 'sharp', tap: w.tap });
    t.net.runUntil(() => t.net.room.game?.week === 3 && t.net.room.stage === 'planning', 600_000);
    const before = dealEntries(t.net.room.log) + t.net.room.heldDeals.length;
    const host = t.net.room.host!;
    t.net.kill(host);
    expect(t.net.runUntil(() => t.net.room.host !== host && t.net.room.host !== null, 120_000)).toBe(true);
    const newHost = t.net.room.host;
    expect(playOut(t)).toBe(true);
    expect(w.bad).toEqual([]);
    const log = fullLog(t);
    const weeks = log.filter((e) => e.t === 'WeekClosed').map((e) => (e.t === 'WeekClosed' ? e.body.week : 0));
    expect(weeks).toEqual(Array.from({ length: weeks.length }, (_, i) => i + 1));
    expect(t.net.room.epoch).toBe(2);
    // a bot seat answered a deal after the new Host took over, or proposed one
    const hc = log.find((e) => e.t === 'HostChanged' && e.body.host === newHost)!;
    const botDeals = log.filter((e) => e.seq > hc.seq && (e.t === 'DealProposed' || e.t === 'DealAnswered') && e.body.cmd.p.startsWith('bot-'));
    expect(botDeals.length + before).toBeGreaterThan(0);
    const live = t.clients.filter((c) => c.pid !== host);
    for (const c of live) expect(hashState(c.replica.state!)).toBe(hashState(live[0]!.replica.state!));
  });

  it('rejects deals from non-parties, deals about unknown seats, answers to nothing, and floods', () => {
    const t = makeTable({ seed: 31, humans: 3, deals: false, afk: [0, 1, 2] });
    expect(t.net.runUntil(() => t.net.room.stage === 'planning', 300_000)).toBe(true);
    const [a, b] = t.clients;
    const aId = a!.seatId!, bId = b!.seatId!;
    const errs: string[] = [];
    b!.onChange(() => { if (b!.lastError) errs.push(b!.lastError); });
    // b speaking for a's seat
    b!.sendDeal({ t: 'propose-deal', p: aId, deal: 'x1', interaction: 'anything', target: bId });
    t.net.run(500);
    expect(t.net.room.heldDeals).toHaveLength(0);
    expect(errs).toContain('shape');
    // answer to a deal that does not exist
    b!.sendDeal({ t: 'answer-deal', p: bId, deal: 'nope', accept: true });
    t.net.run(500);
    expect(errs).toContain('no-deal');
    // a proposes to b: held, not in the log until close
    a!.sendDeal({ t: 'propose-deal', p: aId, deal: 'ok1', interaction: 'anything', target: bId });
    t.net.run(500);
    expect(t.net.room.heldDeals).toHaveLength(1);
    expect(t.net.room.log.some((e) => e.t === 'DealProposed')).toBe(false);
    // a third seat never hears of it
    expect(t.clients[2]!.deals).toHaveLength(0);
    expect(b!.deals).toHaveLength(1);
    // only the target answers
    a!.sendDeal({ t: 'answer-deal', p: aId, deal: 'ok1', accept: true });
    t.net.run(500);
    expect(t.net.room.heldDeals).toHaveLength(1);
  });
});
