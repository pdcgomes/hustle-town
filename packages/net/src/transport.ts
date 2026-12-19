// The one seam between a client and a room. Hot-seat, the simulated network, tests and online play all sit behind it.
import { step, createRoom, rehydrate, type Rnd } from './sequencer';
import type { ClientMsg, Input, RoomState, ServerMsg, Timing } from './protocol';
import { FINAL_CODES } from './protocol';

export type Status = 'connecting' | 'live' | 'reconnecting' | 'closed';
export type Unsub = () => void;
export interface StatusInfo { code?: number }
export interface Transport {
  /** Open the channel. Reconnects by itself (with backoff) until `close()` or a final close code. */
  connect(): void;
  send(m: ClientMsg): void;
  /** Drop the current channel and reconnect (the client's liveness check calls this). */
  reset(): void;
  close(): void;
  onMessage(cb: (m: ServerMsg) => void): Unsub;
  onStatus(cb: (s: Status, info?: StatusInfo) => void): Unsub;
}

export interface Timers { now(): number; later(f: () => void, ms: number): () => void }
/** setTimeout clamped below its 2^31−1 ms limit (a 30-day wait would otherwise fire at once), re-armed until due. */
export function longLater(timers: Timers, f: () => void, ms: number): () => void {
  const MAX = 2 ** 30;
  let stop = (): void => {};
  let stopped = false;
  const arm = (left: number): void => {
    stop = timers.later(() => { if (!stopped) (left > MAX ? arm(left - MAX) : f()); }, Math.min(left, MAX));
  };
  arm(ms);
  return () => { stopped = true; stop(); };
}
export const realTimers: Timers = {
  now: () => Date.now(),
  later(f, ms) {
    const g = globalThis as unknown as { setTimeout(f: () => void, ms: number): unknown; clearTimeout(t: unknown): void };
    const t = g.setTimeout(f, ms);
    return () => g.clearTimeout(t);
  },
};

export const isFinal = (code: number | undefined): boolean => code !== undefined && FINAL_CODES.includes(code);

// ---------------------------------------------------------------- LocalTransport
/** A room in this process: the Sequencer, driven synchronously. Hot-seat and unit tests run on it. */
export class LocalHub {
  room: RoomState;
  private conns = new Map<string, LocalTransport>();
  private queue: Input[] = [];
  private busy = false;
  private n = 0;
  alarm: number | null = null;
  constructor(code: string, readonly clock: { now(): number }, readonly rnd: Rnd, timing: Partial<Timing> = {}) {
    this.room = createRoom(code, clock.now(), timing);
  }
  transport(): LocalTransport { return new LocalTransport(this, `c${++this.n}`); }
  /** Run due alarms (call after advancing a fake clock). */
  tick(): void { if (this.alarm !== null && this.clock.now() >= this.alarm) this.push({ kind: 'tick' }); }
  crash(): void { this.room = rehydrate(JSON.parse(JSON.stringify(this.room))); for (const t of [...this.conns.values()]) t.drop(1006); }
  attach(id: string, t: LocalTransport): void { this.conns.set(id, t); }
  detach(id: string): void { this.conns.delete(id); }
  push(input: Input): void {
    this.queue.push(input);
    if (this.busy) return;
    this.busy = true;
    try {
      for (let i = this.queue.shift(); i; i = this.queue.shift()) {
        const r = step(this.room, i, this.clock.now(), this.rnd);
        this.room = r.room; this.alarm = r.alarm;
        for (const o of r.out) {
          const to = o.to === 'all' ? [...this.conns.entries()] : [...this.conns.entries()].filter(([id]) => id === o.to);
          for (const [id, t] of to) {
            if (o.msg && (o.to !== 'all' || this.room.conns[id])) t.receive(o.msg);
            if (o.close) { t.drop(o.close); this.conns.delete(id); }
          }
        }
        if (r.wipe) this.room = createRoom(this.room.code, this.clock.now());
      }
    } finally { this.busy = false; }
  }
}

export class LocalTransport implements Transport {
  private msgs = new Set<(m: ServerMsg) => void>();
  private stats = new Set<(s: Status, i?: StatusInfo) => void>();
  private live = false;
  constructor(private hub: LocalHub, readonly id: string) {}
  connect(): void { this.hub.attach(this.id, this); this.live = true; this.stats.forEach((f) => f('live')); }
  send(m: ClientMsg): void { if (this.live) this.hub.push({ kind: 'msg', conn: this.id, msg: m }); }
  reset(): void { if (!this.live) return; this.hub.push({ kind: 'close', conn: this.id }); this.hub.detach(this.id); this.live = false; this.stats.forEach((f) => f('reconnecting')); this.connect(); }
  close(): void { if (!this.live) return; this.live = false; this.hub.push({ kind: 'close', conn: this.id }); this.hub.detach(this.id); this.stats.forEach((f) => f('closed')); }
  onMessage(cb: (m: ServerMsg) => void): Unsub { this.msgs.add(cb); return () => void this.msgs.delete(cb); }
  onStatus(cb: (s: Status, i?: StatusInfo) => void): Unsub { this.stats.add(cb); return () => void this.stats.delete(cb); }
  receive(m: ServerMsg): void { for (const f of [...this.msgs]) f(m); }
  /** The hub closed this channel. Final codes end it; others reconnect at once. */
  drop(code: number): void {
    this.live = false; this.hub.detach(this.id);
    if (isFinal(code)) this.stats.forEach((f) => f('closed', { code }));
    else { this.stats.forEach((f) => f('reconnecting', { code })); this.connect(); }
  }
}
