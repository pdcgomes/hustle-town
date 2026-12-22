// React hooks that turn screen changes into sound.
import { useEffect, useRef } from 'react';
import type { GameEvent, GameState } from '@hustle/engine';
import { mine } from '../deals';
import { once, playWeek, weekSounds } from './cues';
import { sfx } from './player';

const STEP_MS = 230;

/** Footsteps while pawns walk, and a little chime when they get there. */
export function useWalkSound(on: boolean, walking: boolean): void {
  const was = useRef(false);
  useEffect(() => {
    if (was.current && on && !walking) sfx('arrive');
    was.current = on && walking;
    if (!on || !walking) return;
    const t = setInterval(() => sfx('step'), STEP_MS);
    return () => clearInterval(t);
  }, [on, walking]);
}

/** A building's window opening, and closing however it was closed (Done, Escape, a tap on the board). */
export function useOpenSound(open: string | null): void {
  const was = useRef(open);
  useEffect(() => {
    if (open !== was.current) sfx(open ? 'open' : 'close');
    was.current = open;
  }, [open]);
}

/** Your turn: the week starts, someone offers you a deal, something gets refused. */
export function useTurnSounds(state: GameState, me: string, error: string | null): void {
  const offers = mine(state, me).incoming.length;
  const had = useRef(0);
  useEffect(() => { once('week', `${state.seed}:${state.week}:${me}`, () => sfx('week-start')); }, [state.seed, state.week, me]);
  useEffect(() => {
    const more = offers > had.current;
    had.current = offers;
    if (!more) return;
    const t = setTimeout(() => sfx('deal-offer'), 900); // after the week-start chime
    return () => clearTimeout(t);
  }, [offers, me]);
  useEffect(() => { if (error) sfx('blocked'); }, [error]);
}

/** The week report: results fanfare, then what happened to the people listening on this device. */
export function useWeekSounds(state: GameState, events: GameEvent[], hears: (p: string) => boolean = () => true): void {
  const week = state.week;
  useEffect(() => {
    let stop = () => {};
    once('report', `${state.seed}:${week}:${events.length}`, () => { stop = playWeek(weekSounds(events, week, hears)); });
    return () => stop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [week]);
}

/** Someone else wrote in the table chat. */
export function useChatPing(lines: { n: number; name: string }[], myName: string | undefined): void {
  const last = lines[lines.length - 1];
  const seen = useRef(last?.n);
  useEffect(() => {
    // the backlog that arrives when you join is not news
    const fresh = last && last.n !== seen.current && (seen.current !== undefined || lines.length === 1);
    if (fresh && last.name !== myName) sfx('ping');
    seen.current = last?.n;
  }, [last, lines.length, myName]);
}
