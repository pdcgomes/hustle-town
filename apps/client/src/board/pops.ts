// What happens at each stop of the week, floated over the pawn as it gets there: money first, then the big moments.
import type { GameEvent } from '@hustle/engine';
import { money, signed, t, type Mode } from '../text';
import { polyLength, type Pt } from './path';

/** `d` = how far along the player's walk (native px) it pops up. */
export interface Pop { d: number; text: string; good: boolean }
export const POP_MS = 1100;

/** Pops for each player's week. `poly` gives the walk through the first stops of a list of stop ids. */
export function weekPops(events: GameEvent[], week: number, poly: (ids: string[]) => Pt[], m: Mode): Record<string, Pop[]> {
  const at: Record<string, { stops: string[]; sums: { cash: number; clout: number; word: string; good: boolean }[] }> = {};
  const fresh = () => ({ cash: 0, clout: 0, word: '', good: true });
  for (const e of events) {
    if (e.week !== week || !e.p || e.hour === undefined) continue;   // no hour = the week-end bookkeeping
    const w = (at[e.p] ??= { stops: [], sums: [fresh()] });
    if (e.e === 'moved') {
      if (!w.stops.length) w.stops.push(e.from);
      w.stops.push(e.to); w.sums.push(fresh());
      continue;
    }
    const s = w.sums[w.sums.length - 1]!;
    if (e.e === 'stat') { if (e.stat === 'cash' || e.stat === 'savings') s.cash += e.delta; else if (e.stat === 'clout') s.clout += e.delta; }
    else if (e.e === 'hired') s.word = t(m, 'HIRED!', 'HIRED!');
    else if (e.e === 'fired') { s.word = t(m, 'FIRED!', 'FIRED!'); s.good = false; }
    else if (e.e === 'course-done') s.word = t(m, 'PASSED!', 'PASSED!');
  }
  const out: Record<string, Pop[]> = {};
  for (const [p, w] of Object.entries(at)) {
    const list: Pop[] = [];
    w.sums.forEach((s, i) => {
      const text = s.word || (s.cash ? `${s.cash > 0 ? '+' : '-'}${money(Math.abs(s.cash))}` : s.clout ? `${signed(s.clout).replace('−', '-')} CLOUT` : '');
      if (!text) return;
      list.push({ d: i === 0 ? 0 : polyLength(poly(w.stops.slice(0, i + 1))), text, good: s.word ? s.good : (s.cash || s.clout) > 0 });
    });
    out[p] = list;
  }
  return out;
}
