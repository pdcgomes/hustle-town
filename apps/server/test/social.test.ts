// M3 P3/P4 through the real Worker over WebSockets: the milestone gate (six friends, the Host leaves for good),
// sabotage, deals (two parties only, bots answered by the Host), chat, spectators, kick, the create limit,
// snapshots + compaction, and "Re-host this game".
import { SELF, env, evictDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { content } from '@hustle/content';
import { hashState, previewPlan, replay } from '@hustle/engine';
import type { PlanStep } from '@hustle/engine';
import type { Snapshot } from '@hustle/net';
import { FAST, createRoom, join, pid, sleep, until, type Player } from './harness';

const stopAll = (ps: Player[]) => ps.forEach((p) => { p.stop(); p.client.close(); });

async function seat(code: string, n: number, bots: ('easy' | 'sharp')[] = [], o: Parameters<typeof join>[2] = {}): Promise<Player[]> {
  const players = Array.from({ length: n }, (_, i) => join(code, i, o));
  await until(() => players.every((p) => p.client.link === 'live'), 15_000, 'everyone welcomed');
  players.forEach((p, i) => p.client.claimSeat(i));
  await until(() => players[0]!.client.view!.seats.slice(0, n).every((s) => s.kind === 'human'), 15_000, 'seats claimed');
  const host = players.find((p) => p.client.isHost)!;
  bots.forEach((b, i) => host.client.setBot(n + i, b));
  if (bots.length) await until(() => host.client.view!.seats[n + bots.length - 1]!.kind === 'bot', 10_000, 'bots seated');
  return players;
}

describe('the milestone gate', () => {
  it('six friends finish a game online; the Host drops mid-week and never returns; every device agrees on every week', async () => {
    const code = await createRoom();
    const players = await seat(code, 6);
    const host = players.find((p) => p.client.isHost)!;
    expect(host.client.pid).toBe(pid(0));
    host.client.start();
    await until(() => players.every((p) => p.client.replica.state?.week === 3 && p.client.replica.state.phase === 'planning'), 90_000, 'week 3 planning');
    // the Host's laptop lid closes mid-week
    host.stop(); host.client.close();
    const rest = players.filter((p) => p !== host);
    await until(() => rest[0]!.client.view!.host === pid(1), 15_000, 'host migration');
    expect(rest[0]!.client.view!.epoch).toBe(2);
    // the new Host can run the table: it ends the game over the rest of the weeks by itself
    await until(() => rest[0]!.client.view!.stage === 'over', 150_000, 'game over');
    await until(() => rest.every((p) => p.client.replica.lastSeq === rest[0]!.client.view!.seq), 20_000, 'caught up');
    // no lost or doubled week
    const entries = rest[0]!.client.replica.entries;
    const closed = entries.filter((e) => e.t === 'WeekClosed').map((e) => (e.t === 'WeekClosed' ? e.body.week : -1));
    expect(closed).toEqual(Array.from({ length: closed.length }, (_, i) => i + 1));
    expect(entries.filter((e) => e.t === 'HostChanged').length).toBe(2);
    expect(closed.length).toBeLessThanOrEqual(content.config.maxWeeks);
    expect(rest[0]!.client.replica.state!.phase).toBe('game-over');
    // the departed seat played on as a bot-filled seat (its plans never arrived)
    for (const e of entries) if (e.t === 'WeekClosed' && e.body.week > 3) expect(e.body.botted).toContain(pid(0));
    // hashes agree: every device, every week, and the log replayed from scratch
    const ref = rest[0]!.client.replica;
    const r = replay(ref.opts!, ref.commands);
    for (const p of rest) {
      expect(p.client.replica.hashes).toEqual(ref.hashes);
      expect(hashState(p.client.replica.state!)).toBe(hashState(r.state));
      expect(p.client.desynced).toBe(false);
    }
    stopAll(players);
  }, 220_000);
});

describe('sabotage online', () => {
  it('a sabotage step in a plan travels like any plan: hidden until close, then it lands for everyone', async () => {
    const quick = { ...FAST, weekSec: 0, weekLateSec: 0 };   // untimed: the test closes the week itself
    const code = await createRoom(quick);
    const players = Array.from({ length: 3 }, (_, i) => join(code, i, { afk: () => true, timing: quick }));
    await until(() => players.every((p) => p.client.link === 'live'), 15_000, 'welcomed');
    players.forEach((p, i) => p.client.claimSeat(i));
    await until(() => players[0]!.client.view!.seats.slice(0, 3).every((s) => s.kind === 'human'), 15_000, 'seated');
    const [a, b, c] = players;
    a!.client.setTimed(false);
    a!.client.start();
    await until(() => a!.client.view!.stage === 'draft', 10_000, 'draft');
    a!.client.closeDraft();
    await until(() => players.every((p) => p.client.replica.state?.phase === 'planning'), 10_000, 'planning');
    const state = a!.client.replica.state!;
    const [A, B, C] = [a!.client.seatId!, b!.client.seatId!, c!.client.seatId!];
    const plan: PlanStep[] = [{ do: 'interact', interaction: 'slander-post', target: B }];
    expect(previewPlan(state, A, plan).steps.some((s) => s.fail)).toBe(false);
    a!.client.submitPlan(plan);
    b!.client.submitPlan([]);
    await until(() => a!.client.view!.planned.length === 2, 10_000, 'plans held');
    // nobody has seen the plan: not in the log, not in anyone's state
    expect(a!.client.replica.entries.some((e) => e.t === 'PlanSubmitted')).toBe(false);
    expect(JSON.stringify(c!.client.replica.state!.pending)).not.toContain('slander-post');
    expect(JSON.stringify(c!.client.view)).not.toContain('slander-post');
    c!.client.submitPlan([]);
    await until(() => players.every((p) => p.client.replica.entries.some((e) => e.t === 'WeekClosed')), 20_000, 'week closed');
    for (const p of players) {
      const hit = p.client.replica.events.find((e) => e.e === 'interacted' && e.p === A);
      expect(hit).toMatchObject({ e: 'interacted', interaction: 'slander-post', target: B });
      expect(hashState(p.client.replica.state!)).toBe(hashState(a!.client.replica.state!));
    }
    stopAll(players);
  }, 60_000);
});

describe('deals, chat, spectators and kicks online', () => {
  it('a deal is seen by its two seats only until the week closes; the Host answers for a bot seat; spectators watch; chat flows; the Host can kick', async () => {
    const quick = { ...FAST, weekSec: 0, weekLateSec: 0 };
    const code = await createRoom(quick);
    const players = await seat(code, 3, ['sharp'], { afk: () => true, timing: quick });
    const [a, b, c] = players;
    const watcher = join(code, 8, { afk: () => true, timing: quick, spectate: true });
    await until(() => watcher.client.link === 'live', 15_000, 'watcher in');
    expect(watcher.client.isSpectator).toBe(true);
    a!.client.setTimed(false);
    a!.client.start();
    await until(() => a!.client.view!.stage === 'draft', 10_000, 'draft');
    a!.client.closeDraft();
    await until(() => players.every((p) => p.client.replica.state?.phase === 'planning') && watcher.client.replica.state?.phase === 'planning', 10_000, 'planning');
    const [A, B] = [a!.client.seatId!, b!.client.seatId!];
    const botId = a!.client.view!.seats[3]!.id;
    expect(botId).toBe('bot-4');
    const deal = content.interactions.find((i) => i.kind === 'deal')!;
    // A offers to B and to the bot seat
    a!.client.sendDeal({ t: 'propose-deal', p: A, deal: 'd-ab', interaction: deal.id, target: B });
    a!.client.sendDeal({ t: 'propose-deal', p: A, deal: 'd-abot', interaction: deal.id, target: botId });
    await until(() => b!.client.deals.length === 1, 10_000, 'B sees the offer');
    expect(a!.client.deals.filter((d) => d.t === 'propose-deal').map((d) => d.deal).sort()).toEqual(['d-ab', 'd-abot']);
    await sleep(300);
    expect(c!.client.deals).toEqual([]);              // the third seat hears nothing
    expect(watcher.client.deals).toEqual([]);
    expect(c!.client.planningState()!.pending.deals).toEqual([]);
    expect(a!.client.replica.entries.some((e) => e.t === 'DealProposed')).toBe(false);
    // B accepts; the Host plays the bot seat's answer
    b!.client.sendDeal({ t: 'answer-deal', p: B, deal: 'd-ab', accept: true });
    await until(() => a!.client.deals.some((d) => d.t === 'answer-deal' && d.deal === 'd-ab'), 10_000, 'B answered');
    // chat
    c!.client.say('anyone seen my fifty bucks?');
    await until(() => watcher.client.chat.length === 1 && a!.client.chat.length === 1, 5_000, 'chat');
    watcher.client.say('i saw nothing');
    await until(() => c!.client.chat.length === 2, 5_000, 'spectator chat');
    expect(c!.client.chat[1]).toMatchObject({ spectator: true });
    // everyone plays; the week closes; the deal is public then and settles in the engine
    for (const p of players) p.client.submitPlan([]);
    await until(() => [...players, watcher].every((p) => p.client.replica.entries.some((e) => e.t === 'WeekClosed')), 20_000, 'week closed');
    const log = a!.client.replica.entries;
    expect(log.filter((e) => e.t === 'DealProposed')).toHaveLength(2);
    expect(watcher.client.replica.entries.filter((e) => e.t === 'DealProposed')).toHaveLength(2);
    const ev = a!.client.replica.events;
    expect(ev.some((e) => e.e === 'deal-settled' && e.deal === 'd-ab')).toBe(true);
    expect(ev.some((e) => e.e === 'deal-answered' && e.deal === 'd-abot')).toBe(true);   // the bot seat answered
    expect(hashState(watcher.client.replica.state!)).toBe(hashState(a!.client.replica.state!));
    // kick: only the Host; the victim is out for good
    c!.client.kick(B); await sleep(300);
    expect(c!.client.lastError).toBe('not-host');
    a!.client.kick(B);
    await until(() => b!.client.link === 'denied', 10_000, 'B kicked');
    expect(b!.client.denied).toBe('kicked');
    expect(b!.client.finalCode).toBe(4005);
    expect(a!.client.view!.seats.find((s) => s.id === B)).toMatchObject({ kind: 'bot' });
    stopAll([...players, watcher]);
  }, 60_000);
});

describe('the create limit', () => {
  it('429s the (n+1)th room an address makes in the window; another address is unaffected', async () => {
    const make = (ip: string, limit: number) => SELF.fetch('http://localhost/api/room', { method: 'POST', headers: { Origin: 'http://localhost', 'x-test-ip': ip, 'x-test-limit': String(limit) }, body: '{}' });
    const ip = `ip-limit-${Math.random()}`;
    expect((await make(ip, 2)).status).toBe(200);
    expect((await make(ip, 2)).status).toBe(200);
    const third = await make(ip, 2);
    expect(third.status).toBe(429);
    expect(Number(third.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(((await third.json()) as { error: string }).error).toBe('slow-down');
    expect((await make(`ip-other-${Math.random()}`, 2)).status).toBe(200);
  });
});

describe('snapshots, compaction and re-host', () => {
  it('the Host\'s snapshot is stored and the log compacted (also across a Durable Object eviction); a gone room is re-hosted from a device copy', async () => {
    const code = await createRoom();
    const players = await seat(code, 3);
    players[0]!.client.start();
    // run to week 9: snapshots at weeks 4 and 8
    await until(() => players.every((p) => (p.client.replica.state?.week ?? 0) >= 9), 120_000, 'week 9');
    await until(() => (players[0]!.client.view!.snapshotWeek) >= 8, 20_000, 'snapshot of week 8 stored');
    const rooms = (env as unknown as import('../src').Env).ROOMS;
    const stub = rooms.get(rooms.idFromName(code));
    await evictDurableObject(stub);
    const sum = (await (await SELF.fetch(`http://localhost/api/room/${code}`)).json()) as { stage: string };
    expect(['planning', 'between', 'over']).toContain(sum.stage);
    // a spectator arriving now starts from the stored snapshot, not from entry 1
    const late = join(code, 9, { afk: () => true, spectate: true });
    await until(() => late.client.link === 'live' && late.client.replica.lastSeq > 0, 15_000, 'late joined');
    expect(late.client.replica.replayable).toBe(false);
    expect(late.client.view!.snapshotWeek).toBeGreaterThanOrEqual(8);
    await until(() => players[1]!.client.view!.stage === 'over', 150_000, 'game over');
    await until(() => [...players, late].every((p) => p.client.replica.lastSeq === players[1]!.client.view!.seq), 20_000, 'caught up');
    expect(hashState(late.client.replica.state!)).toBe(hashState(players[1]!.client.replica.state!));
    stopAll([...players, late]);
  }, 300_000);

  it('Re-host this game: a new room built from a device\'s verified copy; the same seats; the others check their own copy', async () => {
    // play a few weeks in room one, keep a device's copy of the last close
    const code1 = await createRoom();
    const first = await seat(code1, 3, ['easy']);
    first[0]!.client.start();
    await until(() => first.every((p) => (p.client.replica.state?.week ?? 0) >= 5 && p.client.replica.lastClose !== null), 90_000, 'week 5');
    const copy = structuredClone(first[1]!.client.replica.lastClose!) as Snapshot;
    stopAll(first);
    // a bad copy is refused; the good one makes a room (a code of our choosing if free)
    const bad = await SELF.fetch('http://localhost/api/room', { method: 'POST', headers: { Origin: 'http://localhost', 'x-test-ip': 'rehost-bad' }, body: JSON.stringify({ rehost: { nonsense: true }, timing: FAST }) });
    expect(bad.status).toBe(400);
    const code2 = await createRoom(FAST, { rehost: copy, code: 'H2R3T' });
    expect(code2).toBe('H2R3T');
    const second = [0, 1, 2].map((i) => join(code2, i, { known: { week: copy.week, hash: i === 2 ? 'not-the-same' : copy.hash } }));
    await until(() => second.every((p) => p.client.link === 'live' && p.client.replica.lastSeq >= copy.seq), 20_000, 'back in the rehosted room');
    expect(second.map((p) => p.client.mismatch)).toEqual([false, false, true]);
    expect(second[0]!.client.view!.seats.slice(0, 4).map((s) => s.kind)).toEqual(['human', 'human', 'human', 'bot']);
    await until(() => second[0]!.client.view!.stage === 'over', 150_000, 'rehosted game over');
    await until(() => second.every((p) => p.client.replica.lastSeq === second[0]!.client.view!.seq), 20_000, 'caught up');
    const opened = second[0]!.client.replica.entries.find((e) => e.t === 'WeekOpened');
    expect(opened && opened.t === 'WeekOpened' && opened.body.week).toBe(copy.week + 1);
    for (const p of second) expect(hashState(p.client.replica.state!)).toBe(hashState(second[0]!.client.replica.state!));
    expect(second[0]!.client.replica.state!.phase).toBe('game-over');
    stopAll(second);
  }, 300_000);
});
