import { describe, expect, it } from 'vitest';
import { hashState } from '@hustle/engine';
import { NASTY_LINK, prng, type LogEntry, type RoomState, type ServerMsg } from '../src';
import { fullLog, makeTable, pidOf, playOut, reference, restart, type Table } from './harness';

const SLACK_MS = 4_000;   // the longest room outage the chaos below schedules

/** Properties from docs/network-architecture.md §10, checked on a finished table. */
function assertProperties(t: Table, seen: { epochs: Map<string, number[]>; leaks: string[] }, afkIdx: number[]): void {
  const room = t.net.room;
  expect(room.stage).toBe('over');
  const ref = reference(t);
  // 1. equal state hashes every week, on every device, and equal to a replay of the room's log
  for (const c of t.clients) {
    expect(c.replica.lastSeq).toBe(room.seq);
    const byWeek = new Map(c.closedWeeks.map((w) => [w.week, w.hash]));
    for (const [w, h] of Object.entries(c.replica.hashes)) {
      expect(h).toBe(ref.hashes[Number(w) - 1]);
      if (byWeek.has(Number(w))) expect(byWeek.get(Number(w))).toBe(h);
    }
    expect(hashState(c.replica.state!)).toBe(hashState(ref.state));
    expect(c.desynced).toBe(false);
  }
  // 2. no plan visible before close (nothing leaked on the wire, none in any planning-phase state we sampled)
  expect(seen.leaks).toEqual([]);
  // 3. every week closes by its deadline
  const opened = new Map<number, LogEntry & { t: 'WeekOpened' }>();
  for (const e of fullLog(t)) {
    if (e.t === 'WeekOpened') opened.set(e.body.week, e);
    if (e.t === 'WeekClosed' && opened.get(e.body.week)?.body.deadline) {
      expect(e.ts, `week ${e.body.week}`).toBeLessThanOrEqual((opened.get(e.body.week)!.body.deadline as number) + SLACK_MS);
    }
  }
  // 4. host epoch only increases, in the log and in what each device saw
  const log = fullLog(t).filter((e) => e.t === 'HostChanged');
  log.forEach((e, i) => expect(e.epoch).toBe(i + 1));
  let last = 0;
  for (const e of fullLog(t)) { expect(e.epoch).toBeGreaterThanOrEqual(last); last = e.epoch; }
  for (const [, es] of seen.epochs) for (let i = 1; i < es.length; i++) expect(es[i]!).toBeGreaterThanOrEqual(es[i - 1]!);
  // 5. an AFK seat is always botted and never submitted
  for (const i of afkIdx) {
    for (const e of fullLog(t)) if (e.t === 'WeekClosed') {
      expect(e.body.botted).toContain(pidOf(i));
      expect(e.body.submitted).not.toContain(pidOf(i));
    }
  }
}

function watch(): { tap: (to: string, m: ServerMsg, room: RoomState) => void; seen: { epochs: Map<string, number[]>; leaks: string[] } } {
  const seen = { epochs: new Map<string, number[]>(), leaks: [] as string[] };
  const closed = (room: RoomState, week: number) => room.log.some((e) => e.t === 'WeekClosed' && e.body.week === week);
  const check = (to: string, entries: LogEntry[], room: RoomState) => {
    for (const e of entries) if (e.t === 'PlanSubmitted' && !closed(room, e.body.week)) seen.leaks.push(`${to} got a plan for open week ${e.body.week}`);
  };
  return {
    seen,
    tap: (to, m, room) => {
      if (m.t === 'log' || m.t === 'welcome') check(to, m.entries, room);
      if (m.t === 'view' || m.t === 'welcome') { const a = seen.epochs.get(to) ?? []; a.push(m.view.epoch); seen.epochs.set(to, a); }
      if (m.t === 'welcome') {
        // own plan only: the held plan in `mine` belongs to `to`
        const mine = room.heldPlans[to];
        if (m.mine.plan && JSON.stringify(m.mine.plan) !== JSON.stringify(mine)) seen.leaks.push(`welcome to ${to} carried someone else's plan`);
      }
      if (m.t === 'view') {
        const j = JSON.stringify(m.view);
        if (j.includes('"plan"') || j.includes('"goals"')) seen.leaks.push(`view to ${to} carries plan/goals`);
      }
    },
  };
}

const cover = { hostChanges: 0, crashes: 0, restarts: 0, botted: 0, partitions: 0, games: 0 };

function chaosRun(seed: number): void {
  const r = prng(seed * 7919);
  const humans = r.int(2, 6);
  const bots = Math.min(6 - humans, r.int(0, 2));
  const afk = r.chance(0.5) ? [humans - 1] : [];
  const w = watch();
  const t = makeTable({ seed, humans, bots, link: NASTY_LINK, tap: w.tap, afk });
  const t0 = t.net.now;
  // random trouble over the first ten minutes of the game, then everyone is revived and the link heals
  for (let at = 5_000; at < 600_000; at += r.int(8_000, 25_000)) {
    t.net.later(() => {
      const i = r.int(0, humans - 1);
      const roll = r.next();
      if (roll < 0.3) {
        cover.restarts++;
        t.net.kill(pidOf(i), r.chance(0.5));
        t.net.later(() => (r.chance(0.4) ? restart(t, i, { seed }) : t.net.revive(pidOf(i))), r.int(3_000, 70_000));
      } else if (roll < 0.55) { cover.partitions++; t.net.partition(Array.from({ length: r.int(1, humans) }, () => pidOf(r.int(0, humans - 1))), r.int(3_000, 60_000)); }
      else if (roll < 0.7) { const host = t.clients.findIndex((c) => c.pid === t.net.room.host); if (host >= 0) { t.net.kill(pidOf(host), false); t.net.later(() => t.net.revive(pidOf(host)), r.int(5_000, 90_000)); } }
      else if (roll < 0.8) { cover.crashes++; t.net.crashRoom(r.int(500, SLACK_MS - 500)); }
    }, at);
  }
  // sample the planning-phase privacy property now and then
  const sample = (): void => {
    for (const c of t.clients) if (c.replica.state?.phase === 'planning') expect(Object.keys(c.replica.state.pending.plans)).toEqual([]);
    t.net.later(sample, 7_000);
  };
  t.net.later(sample, 7_000);
  t.net.run(610_000 - (t.net.now - t0) > 0 ? 610_000 : 1);
  for (let i = 0; i < humans; i++) t.net.revive(pidOf(i));
  playOut(t, 8 * 3600_000);
  assertProperties(t, w.seen, afk);
  cover.games++;
  cover.hostChanges += fullLog(t).filter((e) => e.t === 'HostChanged').length - 1;
  cover.botted += fullLog(t).filter((e) => e.t === 'WeekClosed').reduce((n, e) => n + (e.t === 'WeekClosed' ? e.body.botted.length : 0), 0);
}

describe('SimNet chaos: loss, duplication, reordering, partitions, kills, host drops, room crashes', () => {
  for (let seed = 1; seed <= 14; seed++) {
    it(`seed ${seed}`, () => chaosRun(seed));
  }
});

describe('chaos coverage', () => {
  it('the runs above really exercised migration, crashes, restarts, partitions and bot fill-ins', () => {
    expect(cover.games).toBe(14);
    expect(cover.hostChanges).toBeGreaterThan(0);
    expect(cover.crashes).toBeGreaterThan(0);
    expect(cover.restarts).toBeGreaterThan(0);
    expect(cover.partitions).toBeGreaterThan(0);
    expect(cover.botted).toBeGreaterThan(0);
  });
});
