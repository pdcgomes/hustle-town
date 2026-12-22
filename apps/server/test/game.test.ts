import { SELF, env, evictDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { MAX_ACTS, hashState, replay } from '@hustle/engine';
import { ENGINE_VERSION, Replica } from '@hustle/net';
import { FAST, RULESET, createRoom, join, pid, sleep, until, workerSocket, type Player } from './harness';

const lastWeekClosed = (p: Player): number => p.client.closedWeeks.at(-1)?.week ?? 0;

async function lobby(n: number, bots = 0): Promise<{ code: string; players: Player[] }> {
  const code = await createRoom();
  const players = Array.from({ length: n }, (_, i) => join(code, i));
  await until(() => players.every((p) => p.client.link === 'live'), 15_000, 'everyone welcomed');
  players.forEach((p, i) => p.client.claimSeat(i));
  await until(() => players[0]!.client.view!.seats.slice(0, n).every((s) => s.kind === 'human'), 15_000, 'seats claimed');
  const host = players.find((p) => p.client.isHost)!;
  for (let b = 0; b < bots; b++) host.client.setBot(n + b, 'easy');
  if (bots) await until(() => host.client.view!.seats[n + bots - 1]!.kind === 'bot', 10_000, 'bots seated');
  return { code, players };
}

function expectConverged(players: Player[]): void {
  const ref = players[0]!.client.replica;
  const r = replay(ref.opts!, ref.commands);
  for (const p of players) {
    expect(p.client.replica.lastSeq).toBe(ref.lastSeq);
    expect(hashState(p.client.replica.state!)).toBe(hashState(r.state));
    expect(p.client.desynced).toBe(false);
  }
}

describe('full all-bot games through the local Worker over WebSocket', () => {
  for (const n of [2, 4, 6]) {
    it(`${n} simulated clients play a whole game; the Host drops mid-week and reconnects`, async () => {
      const { code, players } = await lobby(n, n === 2 ? 1 : 0);
      players[0]!.client.start();
      await until(() => players[0]!.client.view!.stage !== 'lobby', 10_000, 'game start');
      // mid-week of week 3: the Host's socket goes away for good
      await until(() => players.every((p) => p.client.replica.state?.week === 3 && p.client.replica.state.phase === 'planning'), 60_000, 'week 3');
      const hostIdx = players.findIndex((p) => p.client.isHost);
      expect(hostIdx).toBe(0);
      players[hostIdx]!.stop(); players[hostIdx]!.client.close();
      await until(() => players[1]!.client.view!.host === pid(1), 15_000, 'host migration');
      expect(players[1]!.client.view!.epoch).toBe(2);
      await sleep(300);
      // the old Host comes back on a fresh socket and a fresh memory: resume from lastSeq 0
      const back = join(code, 0);
      players[0] = back;
      await until(() => back.client.link === 'live' && back.client.replica.lastSeq > 0, 15_000, 'host back');
      expect(back.client.isHost).toBe(false);          // stays demoted
      expect(back.client.view!.host).toBe(pid(1));
      await until(() => players[1]!.client.view!.stage === 'over', 120_000, 'game over');
      await until(() => players.every((p) => p.client.replica.lastSeq === players[1]!.client.view!.seq), 15_000, 'caught up');
      expectConverged(players);
      // every device computed the same hash every week
      for (const p of players) expect(p.client.replica.hashes).toEqual(players[1]!.client.replica.hashes);
      expect(lastWeekClosed(players[1]!)).toBeGreaterThanOrEqual(3);
      players.forEach((p) => { p.stop(); p.client.close(); });
    });
  }

  it('a Host that comes back inside the grace window keeps the role (epoch unchanged)', async () => {
    const { players } = await lobby(3);
    players[0]!.client.start();
    await until(() => players[0]!.client.view!.stage === 'planning', 15_000, 'planning');
    const epoch = players[0]!.client.view!.epoch;
    players[0]!.transport.reset();
    await sleep(1_500);
    expect(players[0]!.client.link).toBe('live');
    expect(players[1]!.client.view!.host).toBe(pid(0));
    expect(players[1]!.client.view!.epoch).toBe(epoch);
    players.forEach((p) => { p.stop(); p.client.close(); });
  });

  it('survives the Durable Object being evicted mid-week (hibernation): state comes back from storage and the sockets\' attachments', async () => {
    const { code, players } = await lobby(3);
    players[0]!.client.start();
    await until(() => players.every((p) => p.client.replica.state?.week === 2 && p.client.replica.state.phase === 'planning'), 60_000, 'week 2');
    const rooms = (env as unknown as import('../src').Env).ROOMS;
    const stub = rooms.get(rooms.idFromName(code));
    await evictDurableObject(stub);
    await until(() => players[1]!.client.view!.stage === 'over', 120_000, 'game over');
    await until(() => players.every((p) => p.client.replica.lastSeq === players[1]!.client.view!.seq), 15_000, 'caught up');
    expectConverged(players);
    players.forEach((p) => { p.stop(); p.client.close(); });
  });

  it('an AFK seat is filled by a bot at the deadline; its owner can still be reached', async () => {
    const quick = { ...FAST, weekSec: 2, weekLateSec: 2 };
    const code = await createRoom(quick);
    const rest = [0, 1].map((i) => join(code, i, { timing: quick }));
    await until(() => rest.every((p) => p.client.link === 'live'), 15_000, 'first two welcomed');   // so the Host is a player who plays
    const afk = join(code, 2, { afk: () => true, timing: quick });
    const players = [...rest, afk];
    expect(rest[0]!.client.isHost).toBe(true);
    await until(() => players.every((p) => p.client.link === 'live'), 15_000, 'welcomed');
    players.forEach((p, i) => p.client.claimSeat(i));
    await until(() => rest[0]!.client.view!.seats.slice(0, 3).every((s) => s.kind === 'human'), 15_000, 'seated');
    rest[0]!.client.start();
    await until(() => rest[0]!.client.view!.stage === 'over', 240_000, 'game over');
    const closes = rest[0]!.client.replica.entries.filter((e) => e.t === 'WeekClosed');
    expect(closes.length).toBeGreaterThan(2);
    for (const e of closes) if (e.t === 'WeekClosed') { expect(e.body.botted).toEqual([pid(2)]); expect(e.body.submitted).toEqual([pid(0), pid(1)]); }
    players.forEach((p) => { p.stop(); p.client.close(); });
  }, 200_000);
});

describe('the Worker', () => {
  it('a week\'s worth of moves in one burst is fine; a flood is shut out', async () => {
    const code = await createRoom();
    const a = join(code, 0, { afk: () => true });
    await until(() => a.client.link === 'live', 10_000, 'welcome');
    const send = (n: number) => { for (let i = 0; i < n; i++) a.transport.send({ t: 'ping', lastSeq: 0 }); };
    send(MAX_ACTS); await sleep(500);
    expect(a.client.link).toBe('live');
    send(400);
    await until(() => a.client.link !== 'live', 5_000, 'shut out');
    a.stop(); a.client.close();
  });

  it('rejects foreign origins before waking a room, 404s unknown codes without creating them, 400s bad codes', async () => {
    expect((await SELF.fetch('http://localhost/api/room', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: '{}' })).status).toBe(403);
    expect((await SELF.fetch('http://localhost/ws/ABCDE', { headers: { Upgrade: 'websocket', Origin: 'https://evil.example' } })).status).toBe(403);
    expect((await SELF.fetch('http://localhost/api/room/ABCDE')).status).toBe(404);
    expect((await SELF.fetch('http://localhost/api/room/0O1IL')).status).toBe(400);
    const s = workerSocket('ws://localhost/ws/ABCDE');
    const closed = await new Promise<number>((res) => { s.onclose = (e) => res(e.code); });
    expect(closed).toBe(4004);                         // no such room (a final code: the client won't retry)
    const link = await SELF.fetch('http://localhost/r/K7Q2M', { redirect: 'manual' });
    expect(link.status).toBe(302);
    expect(link.headers.get('location')).toBe('http://localhost/#/r/K7Q2M');
  });

  it('refuses a client on another build, a wrong token, and oversize messages', async () => {
    const code = await createRoom();
    const a = join(code, 0);
    await until(() => a.client.link === 'live', 10_000, 'welcome');
    // someone claiming the same device id with another token
    const imposter = new (await import('@hustle/net')).RoomClient({
      transport: new (await import('@hustle/net')).WsTransport({ url: `ws://localhost/ws/${code}`, socket: (u) => workerSocket(u) }),
      identity: { pid: pid(0), token: 'a-different-token', name: 'X' }, build: { engine: ENGINE_VERSION, ruleset: RULESET }, timing: FAST,
    });
    await until(() => imposter.denied !== null, 10_000, 'denied');
    expect(imposter.denied).toBe('token');
    const old = new (await import('@hustle/net')).RoomClient({
      transport: new (await import('@hustle/net')).WsTransport({ url: `ws://localhost/ws/${code}`, socket: (u) => workerSocket(u) }),
      identity: { pid: pid(7), token: 'some-token-1234', name: 'Old' }, build: { engine: 'engine-0.1', ruleset: 'old' }, timing: FAST,
    });
    await until(() => old.denied !== null, 10_000, 'denied');
    expect(old.denied).toBe('version');
    const big = workerSocket(`ws://localhost/ws/${code}`);
    const code2 = await new Promise<number>((res) => { big.onopen = () => big.send(JSON.stringify({ t: 'ping', pad: 'x'.repeat(20_000) })); big.onclose = (e) => res(e.code); });
    expect(code2).toBe(4008);
    a.stop(); a.client.close(); imposter.close(); old.close();
    void Replica;
  });
});
