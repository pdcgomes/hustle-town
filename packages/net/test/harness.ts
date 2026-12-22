import { content } from '@hustle/content';
import { hashState, replay, rulesetHash } from '@hustle/engine';
import {
  RoomClient, SimNet, autoplay, driveBots, defaultBuild, CLEAN_LINK, prng,
  type LinkCfg, type LogEntry, type RoomState, type ServerMsg, type Timing,
} from '../src';

export const RULESET = rulesetHash(content);
export const pidOf = (i: number): string => `dev${i}_abcdef`;

export interface TableOpts { length?: 'quick' | 'standard' | 'long';
  seed: number; humans: number; bots?: number; link?: LinkCfg; timing?: Partial<Timing>; level?: 'easy' | 'sharp';
  afk?: number[];                 // human indexes that never play (the room's bot fills in)
  timed?: boolean;
  deals?: boolean | 'ring';                // humans make and answer deals; whoever is Host plays the bots' deals
  botLevel?: 'easy' | 'sharp';
  tap?: (to: string, msg: ServerMsg, room: RoomState) => void;
}
export interface Table { net: SimNet; clients: RoomClient[]; afk: Set<number>; stops: (() => void)[] }

/** Retry an action (a UI would: buttons stay pressable) until the condition holds. */
export function drive(net: SimNet, cond: () => boolean, act: () => void, maxMs = 120_000, every = 1_500): boolean {
  const end = net.now + maxMs;
  while (net.now < end) {
    if (cond()) return true;
    act();
    net.runUntil(cond, every);
  }
  return cond();
}

export function makeTable(o: TableOpts): Table {
  const net = new SimNet({ seed: o.seed, link: o.link ?? CLEAN_LINK, timing: o.timing, tap: o.tap });
  const afk = new Set(o.afk ?? []);
  const r = prng(o.seed ^ 0x5eed);
  const clients: RoomClient[] = [];
  const stops: (() => void)[] = [];
  for (let i = 0; i < o.humans; i++) {
    const pid = pidOf(i);
    const c = new RoomClient({
      transport: net.transport(pid), identity: { pid, token: `token-${pid}-xxxxxxxx`, name: `P${i + 1}` },
      build: defaultBuild(RULESET), timers: net.timers, timing: o.timing,
    });
    clients.push(c);
    const offs = [autoplay(c, { level: o.level ?? 'easy', thinkMs: o.deals ? [2000, 6000] : [50, 1500], rand: r.next, timers: net.timers, afk: () => afk.has(i), deals: o.deals })];
    if (o.deals) offs.push(driveBots(c, { thinkMs: [50, 800], rand: r.next, timers: net.timers }));
    stops.push(() => offs.forEach((f) => f()));
  }
  const t: Table = { net, clients, afk, stops };
  net.run(500);
  // lobby: seats, bots, clock, start
  clients.forEach((c, i) => drive(net, () => c.view?.seats[i]?.pid === c.pid, () => c.claimSeat(i), 30_000));
  const host = clients.find((c) => c.isHost) ?? clients[0]!;
  for (let b = 0; b < (o.bots ?? 0); b++) drive(net, () => host.view?.seats[o.humans + b]?.kind === 'bot', () => host.setBot(o.humans + b, o.botLevel ?? 'easy'), 30_000);
  if (o.timed === false) drive(net, () => host.view?.timed === false, () => host.setTimed(false), 30_000);
  if (o.length) drive(net, () => host.view?.length === o.length, () => host.setLength(o.length!), 30_000);
  drive(net, () => host.view?.stage !== 'lobby', () => host.start(), 30_000);
  return t;
}

/** The whole log, as a device that was there from the start holds it (the room itself compacts into snapshots). */
export function fullLog(t: Table): LogEntry[] {
  const full = t.clients.find((c) => c.replica.replayable && c.replica.entries.some((e) => e.t === 'GameStarted'));
  return full ? full.replica.entries : t.net.room.log;
}

export const alive = (t: Table): RoomClient[] => t.clients;

/** Run until the room says the game is over (or time runs out). */
export function playOut(t: Table, maxMs = 6 * 3600_000): boolean {
  const ok = t.net.runUntil(() => t.net.room.stage === 'over', maxMs);
  t.net.runUntil(() => t.clients.every((c) => c.replica.lastSeq === t.net.room.seq), 120_000);   // let the last entries land
  return ok;
}

/** A device's process restarts: same identity, empty memory (the log comes back by resume). */
export function restart(t: Table, i: number, o: { seed: number; timing?: Partial<Timing>; level?: 'easy' | 'sharp' }): RoomClient {
  const pid = pidOf(i);
  t.stops[i]!(); t.clients[i]!.close();
  const c = new RoomClient({
    transport: t.net.transport(pid), identity: { pid, token: `token-${pid}-xxxxxxxx`, name: `P${i + 1}` },
    build: defaultBuild(RULESET), timers: t.net.timers, timing: o.timing,
  });
  t.clients[i] = c;
  t.stops[i] = autoplay(c, { level: o.level ?? 'easy', thinkMs: [50, 1500], rand: prng(o.seed + i).next, timers: t.net.timers, afk: () => t.afk.has(i) });
  return c;
}

/** The equal-hash property: every client's hash for every week it closed equals the room-log replay's. */
export function reference(t: Table): { hashes: string[]; state: ReturnType<typeof replay>['state'] } {
  // the room compacts its log into snapshots; a device that has been there from the start still holds all of it
  const full = t.clients.find((c) => c.replica.replayable && c.replica.entries.some((e) => e.t === 'GameStarted'));
  const log = full ? full.replica.entries : t.net.room.log;
  const started = log.find((e) => e.t === 'GameStarted');
  if (!started || started.t !== 'GameStarted') throw new Error('no game');
  // replay through a fresh replica so the mapping is the shipped one
  const rep = new (require_replica())();
  rep.ingest(log);
  const r = replay(rep.opts!, rep.commands);
  return { hashes: r.hashes, state: r.state };
}
import { Replica } from '../src';
function require_replica(): typeof Replica { return Replica; }
export { hashState };
