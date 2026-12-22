import { describe, expect, it } from 'vitest';
import { hashState, replay } from '@hustle/engine';
import { LocalHub, RoomClient, autoplay, defaultBuild, prng, step, createRoom, viewOf, nextAlarm, cleanCode, codeFromLocation, isCode, newCode, type ServerMsg, type Timers } from '../src';
import { RULESET, pidOf } from './harness';

/** A fake clock whose timers run when `advance` passes them. */
function fakeClock() {
  let now = 5_000_000;
  const q: { at: number; f: () => void; live: boolean }[] = [];
  const timers: Timers = { now: () => now, later: (f, ms) => { const e = { at: now + ms, f, live: true }; q.push(e); return () => { e.live = false; }; } };
  return {
    timers, now: () => now,
    advance(ms: number, onTick?: () => void): void {
      const end = now + ms;
      for (;;) {
        q.sort((a, b) => a.at - b.at);
        const e = q.find((x) => x.live && x.at <= end);
        if (!e) break;
        e.live = false; now = Math.max(now, e.at); e.f(); onTick?.();
      }
      now = end; onTick?.();
    },
  };
}

function setup(n: number, timing = {}) {
  const clock = fakeClock();
  const r = prng(9);
  const hub = new LocalHub('ABCDE', clock, () => r.hex16(), timing);
  const clients = Array.from({ length: n }, (_, i) => new RoomClient({
    transport: hub.transport(), identity: { pid: pidOf(i), token: `token-${i}-xxxxxxxxx`, name: `P${i + 1}` },
    build: defaultBuild(RULESET), timers: clock.timers, timing,
  }));
  return { clock, hub, clients, r };
}

describe('Sequencer: lobby, seats, start', () => {
  it('first hello becomes Host (epoch 1); seats, bots and start follow the rules', () => {
    const { hub, clients } = setup(3);
    expect(hub.room.host).toBe(pidOf(0));
    expect(hub.room.epoch).toBe(1);
    clients[0]!.claimSeat(0); clients[1]!.claimSeat(1);
    clients[2]!.claimSeat(1);                         // taken
    expect(clients[2]!.lastError).toBe('seat-taken');
    clients[1]!.start();                               // not the Host
    expect(clients[1]!.lastError).toBe('not-host');
    clients[0]!.setBot(2, 'sharp');
    expect(hub.room.stage).toBe('lobby');
    clients[0]!.start();
    expect(hub.room.stage).toBe('draft');
    expect(hub.room.seats.filter((s) => s.kind !== 'empty').map((s) => s.id)).toEqual([pidOf(0), pidOf(1), 'bot-3']);
  });

  it('refuses a stale epoch, a wrong token, a wrong build, a bad code; one seat needs two players', () => {
    const { hub, clients } = setup(2);
    clients[0]!.claimSeat(0);
    clients[0]!.start();
    expect(clients[0]!.lastError).toBe('need-two');
    const view = hub.room;
    // stale epoch
    (clients[0] as unknown as { view: { epoch: number } }).view.epoch = 0;
    clients[0]!.setBot(1, 'easy');
    expect(clients[0]!.lastError).toBe('stale-epoch');
    expect(view.seats[1]!.kind).toBe('empty');
    // wrong token for a known pid, wrong ruleset
    const t = hub.transport(); const got: ServerMsg[] = []; t.onMessage((m) => got.push(m)); t.connect();
    t.send({ t: 'hello', v: 1, pid: pidOf(0), token: 'not-the-token-xx', name: 'Mallory', build: defaultBuild(RULESET), lastSeq: 0 });
    expect(got.find((m) => m.t === 'denied')).toMatchObject({ reason: 'token' });
    const t2 = hub.transport(); const got2: ServerMsg[] = []; t2.onMessage((m) => got2.push(m)); t2.connect();
    t2.send({ t: 'hello', v: 1, pid: 'dev9_abcdef', token: 'a-fine-token', name: 'X', build: { engine: 'engine-0.1', ruleset: 'x' }, lastSeq: 0 });
    expect(got2.find((m) => m.t === 'denied')).toMatchObject({ reason: 'version' });
    expect(() => createRoom('0OI1L', 0)).toThrow();
  });

  it('a device that says hello again replaces its older socket (newest wins)', () => {
    const { hub } = setup(1);
    const a = hub.transport(); const codes: (number | undefined)[] = [];
    a.onStatus((s, i) => { if (s === 'closed') codes.push(i?.code); });
    a.connect();
    a.send({ t: 'hello', v: 1, pid: pidOf(0), token: `token-0-xxxxxxxxx`, name: 'P1', build: defaultBuild(RULESET), lastSeq: 0 });
    const b = hub.transport(); b.connect();
    b.send({ t: 'hello', v: 1, pid: pidOf(0), token: `token-0-xxxxxxxxx`, name: 'P1', build: defaultBuild(RULESET), lastSeq: 0 });
    expect(codes).toEqual([4002]);
  });
});

describe('Sequencer: hidden plans and goals', () => {
  it('holds picks and plans until the draft / week closes; nothing about them is in the view or the log before', () => {
    const { hub, clients, clock } = setup(2);
    clients.forEach((c, i) => c.claimSeat(i));
    clients[0]!.start();
    const goalsOffered = clients[0]!.replica.state!.players[0]!.offered.slice(0, 3);
    clients[0]!.pickGoals(goalsOffered);
    expect(hub.room.log.some((e) => e.t === 'GoalsPicked')).toBe(false);
    expect(JSON.stringify(viewOf(hub.room, clock.now()))).not.toContain(goalsOffered[0]!);
    clients[1]!.pickGoals(clients[1]!.replica.state!.players[1]!.offered.slice(0, 3));
    expect(hub.room.log.filter((e) => e.t === 'GoalsPicked')).toHaveLength(2);
    expect(hub.room.stage).toBe('planning');
    clients[0]!.submitPlan([{ do: 'go', to: 'bank' }]);
    expect(hub.room.log.some((e) => e.t === 'PlanSubmitted')).toBe(false);
    expect(JSON.stringify(viewOf(hub.room, clock.now()))).not.toContain('bank');
    expect(clients[1]!.replica.state!.pending.plans).toEqual({});
    clients[1]!.submitPlan([]);
    expect(hub.room.log.filter((e) => e.t === 'PlanSubmitted')).toHaveLength(2);
    const closed = hub.room.log.find((e) => e.t === 'WeekClosed');
    expect(closed).toMatchObject({ body: { week: 1, submitted: [pidOf(0), pidOf(1)], botted: [] } });
    expect(closed!.t === 'WeekClosed' && closed!.body.salt).toMatch(/^[0-9a-f]{16}$/);
  });

  it('the deadline closes the week: the seat with no plan is botted, and the engine fills it', () => {
    const { hub, clients, clock } = setup(2);
    clients.forEach((c, i) => c.claimSeat(i));
    clients[0]!.start();
    clients.forEach((c, i) => c.pickGoals(c.replica.state!.players[i]!.offered.slice(0, 3)));
    expect(hub.room.game!.deadline).toBe(clock.now() + 180_000);
    clients[0]!.submitPlan([]);
    clock.advance(179_000, () => hub.tick());
    expect(hub.room.stage).toBe('planning');
    clock.advance(1_000, () => hub.tick());
    const closed = hub.room.log.find((e) => e.t === 'WeekClosed');
    expect(closed).toMatchObject({ body: { submitted: [pidOf(0)], botted: [pidOf(1)] } });
    expect(clients[0]!.replica.state!.phase).toBe('week-end');   // the close ran (a bot plan for the absent seat) and the report is up
    clients.forEach((c) => c.readyNext());
    expect(clients[0]!.replica.state!.week).toBe(2);   // hashes agreed, everyone has read it: week 2 is open
    expect(clients[0]!.replica.events.some((e) => e.p === pidOf(1) && e.e !== 'cmd-rejected')).toBe(true);
  });

  it('week timer: 180 s in weeks 1–3, 150 s from week 4; untimed has no deadline and waits for the Host', () => {
    const { hub, clients, clock } = setup(2);
    clients.forEach((c, i) => c.claimSeat(i));
    clients[0]!.setTimed(false);
    clients[0]!.start();
    clients.forEach((c, i) => c.pickGoals(c.replica.state!.players[i]!.offered.slice(0, 3)));
    expect(hub.room.game!.deadline).toBeNull();
    expect(nextAlarm(hub.room, clock.now())).not.toBe(clock.now());
    clients[0]!.submitPlan([]);
    clock.advance(10 * 3600_000, () => hub.tick());
    expect(hub.room.stage).toBe('planning');                // AFK partner, untimed: still open
    clients[1]!.closeWeek(); expect(clients[1]!.lastError).toBe('not-host');
    clients[0]!.closeWeek();
    expect(hub.room.log.some((e) => e.t === 'WeekClosed')).toBe(true);
    // timed weeks follow the table
    const r = createRoom('ABCDE', 0);
    expect(r.timing).toMatchObject({ weekSec: 180, weekLateSec: 150, lateFromWeek: 4 });
  });
});

describe('Sequencer: host, take-over, expiry', () => {
  it('a host that goes quiet is replaced after the grace window by the lowest connected seat; the old host stays demoted', () => {
    const { hub, clients, clock } = setup(3);
    clients.forEach((c, i) => c.claimSeat(i));
    expect(hub.room.host).toBe(pidOf(0));
    clients[0]!.close();                                   // socket closes
    expect(hub.room.host).toBe(pidOf(0));                  // grace
    clock.advance(19_000, () => hub.tick());
    expect(hub.room.host).toBe(pidOf(0));
    clock.advance(2_000, () => hub.tick());
    expect(hub.room.host).toBe(pidOf(1));
    expect(hub.room.epoch).toBe(2);
    expect(hub.room.log.filter((e) => e.t === 'HostChanged').map((e) => e.t === 'HostChanged' && e.body.host)).toEqual([pidOf(0), pidOf(1)]);
    const back = new RoomClient({ transport: hub.transport(), identity: { pid: pidOf(0), token: 'token-0-xxxxxxxxx', name: 'P1' }, build: defaultBuild(RULESET), timers: clock.timers });
    expect(back.isHost).toBe(false);
    expect(hub.room.host).toBe(pidOf(1));
  });

  it('a bot seat can be taken over: the owner at once, anyone else with the Host\'s yes', () => {
    const { hub, clients } = setup(3);
    clients[0]!.claimSeat(0); clients[1]!.claimSeat(1);
    clients[0]!.start();
    clients.slice(0, 2).forEach((c, i) => c.pickGoals(c.replica.state!.players[i]!.offered.slice(0, 3)));
    clients[0]!.setBot(1, 'easy');                          // P2 left; the Host hands the seat to a bot
    expect(hub.room.seats[1]!.kind).toBe('bot');
    clients[2]!.takeOver(1);                                // a stranger asks
    expect(hub.room.takeRequests).toEqual({ [pidOf(2)]: 1 });
    expect(hub.room.seats[1]!.kind).toBe('bot');
    clients[1]!.takeOver(1);                                // the owner just comes back
    expect(hub.room.seats[1]).toMatchObject({ kind: 'human', pid: pidOf(1) });
    expect(clients[2]!.replica.controllers[pidOf(1)]).toBe(pidOf(1));
    clients[0]!.setBot(1, 'sharp'); clients[0]!.answerTake(pidOf(2), true);
    expect(hub.room.seats[1]).toMatchObject({ kind: 'human', pid: pidOf(2) });
    expect(clients[2]!.seatId).toBe(pidOf(1));              // the engine seat keeps its id; a new device plays it
  });

  it('a room expires 30 days after last activity and wipes itself', () => {
    const room = createRoom('ABCDE', 0);
    const rnd = () => '0123456789abcdef';
    const hello = { t: 'hello' as const, v: 1, pid: 'dev1_abcdef', token: 'token-xxxxxxxx', name: 'A', build: defaultBuild(RULESET), lastSeq: 0 };
    const a = step(room, { kind: 'msg', conn: 'c1', msg: hello }, 1000, rnd);
    expect(a.alarm).not.toBeNull();
    const day = 24 * 3600_000;
    expect(step(a.room, { kind: 'tick' }, 29 * day, rnd).wipe).toBe(false);
    const gone = step(a.room, { kind: 'tick' }, 31 * day + 1000, rnd);
    expect(gone.wipe).toBe(true);
    expect(gone.alarm).toBeNull();
  });
});

describe('LocalTransport = hot-seat style single process', () => {
  it('a whole game through LocalHub equals the engine replay of its log', () => {
    const { hub, clients, clock } = setup(3);
    clients.forEach((c, i) => c.claimSeat(i));
    clients[0]!.start();
    const stops = clients.map((c) => autoplay(c, { thinkMs: [0, 0], timers: { now: clock.timers.now, later: (f) => { f(); return () => {}; } } }));
    for (let i = 0; i < 400 && hub.room.stage !== 'over'; i++) clock.advance(1000, () => hub.tick());
    stops.forEach((s) => s());
    expect(hub.room.stage).toBe('over');
    const rep = clients[0]!.replica;
    const r = replay(rep.opts!, rep.commands);
    expect(hashState(r.state)).toBe(hashState(rep.state!));
    for (const c of clients) expect(hashState(c.replica.state!)).toBe(hashState(rep.state!));
  });
});

describe('codes and links', () => {
  it('five characters, no look-alikes; links round-trip', () => {
    const c = newCode((n) => Array.from({ length: n }, (_, i) => i * 7 + 3));
    expect(isCode(c)).toBe(true);
    expect(cleanCode(' k7q-2m!')).toBe('K7Q2M');
    expect(isCode('K0Q2M')).toBe(false);
    expect(codeFromLocation('#/r/K7Q2M')).toBe('K7Q2M');
    expect(codeFromLocation('', '/r/k7q2m')).toBe('K7Q2M');
    expect(codeFromLocation('', '/', '?join=K7Q2M')).toBe('K7Q2M');
    expect(codeFromLocation('#/r/K7Q2')).toBeNull();
  });
});

describe('local (hot-seat) room', () => {
  it('orders engine commands through the same Sequencer; the log replays to the same state', async () => {
    const { createLocalRoom, localSend } = await import('../src');
    const { createGame, apply } = await import('@hustle/engine');
    const { content } = await import('@hustle/content');
    const opts = { seed: 'hot1', mode: 'sequential' as const, players: [{ id: 'p1', name: 'A', avatar: 'a' }, { id: 'p2', name: 'B', avatar: 'b' }] };
    let room = createLocalRoom();
    let s = createGame(content, opts);
    const goals = (p: number) => s.players[p]!.offered.slice(0, 3);
    for (const cmd of [{ t: 'pick-goals' as const, p: 'p1', goals: goals(0) }, { t: 'pick-goals' as const, p: 'p2', goals: goals(1) }, { t: 'submit-plan' as const, p: 'p1', plan: [] }]) {
      const r = localSend(room, cmd); room = r.room;
      expect(r.entry.body.cmd).toEqual(cmd);
      s = apply(s, r.entry.body.cmd).state;
    }
    expect(room.seq).toBe(3);
    const { Replica } = await import('../src');
    const rep = new Replica(); rep.opts = opts; rep.state = createGame(content, opts);
    rep.ingest(room.log);
    expect(hashState(rep.state!)).toBe(hashState(s));
  });
});
