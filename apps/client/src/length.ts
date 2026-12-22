// Game length: the labels and one-line descriptions shown on the start screen and in the online lobby.
import { GAME_LENGTHS, type GameLength } from '@hustle/content';
import { cfg } from './text';

export const LENGTH_OPTIONS: { v: GameLength; label: string }[] = [{ v: 'quick', label: 'Quick' }, { v: 'standard', label: 'Standard' }, { v: 'long', label: 'Long' }];
/** Usual finish, from bot games. */
const USUAL: Record<GameLength, number> = { quick: 8, standard: 12, long: 15 };
export const weeksOf = (l: GameLength): number => GAME_LENGTHS[l].maxWeeks ?? cfg.maxWeeks;
export const lengthNote = (l: GameLength): string => `${GAME_LENGTHS[l].goalKeep ?? cfg.goalKeep} goals, usually about ${USUAL[l]} weeks (${weeksOf(l)} at most).`;
