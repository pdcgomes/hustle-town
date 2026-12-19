// A client's copy of the game: the room's log, applied to the engine in sequence order.
// Gaps are buffered, duplicates ignored, so a lossy link can only delay it, never fork it.
import { content } from '@hustle/content';
import { apply, createGame, hashState } from '@hustle/engine';
import type { Command, CreateOpts, GameEvent, GameState, PlayerId } from '@hustle/engine';
import type { LogEntry, StartedBody } from './protocol';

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
    switch (e.t) {
      case 'GameStarted': {
        this.started = e.body;
        this.controllers = { ...e.body.controllers };
        this.opts = { seed: e.body.seed, mode: 'simultaneous', players: e.body.players.map((p) => ({ ...p })) };
        this.state = createGame(content, this.opts);
        return null;
      }
      case 'GoalsPicked': this.cmd({ t: 'pick-goals', p: e.body.p, goals: e.body.goals }); return null;
      case 'DraftClosed': this.cmd({ t: 'close-draft' }); return null;
      case 'WeekOpened':
        if (this.state?.phase === 'week-end') this.cmd({ t: 'next-week' });
        return null;
      case 'PlanSubmitted': this.cmd({ t: 'submit-plan', p: e.body.p, plan: e.body.plan }); return null;
      case 'WeekClosed': {
        this.cmd({ t: 'close-week', salt: e.body.salt });
        const hash = hashState(this.state as GameState);
        this.hashes[e.body.week] = hash;
        return { week: e.body.week, hash, phase: (this.state as GameState).phase };
      }
      case 'SeatChanged':
        this.cmd({ t: 'set-bot', p: e.body.p, bot: e.body.bot });
        if (e.body.controller) this.controllers[e.body.p] = e.body.controller; else delete this.controllers[e.body.p];
        return null;
      case 'GameEnded': this.ended = true; return null;
      case 'HostChanged': return null;
      case 'Cmd': this.cmd(e.body.cmd); return null;
    }
  }

  /** The seat (engine player id) a device controls. */
  seatOf(pid: string): PlayerId | undefined {
    return Object.entries(this.controllers).find(([, p]) => p === pid)?.[0];
  }
}
