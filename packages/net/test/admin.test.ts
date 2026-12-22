// Host admin (kick, pause, end), chat, spectators, snapshots + compaction, re-host: the room rules on the simulated network.
import { describe, expect, it } from 'vitest';
import { hashState } from '@hustle/engine';
import { CHAT_BURST, CHAT_MAX, RoomClient, SimNet, autoplay, createRehosted, defaultBuild, type Snapshot } from '../src';
import { RULESET, fullLog, makeTable, pidOf, playOut, reference, type Table } from './harness';

const weekIs = (t: Table, w: number) => t.net.runUntil(() => t.net.room.game?.week === w && t.net.room.stage === 'planning', 3600_000);
const spectator = (t: Table, name: string, id = 90) => {
  const pid = pidOf(id);
  return new RoomClient({ transport: t.net.transport(pid), identity: { pid, token: `token-${pid}-xxxxxxxx`, name }, build: defaultBuild(RULESET), timers: t.net.timers, spectate: true });
};

describe('Host admin', () => {
  it('kick: a seated player is removed for good; the seat goes to a bot and the game goes on', () => {
    const t = makeTable({ seed: 41, humans: 4 });
    expect(weekIs(t, 2)).toBe(true);
    const host = t.clients.find((c) => c.isHost)!;
    const victim = t.clients.find((c) => !c.isHost)!;
    const seat = victim.seatId!;
    t.clients.find((c) => c !== host && c !== victim)!.kick(victim.pid);
    t.net.run(500);
    expect(t.net.room.members[victim.pid]).toBeDefined();   // only the Host may
    t.afk.add(t.clients.indexOf(host)); t.net.run(2_000);   // their own moves landing would clear the message
    host.kick(host.pid); t.net.run(500);
    expect(host.lastError).toBe('no-such-member');
    t.afk.clear();
    host.kick(victim.pid);
    t.net.run(1000);
    expect(victim.link).toBe('denied');                      // told for good: no reconnect
    expect(victim.denied).toBe('kicked');
    expect(t.net.room.members[victim.pid]).toBeUndefined();
    expect(t.net.room.seats.find((s) => s.id === seat)).toMatchObject({ kind: 'bot', pid: null });
    // cannot come back
    const again = new RoomClient({ transport: t.net.transport(victim.pid), identity: { pid: victim.pid, token: `token-${victim.pid}-xxxxxxxx`, name: 'X' }, build: defaultBuild(RULESET), timers: t.net.timers });
    t.net.run(2000);
    expect(again.denied).toBe('kicked');
    expect(playOut(t)).toBe(true);
    const rest = t.clients.filter((c) => c !== victim);
    for (const c of rest) expect(hashState(c.replica.state!)).toBe(hashState(rest[0]!.replica.state!));
  });

  it('pause stops the clock and the auto-close; resume gives back the time left; a new Host lifts the pause', () => {
    const t = makeTable({ seed: 42, humans: 3, afk: [0, 1, 2] });
    expect(t.net.runUntil(() => t.net.room.stage === 'planning', 400_000)).toBe(true);
    const host = t.clients.find((c) => c.isHost)!;
    t.net.run(30_000);
    const left = t.net.room.game!.deadline! - t.net.now;
    host.pause(true); t.net.run(500);
    expect(t.net.room.paused).toBe(true);
    expect(t.net.room.game!.deadline).toBeNull();
    const week = t.net.room.game!.week;
    t.net.run(200_000);
    expect(t.net.room.game!.week).toBe(week);                // the week did not close
    expect(t.net.room.stage).toBe('planning');
    host.pause(false); t.net.run(500);
    expect(t.net.room.paused).toBe(false);
    const back = t.net.room.game!.deadline! - t.net.now;
    expect(Math.abs(back - (left - 500))).toBeLessThan(2500);
    // pause again, then the Host dies: the next Host's election lifts it
    host.pause(true); t.net.run(500);
    expect(t.net.room.paused).toBe(true);
    t.net.kill(host.pid);
    expect(t.net.runUntil(() => t.net.room.host !== host.pid, 120_000)).toBe(true);
    expect(t.net.room.paused).toBe(false);
    expect(t.net.room.game!.deadline).not.toBeNull();
  });

  it('end game: the open week closes, the game ends there, everyone has the same final state', () => {
    const t = makeTable({ seed: 43, humans: 3, bots: 1 });
    expect(weekIs(t, 3)).toBe(true);
    const host = t.clients.find((c) => c.isHost)!;
    host.endGame();
    expect(t.net.runUntil(() => t.net.room.stage === 'over', 120_000)).toBe(true);
    t.net.runUntil(() => t.clients.every((c) => c.replica.lastSeq === t.net.room.seq), 30_000);
    expect(t.net.room.game!.week).toBeLessThanOrEqual(4);
    expect(t.net.room.game!.week).toBeLessThan(t.net.room.game!.maxWeeks);
    for (const c of t.clients) { expect(c.replica.ended).toBe(true); expect(hashState(c.replica.state!)).toBe(hashState(t.clients[0]!.replica.state!)); }
    expect(fullLog(t).some((e) => e.t === 'EndRequested')).toBe(true);
    host.endGame(); t.net.run(500);
    expect(host.lastError).toBe('phase');
  });

  it('only the Host may use admin commands; stale epochs are refused', () => {
    const t = makeTable({ seed: 44, humans: 3, afk: [0, 1, 2] });
    t.net.run(1000);
    const [h, a] = [t.clients.find((c) => c.isHost)!, t.clients.find((c) => !c.isHost)!];
    for (const f of [() => a.pause(true), () => a.endGame(), () => a.closeWeek(), () => a.kick(h.pid)]) { f(); t.net.run(300); expect(a.lastError).toBe('not-host'); a.lastError = null; }
    (h as unknown as { view: { epoch: number } }).view.epoch = 0;
    h.pause(true); t.net.run(300);
    expect(h.lastError).toBe('stale-epoch');
  });
});

describe('chat and spectators', () => {
  it('chat: 200 characters, a burst limit, the last lines come with a welcome, spectators are marked', () => {
    const t = makeTable({ seed: 51, humans: 2, afk: [0, 1] });
    t.net.run(2000);
    const [a, b] = t.clients;
    a!.say('x'.repeat(CHAT_MAX + 1)); t.net.run(300);
    expect(a!.lastError).toBe('chat-long');
    a!.say('   '); a!.say('\u0007bell'); t.net.run(300);
    expect(b!.chat.map((l) => l.text)).toEqual(['bell']);
    for (let i = 0; i < CHAT_BURST + 3; i++) a!.say(`line ${i}`);
    t.net.run(500);
    expect(a!.lastError).toBe('chat-slow');
    expect(b!.chat.length).toBe(CHAT_BURST);
    t.net.run(11_000);
    a!.say('later'); t.net.run(300);
    expect(b!.chat.at(-1)!.text).toBe('later');
    const s = spectator(t, 'Watcher');
    t.net.run(2000);
    expect(s.chat.map((l) => l.text)).toEqual(b!.chat.map((l) => l.text));   // history on welcome
    s.say('hi from the cheap seats'); t.net.run(500);
    expect(b!.chat.at(-1)).toMatchObject({ text: 'hi from the cheap seats', spectator: true });
    expect(JSON.stringify(t.net.room.chat.length)).toBe(String(b!.chat.length));
  });

  it('a spectator watches the whole game read-only: no seat, no plan, no goals, never Host, no plans before close', () => {
    const t = makeTable({ seed: 52, humans: 3, bots: 1 });
    const s = spectator(t, 'Watcher');
    t.net.run(3000);
    expect(s.isSpectator).toBe(true);
    s.claimSeat(5); s.takeOver(3); s.submitPlan([]); s.pickGoals([]);
    t.net.run(500);
    expect(t.net.room.heldPlans[s.pid]).toBeUndefined();
    expect(t.net.room.seats.some((x) => x.pid === s.pid)).toBe(false);
    expect(t.net.room.takeRequests[s.pid]).toBeUndefined();
    expect(playOut(t)).toBe(true);
    t.net.runUntil(() => s.replica.lastSeq === t.net.room.seq, 30_000);
    expect(hashState(s.replica.state!)).toBe(hashState(t.clients[0]!.replica.state!));
    expect(s.isHost).toBe(false);
    expect(s.view!.host).not.toBe(s.pid);
  });
});

describe('snapshots, compaction and re-host', () => {
  it('the Host uploads a verified snapshot every 4 weeks; the log before it is compacted; latecomers and stragglers start from it', () => {
    const t = makeTable({ seed: 61, humans: 3, bots: 1 });
    // one device goes away early and stays away until the log has moved on
    const away = t.clients[2]!;
    expect(weekIs(t, 2)).toBe(true);
    t.net.kill(away.pid);
    expect(weekIs(t, 10)).toBe(true);
    const room = t.net.room;
    expect(room.snapshot).not.toBeNull();
    expect(room.snapshot!.week % 4).toBe(0);
    expect(room.verified!.week).toBeGreaterThanOrEqual(room.snapshot!.week);
    expect(room.logFrom).toBeGreaterThan(1);
    expect(room.log.length).toBeLessThan(room.seq);
    expect(room.log[0]!.seq).toBe(room.logFrom);
    // a latecomer (a spectator) and the straggler both resume from the snapshot
    const late = spectator(t, 'Late');
    t.net.revive(away.pid);
    expect(playOut(t)).toBe(true);
    t.net.runUntil(() => [late, away].every((c) => c.replica.lastSeq === t.net.room.seq), 60_000);
    expect(late.replica.replayable).toBe(false);
    expect(away.replica.replayable).toBe(false);
    const ref = reference(t);
    for (const c of [late, away, ...t.clients]) expect(hashState(c.replica.state!)).toBe(hashState(ref.state));
    t.net.run(15_000);
    expect(t.net.room.snapshot!.week).toBe(t.net.room.game!.week);   // the end of the game is snapshotted too
  });

  it('the room refuses snapshots that are not its verified week, not from the Host, or the wrong hash', () => {
    const t = makeTable({ seed: 62, humans: 3 });
    expect(weekIs(t, 5)).toBe(true);
    const host = t.clients.find((c) => c.isHost)!, other = t.clients.find((c) => !c.isHost)!;
    const snap = host.replica.lastClose!;
    expect(snap.week).toBeGreaterThanOrEqual(4);
    t.net.run(8000);   // the Host's own upload of week 4 lands first
    const sendSnap = (c: RoomClient, s: Snapshot): string[] => {
      const errs: string[] = [];
      const off = c.onChange(() => { if (c.lastError) errs.push(c.lastError); });
      c.lastError = null;
      (c as unknown as { admin(m: object): void }).admin({ t: 'snapshot', snap: s }); t.net.run(500);
      off();
      return errs;
    };
    expect(sendSnap(other, snap)).toContain('not-host');
    expect(sendSnap(host, { ...snap, hash: 'deadbeef' })).toContain('snapshot');
    expect(sendSnap(host, { ...snap, state: 'x'.repeat(70_000) })).toContain('snapshot');
    // the game plays on meanwhile, so a later genuine upload may land; the fakes never do
    const kept = t.net.room.snapshot!;
    expect(kept.hash).not.toBe('deadbeef');
    expect(kept.state.length).toBeLessThan(70_000);
    expect(kept.week % 4).toBe(0);
  });

  it('re-host: a room made from a device\'s local copy carries the game on; every device checks its own copy', () => {
    const copies: Snapshot[] = [];
    const t = makeTable({ seed: 71, humans: 3, bots: 1 });
    expect(weekIs(t, 6)).toBe(true);
    const snap = t.clients[1]!.replica.lastClose!;
    copies.push(snap);
    // the old room is gone: a brand new network and room, built from the snapshot
    const net = new SimNet({ seed: 72 });
    const room = createRehosted('ABCDE', net.now, JSON.parse(JSON.stringify(snap)));
    expect(room).not.toBeNull();
    net.room = room!; net.persisted = JSON.stringify(room);
    expect(createRehosted('ABCDE', 0, { ...snap, hash: '' })).toBeNull();
    expect(createRehosted('ABCDE', 0, { nonsense: true })).toBeNull();
    const players = [0, 1, 2].map((i) => {
      const pid = pidOf(i);
      const c = new RoomClient({
        transport: net.transport(pid), identity: { pid, token: `token-${pid}-xxxxxxxx`, name: `P${i + 1}` },
        build: defaultBuild(RULESET), timers: net.timers, known: { week: snap.week, hash: i === 2 ? 'not-the-same' : snap.hash },
      });
      autoplay(c, { level: 'easy', thinkMs: [50, 1500], timers: net.timers });
      return c;
    });
    expect(net.runUntil(() => net.room.stage === 'over', 3600_000)).toBe(true);
    net.runUntil(() => players.every((c) => c.replica.lastSeq === net.room.seq), 60_000);
    expect(players.map((c) => c.mismatch)).toEqual([false, false, true]);
    // the same seats, the same game, the next week opened, every hash agrees
    expect(net.room.seats.slice(0, 4).map((s) => s.id)).toEqual(snap.seats.map((s) => s.id));
    const first = players[0]!.replica.entries.find((e) => e.t === 'WeekOpened')!;
    expect(first.t === 'WeekOpened' && first.body.week).toBe(snap.week + 1);
    for (const c of players) expect(hashState(c.replica.state!)).toBe(hashState(players[0]!.replica.state!));
    expect(players[0]!.replica.state!.phase).toBe('game-over');
    // and the original table, had it carried on, reaches the same final state (same engine, same log up to the close)
    expect(copies[0]!.hash).toBe(t.clients[0]!.replica.hashes[snap.week]);
  });
});
