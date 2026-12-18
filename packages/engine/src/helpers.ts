import { content as bundled } from '@hustle/content';
import type { Content } from '@hustle/content';
import { apply, createGame, deserialize, hashState, serialize } from './api';
import { priority } from './core';
import { derivedSalt } from './salt';
import type { Command, CreateOpts, GameEvent, GameState, PlayerId } from './types';

/** Seats with no stored plan: `close-week` fills these with botPlan (the room lists them in `botted[]`). */
export const seatsWithoutPlan = (s: GameState): PlayerId[] =>
  priority(s).filter((p) => !Object.hasOwn(s.pending.plans, p.id)).map((p) => p.id);
/** The salt sequential mode uses for the current week. */
export const sequentialSalt = (s: GameState): string => derivedSalt(s);
/** Whose turn it is in sequential mode (first seat in priority order without a played plan), or undefined. */
export const nextToPlay = (s: GameState): PlayerId | undefined =>
  s.mode === 'sequential' && s.phase === 'planning' ? seatsWithoutPlan(s)[0] : undefined;

/** Rebuild a game from its start options and command log; returns the state, all events and hash after each close-week. */
export function replay(opts: CreateOpts, log: Command[], c: Content = bundled): { state: GameState; events: GameEvent[]; hashes: string[] } {
  let state = createGame(c, opts);
  const events: GameEvent[] = [];
  const hashes: string[] = [];
  for (const cmd of log) {
    const r = apply(state, cmd, c);
    state = r.state;
    events.push(...r.events);
    if (cmd.t === 'close-week') hashes.push(hashState(state));
  }
  return { state, events, hashes };
}

/** Everything the feedback mode (docs/design/feedback-mode.md) attaches to a comment. Plain JSON. */
export interface Snapshot { v: 1; seed: string; opts: CreateOpts; log: Command[]; state: GameState }
export const snapshot = (opts: CreateOpts, log: Command[], state: GameState): Snapshot =>
  ({ v: 1, seed: opts.seed, opts, log, state });
export const snapshotToJson = (x: Snapshot): string => JSON.stringify(x);
export function snapshotFromJson(json: string): { snapshot: Snapshot; state: GameState } {
  const x = JSON.parse(json) as Snapshot;
  if (x.v !== 1 || typeof x.state !== 'object') throw new Error('bad snapshot');
  return { snapshot: x, state: deserialize(serialize(x.state)) };
}
