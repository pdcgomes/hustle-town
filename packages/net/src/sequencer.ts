// The Sequencer: the room's rules, once. Pure: (room, input, now, rnd) -> { room', out[], alarm }.
// The Durable Object, LocalTransport and SimNet all drive this same function. It never interprets game commands:
// it orders messages into an append-only log, holds plans and life goals until they may be revealed, runs the
// week timer and the Host epoch. `rnd` is the one impure input (fresh entropy: 16 lowercase hex chars).
import { content } from '@hustle/content';
import type { BotLevel, Command } from '@hustle/engine';
import {
  CLOSE, CODE_RE, DEFAULT_TIMING, MAX_MEMBERS, MAX_SEATS, MIN_SEATS, PID_RE, PROTOCOL_V, isObj,
  type ClientMsg, type GameInfo, type Input, type LogEntry, type Out, type RoomState, type RoomView, type SeatInfo,
  type ServerMsg, type StepResult, type Timing,
} from './protocol';

export type Rnd = () => string;
type NewEntry = { [K in LogEntry['t']]: { t: K; body: Extract<LogEntry, { t: K }>['body'] } }[LogEntry['t']];

const BOT_NAMES = ['Rex', 'Mo', 'Juno', 'Pip', 'Sol', 'Tess'];
const LEVELS: (BotLevel | null)[] = ['autopilot', 'easy', 'sharp', null];
const MAX_PLAN_BYTES = 24_000;
const emptySeat = (): SeatInfo => ({ id: '', kind: 'empty', pid: null, owner: null, name: '', bot: null, ready: false });

export function createRoom(code: string, now: number, timing: Partial<Timing> = {}): RoomState {
  if (!CODE_RE.test(code)) throw new Error('bad room code');
  return {
    v: 1, kind: 'online', code, createdAt: now, lastActivity: now, stage: 'lobby', build: null,
    timing: { ...DEFAULT_TIMING, ...timing }, timed: true, host: null, epoch: 0, hostGoneAt: null,
    members: {}, order: [], seats: Array.from({ length: MAX_SEATS }, emptySeat), takeRequests: {},
    seq: 0, log: [], game: null, heldGoals: {}, heldPlans: {}, hashes: {}, conns: {}, expired: false,
  };
}

/** A hot-seat table's room: one device, already connected. `localSend` appends its commands to the log. */
export function createLocalRoom(): RoomState {
  const r = createRoom('HSEAT', 0, { ttlMs: Number.MAX_SAFE_INTEGER });
  r.kind = 'local';
  r.members.hotseat = { name: 'Hot seat', token: 'hot-seat-local', joinedAt: 0, lastSeen: 0 };
  r.order.push('hotseat'); r.conns.local = 'hotseat'; r.host = 'hotseat'; r.epoch = 1;
  return r;
}
/** Order one engine command through the Sequencer; returns the new room and the log entry it became. */
export function localSend(room: RoomState, cmd: Command): { room: RoomState; entry: Extract<LogEntry, { t: 'Cmd' }> } {
  const r = step(room, { kind: 'msg', conn: 'local', msg: { t: 'cmd', cmd } }, 0, () => '0000000000000000').room;
  return { room: r, entry: r.log[r.log.length - 1] as Extract<LogEntry, { t: 'Cmd' }> };
}

/** A room loaded from storage: nobody is connected until they say hello again. */
export function rehydrate(room: RoomState): RoomState {
  return { ...structuredClone({ ...room, log: [] }), log: room.log, conns: {} };
}

const copy = (r: RoomState): RoomState => ({ ...structuredClone({ ...r, log: [] }), log: r.log.slice() });

// ---------------------------------------------------------------- presence
const hasConn = (r: RoomState, pid: string): boolean => Object.values(r.conns).includes(pid);
export const isOnline = (r: RoomState, pid: string, now: number): boolean => {
  const m = r.members[pid];
  return !!m && hasConn(r, pid) && now - m.lastSeen <= r.timing.deadMs;
};
const seatOf = (r: RoomState, pid: string): SeatInfo | undefined => r.seats.find((s) => s.kind === 'human' && s.pid === pid);
const gameSeats = (r: RoomState): SeatInfo[] => r.seats.filter((s) => s.kind !== 'empty');
/** Seats a person is expected to play: they hold the week open until they submit (or the timer runs out). */
const humanSeats = (r: RoomState): SeatInfo[] => r.seats.filter((s) => s.kind === 'human');

export function viewOf(r: RoomState, now: number): RoomView {
  return {
    code: r.code, stage: r.stage, host: r.host, epoch: r.epoch, timed: r.timed, seq: r.seq,
    week: r.game?.week ?? 0, deadline: r.game?.deadline ?? null,
    seats: r.seats.map((s) => ({ kind: s.kind, id: s.id, pid: s.pid, name: s.name, bot: s.bot, ready: s.ready, online: !!s.pid && isOnline(r, s.pid, now) })),
    members: r.order.map((pid) => ({ pid, name: r.members[pid]!.name, online: isOnline(r, pid, now), seated: !!seatOf(r, pid) })),
    takeRequests: { ...r.takeRequests },
    planned: Object.keys(r.heldPlans), picked: Object.keys(r.heldGoals), hashed: Object.keys(r.hashes),
  };
}

// ---------------------------------------------------------------- log
function append(r: RoomState, now: number, e: NewEntry): void {
  r.seq += 1;
  r.log.push({ seq: r.seq, ts: now, epoch: r.epoch, week: r.game?.week ?? 0, ...e } as LogEntry);
}
const weekSecs = (r: RoomState, week: number): number => (r.timing.weekSec === 0 ? 0 : week >= r.timing.lateFromWeek ? r.timing.weekLateSec : r.timing.weekSec);
const deadlineFor = (r: RoomState, now: number, week: number): number | null => {
  const s = weekSecs(r, week);
  return r.timed && s > 0 ? now + s * 1000 : null;
};

// ---------------------------------------------------------------- transitions
function startGame(r: RoomState, now: number, rnd: Rnd): void {
  const seats = gameSeats(r);
  const used = new Set(seats.map((s) => s.name));
  r.seats = seats.map((s, i) => {
    let name = s.name;
    if (s.kind === 'bot') {
      name = BOT_NAMES.find((b) => !used.has(b)) ?? `Bot ${i + 1}`;
      used.add(name);
    }
    return { ...s, id: s.kind === 'human' ? (s.pid as string) : `bot-${i + 1}`, name, ready: false };
  });
  r.stage = 'draft';
  r.game = { maxWeeks: content.config.maxWeeks, week: 0, deadline: deadlineFor(r, now, 1), betweenAt: null, closedWeeks: 0 };
  r.heldGoals = {}; r.heldPlans = {}; r.hashes = {}; r.takeRequests = {};
  const build = r.build ?? { engine: '', ruleset: '' };
  append(r, now, {
    t: 'GameStarted',
    body: {
      seed: rnd() + rnd(), engine: build.engine, ruleset: build.ruleset, mode: 'simultaneous',
      players: r.seats.map((s, i) => ({ id: s.id, name: s.name, avatar: `avatar-${i + 1}`, ...(s.kind === 'bot' && s.bot ? { bot: s.bot } : {}) })),
      controllers: Object.fromEntries(r.seats.filter((s) => s.pid).map((s) => [s.id, s.pid as string])),
      maxWeeks: r.game.maxWeeks,
    },
  });
}

function closeDraft(r: RoomState, now: number): void {
  // Every held pick, in seat order, then DraftClosed (gives seats that never picked, or picked badly, bot goals).
  for (const s of r.seats) {
    const goals = r.heldGoals[s.id];
    if (goals) append(r, now, { t: 'GoalsPicked', body: { p: s.id, goals } });
  }
  r.heldGoals = {};
  append(r, now, { t: 'DraftClosed', body: {} });
  const g = r.game as GameInfo;
  g.week = 1; g.deadline = deadlineFor(r, now, 1); r.stage = 'planning';
  append(r, now, { t: 'WeekOpened', body: { week: 1, deadline: g.deadline } });
}

function closeWeek(r: RoomState, now: number, rnd: Rnd): void {
  const g = r.game as GameInfo;
  const submitted: string[] = [], botted: string[] = [];
  for (const s of r.seats) {
    const held = r.heldPlans[s.id];
    if (held && held.week === g.week) {
      submitted.push(s.id);
      append(r, now, { t: 'PlanSubmitted', body: { week: g.week, p: s.id, plan: held.plan } });
    } else botted.push(s.id);
  }
  append(r, now, { t: 'WeekClosed', body: { week: g.week, salt: rnd(), submitted, botted } });
  r.heldPlans = {}; r.hashes = {};
  g.betweenAt = now; g.deadline = null; g.closedWeeks += 1; r.stage = 'between';
}

/** Open the next week once the connected humans have reported their hashes (or the wait is up). */
function resolveBetween(r: RoomState, now: number, out: Out[]): boolean {
  const g = r.game as GameInfo;
  const reports = r.seats.filter((s) => r.hashes[s.id]);
  const awaited = humanSeats(r).filter((s) => s.pid && isOnline(r, s.pid, now) && !r.hashes[s.id]);
  const waited = now - (g.betweenAt ?? now) >= r.timing.hashWaitMs;
  const anyone = reports.length > 0 || Object.keys(r.conns).length > 0;
  if (!(awaited.length === 0 && reports.length > 0) && !(waited && anyone)) return false;
  // majority hash wins; a tie goes to the earliest seat. Dissenters are told.
  const tally = new Map<string, number>();
  for (const s of reports) tally.set(r.hashes[s.id]!.hash, (tally.get(r.hashes[s.id]!.hash) ?? 0) + 1);
  let best = '', bestN = 0;
  for (const s of reports) { const h = r.hashes[s.id]!.hash; if ((tally.get(h) ?? 0) > bestN) { best = h; bestN = tally.get(h) ?? 0; } }
  const odd = reports.filter((s) => r.hashes[s.id]!.hash !== best).map((s) => s.id);
  if (odd.length) out.push({ to: 'all', msg: { t: 'desync', week: g.week, players: odd } });
  const phases = reports.map((s) => r.hashes[s.id]!.phase);
  const over = g.week >= g.maxWeeks || phases.filter((x) => x === 'game-over').length * 2 > phases.length;
  if (over) {
    append(r, now, { t: 'GameEnded', body: { week: g.week } });
    r.stage = 'over'; g.betweenAt = null;
  } else {
    g.week += 1; g.deadline = deadlineFor(r, now, g.week); g.betweenAt = null; r.stage = 'planning';
    r.hashes = {};
    append(r, now, { t: 'WeekOpened', body: { week: g.week, deadline: g.deadline } });
  }
  return true;
}

function electHost(r: RoomState, now: number, exclude?: string): string | null {
  const online = (pid: string) => pid !== exclude && isOnline(r, pid, now);
  const seated = r.seats.filter((s) => s.kind === 'human' && s.pid && online(s.pid));
  if (seated.length) return seated[0]!.pid;
  return r.order.find(online) ?? null;
}
function setHost(r: RoomState, now: number, pid: string): void {
  r.host = pid; r.epoch += 1; r.hostGoneAt = null;
  append(r, now, { t: 'HostChanged', body: { host: pid } });
}

/** Everything that follows from the clock or from the last message. Runs to a fixed point. */
function settle(r: RoomState, now: number, rnd: Rnd, out: Out[]): void {
  if (r.kind === 'online' && now - r.lastActivity >= r.timing.ttlMs) { r.expired = true; return; }
  if (r.kind === 'local') return;
  // Host: first host, and promotion after a drop longer than the grace window
  if (!r.host) {
    const pid = electHost(r, now);
    if (pid) setHost(r, now, pid);
  } else if (isOnline(r, r.host, now)) r.hostGoneAt = null;
  else {
    r.hostGoneAt ??= now;
    if (now - r.hostGoneAt >= r.timing.hostGraceMs) {
      const pid = electHost(r, now, r.host);
      if (pid) setHost(r, now, pid);
    }
  }
  for (let guard = 0; guard < 8; guard++) {
    const g = r.game;
    if (r.stage === 'draft' && g) {
      const waiting = humanSeats(r).some((s) => !r.heldGoals[s.id]);
      if (!waiting || (g.deadline !== null && now >= g.deadline)) { closeDraft(r, now); continue; }
    } else if (r.stage === 'planning' && g) {
      const waiting = humanSeats(r).some((s) => !(r.heldPlans[s.id]?.week === g.week));
      if (!waiting || (g.deadline !== null && now >= g.deadline)) { closeWeek(r, now, rnd); continue; }
    } else if (r.stage === 'between' && g) {
      if (resolveBetween(r, now, out)) continue;
    }
    break;
  }
}

/** The next moment something must happen without a message, strictly after `now`; null = nothing pending. */
export function nextAlarm(r: RoomState, now: number): number | null {
  if (r.kind === 'local') return null;
  const c: number[] = [r.lastActivity + r.timing.ttlMs];
  const g = r.game;
  if (g && (r.stage === 'draft' || r.stage === 'planning') && g.deadline !== null) c.push(g.deadline);
  if (g && r.stage === 'between' && g.betweenAt !== null) c.push(g.betweenAt + r.timing.hashWaitMs);
  if (r.host && r.hostGoneAt !== null) c.push(r.hostGoneAt + r.timing.hostGraceMs);
  // a connection that goes quiet is noticed when its ping window runs out
  for (const pid of Object.values(r.conns)) c.push((r.members[pid]?.lastSeen ?? 0) + r.timing.deadMs + 1);
  const future = c.filter((t) => t > now);
  return future.length ? Math.min(...future) : null;
}

// ---------------------------------------------------------------- messages
const trimName = (x: unknown, fallback: string): string => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 20) : fallback);
// seq numbers are 1-based and dense, so the entries after `seq` start at index `seq`
const entriesAfter = (r: RoomState, seq: number): LogEntry[] => r.log.slice(Math.max(0, Math.min(seq, r.log.length)));

function handle(r: RoomState, conn: string, msg: ClientMsg, now: number, rnd: Rnd, out: Out[]): boolean {
  const reply = (m: ServerMsg) => out.push({ to: conn, msg: m });
  const err = (why: string) => reply({ t: 'error', why });
  if (!isObj(msg) || typeof msg.t !== 'string') { err('shape'); return false; }

  if (msg.t === 'hello') {
    const m = msg as Extract<ClientMsg, { t: 'hello' }>;
    const deny = (reason: 'version' | 'token' | 'full' | 'bad-hello') => {
      out.push({ to: conn, msg: { t: 'denied', reason }, close: reason === 'version' ? CLOSE.version : CLOSE.denied });
      return false;
    };
    if (m.v !== PROTOCOL_V) return deny('version');
    if (typeof m.pid !== 'string' || !PID_RE.test(m.pid) || typeof m.token !== 'string' || m.token.length < 8 || m.token.length > 128
      || !isObj(m.build) || typeof m.build.engine !== 'string' || typeof m.build.ruleset !== 'string') return deny('bad-hello');
    if (r.build && (r.build.engine !== m.build.engine || r.build.ruleset !== m.build.ruleset)) return deny('version');
    const known = r.members[m.pid];
    if (known && known.token !== m.token) return deny('token');
    if (!known && r.order.length >= MAX_MEMBERS) return deny('full');
    r.build ??= { engine: m.build.engine, ruleset: m.build.ruleset };
    if (!known) { r.members[m.pid] = { name: trimName(m.name, 'Player'), token: m.token, joinedAt: now, lastSeen: now }; r.order.push(m.pid); }
    r.members[m.pid]!.lastSeen = now;
    // one live socket a device: the newest wins, the older one is told for good (it must not reconnect)
    for (const [c, p] of Object.entries(r.conns)) if (p === m.pid && c !== conn) { out.push({ to: c, close: CLOSE.replaced }); delete r.conns[c]; }
    r.conns[conn] = m.pid;
    const seat = seatOf(r, m.pid);
    const held = seat ? r.heldPlans[seat.id] : undefined;
    reply({
      t: 'welcome', you: m.pid, view: viewOf(r, now), now,
      entries: entriesAfter(r, typeof m.lastSeq === 'number' ? m.lastSeq : 0),
      mine: { ...(seat && r.heldGoals[seat.id] ? { goals: r.heldGoals[seat.id] } : {}), ...(held ? { plan: held } : {}) },
    });
    if (r.stage === 'between' && r.game) r.game.betweenAt = now;   // give a returning player time to report
    return true;
  }

  const pid = r.conns[conn];
  if (!pid || !r.members[pid]) { out.push({ to: conn, msg: { t: 'error', why: 'no-hello' } }); return false; }   // e.g. the hello was lost or overtaken
  r.members[pid]!.lastSeen = now;

  if (msg.t === 'ping') {
    const m = msg as Extract<ClientMsg, { t: 'ping' }>;
    reply({ t: 'view', view: viewOf(r, now), now });
    const missing = entriesAfter(r, typeof m.lastSeq === 'number' ? m.lastSeq : 0);
    if (missing.length) reply({ t: 'log', entries: missing });
    return false;   // a ping is not activity
  }

  if (msg.t === 'cmd') {
    if (r.kind !== 'local') { err('unknown'); return false; }
    append(r, now, { t: 'Cmd', body: { cmd: (msg as { cmd: Command }).cmd } });
    return true;
  }
  const adminOnly = (m: { epoch?: number }): boolean => {
    if (pid !== r.host) { err('not-host'); return false; }
    if (m.epoch !== r.epoch) { err('stale-epoch'); reply({ t: 'view', view: viewOf(r, now), now }); return false; }
    return true;
  };
  const lobby = () => (r.stage === 'lobby' ? true : (err('phase'), false));
  const me = r.members[pid]!;

  switch (msg.t) {
    case 'claimSeat': {
      if (!lobby()) return false;
      const i = (msg as { seat: number }).seat;
      if (!Number.isInteger(i) || i < 0 || i >= MAX_SEATS) { err('seat'); return false; }
      if (r.seats[i]!.kind !== 'empty' && r.seats[i]!.pid !== pid) { err('seat-taken'); return false; }
      const old = seatOf(r, pid);
      if (old) r.seats[r.seats.indexOf(old)] = emptySeat();
      r.seats[i] = { ...emptySeat(), kind: 'human', pid, owner: pid, name: me.name };
      return true;
    }
    case 'leaveSeat': {
      if (!lobby()) return false;
      const old = seatOf(r, pid);
      if (old) r.seats[r.seats.indexOf(old)] = emptySeat();
      return true;
    }
    case 'ready': {
      const s = seatOf(r, pid);
      if (!lobby() || !s) return false;
      s.ready = !!(msg as { ready: boolean }).ready;
      return true;
    }
    case 'rename': {
      me.name = trimName((msg as { name: string }).name, me.name);
      const s = seatOf(r, pid);
      if (s && r.stage === 'lobby') s.name = me.name;
      return true;
    }
    case 'setTimed': {
      const m = msg as Extract<ClientMsg, { t: 'setTimed' }>;
      if (!adminOnly(m)) return false;
      if (r.stage !== 'lobby' && r.stage !== 'draft' && r.stage !== 'planning') { err('phase'); return false; }
      r.timed = !!m.timed;
      // a running clock follows the Host's choice at once
      if (r.game && (r.stage === 'draft' || r.stage === 'planning')) r.game.deadline = deadlineFor(r, now, Math.max(1, r.game.week));
      return true;
    }
    case 'setBot': {
      const m = msg as Extract<ClientMsg, { t: 'setBot' }>;
      if (!adminOnly(m)) return false;
      if (!Number.isInteger(m.seat) || m.seat < 0 || m.seat >= r.seats.length || !LEVELS.includes(m.bot)) { err('shape'); return false; }
      const s = r.seats[m.seat]!;
      if (r.stage === 'lobby') {
        if (s.kind === 'human') { err('seat-taken'); return false; }
        r.seats[m.seat] = m.bot ? { ...emptySeat(), kind: 'bot', bot: m.bot, name: `Bot ${m.seat + 1}` } : emptySeat();
        return true;
      }
      if (s.kind === 'empty' || r.stage === 'over' || !m.bot) { err('phase'); return false; }
      // after the start the Host may hand a seat to a bot (the person left); the seat stays reserved for its owner
      s.kind = 'bot'; s.bot = m.bot; s.pid = null; s.ready = false;
      delete r.heldGoals[s.id]; delete r.heldPlans[s.id];
      append(r, now, { t: 'SeatChanged', body: { p: s.id, bot: m.bot, controller: null } });
      return true;
    }
    case 'start': {
      if (!adminOnly(msg as { epoch: number }) || !lobby()) return false;
      const seated = gameSeats(r);
      if (seated.length < MIN_SEATS) { err('need-two'); return false; }
      if (!seated.some((s) => s.kind === 'human')) { err('need-human'); return false; }
      startGame(r, now, rnd);
      return true;
    }
    case 'pickGoals': {
      const s = seatOf(r, pid);
      const goals = (msg as { goals: unknown }).goals;
      if (r.stage !== 'draft' || !s) { err('phase'); return false; }
      if (!Array.isArray(goals) || goals.length > 8 || !goals.every((x) => typeof x === 'string' && x.length < 64)) { err('shape'); return false; }
      r.heldGoals[s.id] = goals as string[];
      return true;
    }
    case 'submitPlan': {
      const m = msg as Extract<ClientMsg, { t: 'submitPlan' }>;
      const s = seatOf(r, pid);
      if (r.stage !== 'planning' || !s || !r.game || m.week !== r.game.week) { err('phase'); return false; }
      if (!Array.isArray(m.plan) || m.plan.length > 64 || JSON.stringify(m.plan).length > MAX_PLAN_BYTES) { err('shape'); return false; }
      r.heldPlans[s.id] = { week: m.week, plan: m.plan };
      return true;
    }
    case 'hash': {
      const m = msg as Extract<ClientMsg, { t: 'hash' }>;
      const s = seatOf(r, pid);
      if (r.stage !== 'between' || !s || !r.game || m.week !== r.game.week || typeof m.hash !== 'string' || m.hash.length > 64 || typeof m.phase !== 'string') return false;
      r.hashes[s.id] = { week: m.week, hash: m.hash, phase: m.phase.slice(0, 16) };
      return true;
    }
    case 'closeDraft': {
      if (!adminOnly(msg as { epoch: number })) return false;
      if (r.stage !== 'draft') { err('phase'); return false; }
      closeDraft(r, now);
      return true;
    }
    case 'closeWeek': {
      if (!adminOnly(msg as { epoch: number })) return false;
      if (r.stage !== 'planning') { err('phase'); return false; }
      closeWeek(r, now, rnd);
      return true;
    }
    case 'takeOver': {
      const i = (msg as { seat: number }).seat;
      if (r.stage === 'lobby' || r.stage === 'over' || !Number.isInteger(i) || !r.seats[i] || r.seats[i]!.kind !== 'bot') { err('seat'); return false; }
      if (seatOf(r, pid)) { err('already-seated'); return false; }
      const s = r.seats[i]!;
      if (s.owner === pid || pid === r.host) takeSeat(r, s, pid, now);
      else r.takeRequests[pid] = i;
      return true;
    }
    case 'answerTake': {
      const m = msg as Extract<ClientMsg, { t: 'answerTake' }>;
      if (!adminOnly(m)) return false;
      const i = r.takeRequests[m.pid];
      if (i === undefined) { err('no-request'); return false; }
      delete r.takeRequests[m.pid];
      const s = r.seats[i];
      if (m.yes && s && s.kind === 'bot' && !seatOf(r, m.pid)) takeSeat(r, s, m.pid, now);
      return true;
    }
    case 'transferHost': {
      const m = msg as Extract<ClientMsg, { t: 'transferHost' }>;
      if (!adminOnly(m)) return false;
      if (!r.members[m.pid] || m.pid === r.host || !isOnline(r, m.pid, now)) { err('no-such-member'); return false; }
      setHost(r, now, m.pid);
      return true;
    }
    default:
      err('unknown');
      return false;
  }
}

function takeSeat(r: RoomState, s: SeatInfo, pid: string, now: number): void {
  s.kind = 'human'; s.bot = null; s.pid = pid; s.owner ??= pid;
  delete r.takeRequests[pid];
  append(r, now, { t: 'SeatChanged', body: { p: s.id, bot: null, controller: pid } });
}

// ---------------------------------------------------------------- entry point
export function step(room: RoomState, input: Input, now: number, rnd: Rnd): StepResult {
  if (room.expired) {
    const out: Out[] = input.kind === 'msg' ? [{ to: input.conn, msg: { t: 'denied', reason: 'expired' }, close: CLOSE.expired }] : [];
    return { room, out, alarm: null, wipe: true };
  }
  const r = copy(room);
  const out: Out[] = [];
  const before = r.seq;
  const viewKey = (): string => JSON.stringify({ ...viewOf(r, now), seq: 0 });
  const was = viewKey();
  if (input.kind === 'msg') {
    if (handle(r, input.conn, input.msg, now, rnd, out)) r.lastActivity = now;
  } else if (input.kind === 'close') {
    delete r.conns[input.conn];
  }
  settle(r, now, rnd, out);
  if (r.expired) return { room: r, out: [{ to: 'all', msg: { t: 'denied', reason: 'expired' }, close: CLOSE.expired }], alarm: null, wipe: true };
  if (r.seq > before) {
    r.lastActivity = now;
    out.push({ to: 'all', msg: { t: 'log', entries: r.log.slice(before) } });
  }
  if (r.seq > before || viewKey() !== was) out.push({ to: 'all', msg: { t: 'view', view: viewOf(r, now), now } });
  return { room: r, out, alarm: nextAlarm(r, now), wipe: false };
}
