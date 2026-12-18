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
import { loadContent } from './load';

/** The raw bundled JSON (unvalidated). Tests clone it to build broken fixtures. */
export const rawContent = { config, locations, jobs, gigs, courses, items, housing, assets, events, goals, interactions, barks };
/** The bundled, validated content. */
export const content = loadContent(rawContent);
