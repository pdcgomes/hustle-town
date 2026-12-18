// Deal helpers for the Deals tab: who can I offer to, what does the engine say, and how to word it.
import { validate } from '@hustle/engine';
import type { Command, Deal, GameState, PlayerState } from '@hustle/engine';
import type { Effect, InteractionDef } from '@hustle/content';
import { isBotSeat, type BotLevels } from './session';
import { IX, money, t, type Mode } from './text';

export const dealIdOf = (from: string, to: string, interaction: string): string => `${from}-${to}-${interaction}`.slice(0, 64);

/** Seats that can still answer an offer this week: bots always, humans who haven't played yet (hot-seat moves on once you've played). */
export function partners(state: GameState, me: PlayerState, bots: BotLevels): PlayerState[] {
  return state.players.filter((p) => p.id !== me.id && (isBotSeat(state, p.id, bots) || !Object.hasOwn(state.pending.plans, p.id)));
}

export const dealDefs = (): InteractionDef[] => [...IX.inter.values()].filter((i) => i.kind === 'deal');

const WHY: Record<string, string> = {
  'duplicate deal': 'Already on the table',
  'deal id taken': 'Already on the table',
  'requires not met': "One of you doesn't qualify",
  'too many accepted deals': 'Two deals a week is the limit',
};
export const dealWhy = (detail: string): string => WHY[detail] ?? detail;

export function proposeCmd(me: string, to: string, it: string): Command {
  return { t: 'propose-deal', p: me, deal: dealIdOf(me, to, it), interaction: it, target: to };
}
/** `null` = the engine would take it; otherwise a short reason. */
export function canPropose(state: GameState, me: string, to: string, it: string): string | null {
  const err = validate(state, proposeCmd(me, to, it));
  return err ? dealWhy(err.detail) : null;
}
export function canAccept(state: GameState, me: string, deal: Deal): string | null {
  const err = validate(state, { t: 'answer-deal', p: me, deal: deal.id, accept: true });
  return err ? dealWhy(err.detail) : null;
}

/** The deals this seat is part of. Offers between other seats are none of their business. */
export function mine(state: GameState, me: string): { incoming: Deal[]; others: Deal[] } {
  const all = state.pending.deals.filter((d) => d.from === me || d.to === me);
  return { incoming: all.filter((d) => d.to === me && d.status === 'open'), others: all.filter((d) => !(d.to === me && d.status === 'open')) };
}

const STATUS: Record<Deal['status'], [string, string?]> = {
  open: ['Waiting for an answer'], accepted: ['Shaken on. Settles at week end'], declined: ['Turned down'],
  lapsed: ['Went cold'], settled: ['Done and dusted'], failed: ['Fell through at the last minute', 'Fell through at the end'],
};
export const statusText = (s: Deal['status'], m: Mode): string => t(m, STATUS[s][0], STATUS[s][1]);

/** The terms from one seat's point of view: what they get, what the other side gets, the fee and the hours. */
export function terms(it: InteractionDef, as: 'proposer' | 'target'): { get: Effect[]; give: Effect[]; fee: number; hours: number } {
  return { get: as === 'proposer' ? it.selfEffects : it.targetEffects, give: as === 'proposer' ? it.targetEffects : it.selfEffects, fee: as === 'proposer' ? it.cost ?? 0 : 0, hours: it.hours };
}
export const feeText = (n: number): string => (n ? ` · ${money(n)} fee, paid by the one who asks` : '');
