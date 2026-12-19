// Wire protocol (docs/network-architecture.md §5) and the room's own state shape. Plain JSON everywhere.
import type { BotLevel, Command, PlanStep, PlayerId } from '@hustle/engine';

export const PROTOCOL_V = 1;
/** Pinned into `GameStarted`; a client on another build is told to refresh. Bump with the engine contract. */
export const ENGINE_VERSION = 'engine-0.3.4';
export const MAX_SEATS = 6;
export const MIN_SEATS = 2;
export const MAX_MEMBERS = 12;
export const ROOM_TTL_MS = 30 * 24 * 3600 * 1000;
/** Room codes: 5 characters, no look-alikes (no 0/O, 1/I). */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;
export const PID_RE = /^[A-Za-z0-9_-]{6,32}$/;

/** Everything the room does on a clock. Production values; tests shrink them. */
export interface Timing {
  pingMs: number;          // clients ping this often
  deadMs: number;          // silent this long = dropped
  hostGraceMs: number;     // a dropped host may return within this before the next seat is promoted
  hashWaitMs: number;      // after a close, wait this long for state hashes before opening the next week
  weekSec: number; weekLateSec: number; lateFromWeek: number;   // 0 sec = untimed
  ttlMs: number;
}
export const DEFAULT_TIMING: Timing = {
  pingMs: 10_000, deadMs: 25_000, hostGraceMs: 20_000, hashWaitMs: 10_000,
  weekSec: 120, weekLateSec: 90, lateFromWeek: 4, ttlMs: ROOM_TTL_MS,
};

export type Build = { engine: string; ruleset: string };
export type Stage = 'lobby' | 'draft' | 'planning' | 'between' | 'over';

export interface SeatInfo {
  /** The engine PlayerId once the game starts (a human's device id, or `bot-N`). Empty until then. */
  id: PlayerId;
  kind: 'empty' | 'human' | 'bot';
  /** Device that controls this seat (humans, and a bot seat someone took over). */
  pid: string | null;
  /** The device that first held a human seat; it may take the seat back without the Host's say-so. */
  owner: string | null;
  name: string;
  bot: BotLevel | null;
  ready: boolean;
}

export interface Member { name: string; token: string; joinedAt: number; lastSeen: number }

/** Everything the Sequencer keeps. JSON-serialisable; `conns` is volatile and cleared on rehydrate. */
export interface RoomState {
  v: 1;
  /** 'local' = a hot-seat table: one device, commands logged as they come, no lobby, timers or hiding. */
  kind: 'online' | 'local';
  code: string;
  createdAt: number;
  lastActivity: number;
  stage: Stage;
  build: Build | null;
  timing: Timing;
  timed: boolean;
  host: string | null;
  epoch: number;
  hostGoneAt: number | null;
  members: Record<string, Member>;
  order: string[];
  seats: SeatInfo[];
  takeRequests: Record<string, number>;     // pid → seat index, post-start take-overs awaiting the Host
  seq: number;
  log: LogEntry[];
  game: GameInfo | null;
  heldGoals: Record<string, string[]>;      // seat id → picks, until the draft closes
  heldPlans: Record<string, { week: number; plan: PlanStep[] }>;   // seat id → plan, until the week closes
  hashes: Record<string, { week: number; hash: string; phase: string }>;   // seat id → report for `game.week`
  conns: Record<string, string>;             // volatile: connection id → pid
  expired: boolean;
}
export interface GameInfo {
  maxWeeks: number; week: number; deadline: number | null; betweenAt: number | null; closedWeeks: number;
}

export type Entry<T extends string, B> = { seq: number; ts: number; epoch: number; week: number; t: T; body: B };
export interface StartedBody {
  seed: string; engine: string; ruleset: string; mode: 'simultaneous';
  players: { id: PlayerId; name: string; avatar: string; bot?: BotLevel }[];
  controllers: Record<PlayerId, string>;
  maxWeeks: number;
}
export type LogEntry =
  | Entry<'GameStarted', StartedBody>
  | Entry<'GoalsPicked', { p: PlayerId; goals: string[] }>
  | Entry<'DraftClosed', Record<string, never>>
  | Entry<'WeekOpened', { week: number; deadline: number | null }>
  | Entry<'PlanSubmitted', { week: number; p: PlayerId; plan: PlanStep[] }>
  | Entry<'WeekClosed', { week: number; salt: string; submitted: PlayerId[]; botted: PlayerId[] }>
  | Entry<'SeatChanged', { p: PlayerId; bot: BotLevel | null; controller: string | null }>
  | Entry<'HostChanged', { host: string }>
  | Entry<'GameEnded', { week: number }>
  | Entry<'Cmd', { cmd: Command }>;
export type EntryType = LogEntry['t'];

/** What every client may see of the room (no tokens, no held plans or goals). */
export interface RoomView {
  code: string; stage: Stage; host: string | null; epoch: number; timed: boolean; seq: number;
  week: number; deadline: number | null;
  seats: { kind: SeatInfo['kind']; id: string; pid: string | null; name: string; bot: BotLevel | null; ready: boolean; online: boolean }[];
  members: { pid: string; name: string; online: boolean; seated: boolean }[];
  takeRequests: Record<string, number>;
  /** Seats (engine ids) with a plan / goals / hash on file: the fact, never the content. */
  planned: string[]; picked: string[]; hashed: string[];
}

// ---------------------------------------------------------------- client → room
export type ClientMsg =
  | { t: 'hello'; v: number; pid: string; token: string; name: string; build: Build; lastSeq: number }
  | { t: 'ping'; lastSeq: number }
  | { t: 'claimSeat'; seat: number }
  | { t: 'leaveSeat' }
  | { t: 'ready'; ready: boolean }
  | { t: 'rename'; name: string }
  | { t: 'setBot'; epoch: number; seat: number; bot: BotLevel | null }
  | { t: 'setTimed'; epoch: number; timed: boolean }
  | { t: 'start'; epoch: number }
  | { t: 'pickGoals'; goals: string[] }
  | { t: 'submitPlan'; week: number; plan: PlanStep[] }
  | { t: 'hash'; week: number; hash: string; phase: string }
  | { t: 'closeDraft'; epoch: number }
  | { t: 'closeWeek'; epoch: number }
  | { t: 'takeOver'; seat: number }
  | { t: 'answerTake'; epoch: number; pid: string; yes: boolean }
  | { t: 'transferHost'; epoch: number; pid: string }
  | { t: 'cmd'; cmd: Command };   // local (hot-seat) rooms only

// ---------------------------------------------------------------- room → client
export type DenyReason = 'version' | 'token' | 'full' | 'no-room' | 'expired' | 'bad-hello';
export type ServerMsg =
  | { t: 'welcome'; you: string; view: RoomView; entries: LogEntry[]; now: number; mine: { goals?: string[]; plan?: { week: number; plan: PlanStep[] } } }
  | { t: 'denied'; reason: DenyReason }
  | { t: 'log'; entries: LogEntry[] }
  | { t: 'view'; view: RoomView; now: number }
  | { t: 'error'; why: string }
  | { t: 'desync'; week: number; players: string[] };

/** `to` = a connection id, or 'all' live connections. `close` = also close that connection with this code. */
export interface Out { to: string | 'all'; msg?: ServerMsg; close?: number }
/** Final close codes: the client must not reconnect (after Alfama's 4001–4009 convention). */
export const CLOSE = { version: 4001, replaced: 4002, denied: 4003, expired: 4004, tooBig: 4008, rate: 4009 } as const;
export const FINAL_CODES: number[] = [4001, 4002, 4003, 4004, 4008, 4009];
export type Input =
  | { kind: 'msg'; conn: string; msg: ClientMsg }
  | { kind: 'close'; conn: string }
  | { kind: 'tick' };
export interface StepResult { room: RoomState; out: Out[]; alarm: number | null; wipe: boolean }

export const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
