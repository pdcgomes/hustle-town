// The turn as it happens: what the newest moves brought, the walk that shows them, and when it is over.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameEvent, GameState } from '@hustle/engine';
import { buildStory, type Chip } from '../story';
import { money, signed, statName, type Mode } from '../text';
import { prefersReducedMotion } from './hooks';
import { canvasOk } from './Pix';

/** No walking and no counting: reduced motion, or nothing to draw on. */
export const still = (): boolean => prefersReducedMotion() || !canvasOk();

/** Did this happen to `me`: their own doing, or a trick played on them? */
const about = (me: string) => (e: GameEvent): boolean => e.p === me || (e.e === 'interacted' && e.target === me);

export interface Fresh { key: number; /** everyone's newest moves */ all: GameEvent[]; /** the newest that concern this player (they stay until the next) */ mine: GameEvent[]; mineKey: number }
/** What has been added to `events` since the last time something was. Nothing on the first look. */
export function useFresh(events: GameEvent[], me: string): Fresh {
  const r = useRef<{ n: number; f: Fresh }>({ n: events.length, f: { key: 0, all: [], mine: [], mineKey: 0 } });
  if (events.length !== r.current.n) {
    const all = events.slice(r.current.n).filter((e) => e.hour !== undefined), mine = all.filter(about(me)), f = r.current.f;
    r.current = { n: events.length, f: all.length ? { key: f.key + 1, all, mine: mine.length ? mine : f.mine, mineKey: f.mineKey + (mine.length ? 1 : 0) } : f };
  }
  return r.current.f;
}

export interface Outcome { text: string; chips: Chip[]; bad: boolean }
/** The newest thing that happened to a player, in one line and a few numbers. */
export function outcome(mine: GameEvent[], state: GameState, me: string, m: Mode): Outcome | null {
  const last = new Map<string, number>(), count0 = new Map<string, number>();
  mine.forEach((e, i) => { if (e.e === 'action' && e.action === 'take-class' && e.p === me) { last.set(e.arg ?? '', i); count0.set(e.arg ?? '', (count0.get(e.arg ?? '') ?? 0) + 1); } });
  const told = mine.flatMap((e, i): (GameEvent & { times?: number })[] => {
    if (!(e.e === 'action' && e.action === 'take-class' && e.p === me)) return [e];
    const n = count0.get(e.arg ?? '')!;
    return last.get(e.arg ?? '') === i ? [n > 1 ? { ...e, times: n } : e] : [];
  });
  const lines = buildStory(told, state, state.week, m, false).find((s) => s.id === `player:${me}`)?.lines.filter((l) => l.kind !== 'bark' && l.kind !== 'stat') ?? [];
  const show = lines.filter((l) => l.kind !== 'move' && !l.ref.startsWith('event:course-done'));   // the walk speaks for itself, and so does the certificate
  if (!show.length) return null;
  const bought = show.some((l) => /action:(buy|sell)-item/.test(l.ref));
  const count = new Map<string, number>();
  for (const l of show) if (!(bought && l.ref.startsWith('event:item'))) count.set(l.text, (count.get(l.text) ?? 0) + 1);
  const sums = new Map<string, number>();
  for (const e of mine) if (e.e === 'stat' && e.p === me) sums.set(e.stat, (sums.get(e.stat) ?? 0) + e.delta);
  const chips = [...sums].filter(([, d]) => d !== 0).map(([k, d]) => ({ good: d > 0, text: `${statName(k as never)} ${k === 'cash' || k === 'savings' ? (d > 0 ? '+' : '−') + money(Math.abs(d)) : signed(d)}` }));
  return { text: [...count].map(([t, n]) => (n > 1 ? `${t.replace(/\.$/, '')}, ${n} times.` : t)).join(' '), chips, bad: show.some((l) => l.kind === 'bad') };
}

/** A number that counts to its new value instead of jumping there. */
export function useCount(value: number, ms: number): number {
  const [shown, setShown] = useState(value);
  const now = useRef(value);
  useEffect(() => {
    const from = now.current;
    if (from === value) return;
    if (still() || ms <= 0) { now.current = value; setShown(value); return; }
    const t0 = performance.now();
    let id = 0;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      now.current = Math.round(from + (value - from) * k);
      setShown(now.current);
      if (k < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return shown;
}

/** True for `ms` after `key` changes (but not for the first key). */
export function useBusy(key: number, ms: number): boolean {
  const [done, setDone] = useState(key);
  const first = useMemo(() => key, []); // eslint-disable-line react-hooks/exhaustive-deps
  const wait = still() ? 0 : ms;
  useEffect(() => {
    if (key === first || wait <= 0) { setDone(key); return; }
    const id = setTimeout(() => setDone(key), wait);
    return () => clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return key !== first && done !== key && wait > 0;
}
