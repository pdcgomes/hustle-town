import { fnv1a64 } from './rng';
import type { GameState } from './types';
/** Sequential mode: salt_w = FNV-1a 64 hex of seed|salt|w, with no room salt (empty). */
export const derivedSaltFor = (seed: string, week: number): string => fnv1a64(`${seed}||${week}`);
export const derivedSalt = (s: GameState): string => derivedSaltFor(s.seed, s.week);
