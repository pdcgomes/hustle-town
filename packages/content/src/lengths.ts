import configJson from '../data/config.json';
import type { Config, HeadStart } from './types';

/** How long a game lasts: the goals set the pace (as in the genre's classics), the week limit makes sure it ends. */
export type GameLength = 'quick' | 'standard' | 'long';
// Quick: a course is two classes a week at most, so a career ladder or eleven courses cannot be hurried with money.
// Those hands start with some courses already passed (measured in `docs/decisions.md` 2026-12-22).
const CAREER: HeadStart = { cash: 300, experience: 70, courses: ['intro-adulting', 'business-admin'] };
const EDUCATION: HeadStart = { cash: 300, experience: 40, courses: ['intro-adulting', 'business-admin', 'coding-bootcamp'] };

/**
 * Config overrides per length, tuned with bot games (`docs/decisions.md` 2026-12-22): typical finish in week 7, 11 and 13.
 * Everyone in an online room must agree on these: bump `ENGINE_VERSION` (packages/net) when they change.
 */
export const GAME_LENGTHS: Record<GameLength, Partial<Config>> = {
  quick: { goalKeep: 2, goalOffer: 5, maxWeeks: 12, startCash: 2500,
    headStart: { ...configJson.headStart, 'steady-paycheck': CAREER, 'corner-office': CAREER, 'top-brass': CAREER, 'big-brain': EDUCATION, professor: EDUCATION } },
  standard: {},
  long: { goalKeep: 5, goalOffer: 8, maxWeeks: 24 },
};
export const isGameLength = (x: unknown): x is GameLength => typeof x === 'string' && Object.hasOwn(GAME_LENGTHS, x);
