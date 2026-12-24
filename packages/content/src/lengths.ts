import configJson from '../data/config.json';
import coreJson from '../data/core.json';
import type { Config, HeadStart } from './types';

/** How long a game lasts: the goals set the pace (as in the genre's classics), the week limit makes sure it ends. */
export type GameLength = 'quick' | 'standard' | 'long';
// Quick: a career ladder or eleven courses take more study hours than a short game has.
// Those hands start with some courses already passed (measured in `docs/decisions.md` 2026-12-22).
const CAREER: HeadStart = { cash: 150, experience: 70, courses: ['intro-adulting'] };
const EDUCATION: HeadStart = { cash: 150, experience: 40, courses: ['intro-adulting', 'business-admin', 'coding-bootcamp'] };
// Everyone starts on the same $200, so a short game gets its speed from experience and class credits, not cash.
// Goals that are only about money don't get it: money piles up on the way to everything else.
const FASTER: HeadStart = { cash: 150, experience: 70, freeClasses: 3 };
const quickStarts: Record<string, HeadStart> = { ...configJson.headStart, 2: FASTER, 'first-stack': {}, 'barista-baron': configJson.headStart['2'] };

/**
 * The full game's config overrides per length, tuned with bot games (`docs/decisions.md` 2026-12-22): typical finish in week 8, 11 and 14.
 * Everyone in an online room must agree on these: bump `ENGINE_VERSION` (packages/net) when they change.
 */
export const FULL_LENGTHS: Record<GameLength, Partial<Config>> = {
  quick: { goalKeep: 2, goalOffer: 5, maxWeeks: 12,
    headStart: { ...quickStarts, 'steady-paycheck': CAREER, 'corner-office': CAREER, 'top-brass': CAREER, 'big-brain': EDUCATION, professor: EDUCATION } },
  standard: {},
  long: { goalKeep: 5, goalOffer: 8, maxWeeks: 24 },
};
const core = coreJson.config.core;
/**
 * The core game: a length sets how high the four goals are (same for everyone). In Quick a shared room is address enough for any job. `maxWeeks` only makes sure a game ends.
 * Everyone in an online room must agree on these: bump `ENGINE_VERSION` (packages/net) when they change.
 */
export const GAME_LENGTHS: Record<GameLength, Partial<Config>> = {
  quick: { maxWeeks: 20, core: { ...core, goals: { money: 4500, vibes: 30, education: 3, career: 30 }, address: { 4: 2, 5: 2, 6: 2 } } },
  standard: {},
  long: { maxWeeks: 30, core: { ...core, goals: { money: 11000, vibes: 50, education: 6, career: 50 } } },
};
/** The core lengths by name, also when `GAME_LENGTHS` is aliased to the full game (tests). */
export const CORE_LENGTHS = GAME_LENGTHS;
export const isGameLength = (x: unknown): x is GameLength => typeof x === 'string' && Object.hasOwn(GAME_LENGTHS, x);
