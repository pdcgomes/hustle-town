// The UI state layer: a plain-data session wrapped around the real engine (sequential hot-seat mode).
// No React in here, so tests can drive a whole game without a DOM.
import { GAME_LENGTHS, content, type GameLength } from '@hustle/content';
import {
  apply, createGame, hashState, replay, seatsWithoutPlan, snapshot, snapshotFromJson, validate,
} from '@hustle/engine';
import { dealPass, pickGoals, planWeek } from '@hustle/bots';
import { createLocalRoom, localSend, type RoomState } from '@hustle/net';
import type { Command, CreateOpts, GameEvent, GameState, PlayerId } from '@hustle/engine';

/** Levels the UI offers. Personas stay out of the UI. */
export type BotLevel = 'easy' | 'sharp';
/** Client-side seat → bot level. Those seats are registered as HUMAN in the engine; the client plays them
 *  with `@hustle/bots`. A seat that is a bot in the engine itself (old saves) plays the engine's autopilot. */
export type BotLevels = Record<PlayerId, BotLevel>;

export interface Seat { name: string; bot: boolean; level?: BotLevel }
export interface Setup { seed: string; seats: Seat[]; length?: GameLength }
/** `room` is the hot-seat table's local room (`@hustle/net` Sequencer): every command is ordered through it before the engine sees it. */
export interface Session { opts: CreateOpts; log: Command[]; state: GameState; events: GameEvent[]; botLevels: BotLevels; room?: RoomState; /** The table as it stood at the last week end, so last week's report can be read again while planning. */ lastWeek?: GameState }

export type Route =
  | { kind: 'draft'; who: PlayerId }
  | { kind: 'plan'; who: PlayerId }
  | { kind: 'weekEnd' }
  | { kind: 'over' };

export const DEFAULT_NAMES = ['Alex', 'Blake', 'Casey', 'Drew', 'Ellis', 'Finn'];
export const MIN_SEATS = 2;
export const MAX_SEATS = 6;
/** People sharing one device (Director, 2026-12-22): two. Bots fill the other seats; more people play online. */
export const MAX_HUMANS = 2;

export function randomSeed(): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

export function cleanSeed(raw: string): string {
  return raw.replace(/\|/g, '').trim() || randomSeed();
}

export function optsFrom(setup: Setup): CreateOpts {
  return {
    seed: cleanSeed(setup.seed),
    mode: 'sequential',
    players: setup.seats.map((s, i) => ({
      id: `p${i + 1}`,
      name: s.name.trim().slice(0, 20) || `Player ${i + 1}`,
      avatar: `avatar-${i + 1}`,
    })),
    config: { ...GAME_LENGTHS[setup.length ?? 'standard'] },
  };
}

export const botLevelsFrom = (setup: Setup): BotLevels =>
  Object.fromEntries(setup.seats.flatMap((s, i) => (s.bot ? [[`p${i + 1}`, s.level ?? 'sharp'] as const] : [])));

export const playerOf = (s: GameState, id: PlayerId) => s.players.find((p) => p.id === id)!;
const isEngineBot = (s: GameState, id: PlayerId): boolean => !!playerOf(s, id).bot;
const isBot = (s: GameState, id: PlayerId, bots: BotLevels): boolean => isEngineBot(s, id) || Object.hasOwn(bots, id);
/** Is this seat played by a machine (client bot or engine bot)? */
export const isBotSeat = (s: GameState, id: PlayerId, bots: BotLevels): boolean => isBot(s, id, bots);

/** Which screen the game is waiting on. `null` means the machine should act next (close the draft / the week). */
export function routeOf(s: GameState, bots: BotLevels = {}): Route | null {
  switch (s.phase) {
    case 'game-over': return { kind: 'over' };
    case 'week-end': return { kind: 'weekEnd' };
    case 'goal-draft': {
      const who = s.players.find((p) => !isBot(s, p.id, bots) && p.goals.length === 0);
      return who ? { kind: 'draft', who: who.id } : null;
    }
    case 'planning': {
      const who = seatsWithoutPlan(s).find((id) => !isBot(s, id, bots));
      return who ? { kind: 'plan', who } : null;
    }
  }
}

export class Rejected extends Error {}

/** Apply one command; throws `Rejected` (with the engine's reason) if the engine refuses it. */
export function run(sess: Session, cmd: Command): Session {
  const err = validate(sess.state, cmd);
  if (err) throw new Rejected(`${err.why}: ${err.detail}`);
  const sent = localSend(sess.room ?? createLocalRoom(), cmd);
  const r = apply(sess.state, sent.entry.body.cmd);
  return { ...sess, room: sent.room, log: [...sess.log, sent.entry.body.cmd], state: r.state, events: [...sess.events, ...r.events], ...(cmd.t === 'next-week' ? { lastWeek: sess.state } : {}) };
}

/** Bots answer any offer made to them, and (before anyone has played) make their own. Humans who haven't played can be asked. */
function botDeals(sess: Session): Session {
  const kinds = Object.fromEntries(Object.entries(sess.botLevels).filter(([id]) => !isEngineBot(sess.state, id)));
  if (!Object.keys(kinds).length) return sess;
  let cur = sess;
  const humans = cur.state.players.filter((p) => !isBot(cur.state, p.id, cur.botLevels) && !Object.hasOwn(cur.state.pending.plans, p.id)).map((p) => p.id);
  dealPass(cur.state, kinds, content, (st, cmd) => {
    try { cur = run({ ...cur, state: st }, cmd); } catch (e) { if (!(e instanceof Rejected)) throw e; }
    return cur.state;
  }, { propose: true, humans });
  return cur;
}

/** The client's own bot turns: goals for every client-bot seat, then plans in priority order until a human is due. */
function botTurns(sess: Session): Session {
  let s = sess;
  const bots = s.botLevels;
  if (s.state.phase === 'goal-draft') {
    for (const p of s.state.players) {
      const lvl = bots[p.id];
      if (lvl && !p.bot && p.goals.length === 0) s = run(s, { t: 'pick-goals', p: p.id, goals: pickGoals(s.state, p.id, lvl) });
    }
  } else if (s.state.phase === 'planning') {
    s = botDeals(s);
    for (;;) {
      const id = seatsWithoutPlan(s.state).find((x) => !isEngineBot(s.state, x));
      const lvl = id && bots[id];
      if (!id || !lvl) break;
      let plan = planWeek(s.state, id, lvl, content);
      if (validate(s.state, { t: 'submit-plan', p: id, plan })) plan = [];
      s = run(s, { t: 'submit-plan', p: id, plan });
    }
  }
  return s;
}

/** Do the machine's turns: client bots play, then close the draft or the week once every human has played. */
export function settle(sess: Session): Session {
  let s = botTurns(sess);
  for (let guard = 0; guard < 8; guard++) {
    if (routeOf(s.state, s.botLevels)) return s;
    s = botTurns(run(s, s.state.phase === 'goal-draft' ? { t: 'close-draft' } : { t: 'close-week' }));
  }
  return s;
}

/** Hand a human seat to a bot (client-side mapping only) and let it take any turn that is due. */
export const handOver = (sess: Session, id: PlayerId, level: BotLevel): Session =>
  settle({ ...sess, botLevels: { ...sess.botLevels, [id]: level } });

/** Give a bot seat back to a human. An engine-level bot (old save) needs the engine's `set-bot`. */
export function takeBack(sess: Session, id: PlayerId): Session {
  const { [id]: _gone, ...rest } = sess.botLevels;
  const s = { ...sess, botLevels: rest };
  return isEngineBot(s.state, id) ? settle(run(s, { t: 'set-bot', p: id, bot: null })) : settle(s);
}

/** run + settle: the one entry point the UI uses. */
export const play = (sess: Session, cmd: Command): Session => settle(run(sess, cmd));

export function newSession(setup: Setup): Session {
  const opts = optsFrom(setup);
  return settle({ opts, log: [], state: createGame(content, opts), events: [], botLevels: botLevelsFrom(setup), room: createLocalRoom() });
}

/** Auto-play everything for bot-only tables (test helper and "skip ahead" for all-bot games). */
export function playOn(sess: Session, maxCommands = 200): Session {
  let s = sess;
  for (let i = 0; i < maxCommands; i++) {
    const r = routeOf(s.state, s.botLevels);
    if (r?.kind === 'weekEnd') s = play(s, { t: 'next-week' });
    else return s;
  }
  return s;
}

// ------------------------------------------------------------------ persistence
/** The engine snapshot plus the client's `botLevels` (extra top-level key; the engine ignores it). */
export const toJson = (s: Session): string => JSON.stringify({ ...snapshot(s.opts, s.log, s.state), botLevels: s.botLevels });

/** Rebuild the local room's log from a saved command log. */
function roomOf(log: Command[]): RoomState {
  return log.reduce((r, cmd) => localSend(r, cmd).room, createLocalRoom());
}

function levelsOf(json: string): BotLevels {
  try {
    const raw = (JSON.parse(json) as { botLevels?: Record<string, unknown> }).botLevels ?? {};
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => v === 'easy' || v === 'sharp')) as BotLevels;
  } catch { return {}; }
}

export function fromJson(json: string): Session | null {
  try {
    const { snapshot: snap, state } = snapshotFromJson(json);
    if (!state.config.core !== !content.config.core) return null; // saved under the other rules: can't be played on
    const botLevels = levelsOf(json); // missing in old saves: their bots stay engine bots
    try {
      const r = replay(snap.opts, snap.log);
      if (hashState(r.state) === hashState(state)) {
        const open = snap.log.map((c) => c.t).lastIndexOf('next-week');
        return { opts: snap.opts, log: snap.log, state: r.state, events: r.events, botLevels, room: roomOf(snap.log), ...(open > 0 ? { lastWeek: replay(snap.opts, snap.log.slice(0, open)).state } : {}) };
      }
    } catch { /* content moved on: fall back to the stored state */ }
    return { opts: snap.opts, log: snap.log, state, events: [], botLevels, room: roomOf(snap.log) };
  } catch {
    return null;
  }
}
