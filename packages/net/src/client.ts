// RoomClient: everything a player's device does against a room, on any Transport.
// hello → welcome → log; resume by `lastSeq`; liveness; re-sends of anything the room hasn't acknowledged
// (plan, goals, hash) so a lossy or reconnecting link converges. The UI and the simulated players both use it.
import { ENGINE_VERSION, PROTOCOL_V, DEFAULT_TIMING, type Build, type ClientMsg, type DenyReason, type LogEntry, type RoomView, type ServerMsg, type Timing } from './protocol';
import { Replica } from './replica';
import { realTimers, type Status, type Timers, type Transport } from './transport';
import type { BotLevel, PlanStep } from '@hustle/engine';

export interface Identity { pid: string; token: string; name: string }
export interface ClientOpts {
  transport: Transport; identity: Identity; build: Build;
  timers?: Timers; timing?: Partial<Timing>;
}

/** What the UI shows about the link. `live` = hello answered. */
export type Link = 'connecting' | 'live' | 'reconnecting' | 'closed' | 'denied';

export class RoomClient {
  view: RoomView | null = null;
  readonly replica = new Replica();
  link: Link = 'connecting';
  denied: DenyReason | null = null;
  lastError: string | null = null;
  desynced = false;
  /** room clock − local clock, from welcome/view `now` */
  skew = 0;
  /** closes of the link the room told us not to retry */
  finalCode: number | null = null;
  readonly closedWeeks: { week: number; hash: string }[] = [];
  private myPlan: { week: number; plan: PlanStep[] } | null = null;
  private myGoals: string[] | null = null;
  private listeners = new Set<() => void>();
  private tm: Timers;
  private timing: Timing;
  private lastRecv = 0;
  private sentAt = new Map<string, number>();
  private stopPing: (() => void) | null = null;
  private welcomed = false;
  private stopHello: (() => void) | null = null;

  constructor(private o: ClientOpts) {
    this.tm = o.timers ?? realTimers;
    this.timing = { ...DEFAULT_TIMING, ...(o.timing ?? {}) };
    o.transport.onStatus((s, info) => this.status(s, info?.code));
    o.transport.onMessage((m) => this.receive(m));
    o.transport.connect();
  }

  onChange(f: () => void): () => void { this.listeners.add(f); return () => void this.listeners.delete(f); }
  private changed(): void { for (const f of [...this.listeners]) f(); }
  get pid(): string { return this.o.identity.pid; }
  /** The engine seat this device plays, once seated. */
  get seatId(): string | undefined {
    return this.replica.seatOf(this.pid) ?? this.view?.seats.find((s) => s.kind === 'human' && s.pid === this.pid)?.id;
  }
  get isHost(): boolean { return !!this.view && this.view.host === this.pid; }
  /** Room time now (for deadlines). */
  roomNow(): number { return this.tm.now() + this.skew; }
  get secondsLeft(): number | null {
    const d = this.view?.deadline;
    return d === null || d === undefined ? null : Math.max(0, Math.ceil((d - this.roomNow()) / 1000));
  }
  close(): void { this.stopPing?.(); this.o.transport.close(); this.link = 'closed'; this.changed(); }

  // ------------------------------------------------------------ commands
  private send(m: ClientMsg): void { this.o.transport.send(m); }
  private admin(m: { t: string; [k: string]: unknown }): void { this.send({ ...m, epoch: this.view?.epoch ?? 0 } as unknown as ClientMsg); }
  claimSeat(seat: number): void { this.send({ t: 'claimSeat', seat }); }
  leaveSeat(): void { this.send({ t: 'leaveSeat' }); }
  ready(ready: boolean): void { this.send({ t: 'ready', ready }); }
  rename(name: string): void { this.send({ t: 'rename', name }); }
  setBot(seat: number, bot: BotLevel | null): void { this.admin({ t: 'setBot', seat, bot }); }
  setTimed(timed: boolean): void { this.admin({ t: 'setTimed', timed }); }
  start(): void { this.admin({ t: 'start' }); }
  closeDraft(): void { this.admin({ t: 'closeDraft' }); }
  closeWeek(): void { this.admin({ t: 'closeWeek' }); }
  takeOver(seat: number): void { this.send({ t: 'takeOver', seat }); }
  answerTake(pid: string, yes: boolean): void { this.admin({ t: 'answerTake', pid, yes }); }
  transferHost(pid: string): void { this.admin({ t: 'transferHost', pid }); }
  pickGoals(goals: string[]): void { this.myGoals = goals; this.send({ t: 'pickGoals', goals }); }
  submitPlan(plan: PlanStep[]): void {
    const week = this.view?.week ?? this.replica.state?.week ?? 0;
    this.myPlan = { week, plan };
    this.send({ t: 'submitPlan', week, plan });
  }
  /** Has this device a plan on file with the room for the open week? */
  get planSent(): boolean {
    const id = this.seatId;
    return !!id && !!this.view?.planned.includes(id);
  }
  get goalsSent(): boolean {
    const id = this.seatId;
    return !!id && (!!this.view?.picked.includes(id) || (this.replica.state?.players.find((p) => p.id === id)?.goals.length ?? 0) > 0);
  }

  // ------------------------------------------------------------ link
  private status(s: Status, code?: number): void {
    if (s === 'live') { this.lastRecv = this.tm.now(); this.welcomed = false; this.sendHello(); this.helloRetry(); return; }
    if (s === 'closed') { this.finalCode = code ?? this.finalCode; this.link = this.denied ? 'denied' : 'closed'; this.stopPing?.(); }
    else { this.link = s; this.welcomed = false; }
    this.changed();
  }
  /** A hello can be lost or overtaken on a bad link: ask again until the room answers. */
  private helloRetry(): void {
    this.stopHello?.();
    this.stopHello = this.tm.later(() => {
      if (this.welcomed || this.link === 'closed' || this.link === 'denied') return;
      this.sendHello();
      this.helloRetry();
    }, 1500);
  }
  private sendHello(): void {
    const { pid, token, name } = this.o.identity;
    this.send({ t: 'hello', v: PROTOCOL_V, pid, token, name, build: this.o.build, lastSeq: this.replica.lastSeq });
  }
  private startPing(): void {
    this.stopPing?.();
    const loop = (): void => {
      this.stopPing = this.tm.later(() => {
        if (this.link === 'closed' || this.link === 'denied') return;
        // nothing heard for a whole dead window: the channel is gone though nobody said so
        if (this.tm.now() - this.lastRecv > this.timing.deadMs) { this.o.transport.reset(); }
        else this.send({ t: 'ping', lastSeq: this.replica.lastSeq });
        loop();
      }, this.timing.pingMs);
    };
    loop();
  }
  /** Send at most once per `ms` for the same key. */
  private throttled(key: string, ms: number, f: () => void): void {
    const now = this.tm.now();
    if (now - (this.sentAt.get(key) ?? -Infinity) < ms) return;
    this.sentAt.set(key, now);
    f();
  }

  private receive(m: ServerMsg): void {
    this.lastRecv = this.tm.now();
    switch (m.t) {
      case 'denied':
        this.denied = m.reason; this.link = 'denied'; this.changed(); return;
      case 'welcome':
        this.welcomed = true; this.link = 'live'; this.denied = null;
        this.skew = m.now - this.tm.now();
        this.view = m.view;
        if (m.mine.goals) this.myGoals = m.mine.goals;
        if (m.mine.plan) this.myPlan = m.mine.plan;
        this.ingest(m.entries);
        this.startPing();
        this.reconcile();
        this.changed();
        return;
      case 'log': this.ingest(m.entries); if (m.entries.length) this.lastError = null; this.reconcile(); this.changed(); return;
      case 'view':
        if (!this.view || m.view.seq >= this.view.seq) this.view = m.view;   // an older view overtaken on the wire is dropped
        this.skew = m.now - this.tm.now();
        this.reconcile(); this.changed(); return;
      case 'error': this.lastError = m.why; if (m.why === 'no-hello') this.throttled('hello', 1000, () => this.sendHello()); this.changed(); return;
      case 'desync': if (this.seatId && m.players.includes(this.seatId)) { this.desynced = true; this.changed(); } return;
    }
  }
  private ingest(entries: LogEntry[]): void {
    for (const c of this.replica.ingest(entries)) {
      this.closedWeeks.push({ week: c.week, hash: c.hash });
      this.reportHash(c.week, c.hash, c.phase);
    }
  }
  private reportHash(week: number, hash: string, phase: string): void {
    this.send({ t: 'hash', week, hash, phase });
  }

  /** Compare what the room says with what we know, and repair: missing log, plan, goals, hash. */
  private reconcile(): void {
    const v = this.view;
    if (!v || !this.welcomed) return;
    if (v.seq > this.replica.lastSeq || this.replica.gap) this.throttled('resume', 800, () => this.send({ t: 'ping', lastSeq: this.replica.lastSeq }));
    const id = this.seatId;
    if (!id) return;
    if (v.stage === 'draft' && this.myGoals && !v.picked.includes(id) && this.replica.lastSeq >= v.seq) {
      const goals = this.myGoals;
      this.throttled('goals', 1500, () => this.send({ t: 'pickGoals', goals }));
    }
    if (v.stage === 'planning' && this.myPlan && this.myPlan.week === v.week && !v.planned.includes(id) && this.replica.lastSeq >= v.seq) {
      const { week, plan } = this.myPlan;
      this.throttled('plan', 1500, () => this.send({ t: 'submitPlan', week, plan }));
    }
    if (v.stage === 'between' && !v.hashed.includes(id)) {
      const w = this.closedWeeks.find((c) => c.week === v.week);
      if (w && this.replica.lastSeq >= v.seq - 0) {
        const phase = this.replica.state?.phase ?? '';
        this.throttled('hash', 1500, () => this.reportHash(w.week, w.hash, phase));
      }
    }
  }
}

export const defaultBuild = (ruleset: string): Build => ({ engine: ENGINE_VERSION, ruleset });
