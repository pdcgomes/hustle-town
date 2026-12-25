// Content lookups and the small amount of client-side copy. Every new string has a spicy and a mild reading.
import { content as C } from '@hustle/content';
import { headStartFor } from '@hustle/engine';
import type { ActionDef, Condition, CoreRules, JobDef, Level, Rut, Effect, EventDef, HeadStart, Modifiers, Txt } from '@hustle/content';
import type { GameState, PlanStep, PlayerState } from '@hustle/engine';

export type Mode = 'spicy' | 'mild';

export const tx = (x: Txt | undefined, m: Mode): string => (x ? (m === 'mild' ? x.mild ?? x.spicy : x.spicy) : '');
/** Client copy: `t(mode, spicy, mild?)`; mild falls back to spicy when the line has no innuendo. */
export const t = (m: Mode, spicy: string, mild?: string): string => (m === 'mild' ? mild ?? spicy : spicy);
export const fill = (s: string, vars: Record<string, string>): string => s.replace(/\{(\w+)\}/g, (all, k: string) => vars[k] ?? all);

export const money = (n: number): string => {
  const s = Math.abs(Math.trunc(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${n < 0 ? '-' : ''}$${s}`;
};
export const signed = (n: number): string => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`;

const idx = <T extends { id: string }>(l: T[]): Map<string, T> => new Map(l.map((x) => [x.id, x]));
const actions = new Map<string, { a: ActionDef; at: string }>();
for (const l of C.locations) for (const a of l.actions) actions.set(a.id, { a, at: l.id });
export const IX = {
  loc: idx(C.locations), job: idx(C.jobs), gig: idx(C.gigs), course: idx(C.courses), item: idx(C.items),
  housing: idx(C.housing), asset: idx(C.assets), event: idx(C.events), goal: idx(C.goals), inter: idx(C.interactions),
  action: actions,
};
export const cfg = C.config;
/** The core game's rules, when they are on (docs/design/core-first.md). */
export const CORE = C.config.core;
/** Deals and sabotage exist in this game. */
export const SOCIAL = C.interactions.length > 0;
/** What a full shift pays before anything is taken off. */
export const shiftPay = (j: JobDef): number => j.wage * (j.paidHours ?? j.shiftHours);
/** "$80 a shift" in the core game, "$10/h" in the full one. */
export const payText = (j: JobDef): string => (CORE ? `${money(shiftPay(j))} a shift` : `${money(j.wage)}/h`);

export const locName = (id: string, m: Mode): string => tx(IX.loc.get(id)?.name, m) || id;
export const jobTitle = (id: string, m: Mode): string => tx(IX.job.get(id)?.title, m) || id;
export const itemName = (id: string, m: Mode): string => tx(IX.item.get(id)?.name, m) || id;
export const courseName = (id: string, m: Mode): string => tx(IX.course.get(id)?.name, m) || id;
export const housingName = (id: string, m: Mode): string => tx(IX.housing.get(id)?.name, m) || id;
export const assetName = (id: string, m: Mode): string => tx(IX.asset.get(id)?.name, m) || id;
export const goalName = (id: string, m: Mode): string => tx(IX.goal.get(id)?.name, m) || id;

const STAT_NAME: Record<string, string> = {
  cash: 'Cash', savings: 'Savings', vibes: 'Happiness', clout: 'Clout', experience: 'Experience', reliability: 'Reliability',
  education: 'Courses done', career: 'Career tier', netWorth: 'Net worth',
};
export const LEVEL_NAME: Record<Level, string> = { money: 'Money', vibes: 'Happiness', education: 'Education', career: 'Career' };
/** Players see education as a score next to happiness and career: every course passed is worth this much. The rules still count courses. */
export const EDU_PER_COURSE = 10;
/** Why a rut hurts, for the report and the week sheet. */
export const RUT_NAME: Record<Rut, string> = { home: "still at Mum's", job: 'same basic job', meals: 'living on takeaway' };
export const statName = (s: string): string => STAT_NAME[s] ?? s;

/** What a home of this tier or better is called when a job asks for one. */
export const homeNeed = (tier: number): string => (tier <= 2 ? 'A place of your own' : tier === 3 ? 'A studio or better' : `Home tier ${tier} or better`);
export function describeCond(c: Condition, m: Mode): string {
  if ('stat' in c) {
    const isMoney = ['cash', 'savings', 'netWorth'].includes(c.stat);
    const f = (n: number) => (isMoney ? money(n) : String(n));
    if (c.gte !== undefined && c.lte !== undefined) return `${statName(c.stat)} ${f(c.gte)}–${f(c.lte)}`;
    if (c.gte !== undefined) return `${statName(c.stat)} ${f(c.gte)}+`;
    return `${statName(c.stat)} at most ${f(c.lte ?? 0)}`;
  }
  if ('level' in c) return LEVEL_NAME[c.level];
  if ('hasItem' in c) return `Own ${itemName(c.hasItem, m)}`;
  if ('lacksItem' in c) return `Don't own ${itemName(c.lacksItem, m)}`;
  if ('completedCourse' in c) return `Finish ${courseName(c.completedCourse, m)}`;
  if ('housingTierGte' in c) {
    return homeNeed(c.housingTierGte);
  }
  if ('housingIs' in c) return `Live in ${housingName(c.housingIs, m)}`;
  if ('flag' in c) return c.is === false ? `Not "${c.flag}"` : `Has "${c.flag}"`;
  if ('did' in c) return `${tx(IX.action.get(c.did)?.a.label, m) || c.did}, ${c.times} times`;
  if ('any' in c) return c.any.map((x) => describeCond(x, m)).join(' or ');
  return c.all.map((x) => describeCond(x, m)).join(' and ');
}
export const describeConds = (cs: Condition[] | undefined, m: Mode): string => (cs ?? []).map((c) => describeCond(c, m)).join(', ');

export function describeMods(mod: Modifiers, m: Mode): string {
  const out: string[] = [];
  const sg = (n: number) => `${n > 0 ? '+' : ''}${n}%`;
  if (mod.rentPct) out.push(`Rent ${sg(mod.rentPct)}`);
  if (mod.wagePct) out.push(`${mod.wageJobs ? mod.wageJobs.map((j) => jobTitle(j, m)).join(', ') : 'Shift'} pay ${sg(mod.wagePct)}`);
  if (mod.gigPayPct) out.push(`Gig pay ${sg(mod.gigPayPct)}`);
  if (mod.gigsOff) out.push('Gigs are off');
  if (mod.closed?.length) out.push(`Closed: ${mod.closed.map((l) => locName(l, m)).join(', ')}`);
  if (mod.blockedTags?.length) out.push(`No ${mod.blockedTags.join('/')} actions`);
  if (mod.hoursDelta) out.push(`${signed(mod.hoursDelta)} hours a week`);
  if (mod.vibesPerWeek) out.push(`${signed(mod.vibesPerWeek)} happiness a week`);
  return out.join(' · ');
}

const WHY: Record<string, string> = {
  invalid: "That didn't make sense here", closed: 'Closed', limit: 'Weekly limit hit', unqualified: 'Not qualified', 'not-enrolled': 'Enrol first',
  'job-full': 'No openings', broke: "Can't afford it", 'no-time': 'Out of hours',
};
export const whyText = (why: string): string => WHY[why] ?? why;
/** The same, for one step of one player: a shift they are employed for can only be "unqualified" for want of the outfit. */
export const failText = (why: string, step?: PlanStep, p?: PlayerState): string =>
  why === 'unqualified' && step?.do === 'action' && step.action === 'work-shift' ? (p?.job ? 'Needs a work outfit' : 'No job here') : whyText(why);

/** What a purchase does for you, when its name doesn't say: "meal, +3 happiness", "2 weeks of food". */
export function buyNote(step: PlanStep, p: PlayerState, m: Mode = 'mild', core?: CoreRules): string {
  if (core && step.do === 'action' && step.action === 'move-in') {
    const h = IX.housing.get(step.arg ?? '');
    if (!h) return '';
    const best = Math.max(0, ...Object.entries(core.address ?? {}).filter(([, need]) => h.tier >= need).map(([tier]) => Number(tier)));
    const top = Math.max(0, ...Object.keys(core.address ?? {}).map(Number));
    return `${p.stats.cash < h.deposit ? `${money(h.deposit)} up front, ` : ''}${money(h.rent)} a week, ${signed(h.vibesPerWeek)} happiness${!best ? '' : best === top ? ', good for any job' : `, good up to tier ${best} jobs`}`;
  }
  const k = step.do === 'action' && (step.action === 'take-class' || step.action === 'enrol') ? IX.course.get(step.arg ?? '') : undefined;
  if (k) {
    const miss = (k.requires ?? []).flatMap((c) => ('completedCourse' in c ? ((p.courses[c.completedCourse] ?? 0) < (IX.course.get(c.completedCourse)?.classesNeeded ?? 1) ? [courseName(c.completedCourse, m)] : []) : 'stat' in c && c.stat === 'experience' && p.stats.experience < (c.gte ?? 0) ? [`${c.gte} experience`] : []));
    if (miss.length) return `needs ${miss.join(' and ')}`;
    return step.do === 'action' && step.action === 'enrol' ? `then ${k.classesNeeded} ${k.cost ? `modules at ${money(k.cost)}` : `free modules${core ? `, +${EDU_PER_COURSE} education` : ''}`}` : `module ${(p.courses[k.id] ?? 0) + 1} of ${k.classesNeeded}`;
  }
  const it = step.do === 'action' && step.action === 'buy-item' ? IX.item.get(step.arg ?? '') : undefined;
  if (!it) return '';
  if (it.keepsFood) return 'keeps groceries fresh';
  if (it.category === 'outfit' && it.lastsWeeks) return `lasts ${it.lastsWeeks} weeks`;
  const bits: string[] = [];
  if (it.limitPerWeek) {
    const left = it.limitPerWeek - (p.used[`@buy:${it.id}`] ?? 0);
    if (left <= 0) return `${it.limitPerWeek} a week, you've had them`;
    bits.push(...(it.consumable?.effects ?? []).flatMap((e) => ('stat' in e && e.stat === 'vibes' ? [`${signed(e.add)} happiness`] : [])), `${left} left this week`);
  }
  for (const e of it.consumable?.effects ?? []) {
    if ('eat' in e) bits.push(e.eat ? `meal, ${signed(e.eat)} happiness` : 'meal');
    if ('groceries' in e) bits.push(`${e.groceries} weeks of food${p.items.some((x) => IX.item.get(x.id)?.keepsFood) ? '' : ', needs a fridge'}`);
  }
  return bits.join(', ');
}

/** One-line label for a plan step (also used in the story log). */
export function stepLabel(step: PlanStep, m: Mode, names: (id: string) => string = (id) => id, short?: number): string {
  if (step.do === 'go') return `Go to ${locName(step.to, m)}`;
  if (step.do === 'interact') return `${tx(IX.inter.get(step.interaction)?.label, m)} (${names(step.target)})`;
  const arg = step.arg ?? '';
  switch (step.action) {
    case 'work-shift': return short ? `Work ${short} hour${short === 1 ? '' : 's'}` : 'Work a shift';
    case 'apply-job': return `Apply: ${jobTitle(arg, m)}`;
    case 'enrol': return `Enrol: ${courseName(arg, m)}`;
    case 'take-class': return courseName(arg, m);
    case 'buy-item': return `Buy ${itemName(arg, m)}`;
    case 'sell-item': return `Pawn ${itemName(arg, m)}`;
    case 'deposit': return `Deposit ${money(step.qty ?? 0)}`;
    case 'withdraw': return `Withdraw ${money(step.qty ?? 0)}`;
    case 'trade-asset': return (step.qty ?? 0) >= 0 ? `Buy ${step.qty} ${assetName(arg, m)}` : `Sell ${-(step.qty ?? 0)} ${assetName(arg, m)}`;
    case 'move-in': return `Move to ${housingName(arg, m)}`;
    case 'gig': return `Gig: ${tx(IX.gig.get(arg)?.label, m)}`;
    default: return tx(IX.action.get(step.action)?.a.label, m) || step.action;
  }
}

const ARG_TAG: Record<string, string> = {
  'apply-job': 'job', enrol: 'course', 'take-class': 'course', 'buy-item': 'item', 'sell-item': 'item', 'move-in': 'housing', gig: 'gig', 'trade-asset': 'asset',
};
/** Reference tag for a step: `action:work-shift job:barista`. */
export function stepRef(step: PlanStep): string {
  if (step.do === 'go') return `go to:${step.to}`;
  if (step.do === 'interact') return `interact:${step.interaction} target:${step.target}`;
  return `action:${step.action}${step.arg ? ` ${ARG_TAG[step.action] ?? 'arg'}:${step.arg}` : ''}`;
}

export function eventText(e: EventDef, m: Mode): { head: string; body: string } {
  return { head: tx(e.headline, m), body: tx(e.body, m) };
}

export const playerName = (s: GameState, id: string): string => s.players.find((p) => p.id === id)?.name ?? id;

/** "$1,500, +250 clout, 2 free modules" for a head-start grant. */
export function describeGrant(g: { cash?: number; vibes?: number; clout?: number; experience?: number; freeClasses?: number; courses?: string[] }, mode: Mode = 'mild'): string {
  const bits: string[] = [];
  if (g.cash) bits.push(money(g.cash));
  if (g.vibes) bits.push(`+${g.vibes} happiness`);
  if (g.clout) bits.push(`+${g.clout} clout`);
  if (g.experience) bits.push(`+${g.experience} XP`);
  if (g.freeClasses) bits.push(`${g.freeClasses} free module${g.freeClasses > 1 ? 's' : ''}`);
  if (g.courses?.length) bits.push(`${g.courses.length} course${g.courses.length > 1 ? 's' : ''} already passed (${g.courses.map((c) => tx(IX.course.get(c)?.name, mode)).join(', ')})`);
  return bits.join(', ');
}
/** Head start a goal gives in this game. */
export const headStartOf = (s: GameState, goal: string): HeadStart => { const g = IX.goal.get(goal); return g ? headStartFor(s.config, g) : {}; };

/** "+130 clout, −2 vibes, +$45" for the plain stat effects of an interaction (dice and items don't occur in them). */
export function effectBits(effects: Effect[]): string {
  const bits: string[] = [];
  for (const e of effects) {
    if (!('stat' in e) || e.add === 0) continue;
    bits.push(e.stat === 'cash' || e.stat === 'savings' ? `${e.add > 0 ? '+' : '−'}${money(Math.abs(e.add))}` : `${signed(e.add)} ${statName(e.stat).toLowerCase()}`);
  }
  return bits.join(', ') || 'nothing';
}
