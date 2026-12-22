// RoomClient: everything a player's device does against a room, on any Transport.
// hello → welcome → log; resume by `lastSeq`; liveness; re-sends of anything the room hasn't acknowledged
// (plan, goals, hash) so a lossy or reconnecting link converges. The UI and the simulated players both use it.
import { content, type GameLength } from '@hustle/content';
import { apply, validate } from '@hustle/engine';
import type { GameState } from '@hustle/engine';
import { ENGINE_VERSION, PROTOCOL_V, DEFAULT_TIMING, type Build, type ChatLine, type ClientMsg, type DealCmd, type DenyReason, type LogEntry, type RoomView, type ServerMsg, type Snapshot, type Timing } from './protocol';
import { Replica } from './replica';
import { SNAP_EVERY } from './sequencer';
import { realTimers, type Status, type Timers, type Transport } from './transport';
import type { BotLevel, PlanStep } from '@hustle/engine';

export interface Identity { pid: string; token: string; name: string }
export interface ClientOpts {
  transport: Transport; identity: Identity; build: Build;
  timers?: Timers; timing?: Partial<Timing>;
  /** Join as a watcher: no seat, no plans, never the Host. */
  spectate?: boolean;
  /** This device's own newest verified copy of the game (a re-hosted room's snapshot is checked against it). */
  known?: { week: number; hash: string } | null;
  /** Called with each verified week close: keep it as the local copy for "Re-host this game". */
  onCopy?: (snap: Snapshot) => void;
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
  chat: ChatLine[] = [];
  /** This week's deal commands this device may see (its seat's; a Host also sees its bots'), in the room's order. */
  deals: DealCmd[] = [];
  /** The room's snapshot disagrees with this device's own copy of the same week. */
  mismatch = false;
  private dealsWeek = 0;
  private outbox: { cmd: DealCmd; as?: string; tries: number }[] = [];
  private overlay: { key: string; state: GameState } | null = null;
  private copied = 0;
  private wasHost = false;
  private acts: { week: number; n: number; step: PlanStep }[] = [];
  private myPlan: { week: number; plan: PlanStep[] } | null = null;
  private myGoals: string[] | null = null;
  private doneReading = 0;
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
  get isSpectator(): boolean { return !!this.view?.members.find((m) => m.pid === this.pid)?.spectator; }
  /** The game as this device sees the open week: the room's state plus the deals it may see (hidden from everyone else). */
  planningState(): GameState | null {
    const s = this.replica.state;
    if (!s || s.phase !== 'planning' || !this.deals.length) return s;
    const key = `${this.replica.lastSeq}:${this.deals.length}`;
    if (this.overlay?.key === key) return this.overlay.state;
    let cur = s;
    for (const d of this.deals) if (!validate(cur, d, content)) cur = apply(cur, d, content).state;
    this.overlay = { key, state: cur };
    return cur;
  }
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
  /** Done reading the week report: the next week opens when everyone online has said so. Re-sent until the room has it. */
  readyNext(): void {
    const week = this.view?.week ?? 0;
    this.doneReading = week;
    this.send({ t: 'ready', ready: true, week });
    this.changed();
  }
  /** Has this device said it is done with the report that is up? */
  get readySent(): boolean { return this.view?.stage === 'between' && this.doneReading === this.view.week; }
  /** Seconds until the next week opens by itself; null = it waits for everyone, or no report is up. */
  get secondsToNext(): number | null {
    const d = this.view?.nextBy;
    return this.view?.stage !== 'between' || d === null || d === undefined ? null : Math.max(0, Math.ceil((d - this.roomNow()) / 1000));
  }
  rename(name: string): void { this.send({ t: 'rename', name }); }
  setBot(seat: number, bot: BotLevel | null): void { this.admin({ t: 'setBot', seat, bot }); }
  setTimed(timed: boolean): void { this.admin({ t: 'setTimed', timed }); }
  setLength(length: GameLength): void { this.admin({ t: 'setLength', length }); }
  start(): void { this.admin({ t: 'start' }); }
  closeDraft(): void { this.admin({ t: 'closeDraft' }); }
  closeWeek(): void { this.admin({ t: 'closeWeek' }); }
  takeOver(seat: number): void { this.send({ t: 'takeOver', seat }); }
  answerTake(pid: string, yes: boolean): void { this.admin({ t: 'answerTake', pid, yes }); }
  transferHost(pid: string): void { this.admin({ t: 'transferHost', pid }); }
  kick(pid: string): void { this.admin({ t: 'kick', pid }); }
  pause(paused: boolean): void { this.admin({ t: 'pause', paused }); }
  endGame(): void { this.admin({ t: 'endGame' }); }
  say(text: string): void { this.send({ t: 'chat', text }); }
  /** Propose or answer a deal (the Host passes `as` to play a bot seat). Re-sent until the room echoes it. */
  sendDeal(cmd: DealCmd, as?: string): void {
    if (this.hasDeal(cmd)) return;
    this.outbox.push({ cmd, ...(as ? { as } : {}), tries: 1 });
    this.send({ t: 'deal', cmd, ...(as ? { as } : {}) });
  }
  private hasDeal(c: DealCmd): boolean { return this.deals.some((d) => d.t === c.t && d.p === c.p && d.deal === c.deal) || this.outbox.some((o) => o.cmd.t === c.t && o.cmd.p === c.p && o.cmd.deal === c.deal); }
  pickGoals(goals: string[]): void { this.myGoals = goals; this.send({ t: 'pickGoals', goals }); }
  /** Do these things now, in order. Each goes to the room once the one before it is in the log; a lost one is sent again. */
  act(steps: PlanStep[]): void {
    const me = this.mySeat, week = this.view?.week ?? 0;
    if (!me || this.view?.stage !== 'planning') return;
    const from = this.acts.length ? this.acts[this.acts.length - 1]!.n + 1 : me.acts;
    steps.forEach((step, i) => this.acts.push({ week, n: from + i, step }));
    this.pushActs();
    this.changed();
  }
  /** Is something this device did still on its way to the table? */
  get acting(): boolean { return this.acts.length > 0; }
  private get mySeat() { const id = this.seatId; return this.replica.state?.players.find((p) => p.id === id); }
  private actSent = '';
  private pushActs(): void {
    const me = this.mySeat, v = this.view;
    this.acts = !me || !v || v.stage !== 'planning' ? [] : this.acts.filter((a) => a.week === v.week && a.n >= me.acts);
    const a = this.acts[0];
    if (!a || a.n !== me!.acts || this.actSent === `${a.week}:${a.n}`) return;
    const key = this.actSent = `${a.week}:${a.n}`;
    this.send({ t: 'act', week: a.week, n: a.n, step: a.step });
    // not in the log a moment later: it, or the answer, was lost
    this.tm.later(() => {
      if (this.actSent !== key || this.link === 'closed' || this.link === 'denied') return;
      this.actSent = '';
      this.send({ t: 'ping', lastSeq: this.replica.lastSeq });
      this.pushActs();
    }, 1500);
  }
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
    this.send({ t: 'hello', v: PROTOCOL_V, pid, token, name, build: this.o.build, lastSeq: this.replica.lastSeq, ...(this.o.spectate ? { spectate: true } : {}) });
  }
  private startPing(): void {
    this.stopPing?.();
    const loop = (): void => {
      this.stopPing = this.tm.later(() => {
        if (this.link === 'closed' || this.link === 'denied') return;
        // nothing heard for a whole dead window: the channel is gone though nobody said so
        if (this.tm.now() - this.lastRecv > this.timing.deadMs) { this.o.transport.reset(); }
        else this.send({ t: 'ping', lastSeq: this.replica.lastSeq, ...(this.view?.stage === 'planning' ? { deals: this.deals.length } : {}) });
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
        if (m.mine.chat) this.chat = m.mine.chat;
        if (m.snapshot) this.loadSnapshot(m.snapshot);
        this.setDeals(m.view.week, m.mine.deals ?? []);
        this.ingest(m.entries);
        this.startPing();
        this.reconcile();
        this.changed();
        return;
      case 'resync': this.loadSnapshot(m.snapshot); this.ingest(m.entries); this.reconcile(); this.changed(); return;
      case 'deals': if (m.week === this.view?.week) this.setDeals(m.week, m.deals); this.changed(); return;
      case 'deal':
        if (m.week === this.view?.week && !this.deals.some((d) => d.t === m.cmd.t && d.p === m.cmd.p && d.deal === m.cmd.deal)) this.setDeals(m.week, [...this.deals, m.cmd]);
        this.outbox = this.outbox.filter((o) => !(o.cmd.t === m.cmd.t && o.cmd.p === m.cmd.p && o.cmd.deal === m.cmd.deal));
        this.changed(); return;
      case 'chat':
        if (!this.chat.some((l) => l.n === m.line.n)) this.chat = [...this.chat, m.line].slice(-60);
        this.changed(); return;
      case 'log': this.ingest(m.entries); if (m.entries.some((e) => e.t !== 'Acted' || e.body.p === this.seatId)) this.lastError = null; /* someone else's move says nothing about yours */ this.reconcile(); this.changed(); return;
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
    this.keepCopy();
  }
  private loadSnapshot(snap: Snapshot): void {
    const k = this.o.known;
    if (k && k.week === snap.week && k.hash !== snap.hash) this.mismatch = true;
    const c = this.replica.loadSnapshot(snap);
    if (c) { this.closedWeeks.push({ week: c.week, hash: c.hash }); this.reportHash(c.week, c.hash, c.phase); }
    this.keepCopy();
  }
  private keepCopy(): void {
    const l = this.replica.lastClose;
    if (l && l.seq > this.copied) { this.copied = l.seq; this.o.onCopy?.(l); }
  }
  /** The deals for `week` are replaced by `list` (merged with any this device already knows for the week). */
  private setDeals(week: number, list: DealCmd[]): void {
    if (week !== this.dealsWeek) { this.deals = []; this.outbox = []; this.dealsWeek = week; }
    const have = [...this.deals];
    for (const d of list) if (!have.some((x) => x.t === d.t && x.p === d.p && x.deal === d.deal)) have.push(d);
    this.deals = have;
    this.outbox = this.outbox.filter((o) => !this.deals.some((d) => d.t === o.cmd.t && d.p === o.cmd.p && d.deal === o.cmd.deal));
  }
  private reportHash(week: number, hash: string, phase: string): void {
    this.send({ t: 'hash', week, hash, phase });
  }

  /** Compare what the room says with what we know, and repair: missing log, plan, goals, hash. */
  private reconcile(): void {
    const v = this.view;
    if (!v || !this.welcomed) return;
    if (v.week !== this.dealsWeek || v.stage !== 'planning') { this.deals = []; this.outbox = []; this.dealsWeek = v.week; }
    // a new Host plays the bots' deals: ask the room for what it holds for us
    if (this.isHost !== this.wasHost) { this.wasHost = this.isHost; if (this.isHost && v.stage === 'planning') this.send({ t: 'ping', lastSeq: this.replica.lastSeq, deals: -1 }); }
    for (const o of this.outbox) if (o.tries < 6) this.throttled(`deal:${o.cmd.t}:${o.cmd.p}:${o.cmd.deal}`, 1500, () => { o.tries++; this.send({ t: 'deal', cmd: o.cmd, ...(o.as ? { as: o.as } : {}) }); });
    const lc = this.replica.lastClose;
    if (this.isHost && lc && v.verifiedWeek === lc.week && v.verifiedWeek > v.snapshotWeek && v.verifiedWeek >= 1 && lc.hash && (lc.week % SNAP_EVERY === 0 || v.stage === 'over')) {
      this.throttled('snapshot', 3000, () => this.admin({ t: 'snapshot', snap: lc }));
    }
    if (v.seq > this.replica.lastSeq || this.replica.gap) this.throttled('resume', 800, () => this.send({ t: 'ping', lastSeq: this.replica.lastSeq }));
    const id = this.seatId;
    if (!id) return;
    if (v.stage === 'draft' && this.myGoals && !v.picked.includes(id) && this.replica.lastSeq >= v.seq) {
      const goals = this.myGoals;
      this.throttled('goals', 1500, () => this.send({ t: 'pickGoals', goals }));
    }
    this.pushActs();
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
    if (this.readySent && !v.seats.find((s) => s.id === id)?.ready) this.throttled('ready', 1500, () => this.send({ t: 'ready', ready: true, week: v.week }));
  }
}

export const defaultBuild = (ruleset: string): Build => ({ engine: ENGINE_VERSION, ruleset });
