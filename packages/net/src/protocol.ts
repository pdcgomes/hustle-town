// Wire protocol (docs/network-architecture.md §5) and the room's own state shape. Plain JSON everywhere.
import type { GameLength } from '@hustle/content';
import type { BotLevel, Command, PlanStep, PlayerId } from '@hustle/engine';

export const PROTOCOL_V = 1;
/** Pinned into `GameStarted`; a client on another build is told to refresh. Bump with the engine contract. */
export const ENGINE_VERSION = 'engine-0.6.0';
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
  readMs: number;          // the week report stays up until everyone online taps Ready, or this long (0 = no hold)
  weekSec: number; weekLateSec: number; lateFromWeek: number;   // 0 sec = untimed
  ttlMs: number;
}
export const DEFAULT_TIMING: Timing = {
  pingMs: 10_000, deadMs: 25_000, hostGraceMs: 20_000, hashWaitMs: 10_000, readMs: 25_000,
  weekSec: 180, weekLateSec: 150, lateFromWeek: 4, ttlMs: ROOM_TTL_MS,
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

export interface Member { name: string; token: string; joinedAt: number; lastSeen: number; spectator?: boolean; chatAt?: number[] }

/** A chat line. The room keeps the last CHAT_KEEP of them (and they die with the room, 30 days after the last activity). */
export interface ChatLine { n: number; ts: number; pid: string; name: string; text: string; spectator?: boolean }
export const CHAT_MAX = 200;
export const CHAT_KEEP = 40;
/** At most CHAT_BURST lines in any CHAT_WINDOW_MS per person. */
export const CHAT_BURST = 4;
export const CHAT_WINDOW_MS = 10_000;
/** The most deal commands the room will hold for one week. */
export const MAX_HELD_DEALS = 40;

/** A deal command held by the room until the week closes (the two parties see it at once, nobody else). */
export type DealCmd = Extract<Command, { t: 'propose-deal' | 'answer-deal' }>;

/**
 * The room's picture of a game at a verified week close: enough for a latecomer or a re-hosted room to carry on
 * without the log before `seq`. `hash` is the majority hash for `week` (the engine's `hashState`).
 */
export interface Snapshot {
  week: number; hash: string; seq: number;
  state: string;                       // engine `serialize` text
  started: StartedBody;
  controllers: Record<PlayerId, string>;
  /** Who sits where at that moment (a bot seat has `bot`; a human seat has the device `pid`). */
  seats: { id: PlayerId; name: string; bot: BotLevel | null; pid: string | null }[];
}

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
  /** Chosen by the Host in the lobby. Absent (rooms made before lengths) = standard. */
  length?: GameLength;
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
  heldPlans: Record<string, { week: number; plan: PlanStep[] }>;   // seat id → how it ends its week (people send an empty plan), until the week closes
  acts?: Record<string, number>;             // seat id → steps taken in the open week (absent = none)
  hashes: Record<string, { week: number; hash: string; phase: string }>;   // seat id → report for `game.week`
  heldDeals: DealCmd[];                      // this week's propose/answer commands, in arrival order, until the week closes
  chat: ChatLine[];
  chatN: number;
  banned: string[];                          // kicked devices (pids)
  paused: boolean;
  pausedLeft: number | null;                 // ms left on the clock when it was paused
  endAfter: boolean;                         // the Host ended the game: it finishes when the open week closes
  /** Last week whose hash the room has confirmed by majority, and where its WeekClosed sits in the log. */
  verified: { week: number; hash: string; seq: number } | null;
  /** First seq still in `log` (everything before it was compacted into `snapshot`). 1 = nothing compacted. */
  logFrom: number;
  /** Kept apart from the rest of the room when stored (it is big). */
  snapshot: Snapshot | null;
  conns: Record<string, string>;             // volatile: connection id → pid
  expired: boolean;
}
export interface GameInfo {
  maxWeeks: number; week: number; deadline: number | null; betweenAt: number | null; closedWeeks: number;
  closeSeq: number;     // seq of the latest WeekClosed
  /** Between weeks: when the next week opens whether or not everyone is ready. null = only when they are (untimed rooms); absent = no hold. */
  nextBy?: number | null;
  /** Seats already told that their copy of this week disagrees with the room's. */
  told?: PlayerId[];
}

export type Entry<T extends string, B> = { seq: number; ts: number; epoch: number; week: number; t: T; body: B };
export interface StartedBody {
  seed: string; engine: string; ruleset: string; mode: 'simultaneous';
  players: { id: PlayerId; name: string; avatar: string; bot?: BotLevel }[];
  controllers: Record<PlayerId, string>;
  maxWeeks: number;
  /** Absent = standard. */
  length?: GameLength;
}
export type LogEntry =
  | Entry<'GameStarted', StartedBody>
  | Entry<'GoalsPicked', { p: PlayerId; goals: string[] }>
  | Entry<'DraftClosed', Record<string, never>>
  | Entry<'WeekOpened', { week: number; deadline: number | null }>
  /** One thing done, live, with the room's dice for it. `n` = how many the seat had done before it this week. */
  | Entry<'Acted', { week: number; p: PlayerId; n: number; step: PlanStep; salt: string }>
  | Entry<'PlanSubmitted', { week: number; p: PlayerId; plan: PlanStep[] }>
  | Entry<'DealProposed', { week: number; cmd: DealCmd }>
  | Entry<'DealAnswered', { week: number; cmd: DealCmd }>
  | Entry<'WeekClosed', { week: number; salt: string; submitted: PlayerId[]; botted: PlayerId[] }>
  | Entry<'SeatChanged', { p: PlayerId; bot: BotLevel | null; controller: string | null }>
  | Entry<'HostChanged', { host: string }>
  | Entry<'Kicked', { pid: string; name: string }>
  | Entry<'Paused', { paused: boolean }>
  | Entry<'EndRequested', Record<string, never>>
  | Entry<'GameEnded', { week: number }>
  | Entry<'Cmd', { cmd: Command }>;
export type EntryType = LogEntry['t'];

/** What every client may see of the room (no tokens, no held plans or goals). */
export interface RoomView {
  code: string; stage: Stage; host: string | null; epoch: number; timed: boolean; length: GameLength; seq: number;
  week: number; deadline: number | null;
  /** Between weeks: the moment the next week opens at the latest (null = it waits for everyone). Seats that tapped Ready have `ready`. */
  nextBy: number | null;
  seats: { kind: SeatInfo['kind']; id: string; pid: string | null; name: string; bot: BotLevel | null; ready: boolean; online: boolean }[];
  members: { pid: string; name: string; online: boolean; seated: boolean; spectator: boolean }[];
  paused: boolean; ending: boolean;
  /** The week the room last verified, and the week its stored snapshot is for (the Host uploads when the first is newer). */
  verifiedWeek: number; snapshotWeek: number;
  takeRequests: Record<string, number>;
  /** Seats (engine ids) with a plan / goals / hash on file: the fact, never the content. */
  planned: string[]; picked: string[]; hashed: string[];
}

// ---------------------------------------------------------------- client → room
export type ClientMsg =
  | { t: 'hello'; v: number; pid: string; token: string; name: string; build: Build; lastSeq: number; spectate?: boolean }
  | { t: 'ping'; lastSeq: number; deals?: number }
  | { t: 'claimSeat'; seat: number }
  | { t: 'leaveSeat' }
  /** Lobby: ready to start. With `week`: done reading that week's report. */
  | { t: 'ready'; ready: boolean; week?: number }
  | { t: 'rename'; name: string }
  | { t: 'setBot'; epoch: number; seat: number; bot: BotLevel | null }
  | { t: 'setTimed'; epoch: number; timed: boolean }
  | { t: 'setLength'; epoch: number; length: GameLength }
  | { t: 'start'; epoch: number }
  | { t: 'pickGoals'; goals: string[] }
  /** Do this now. `n` = steps this seat has already taken this week, so a repeat of a lost message counts once. */
  | { t: 'act'; week: number; n: number; step: PlanStep }
  /** End my week (after `plan`, for simulated players that hand in a whole week). */
  | { t: 'submitPlan'; week: number; plan: PlanStep[] }
  | { t: 'hash'; week: number; hash: string; phase: string }
  | { t: 'closeDraft'; epoch: number }
  | { t: 'closeWeek'; epoch: number }
  | { t: 'takeOver'; seat: number }
  | { t: 'answerTake'; epoch: number; pid: string; yes: boolean }
  | { t: 'transferHost'; epoch: number; pid: string }
  | { t: 'kick'; epoch: number; pid: string }
  | { t: 'pause'; epoch: number; paused: boolean }
  | { t: 'endGame'; epoch: number }
  | { t: 'chat'; text: string }
  /** A deal command for the open week. `as` = a bot seat the Host plays for (otherwise it is your own seat's). */
  | { t: 'deal'; cmd: DealCmd; as?: string }
  | { t: 'snapshot'; epoch: number; snap: Snapshot }
  | { t: 'cmd'; cmd: Command };   // local (hot-seat) rooms only

// ---------------------------------------------------------------- room → client
export type DenyReason = 'version' | 'token' | 'full' | 'no-room' | 'expired' | 'bad-hello' | 'kicked';
export type ServerMsg =
  | { t: 'welcome'; you: string; view: RoomView; entries: LogEntry[]; now: number; snapshot?: Snapshot;
      mine: { goals?: string[]; plan?: { week: number; plan: PlanStep[] }; deals?: DealCmd[]; chat?: ChatLine[] } }
  /** A client that is further behind than the log reaches: start from this, then the entries. */
  | { t: 'resync'; snapshot: Snapshot; entries: LogEntry[] }
  /** Every held deal command this device may see for `week` (its seat's, and a bot seat's if it is the Host). */
  | { t: 'deals'; week: number; deals: DealCmd[] }
  | { t: 'deal'; week: number; cmd: DealCmd }
  | { t: 'chat'; line: ChatLine }
  | { t: 'denied'; reason: DenyReason }
  | { t: 'log'; entries: LogEntry[] }
  | { t: 'view'; view: RoomView; now: number }
  | { t: 'error'; why: string }
  | { t: 'desync'; week: number; players: string[] };

/** `to` = a connection id, or 'all' live connections. `close` = also close that connection with this code. */
export interface Out { to: string | 'all'; msg?: ServerMsg; close?: number }
/** Final close codes: the client must not reconnect (after Alfama's 4001–4009 convention). */
export const CLOSE = { version: 4001, replaced: 4002, denied: 4003, expired: 4004, kicked: 4005, tooBig: 4008, rate: 4009 } as const;
export const FINAL_CODES: number[] = [4001, 4002, 4003, 4004, 4005, 4008, 4009];
export type Input =
  | { kind: 'msg'; conn: string; msg: ClientMsg }
  | { kind: 'close'; conn: string }
  | { kind: 'tick' };
export interface StepResult { room: RoomState; out: Out[]; alarm: number | null; wipe: boolean }

export const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
