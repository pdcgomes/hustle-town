// Game length: the labels and one-line descriptions shown on the start screen and in the online lobby.
import { GAME_LENGTHS, type GameLength } from '@hustle/content';
import { CORE, EDU_PER_COURSE, cfg, money } from './text';

export const LENGTH_OPTIONS: { v: GameLength; label: string }[] = [{ v: 'quick', label: 'Quick' }, { v: 'standard', label: 'Standard' }, { v: 'long', label: 'Long' }];
/** Usual finish, from bot games. */
const USUAL: Record<GameLength, number> = CORE ? { quick: 11, standard: 13, long: 15 } : { quick: 8, standard: 11, long: 14 };
export const weeksOf = (l: GameLength): number => GAME_LENGTHS[l].maxWeeks ?? cfg.maxWeeks;
/** Core game: "$5,000, 30 happiness, 30 education and 30 reliability". */
export const goalsNote = (g: { money: number; vibes: number; education: number; career: number }): string => `${money(g.money)}, ${g.vibes} happiness, ${g.education * EDU_PER_COURSE} education and ${g.career} reliability`;
export const lengthNote = (l: GameLength): string => CORE ? `${goalsNote((GAME_LENGTHS[l].core ?? CORE).goals)}. Usually about ${USUAL[l]} weeks.` : `${GAME_LENGTHS[l].goalKeep ?? cfg.goalKeep} goals, usually about ${USUAL[l]} weeks (${weeksOf(l)} at most).`;
