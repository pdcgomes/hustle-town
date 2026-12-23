import assets from '../data/assets.json';
import barks from '../data/barks.json';
import config from '../data/config.json';
import courses from '../data/courses.json';
import events from '../data/events.json';
import gigs from '../data/gigs.json';
import goals from '../data/goals.json';
import housing from '../data/housing.json';
import interactions from '../data/interactions.json';
import items from '../data/items.json';
import jobs from '../data/jobs.json';
import locations from '../data/locations.json';
import { coreRaw } from './core';
import { loadContent } from './load';

/** The full game's raw JSON (unvalidated). Tests clone it to build broken fixtures. */
export const rawContent = { config, locations, jobs, gigs, courses, items, housing, assets, events, goals, interactions, barks };
/** The full game: every feature on. On the shelf while the core game is being settled; features come back from here one at a time. */
export const fullContent = loadContent(rawContent);
/** The bundled, validated content the game plays with: the core. */
export const content = loadContent(coreRaw(fullContent));
