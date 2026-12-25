// What a player can do from where they stand: the engine's legalSteps, annotated with previewPlan.
import { content } from '@hustle/content';
import { ixOf, legalSteps, levelNeed, levelValue, previewPlan, scores } from '@hustle/engine';
import type { InteractionDef, Level } from '@hustle/content';
import type { GameState, PlanPreview, PlanStep, PlayerState, Why } from '@hustle/engine';
import { EDU_PER_COURSE, IX, cfg, money, RUT_NAME, t, type Mode } from './text';

export type Group = 'go' | 'work' | 'study' | 'shop' | 'money' | 'home' | 'gigs' | 'here' | 'mischief';
export const GROUPS: [Group, string][] = [
  ['go', 'Travel'], ['work', 'Work'], ['study', 'Study'], ['shop', 'Shop'], ['money', 'Money'],
  ['home', 'Home'], ['gigs', 'Gigs'], ['here', 'Around here'], ['mischief', 'Mischief'],
];

export interface Cand { key: string; step: PlanStep; group: Group; hours: number; spend: number; fail?: Why; qty?: boolean; free?: boolean; /** shifts and modules: how many more fit in the week and the wallet, `SHIFT_MAX` at most */ most?: number; /** a short shift: the hours it takes up */ short?: number }
export const SHIFT_MAX = 5;

export const groupOf = (s: PlanStep): Group => {
  if (s.do === 'go') return 'go';
  if (s.do === 'interact') return 'mischief';
  switch (s.action) {
    case 'work-shift': case 'apply-job': return 'work';
    case 'enrol': case 'take-class': return 'study';
    case 'buy-item': case 'sell-item': return 'shop';
    case 'deposit': case 'withdraw': case 'trade-asset': return 'money';
    case 'move-in': return 'home';
    case 'gig': return 'gigs';
    default: return 'here';
  }
};

/** The same step n times over. */
export const times = (s: PlanStep, n: number): PlanStep[] => Array.from({ length: n }, () => s);

/** The week as it stands: hours used and left, cash, and how it would end from here. */
export const nowOf = (state: GameState, who: string): PlanPreview => previewPlan(state, who, []);

/**
 * A second pass with a fat wallet finds the buys the player can't afford yet; previewPlan then flags them.
 * `at`: look at another place as if the player had just walked there.
 */
export function candidates(state: GameState, who: string, at = state.players.find((p) => p.id === who)!.location): Cand[] {
  const first: PlanStep[] = at === state.players.find((p) => p.id === who)!.location ? [] : [{ do: 'go', to: at }];
  const pv = previewPlan(state, who, first), plan = first;
  if (pv.steps.some((x) => x.fail)) return [];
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
  // a shift stays on the menu when the outfit for it is gone, so the player sees why
  if (me.job && IX.job.get(me.job)?.location === at) add({ do: 'action', action: 'work-shift' });

  // a treat with a weekly limit stays too, so the player sees why there's no more
  for (const id of loc?.shop ?? []) if (IX.item.get(id)?.limitPerWeek) add({ do: 'action', action: 'buy-item', arg: id });

  // every course taught here stays on the list until it is passed, so the player sees what comes next and what it takes
  for (const id of loc?.courses ?? []) if ((me.courses[id] ?? 0) < IX.course.get(id)!.classesNeeded) add({ do: 'action', action: loc!.enrolFee === undefined || me.enrolled.includes(id) ? 'take-class' : 'enrol', arg: id });

  // jobs here you wouldn't get go last: tapping one tells you why (the job centre has its board for that)
  if (at !== cfg.jobCentre) for (const j of [...IX.job.values()].filter((x) => x.location === at && x.id !== me.job).sort((a, b) => a.tier - b.tier)) add({ do: 'action', action: 'apply-job', arg: j.id });

  const all = out.map((step) => {
    const next = previewPlan(state, who, [...plan, step]);
    const last = next.steps[next.steps.length - 1];
    const cand: Cand = {
      key: JSON.stringify(step), step, group: groupOf(step),
      hours: last?.hours ?? 0, spend: pv.cashAfter - (last?.cashAfter ?? pv.cashAfter),
      ...(last?.fail ? { fail: last.fail } : {}),
      ...(last?.free ? { free: true } : {}),
      ...(last?.short ? { short: last.hours - last.travel } : {}),
      ...(step.do === 'action' && (step.action === 'work-shift' || (step.action === 'take-class' && !last?.fail)) && !last?.short ? { most: previewPlan(state, who, [...plan, ...times(step, SHIFT_MAX)]).steps.slice(plan.length).filter((x) => !x.fail && !x.short).length } : {}),
      ...(step.do === 'action' && ['deposit', 'withdraw', 'trade-asset'].includes(step.action) ? { qty: true } : {}),
    };
    return cand;
  }).filter((c) => !(c.fail === 'no-time' || c.fail === 'invalid'));
  // the courses sit together: what you can study now first, what is still locked after it
  const study = all.filter((c) => c.group === 'study'), first1 = all.findIndex((c) => c.group === 'study');
  const locked = (c: Cand) => Number(c.fail === 'unqualified'), noJob = (c: Cand) => !!c.fail && c.step.do === 'action' && c.step.action === 'apply-job';
  const sorted = first1 < 0 ? all : [...all.slice(0, first1), ...study.sort((a, b) => locked(a) - locked(b)), ...all.slice(first1).filter((c) => c.group !== 'study')];
  return [...sorted.filter((c) => !noJob(c)), ...sorted.filter(noJob)];
}

/** 0..10000 score of one goal for one player, asked of the engine (so no goal maths is duplicated here). */
export function goalPoints(state: GameState, who: string, goal: string): number {
  if (!state.config.core && state.players.find((p) => p.id === who)?.met.includes(goal)) return 10000;   // once met, met for good
  const alone: GameState = { ...state, players: state.players.map((p) => (p.id === who ? { ...p, goals: [goal], met: [] } : p)) };
  return scores(alone, content).find((r) => r.p === who)?.points ?? 0;
}

/** Is this goal in the bag? In the core game that means right now: it can be lost again. */
export const holdsGoal = (state: GameState, p: PlayerState, goal: string): boolean => (state.config.core ? goalPoints(state, p.id, goal) >= 10000 : p.met.includes(goal));
/** Core game: where a player stands on a goal, in its own unit: "$2,300 / $7,500", "23 / 40". */
export function levelOf(state: GameState, p: PlayerState, goal: string): { level: Level; now: number; need: number; text: string } | null {
  const c = IX.goal.get(goal)?.target[0];
  if (!c || !('level' in c)) return null;
  const per = c.level === 'education' ? EDU_PER_COURSE : 1;
  const now = levelValue(ixOf(content), state, p, c.level) * per, need = levelNeed(state, c.level) * per, f = c.level === 'money' ? money : String;
  return { level: c.level, now, need, text: `${f(now)} / ${f(need)}` };
}

/** From here down the week counts as nearly over, and the board says so. */
export const LAST_HOURS = 6;
export const nearlyDone = (pv: PlanPreview): boolean => pv.hoursUsed > 0 && pv.hoursLeft <= LAST_HOURS;
export interface Fit { at: string; here: boolean; hours: number; c: Cand }
/** Everything that takes time and still fits: where the player stands first, then the places in reach (the trip is in `hours`). */
export function whatFits(state: GameState, who: string): Fit[] {
  const pv = nowOf(state, who);
  if (pv.hoursLeft <= 0) return [];
  const at = state.players.find((p) => p.id === who)!.location;
  const useful = (c: Cand) => c.hours > 0 && !c.fail && c.step.do === 'action' && c.step.action !== 'apply-job';
  const seen = new Set<string>();
  const out: Fit[] = [];
  for (const loc of [at, ...[...IX.loc.keys()].filter((l) => l !== at)]) {
    const here = loc === at;
    const trip = here ? 0 : previewPlan(state, who, [{ do: 'go', to: loc }]).steps.at(-1);
    if (typeof trip === 'object' && (trip.fail || trip.travel >= pv.hoursLeft)) continue;
    for (const c of candidates(state, who, loc)) {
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
  /** Full sentence for the week sheet; `warn` when something needs doing before the week ends. */
  text: string; warn: boolean;
}
/** How the week ends for the player from here: fed or not, and whether next week starts burnt out. Dice, news and other players can still move the vibes. */
export function weekEnd(state: GameState, me: PlayerState, pv: PlanPreview, m: Mode): WeekEnd {
  const core = state.config.core;
  const o = pv.outlook, hungry = o.food === 'hungry', burnout = o.vibes < (core?.runDownBelow ?? state.config.burnoutThreshold);
  const fed = hungry
    ? t(m, `Nothing to eat: next week starts ${state.config.hungerHours} hours short.`)
    : o.food === 'fridge' ? `Fed from the fridge (${o.groceries} week${o.groceries === 1 ? '' : 's'} left).` : 'Fed.';
  const off = o.spoils ? ' Your groceries will spoil: no fridge.' : '';
  if (core) {
    const due = (IX.housing.get(me.housing)?.rent ?? 0) + (me.owed ?? 0), short = due - pv.cashAfter - me.stats.savings;
    const rent = short > 0 ? ` Rent is ${money(due)} and you're ${money(short)} short: the rest comes out of your wages.` : ` Rent: ${money(due)}.`;
    const rut = o.ruts?.length ? ` Stuck in a rut: ${o.ruts.map((r) => `${RUT_NAME[r.kind]} −${r.vibes}`).join(', ')}.` : '';
    const tired = burnout && !hungry ? t(m, ' You are running on empty: that can end at the doctor\'s. Get some rest.') : '';
    return { food: hungry ? 'HUNGRY' : 'FED', hungry, vibes: o.vibes, burnout, text: `${fed}${off}${rent}${rut} Happiness ends the week at about ${o.vibes}.${tired}`, warn: hungry || burnout || o.spoils || short > 0 };
  }
  const low = burnout ? ` Burnout next week: everything takes twice as long. Rest or have some fun to stay at ${state.config.burnoutThreshold} or more.` : '';
  return { food: hungry ? 'HUNGRY' : 'FED', hungry, vibes: o.vibes, burnout, text: `${fed}${off} Happiness ends the week at about ${o.vibes}.${low}`, warn: hungry || burnout || o.spoils };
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
  /** they have been hit by this player already: one sabotage per player a week */
  already?: boolean;
}
/** Every sabotage × every other seat, as the next thing to do. */
export function mischief(state: GameState, who: string): Mischief[] {
  const me = state.players.find((p) => p.id === who)!;
  const out: Mischief[] = [];
  for (const it of IX.inter.values()) {
    if (it.kind !== 'sabotage') continue;
    for (const t of state.players) {
      if (t.id === who) continue;
      const step: PlanStep = { do: 'interact', interaction: it.id, target: t.id };
      const next = previewPlan(state, who, [step]);
      const last = next.steps[next.steps.length - 1];
      if (!last || last.fail === 'invalid') continue;
      const blockedBy = it.counteredBy && t.items.some((i) => i.id === it.counteredBy) ? it.counteredBy : undefined;
      out.push({ it, target: t.id, step, hours: last.hours, travel: last.travel, spend: me.stats.cash - last.cashAfter, ...(last.fail ? { fail: last.fail } : {}), ...(blockedBy ? { blockedBy } : {}), ...((me.used[`@hit:${t.id}`] ?? 0) > 0 ? { already: true } : {}) });
    }
  }
  return out;
}
