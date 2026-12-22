import { content } from '@hustle/content';
import {
  apply, botGoals, createGame, hashState, type Command, type CreateOpts, type GameEvent, type GameState, type PlanStep,
} from '../src';

export const C = content;
export const SALT = '0123456789abcdef';
export const salt = (n: number) => n.toString(16).padStart(16, '0');
export const names = ['ann', 'bob', 'cy', 'di', 'ed', 'flo'];

export function opts(n = 2, over: Partial<CreateOpts> = {}): CreateOpts {
  return {
    seed: 'test-seed', mode: 'simultaneous',
    players: names.slice(0, n).map((id) => ({ id: id + '-id1', name: id, avatar: 'a' })),
    ...over,
  };
}
export const ids = (n: number) => names.slice(0, n).map((x) => x + '-id1');

/** Food switched off: for tests about something else, whose players never eat. test/food.test.ts covers the real rules. */
export const NO_HUNGER = { hungerHours: 0, hungerVibes: 0, doctorHungryPct: 0 };
/** A game in week-1 planning (everyone picked their cheapest goals). */
export function started(n = 2, over: Partial<CreateOpts> = {}): GameState {
  let s = createGame(C, opts(n, { ...over, config: { headStart: {}, ...NO_HUNGER, ...(over.config ?? {}) } })); // no head start unless a test asks
  s = apply(s, { t: 'close-draft' }).state;
  return s;
}
export function run(s: GameState, ...cmds: Command[]): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (const c of cmds) { const r = apply(s, c); s = r.state; events.push(...r.events); }
  return { state: s, events };
}
export const plan = (...steps: PlanStep[]): PlanStep[] => steps;
export const act = (action: string, arg?: string, qty?: number, at?: string): PlanStep =>
  ({ do: 'action', action, ...(arg ? { arg } : {}), ...(qty !== undefined ? { qty } : {}), ...(at ? { at } : {}) });
export const go = (to: string): PlanStep => ({ do: 'go', to });
/** Submit plans for the given players and close the week. */
export function week(s: GameState, plans: Record<string, PlanStep[]>, saltN = 1) {
  const cmds: Command[] = Object.entries(plans).map(([p, pl]) => ({ t: 'submit-plan', p, plan: pl }));
  cmds.push({ t: 'close-week', salt: s.mode === 'simultaneous' ? salt(saltN) : undefined });
  return run(s, ...cmds);
}
export const player = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
export const evs = <T extends GameEvent['e']>(events: GameEvent[], e: T) => events.filter((x) => x.e === e);
export { botGoals, hashState };

/** Deep-check every number is a safe integer, no -0. */
export function allIntegers(x: unknown, path = ''): string | null {
  if (typeof x === 'number') return Number.isSafeInteger(x) && !Object.is(x, -0) ? null : `${path}=${x}`;
  if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) { const r = allIntegers(x[i], `${path}[${i}]`); if (r) return r; } return null; }
  if (x && typeof x === 'object') { for (const [k, v] of Object.entries(x)) { const r = allIntegers(v, `${path}.${k}`); if (r) return r; } }
  return null;
}

export type Mut = (c: typeof C & Record<string, any>) => void;
/** Content variant for tests: clone the real content and tweak it (the engine does not validate content). */
export function variant(mut: Mut): typeof C { const c = structuredClone(C) as typeof C & Record<string, any>; mut(c); return c; }
export function runC(c: typeof C, s: GameState, ...cmds: Command[]): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (const cmd of cmds) { const r = apply(s, cmd, c); s = r.state; events.push(...r.events); }
  return { state: s, events };
}
export function weekC(c: typeof C, s: GameState, plans: Record<string, PlanStep[]>, saltN = 1) {
  const cmds: Command[] = Object.entries(plans).map(([p, pl]) => ({ t: 'submit-plan', p, plan: pl }));
  cmds.push({ t: 'close-week', salt: s.mode === 'simultaneous' ? salt(saltN) : undefined });
  return runC(c, s, ...cmds);
}
export const edit = (s: GameState, fn: (s: GameState) => void): GameState => { const x = structuredClone(s); fn(x); return x; };
