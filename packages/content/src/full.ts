// The same package with the full game as `content`. Tests of features that are off in the core run against this (vitest alias).
export * from './index';
export { fullContent as content } from './content';
export { FULL_LENGTHS as GAME_LENGTHS } from './lengths';
