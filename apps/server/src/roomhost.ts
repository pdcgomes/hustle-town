// RoomHost: the Durable Object's logic as a plain class, handed storage, sockets, a clock and entropy
// (the pattern Alfama Fighter's CupRoom uses), so the same code runs in the DO and in plain tests.
// All room rules live in the pure Sequencer (@hustle/net); this only moves bytes, persists and sets one alarm.
import { CLOSE, SNAP_MAX, createRehosted, createRoom, rehydrate, step, viewOf } from '@hustle/net';
import type { Input, LogEntry, Out, RoomState, Snapshot, Timing } from '@hustle/net';

/** The room as stored in one row; the log (a row each) and the snapshot (big, rarely changes) are kept apart. */
export type Meta = Omit<RoomState, 'log' | 'conns' | 'snapshot'>;
export interface Extras { snapshot?: Snapshot; dropBelow?: number }
export interface Store {
  read(): Promise<{ meta: Meta; log: LogEntry[]; snapshot: Snapshot | null } | null>;
  write(meta: Meta | null, entries: LogEntry[], extras?: Extras): Promise<void>;
  wipe(): Promise<void>;
  getAlarm(): Promise<number | null>;
  setAlarm(at: number | null): Promise<void>;
}
/** A socket as the room sees it. `pid` is kept in the socket's attachment so it survives hibernation. */
export interface Sock {
  conn: string; pid: string | null;
  send(text: string): void; close(code: number, reason: string): void; save(): void;
}
export interface HostDeps { store: Store; sockets(): Sock[]; now(): number; rnd(): string; allowTiming?: boolean }

export const MAX_MESSAGE_BYTES = 16 * 1024;
/** A snapshot upload carries the game state, so it may be larger (and is Host-only, one every few weeks). */
export const MAX_SNAPSHOT_BYTES = SNAP_MAX + 6 * 1024;
/** Messages a connection may send: every step of a week is one, so a burst covers a week's most (MAX_ACTS, 250) and then some. Over it means closed for good. */
export const BUCKET = { cap: 300, perSec: 20 };

/** The room as stored, without what changes on every ping. */
const metaKey = (m: Meta): string => JSON.stringify({ ...m, members: Object.fromEntries(Object.entries(m.members).map(([k, v]) => [k, { ...v, lastSeen: 0 }])), lastActivity: 0 });

export class RoomHost {
  room: RoomState | null = null;
  private alarmAt: number | null = null;
  private stored = '';
  private storedSnap = 0;
  private storedFrom = 1;
  private buckets = new Map<string, { tokens: number; at: number }>();
  constructor(private d: HostDeps) {}

  /** Read what the object kept; sockets that survived hibernation are known again by their attachments. */
  async load(): Promise<void> {
    const saved = await this.d.store.read();
    this.alarmAt = await this.d.store.getAlarm();
    if (!saved) { this.room = null; return; }
    const now = this.d.now();
    const room = rehydrate({ ...saved.meta, log: saved.log, snapshot: saved.snapshot, conns: {} });
    for (const s of this.d.sockets()) if (s.pid && room.members[s.pid]) { room.conns[s.conn] = s.pid; room.members[s.pid]!.lastSeen = now; }
    this.room = room;
    this.stored = metaKey(saved.meta);
    this.storedSnap = saved.snapshot?.seq ?? 0;
    this.storedFrom = saved.meta.logFrom;
  }

  /** A new room on a code. False if the code already has one. Writes nothing otherwise. */
  async make(code: string, timing: Partial<Timing> = {}, rehost?: unknown): Promise<boolean | 'bad'> {
    if (this.room) return false;
    const now = this.d.now();
    const made = rehost === undefined ? createRoom(code, now, this.d.allowTiming ? timing : {}) : createRehosted(code, now, rehost, this.d.allowTiming ? timing : {});
    if (!made) return 'bad';
    this.room = made;
    await this.persist(this.room, 0);
    await this.setAlarm(step(this.room, { kind: 'tick' }, now, this.d.rnd).alarm);
    return true;
  }

  summary(): { code: string; stage: string; week: number; seats: number; humans: number } | null {
    const r = this.room;
    if (!r) return null;
    const v = viewOf(r, this.d.now());
    return { code: r.code, stage: r.stage, week: v.week, seats: v.seats.filter((s) => s.kind !== 'empty').length, humans: v.seats.filter((s) => s.kind === 'human').length };
  }

  async message(sock: Sock, text: string): Promise<void> {
    if (text.length > (text.startsWith('{"t":"snapshot"') ? MAX_SNAPSHOT_BYTES : MAX_MESSAGE_BYTES)) { sock.close(CLOSE.tooBig, 'too big'); return; }
    if (!this.take(sock.conn)) { sock.close(CLOSE.rate, 'slow down'); return; }
    let msg: unknown;
    try { msg = JSON.parse(text); } catch { return; }
    await this.run({ kind: 'msg', conn: sock.conn, msg: msg as never });
  }
  async closed(sock: Sock): Promise<void> { this.buckets.delete(sock.conn); await this.run({ kind: 'close', conn: sock.conn }); }
  async alarm(): Promise<void> { this.alarmAt = null; await this.run({ kind: 'tick' }); }

  private take(conn: string): boolean {
    const now = this.d.now();
    const b = this.buckets.get(conn) ?? { tokens: BUCKET.cap, at: now };
    b.tokens = Math.min(BUCKET.cap, b.tokens + ((now - b.at) / 1000) * BUCKET.perSec); b.at = now;
    this.buckets.set(conn, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  private async run(input: Input): Promise<void> {
    const room = this.room;
    if (!room) return;
    const now = this.d.now();
    const r = step(room, input, now, this.d.rnd);
    this.room = r.room;
    this.deliver(r.out, r.room);
    if (r.wipe) {
      for (const s of this.d.sockets()) s.close(CLOSE.expired, 'expired');
      await this.d.store.wipe();
      this.room = null; this.alarmAt = null; this.stored = ''; this.storedSnap = 0; this.storedFrom = 1;
      return;
    }
    await this.persist(r.room, room.seq);
    await this.setAlarm(r.alarm);
  }

  private deliver(out: Out[], room: RoomState): void {
    const socks = this.d.sockets();
    for (const s of socks) {
      const pid = room.conns[s.conn] ?? null;
      if (pid !== s.pid) { s.pid = pid; s.save(); }
    }
    for (const o of out) {
      const to = o.to === 'all' ? socks.filter((s) => room.conns[s.conn]) : socks.filter((s) => s.conn === o.to);
      for (const s of to) {
        if (o.msg) s.send(JSON.stringify(o.msg));
        if (o.close) s.close(o.close, 'closed by room');
      }
    }
  }

  private async persist(room: RoomState, fromSeq: number): Promise<void> {
    const { log, conns: _c, snapshot, ...meta } = room;
    const key = metaKey(meta);
    const entries = log.filter((e) => e.seq > fromSeq);
    const newSnap = snapshot !== null && snapshot.seq !== this.storedSnap;
    if (key === this.stored && entries.length === 0 && !newSnap) return;   // a ping changes nothing worth a row
    this.stored = key;
    const extras: Extras = {};
    if (newSnap && snapshot) { extras.snapshot = snapshot; this.storedSnap = snapshot.seq; }
    if (meta.logFrom > this.storedFrom) { extras.dropBelow = meta.logFrom; this.storedFrom = meta.logFrom; }   // compaction: rows before it go
    await this.d.store.write(meta, entries, extras);
  }

  /** One alarm, written only when the deadline moves. */
  private async setAlarm(at: number | null): Promise<void> {
    if (at === this.alarmAt) return;
    this.alarmAt = at;
    await this.d.store.setAlarm(at);
  }
}
