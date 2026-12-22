import type { GameEvent } from '@hustle/engine';

/** Each player's walk this week, from the `moved` events: stop ids in order. */
export function weekJourneys(events: GameEvent[], week: number): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const e of events) {
    if (e.week !== week || e.e !== 'moved' || !e.p) continue;
    const j = out[e.p] ?? (out[e.p] = [e.from]);
    if (j[j.length - 1] !== e.from) j.push(e.from);
    j.push(e.to);
  }
  return out;
}
