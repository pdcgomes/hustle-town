// A client's copy of the game: the room's log, applied to the engine in sequence order.
// Gaps are buffered, duplicates ignored, so a lossy link can only delay it, never fork it.
import { GAME_LENGTHS, content } from '@hustle/content';
import { apply, createGame, deserialize, hashState, serialize } from '@hustle/engine';
import type { Command, CreateOpts, GameEvent, GameState, PlayerId } from '@hustle/engine';
import type { LogEntry, Snapshot, StartedBody } from './protocol';

export interface ClosedWeek { week: number; hash: string; phase: string }

export class Replica {
  lastSeq = 0;
  started: StartedBody | null = null;
  opts: CreateOpts | null = null;
  state: GameState | null = null;
  /** The engine commands the log amounts to: `replay(opts, commands)` rebuilds `state`. */
  commands: Command[] = [];
  events: GameEvent[] = [];
  entries: LogEntry[] = [];
  controllers: Record<PlayerId, string> = {};
  /** hash after each close-week, by week */
  hashes: Record<number, string> = {};
  ended = false;
  /** The newest verified week close, ready to upload as a snapshot or keep as a local copy. */
  lastClose: Snapshot | null = null;
  /** False once the replica started from a snapshot: `opts`/`commands` cannot rebuild the early game. */
  replayable = true;
  private buffer = new Map<number, LogEntry>();

  /** Feed entries in any order; returns the weeks that closed while applying them. */
  ingest(batch: LogEntry[]): ClosedWeek[] {
    for (const e of batch) if (e.seq > this.lastSeq) this.buffer.set(e.seq, e);
    const closed: ClosedWeek[] = [];
    for (let e = this.buffer.get(this.lastSeq + 1); e; e = this.buffer.get(this.lastSeq + 1)) {
      this.buffer.delete(e.seq);
      this.lastSeq = e.seq;
      this.entries.push(e);
      const c = this.applyEntry(e);
      if (c) closed.push(c);
    }
    return closed;
  }
  /** Start from the room's snapshot (a device that is further behind than the log reaches, or a re-hosted room). */
  loadSnapshot(snap: Snapshot): ClosedWeek | null {
    if (snap.seq <= this.lastSeq) return null;
    this.state = deserialize(snap.state);
    this.started = snap.started;
    this.controllers = { ...snap.controllers };
    this.opts = null; this.commands = []; this.events = []; this.entries = [];
    this.replayable = false;
    this.lastSeq = snap.seq;
    this.hashes[snap.week] = snap.hash;
    this.ended = false;
    this.lastClose = snap;
    for (const k of [...this.buffer.keys()]) if (k <= snap.seq) this.buffer.delete(k);
    return { week: snap.week, hash: snap.hash, phase: this.state.phase };
  }

  /** Is a later entry waiting on a missing one? */
  get gap(): boolean { return this.buffer.size > 0; }

  private cmd(c: Command): void {
    if (!this.state) return;
    const r = apply(this.state, c, content);
    this.state = r.state;
    this.commands.push(c);
    this.events.push(...r.events);
  }

  private applyEntry(e: LogEntry): ClosedWeek | null {
    if (!this.state && e.t !== 'GameStarted') return null;   // a log fragment with no start (or snapshot) yet
    switch (e.t) {
      case 'GameStarted': {
        this.started = e.body;
        this.controllers = { ...e.body.controllers };
        this.opts = { seed: e.body.seed, mode: 'simultaneous', players: e.body.players.map((p) => ({ ...p })), config: { ...GAME_LENGTHS[e.body.length ?? 'standard'] } };
        this.state = createGame(content, this.opts);
        return null;
      }
      case 'GoalsPicked': this.cmd({ t: 'pick-goals', p: e.body.p, goals: e.body.goals }); return null;
      case 'DraftClosed': this.cmd({ t: 'close-draft' }); return null;
      case 'WeekOpened':
        if (this.state?.phase === 'week-end') this.cmd({ t: 'next-week' });
        return null;
      case 'Acted': this.cmd({ t: 'act', p: e.body.p, step: e.body.step, salt: e.body.salt }); return null;
      case 'PlanSubmitted': this.cmd({ t: 'submit-plan', p: e.body.p, plan: e.body.plan }); return null;
      case 'DealProposed': case 'DealAnswered': this.cmd(e.body.cmd); return null;
      case 'WeekClosed': {
        this.cmd({ t: 'close-week', salt: e.body.salt });
        const hash = hashState(this.state as GameState);
        this.hashes[e.body.week] = hash;
        const st = this.state as GameState;
        this.lastClose = {
          week: e.body.week, hash, seq: e.seq, state: serialize(st), started: this.started as StartedBody, controllers: { ...this.controllers },
          seats: st.players.map((p) => ({ id: p.id, name: p.name, bot: p.bot ?? null, pid: this.controllers[p.id] ?? null })),
        };
        return { week: e.body.week, hash, phase: (this.state as GameState).phase };
      }
      case 'SeatChanged':
        this.cmd({ t: 'set-bot', p: e.body.p, bot: e.body.bot });
        if (e.body.controller) this.controllers[e.body.p] = e.body.controller; else delete this.controllers[e.body.p];
        return null;
      case 'GameEnded': this.ended = true; return null;
      case 'HostChanged': case 'Kicked': case 'Paused': case 'EndRequested': return null;
      case 'Cmd': this.cmd(e.body.cmd); return null;
    }
  }

  /** The seat (engine player id) a device controls. */
  seatOf(pid: string): PlayerId | undefined {
    return Object.entries(this.controllers).find(([, p]) => p === pid)?.[0];
  }
}
