// The UI state layer: a plain-data session wrapped around the real engine (sequential hot-seat mode).
// No React in here, so tests can drive a whole game without a DOM.
import { content } from '@hustle/content';
import {
  apply, createGame, hashState, replay, seatsWithoutPlan, snapshot, snapshotFromJson, snapshotToJson, validate,
} from '@hustle/engine';
import type { Command, CreateOpts, GameEvent, GameState, PlayerId } from '@hustle/engine';

export interface Seat { name: string; bot: boolean }
export interface Setup { seed: string; seats: Seat[] }
export interface Session { opts: CreateOpts; log: Command[]; state: GameState; events: GameEvent[] }

export type Route =
  | { kind: 'draft'; who: PlayerId }
  | { kind: 'plan'; who: PlayerId }
  | { kind: 'weekEnd' }
  | { kind: 'over' };

export const DEFAULT_NAMES = ['Alex', 'Blake', 'Casey', 'Drew', 'Ellis', 'Finn'];
export const MIN_SEATS = 2;
export const MAX_SEATS = 6;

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
      ...(s.bot ? { bot: 'easy' as const } : {}),
    })),
  };
}

export const playerOf = (s: GameState, id: PlayerId) => s.players.find((p) => p.id === id)!;
const isBot = (s: GameState, id: PlayerId): boolean => !!playerOf(s, id).bot;

/** Which screen the game is waiting on. `null` means the machine should act next (close the draft / the week). */
export function routeOf(s: GameState): Route | null {
  switch (s.phase) {
    case 'game-over': return { kind: 'over' };
    case 'week-end': return { kind: 'weekEnd' };
    case 'goal-draft': {
      const who = s.players.find((p) => !p.bot && p.goals.length === 0);
      return who ? { kind: 'draft', who: who.id } : null;
    }
    case 'planning': {
      const who = seatsWithoutPlan(s).find((id) => !isBot(s, id));
      return who ? { kind: 'plan', who } : null;
    }
  }
}

export class Rejected extends Error {}

/** Apply one command; throws `Rejected` (with the engine's reason) if the engine refuses it. */
export function run(sess: Session, cmd: Command): Session {
  const err = validate(sess.state, cmd);
  if (err) throw new Rejected(`${err.why}: ${err.detail}`);
  const r = apply(sess.state, cmd);
  return { ...sess, log: [...sess.log, cmd], state: r.state, events: [...sess.events, ...r.events] };
}

/** Do the machine's turns: close the draft or the week once every human has played. */
export function settle(sess: Session): Session {
  let s = sess;
  for (let guard = 0; guard < 8; guard++) {
    if (routeOf(s.state)) return s;
    s = run(s, s.state.phase === 'goal-draft' ? { t: 'close-draft' } : { t: 'close-week' });
  }
  return s;
}

/** run + settle: the one entry point the UI uses. */
export const play = (sess: Session, cmd: Command): Session => settle(run(sess, cmd));

export function newSession(setup: Setup): Session {
  const opts = optsFrom(setup);
  return settle({ opts, log: [], state: createGame(content, opts), events: [] });
}

/** Auto-play everything for bot-only tables (test helper and "skip ahead" for all-bot games). */
export function playOn(sess: Session, maxCommands = 200): Session {
  let s = sess;
  for (let i = 0; i < maxCommands; i++) {
    const r = routeOf(s.state);
    if (r?.kind === 'weekEnd') s = play(s, { t: 'next-week' });
    else return s;
  }
  return s;
}

// ------------------------------------------------------------------ persistence
export const toJson = (s: Session): string => snapshotToJson(snapshot(s.opts, s.log, s.state));

export function fromJson(json: string): Session | null {
  try {
    const { snapshot: snap, state } = snapshotFromJson(json);
    try {
      const r = replay(snap.opts, snap.log);
      if (hashState(r.state) === hashState(state)) return { opts: snap.opts, log: snap.log, state: r.state, events: r.events };
    } catch { /* content moved on: fall back to the stored state */ }
    return { opts: snap.opts, log: snap.log, state, events: [] };
  } catch {
    return null;
  }
}
