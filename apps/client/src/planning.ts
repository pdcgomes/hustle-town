// Plan-builder helpers: candidate steps from the engine's legalSteps, annotated with previewPlan.
import { content } from '@hustle/content';
import { legalSteps, previewPlan, scores } from '@hustle/engine';
import type { InteractionDef } from '@hustle/content';
import type { GameState, PlanPreview, PlanStep, PlayerState, Why } from '@hustle/engine';
import { IX, cfg, t, type Mode } from './text';

export type Group = 'go' | 'work' | 'study' | 'shop' | 'money' | 'home' | 'gigs' | 'here' | 'mischief';
export const GROUPS: [Group, string][] = [
  ['go', 'Travel'], ['work', 'Work'], ['study', 'Study'], ['shop', 'Shop'], ['money', 'Money'],
  ['home', 'Home'], ['gigs', 'Gigs'], ['here', 'Around here'], ['mischief', 'Mischief'],
];

export interface Cand { key: string; step: PlanStep; group: Group; hours: number; spend: number; fail?: Why; qty?: boolean; free?: boolean; /** shifts: how many more fit in the week, `SHIFT_MAX` at most */ most?: number; /** a short shift: the hours it takes up */ short?: number }
export const SHIFT_MAX = 5;

export const groupOf = (s: PlanStep): Group => {
  if (s.do === 'go') return 'go';
  if (s.do === 'interact') return 'mischief';
  switch (s.action) {
    case 'work-shift': case 'apply-job': return 'work';
    case 'take-class': return 'study';
    case 'buy-item': case 'sell-item': return 'shop';
    case 'deposit': case 'withdraw': case 'trade-asset': return 'money';
    case 'move-in': return 'home';
    case 'gig': return 'gigs';
    default: return 'here';
  }
};

/** The same step n times over. */
export const times = (s: PlanStep, n: number): PlanStep[] => Array.from({ length: n }, () => s);

export const whereAfter = (state: GameState, who: string, pv: PlanPreview): string =>
  pv.steps.length ? pv.steps[pv.steps.length - 1]!.at : state.players.find((p) => p.id === who)!.location;

/**
 * legalSteps judges against start-of-week cash, so a second pass with a fat wallet finds the buys the plan
 * could afford after earning; previewPlan then flags the ones that still fail. Deposits are synthesised so
 * their amount follows the plan's predicted cash.
 */
export function candidates(state: GameState, who: string, plan: PlanStep[], pv: PlanPreview): Cand[] {
  const at = whereAfter(state, who, pv);
  const used = pv.hoursUsed;
  const rich: GameState = { ...state, players: state.players.map((p) => (p.id === who ? { ...p, stats: { ...p.stats, cash: p.stats.cash + 1_000_000 } } : p)) };
  const seen = new Set<string>();
  const out: PlanStep[] = [];
  const add = (s: PlanStep) => { const k = JSON.stringify(s); if (!seen.has(k)) { seen.add(k); out.push(s); } };
  // mischief has its own picker (`mischief`): an interact step works from anywhere, the engine adds the trip
  const plain = (s: PlanStep) => s.do !== 'interact' && !(s.do === 'action' && (s.action === 'deposit' || s.action === 'withdraw'));
  const board = (s: PlanStep) => s.do === 'action' && s.action === 'apply-job' && s.at !== undefined; // job-centre applications live on the Job board, not in the menu
  for (const s of legalSteps(state, who, at, used)) if (plain(s) && !board(s)) add(s);
  for (const s of legalSteps(rich, who, at, used)) if (plain(s) && !board(s)) add(s);

  const loc = IX.loc.get(at);
  const me = state.players.find((p) => p.id === who)!;
  if (loc?.services?.includes('bank')) {
    if (pv.cashAfter > 0) add({ do: 'action', action: 'deposit', qty: pv.cashAfter });
    if (me.stats.savings > 0) add({ do: 'action', action: 'withdraw', qty: me.stats.savings });
  }
  // hired earlier in this very plan: the shift is plannable even though legalSteps can't see it yet
  const hiredHere = plan.some((s, i) => s.do === 'action' && s.action === 'apply-job' && !pv.steps[i]?.fail && IX.job.get(s.arg ?? '')?.location === at);
  // and a shift stays on the menu when the outfit for it is gone, so the player sees why
  if (hiredHere || (me.job && IX.job.get(me.job)?.location === at)) add({ do: 'action', action: 'work-shift' });

  return out.map((step) => {
    const next = previewPlan(state, who, [...plan, step]);
    const last = next.steps[next.steps.length - 1];
    const cand: Cand = {
      key: JSON.stringify(step), step, group: groupOf(step),
      hours: last?.hours ?? 0, spend: pv.cashAfter - (last?.cashAfter ?? pv.cashAfter),
      ...(last?.fail ? { fail: last.fail } : {}),
      ...(last?.free ? { free: true } : {}),
      ...(last?.short ? { short: last.hours - last.travel } : {}),
      ...(step.do === 'action' && step.action === 'work-shift' && !last?.short ? { most: previewPlan(state, who, [...plan, ...times(step, SHIFT_MAX)]).steps.slice(plan.length).filter((x) => !x.fail && !x.short).length } : {}),
      ...(step.do === 'action' && ['deposit', 'withdraw', 'trade-asset'].includes(step.action) ? { qty: true } : {}),
    };
    return cand;
  }).filter((c) => !(c.fail === 'no-time' || c.fail === 'invalid'));
}

/** 0..10000 score of one goal for one player, asked of the engine (so no goal maths is duplicated here). */
export function goalPoints(state: GameState, who: string, goal: string): number {
  if (state.players.find((p) => p.id === who)?.met.includes(goal)) return 10000;   // once met, met for good
  const alone: GameState = { ...state, players: state.players.map((p) => (p.id === who ? { ...p, goals: [goal], met: [] } : p)) };
  return scores(alone, content).find((r) => r.p === who)?.points ?? 0;
}

/** From here down the week counts as nearly over, and the board says so. */
export const LAST_HOURS = 6;
export const nearlyDone = (pv: PlanPreview): boolean => pv.hoursUsed > 0 && pv.hoursLeft <= LAST_HOURS;
export interface Fit { at: string; here: boolean; hours: number; c: Cand }
/** Everything that takes time and still fits: where the plan leaves the player first, then the places in reach (the trip is in `hours`). */
export function whatFits(state: GameState, who: string, plan: PlanStep[], pv: PlanPreview): Fit[] {
  if (pv.hoursLeft <= 0) return [];
  const at = whereAfter(state, who, pv);
  const useful = (c: Cand) => c.hours > 0 && !c.fail && c.step.do === 'action' && c.step.action !== 'apply-job';
  const seen = new Set<string>();
  const out: Fit[] = [];
  for (const loc of [at, ...[...IX.loc.keys()].filter((l) => l !== at)]) {
    const here = loc === at;
    const trip = here ? 0 : previewPlan(state, who, [...plan, { do: 'go', to: loc }]).steps.at(-1);
    if (typeof trip === 'object' && (trip.fail || trip.travel >= pv.hoursLeft)) continue;
    for (const c of placeMenu(state, who, plan, pv, loc).cands) {
      if (!useful(c) || seen.has(c.key)) continue; // a phone gig works from anywhere: list it once
      seen.add(c.key);
      out.push({ at: loc, here, hours: c.hours + (typeof trip === 'object' ? trip.travel : 0), c });
    }
  }
  return out.sort((a, b) => Number(b.here) - Number(a.here) || Number(!!b.c.short) - Number(!!a.c.short) || a.hours - b.hours);
}

export interface WeekEnd {
  /** Short word for the status strip. */ food: string; hungry: boolean;
  vibes: number; burnout: boolean;
  /** Full sentence for the plan sheet; `warn` when something needs doing before locking in. */
  text: string; warn: boolean;
}
/** Where this plan leaves the player on Sunday night: fed or not, and whether next week starts burnt out. Dice, news and other players can still move the vibes. */
export function weekEnd(state: GameState, me: PlayerState, pv: PlanPreview, m: Mode): WeekEnd {
  const o = pv.outlook, hungry = o.food === 'hungry', burnout = o.vibes < state.config.burnoutThreshold;
  const fed = hungry
    ? t(m, `Nothing to eat: next week starts ${state.config.hungerHours} hours short.`)
    : o.food === 'fridge' ? `Fed from the fridge (${o.groceries} week${o.groceries === 1 ? '' : 's'} left).` : 'Fed.';
  const off = o.spoils ? ' Your groceries will spoil: no fridge.' : '';
  const low = burnout ? ` Burnout next week: everything takes twice as long. Rest or have some fun to stay at ${state.config.burnoutThreshold} or more.` : '';
  return { food: hungry ? 'HUNGRY' : 'FED', hungry, vibes: o.vibes, burnout, text: `${fed}${off} Vibes end the week at about ${o.vibes}.${low}`, warn: hungry || burnout || o.spoils };
}
/** Weeks left in the outfit their job needs, when it is about to wear out. */
export function wearingOut(me: PlayerState): { item: string; weeks: number } | null {
  const need = (me.job ? IX.job.get(me.job)?.requires ?? [] : []).flatMap((c) => ('hasItem' in c ? [c.hasItem] : []));
  const it = me.items.find((i) => need.includes(i.id) && i.weeksLeft !== undefined && i.weeksLeft <= cfg.wearWarnWeeks);
  return it ? { item: it.id, weeks: it.weeksLeft! } : null;
}

export interface Mischief {
  it: InteractionDef; target: string; step: PlanStep;
  hours: number; travel: number; spend: number; fail?: Why;
  /** the target holds the item that stops it: the hours and the fee are still spent */
  blockedBy?: string;
  /** this plan already targets them: one sabotage per player a week */
  already?: boolean;
}
/** Every sabotage × every other seat, previewed as the next step of the plan. */
export function mischief(state: GameState, who: string, plan: PlanStep[], pv: PlanPreview): Mischief[] {
  const out: Mischief[] = [];
  for (const it of IX.inter.values()) {
    if (it.kind !== 'sabotage') continue;
    for (const t of state.players) {
      if (t.id === who) continue;
      const step: PlanStep = { do: 'interact', interaction: it.id, target: t.id };
      const next = previewPlan(state, who, [...plan, step]);
      const last = next.steps[next.steps.length - 1];
      if (!last || last.fail === 'invalid') continue;
      const blockedBy = it.counteredBy && t.items.some((i) => i.id === it.counteredBy) ? it.counteredBy : undefined;
      out.push({ it, target: t.id, step, hours: last.hours, travel: last.travel, spend: pv.cashAfter - last.cashAfter, ...(last.fail ? { fail: last.fail } : {}), ...(blockedBy ? { blockedBy } : {}), ...(plan.some((x) => x.do === 'interact' && x.target === t.id) ? { already: true } : {}) });
    }
  }
  return out;
}

export interface PlaceMenu {
  /** The player already stands here after the plan so far. */
  here: boolean;
  /** Trip to add first when they don't. */
  go: Cand | null;
  /** Everything doable at the place (travel and mischief excluded); adding one when `!here` adds the trip first. */
  cands: Cand[];
}

/** What the board's location window offers: the trip there and the actions available once there, previewed as plan steps. */
export function placeMenu(state: GameState, who: string, plan: PlanStep[], pv: PlanPreview, loc: string): PlaceMenu {
  const at = whereAfter(state, who, pv);
  if (at === loc) return { here: true, go: null, cands: candidates(state, who, plan, pv).filter((c) => c.group !== 'go') };
  const goStep: PlanStep = { do: 'go', to: loc };
  const withGo = [...plan, goStep];
  const pv2 = previewPlan(state, who, withGo);
  const last = pv2.steps[pv2.steps.length - 1];
  const go: Cand = {
    key: JSON.stringify(goStep), step: goStep, group: 'go', hours: (last?.hours ?? 0) + (last?.travel ?? 0),
    spend: pv.cashAfter - (last?.cashAfter ?? pv.cashAfter), ...(last?.fail ? { fail: last.fail } : {}),
  };
  const cands = last?.fail ? [] : candidates(state, who, withGo, pv2).filter((c) => c.group !== 'go');
  return { here: false, go: last?.fail === 'invalid' ? null : go, cands };
}
