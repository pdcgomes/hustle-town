// SimNet: a deterministic, in-process network between simulated devices and one room (the Sequencer).
// Seeded latency / loss / duplication / reordering / partitions; kill and revive clients; crash the room and
// bring it back from its persisted state. One virtual clock drives the room's alarms, the links and every client timer.
import { prng, type Prng } from './prng';
import { createRoom, rehydrate, step } from './sequencer';
import type { ClientMsg, Input, RoomState, ServerMsg, Timing } from './protocol';
import { FINAL_CODES } from './protocol';
import type { Status, StatusInfo, Timers, Transport, Unsub } from './transport';

export interface LinkCfg {
  minMs: number; maxMs: number;
  /** probability a message is dropped, each way */
  loss: number;
  /** probability a message is delivered twice */
  dup: number;
  /** probability a message is held back an extra `spikeMs` (reordering) */
  spike: number; spikeMs: number;
}
export const CLEAN_LINK: LinkCfg = { minMs: 20, maxMs: 60, loss: 0, dup: 0, spike: 0, spikeMs: 0 };
export const NASTY_LINK: LinkCfg = { minMs: 20, maxMs: 400, loss: 0.15, dup: 0.1, spike: 0.1, spikeMs: 2000 };

export interface SimOpts {
  seed: number; code?: string; timing?: Partial<Timing>; link?: LinkCfg; startAt?: number;
  /** called with every message the room sends to a device (for privacy checks) */
  tap?: (to: string, msg: ServerMsg, room: RoomState) => void;
}

interface Ev { at: number; n: number; fn: () => void }
const BACKOFF = [0, 500, 1000, 2000, 4000, 5000];

export class SimNet {
  now: number;
  room: RoomState;
  readonly rng: Prng;
  readonly link: LinkCfg;
  /** every Sequencer step's result is persisted here, as a real store would */
  persisted: string;
  roomUp = true;
  private q: Ev[] = [];
  private n = 0;
  private alarmAt: number | null = null;
  private devices = new Map<string, SimTransport>();
  private conns = new Map<string, SimTransport>();
  private partitions = new Map<string, number>();
  private connN = 0;
  stats = { sent: 0, lost: 0, dup: 0 };
  readonly timers: Timers;

  constructor(readonly o: SimOpts) {
    this.now = o.startAt ?? 1_000_000;
    this.rng = prng(o.seed);
    this.link = o.link ?? CLEAN_LINK;
    this.room = createRoom(o.code ?? 'ABCDE', this.now, o.timing);
    this.persisted = JSON.stringify(this.room);
    this.timers = { now: () => this.now, later: (f, ms) => this.later(f, ms) };
  }

  // ---- scheduler
  later(fn: () => void, ms: number): () => void {
    let live = true;
    this.at(this.now + Math.max(0, ms), () => { if (live) fn(); });
    return () => { live = false; };
  }
  private at(at: number, fn: () => void): void {
    const ev = { at, n: this.n++, fn };
    let i = this.q.length;
    while (i > 0 && (this.q[i - 1]!.at > at)) i--;
    this.q.splice(i, 0, ev);
  }
  /** Advance virtual time by `ms`, running everything due. */
  run(ms: number): void { this.runUntil(() => false, ms); }
  /** Run until `done()` or `maxMs` of virtual time; returns whether `done()` held. */
  runUntil(done: () => boolean, maxMs: number): boolean {
    const end = this.now + maxMs;
    while (true) {
      if (done()) return true;
      const ev = this.q[0];
      if (!ev || ev.at > end) { this.now = end; return done(); }
      this.q.shift();
      this.now = Math.max(this.now, ev.at);
      ev.fn();
    }
  }

  // ---- the room's side
  private feed(input: Input): void {
    if (!this.roomUp) return;
    const r = step(this.room, input, this.now, () => this.rng.hex16());
    this.room = r.wipe ? createRoom(this.room.code, this.now, this.room.timing) : r.room;
    this.persisted = JSON.stringify(this.room);
    for (const o of r.out) {
      const targets = o.to === 'all' ? [...this.conns.entries()] : [...this.conns.entries()].filter(([c]) => c === o.to);
      for (const [c, t] of targets) {
        if (o.msg && (o.to !== 'all' || this.room.conns[c])) {
          this.o.tap?.(t.device, o.msg, this.room);
          this.toClient(t, c, o.msg);
        }
        // a socket delivers in order: the close lands after anything sent before it
        if (o.close) this.at(this.now + this.latency() + this.link.maxMs + this.link.spikeMs + 1, () => t.closedByRoom(c, o.close as number));
      }
    }
    this.setAlarm(r.alarm);
  }
  private setAlarm(at: number | null): void {
    this.alarmAt = at;
    if (at !== null) this.at(at, () => { if (this.alarmAt === at) { this.alarmAt = null; this.feed({ kind: 'tick' }); } });
  }
  private latency(): number {
    const l = this.link;
    return this.rng.int(l.minMs, l.maxMs) + (this.rng.chance(l.spike) ? this.rng.int(0, l.spikeMs) : 0);
  }
  private blocked(device: string): boolean { return (this.partitions.get(device) ?? 0) > this.now; }

  private toClient(t: SimTransport, conn: string, msg: ServerMsg): void {
    this.stats.sent++;
    if (this.rng.chance(this.link.loss)) { this.stats.lost++; return; }
    const copies = this.rng.chance(this.link.dup) ? 2 : 1;
    if (copies === 2) this.stats.dup++;
    for (let i = 0; i < copies; i++) {
      this.at(this.now + this.latency(), () => {
        if (this.blocked(t.device) || t.conn !== conn || !t.alive) return;
        t.deliver(msg);
      });
    }
  }
  toRoom(t: SimTransport, conn: string, msg: ClientMsg): void {
    this.stats.sent++;
    if (this.blocked(t.device) || this.rng.chance(this.link.loss)) { this.stats.lost++; return; }
    const copies = this.rng.chance(this.link.dup) ? 2 : 1;
    for (let i = 0; i < copies; i++) {
      this.at(this.now + this.latency(), () => {
        if (!this.roomUp || this.blocked(t.device)) return;
        this.conns.set(conn, t);
        this.feed({ kind: 'msg', conn, msg: JSON.parse(JSON.stringify(msg)) as ClientMsg });
      });
    }
  }
  closeToRoom(t: SimTransport, conn: string): void {
    if (this.blocked(t.device)) return;   // the room only finds out by silence
    this.at(this.now + this.latency(), () => { if (this.roomUp) this.feed({ kind: 'close', conn }); });
  }
  newConn(): string { return `k${++this.connN}`; }
  canConnect(device: string): boolean { return this.roomUp && !this.blocked(device); }
  forget(conn: string): void { this.conns.delete(conn); }

  // ---- devices
  /** A (new) transport for a device. A previous one for the same device is killed. */
  transport(device: string): SimTransport {
    this.devices.get(device)?.kill(false);
    const t = new SimTransport(this, device);
    this.devices.set(device, t);
    return t;
  }
  /** The device goes dark: crash (no goodbye) or clean close. */
  kill(device: string, clean = false): void { this.devices.get(device)?.kill(clean); }
  /** The device comes back and reconnects. */
  revive(device: string): void { this.devices.get(device)?.revive(); }
  /** Packets to and from `devices` are dropped for `ms`; nobody is told. */
  partition(devices: string[], ms: number): void { for (const d of devices) this.partitions.set(d, this.now + ms); }
  /** The room process dies and comes back `downMs` later from what it persisted; every socket is cut. */
  crashRoom(downMs: number): void {
    this.roomUp = false;
    this.alarmAt = null;
    const saved = this.persisted;
    for (const t of this.devices.values()) t.connectionLost(1006);
    this.conns.clear();
    this.at(this.now + downMs, () => {
      this.room = rehydrate(JSON.parse(saved) as RoomState);
      this.roomUp = true;
      this.feed({ kind: 'tick' });
    });
  }
}

export class SimTransport implements Transport {
  conn: string | null = null;
  alive = false;
  private msgs = new Set<(m: ServerMsg) => void>();
  private stats = new Set<(s: Status, i?: StatusInfo) => void>();
  private wanted = false;
  private tries = 0;
  private stopRetry: (() => void) | null = null;
  private dead = false;
  constructor(private net: SimNet, readonly device: string) {}

  private emit(s: Status, info?: StatusInfo): void { for (const f of [...this.stats]) f(s, info); }
  connect(): void { this.wanted = true; this.dead = false; this.attempt(); }
  private attempt(): void {
    this.stopRetry = null;
    if (!this.wanted || this.dead) return;
    this.emit(this.tries === 0 ? 'connecting' : 'reconnecting');
    if (!this.net.canConnect(this.device)) { this.again(); return; }
    // the handshake takes a link's round trip
    const conn = this.net.newConn();
    this.net.later(() => {
      if (!this.wanted || this.dead || this.conn) return;
      if (!this.net.canConnect(this.device)) { this.again(); return; }
      this.conn = conn; this.alive = true; this.tries = 0;
      this.emit('live');
    }, this.net.rng.int(this.net.link.minMs, this.net.link.maxMs) * 2);
  }
  private again(): void {
    const wait = BACKOFF[Math.min(this.tries, BACKOFF.length - 1)]!;
    this.tries++;
    this.stopRetry = this.net.later(() => this.attempt(), wait);
  }
  send(m: ClientMsg): void { if (this.alive && this.conn && !this.dead) this.net.toRoom(this, this.conn, m); }
  deliver(m: ServerMsg): void { if (!this.dead) for (const f of [...this.msgs]) f(m); }
  reset(): void { this.drop(true); }
  private drop(tellRoom: boolean): void {
    const c = this.conn;
    this.alive = false; this.conn = null;
    if (c && tellRoom) this.net.closeToRoom(this, c);
    if (c) this.net.forget(c);
    this.emit('reconnecting');
    this.stopRetry?.();
    this.again();
  }
  close(): void {
    this.wanted = false; this.stopRetry?.();
    const c = this.conn; this.alive = false; this.conn = null;
    if (c) { this.net.closeToRoom(this, c); this.net.forget(c); }
    this.emit('closed');
  }
  /** The room closed this connection (replaced, denied, expired) or the process died. */
  closedByRoom(conn: string, code: number): void {
    if (this.conn !== conn) return;
    this.connectionLost(code);
  }
  connectionLost(code: number): void {
    const c = this.conn;
    this.alive = false; this.conn = null;
    if (c) this.net.forget(c);
    if (FINAL_CODES.includes(code)) { this.wanted = false; this.emit('closed', { code }); return; }
    if (this.dead || !this.wanted) return;
    this.emit('reconnecting', { code });
    this.stopRetry?.();
    this.again();
  }
  /** The device dies. `clean` = the socket is closed politely; otherwise the room only notices by silence. */
  kill(clean: boolean): void {
    const c = this.conn;
    this.dead = true; this.alive = false; this.conn = null;
    this.stopRetry?.();
    if (c) { if (clean) this.net.closeToRoom(this, c); this.net.forget(c); }
  }
  revive(): void { this.dead = false; this.tries = 0; this.attempt(); }
  onMessage(cb: (m: ServerMsg) => void): Unsub { this.msgs.add(cb); return () => void this.msgs.delete(cb); }
  onStatus(cb: (s: Status, i?: StatusInfo) => void): Unsub { this.stats.add(cb); return () => void this.stats.delete(cb); }
}
