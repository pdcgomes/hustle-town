import type { Config } from './types';

/** How long a game lasts: the goals set the pace (as in the genre's classics), the week limit makes sure it ends. */
export type GameLength = 'quick' | 'standard' | 'long';
/**
 * Config overrides per length, tuned with bot games (`docs/decisions.md` 2026-12-22): typical finish in week 8, 12 and 15.
 * Everyone in an online room must agree on these: bump `ENGINE_VERSION` (packages/net) when they change.
 */
export const GAME_LENGTHS: Record<GameLength, Partial<Config>> = {
  quick: { goalKeep: 2, goalOffer: 5, maxWeeks: 12, startCash: 2500 },
  standard: {},
  long: { goalKeep: 5, goalOffer: 8, maxWeeks: 24 },
};
export const isGameLength = (x: unknown): x is GameLength => typeof x === 'string' && Object.hasOwn(GAME_LENGTHS, x);
