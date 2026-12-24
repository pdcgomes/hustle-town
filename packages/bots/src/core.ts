import type { Condition, Content, CourseDef, HousingDef, JobDef } from '@hustle/content';
import { apply, holdsAll, ixOf, jobNeeds, rng, travelHours, type GameState, type PlanStep, type PlayerState, ruts } from '@hustle/engine';

/**
 * Bots for the core game. One planner, two temperaments: `sharp` studies toward better pay, keeps the rent and a meal covered and
 * lines all four goals up for the same week; `easy` dithers, skips meals now and then and changes jobs late.
 * It plays the week forward on a copy through the real engine, so a plan only holds steps that work.
 */
export function planCore(state: GameState, id: string, easy: boolean, c: Content): PlanStep[] {
  const core = state.config.core!;
  const ix = ixOf(c);
  let s: GameState = { ...state, mode: 'simultaneous', pending: { plans: {}, deals: [] } };
  const plan: PlanStep[] = [];
  const me = (): PlayerState => s.players.find((p) => p.id === id) as PlayerState;
  const left = (): number => me().hours - me().clock;
  const dice = rng(state.seed, '', state.week, 'core-bot', id);
  const pct = (n: number): boolean => dice.next() % 100 < n;
  const go = (step: PlanStep): boolean => {
    if (plan.length >= 60) return false;
    const r = apply(s, { t: 'act', p: id, step, salt: '0000000000000000' }, c);
    if (r.events.some((e) => e.e === 'step-failed' || e.e === 'cmd-rejected')) return false;
    s = r.state; plan.push(step);
    return true;
  };
  const act = (action: string, arg?: string): boolean => go({ do: 'action', action, ...(arg ? { arg } : {}) });
  const has = (item: string): boolean => me().items.some((i) => i.id === item && (i.weeksLeft === undefined || i.weeksLeft > state.config.wearWarnWeeks));
  const near = (loc: string): number => (loc === me().location ? 0 : travelHours(ix, s, me(), loc));
  const passed = (k: string): boolean => (me().courses[k] ?? 0) >= (ix.course.get(k)?.classesNeeded ?? 0);
  const nPassed = (): number => c.courses.filter((k) => passed(k.id)).length;
  const pay = (j: JobDef): number => j.wage * (j.paidHours ?? j.shiftHours);
  const outfitOf = (j: JobDef): string | undefined => { const r = j.requires.find((x) => 'hasItem' in x) as { hasItem: string } | undefined; return r?.hasItem; };
  const price = (i: string): number => ix.item.get(i)?.price ?? 0;
  const rent = ix.housing.get(me().housing)?.rent ?? 0; // of the home the week started in
  const homeVibes = (): number => (ix.housing.get(me().housing)?.vibesPerWeek ?? 0) + me().items.reduce((a, i) => a + (ix.item.get(i.id)?.passive?.vibesPerWeek ?? 0), 0)
    - ruts(ix, s, me()).reduce((a, r) => a + r.vibes, 0);
  const fridge = (): boolean => me().items.some((i) => ix.item.get(i.id)?.keepsFood);
  const covered = (): boolean => me().ate || (fridge() && me().groceries > 0);
  const meals = c.items.filter((i) => i.consumable?.effects.some((e) => 'eat' in e)).sort((a, b) => a.price - b.price);
  const bills = (): number => rent + (me().owed ?? 0) + (covered() ? 0 : meals[0]!.price) + 60;
  const g = core.goals;
  const money = (): number => me().stats.cash + me().stats.savings - (me().owed ?? 0);
  if (easy) { /* a slow start to the week */ const idle = dice.next() % 9; s = { ...s, players: s.players.map((p) => (p.id === id ? { ...p, hours: Math.max(0, p.hours - idle) } : p)) }; }

  // ---- a (better) job
  const free = (j: JobDef): boolean => (s.jobs[j.id]?.filled.length ?? 0) < j.openings;
  /** The cheapest home that is good enough for this job; nothing when the one they have will do. */
  const moveFor = (j: JobDef): HousingDef | undefined => {
    const need = core.address?.[j.tier] ?? 0;
    return (ix.housing.get(me().housing)?.tier ?? 0) >= need ? undefined : c.housing.filter((h) => h.tier >= need).sort((a, b) => a.deposit - b.deposit)[0];
  };
  const canHave = (j: JobDef): boolean => {
    const fit = outfitOf(j), home = moveFor(j), dear = (fit && !has(fit) ? price(fit) : 0) + (home ? home.deposit + home.rent - rent : 0);
    return holdsAll(ix, s, me(), j.requires.filter((r) => !('hasItem' in r)) as Condition[]) && free(j) && (!dear || me().stats.cash >= dear + (me().job ? bills() : 0));
  };
  const seek = (): void => {
    const now = me().job ? ix.job.get(me().job!) : undefined;
    const better = c.jobs.filter((j) => j.id !== me().job && canHave(j) && pay(j) >= (now ? pay(now) * (easy ? 1.45 : 1.15) : 0))
      .sort((a, b) => pay(b) - pay(a) - (near(b.location) - near(a.location)) * 4);
    if (now && easy && pct(50)) return;
    for (const j of better.slice(0, 3)) {
      const fit = outfitOf(j), home = moveFor(j);
      if (home && (left() < 8 + core.applyHours || !act('move-in', home.id))) continue; // a new address is only worth it with time left to apply
      if (fit && !has(fit) && !act('buy-item', fit)) continue;
      if (act('apply-job', j.id)) return;
    }
  };
  const eat = (): void => {
    if (covered()) return;
    const cash = me().stats.cash, p = me();
    if (!fridge() && cash > (easy ? 150 : 0) + price('mini-fridge') + price('groceries-big') + rent + 100) act('buy-item', 'mini-fridge');
    if (fridge() && p.groceries === 0 && (cash >= price('groceries-big') + 40 ? act('buy-item', 'groceries-big') : cash >= price('groceries-small') && act('buy-item', 'groceries-small'))) return;
    if (p.location === 'burger-bunker' && !easy && act('scarf-staff-meal')) return;
    const fancy = meals.filter((m) => m.price <= cash / 6).pop();
    if (fancy && act('buy-item', fancy.id)) return;
    act('buy-item', meals[0]!.id);
  };
  const dress = (): void => { const j = me().job ? ix.job.get(me().job!) : undefined, fit = j && outfitOf(j); if (fit && !has(fit) && me().stats.cash >= price(fit)) act('buy-item', fit); };

  // ---- what to study: the open course that leads to the best pay soonest
  const path = (k: string): string[] => { // courses still to pass, k included
    const d = ix.course.get(k) as CourseDef, out: string[] = [];
    for (const r of d.requires ?? []) if ('completedCourse' in r && !passed(r.completedCourse)) out.push(...path(r.completedCourse));
    return [...new Set([...out, k])];
  };
  const nextCourse = (): string | undefined => {
    let best: { k: string; v: number } | undefined;
    const need = Math.max(0, g.education - nPassed());
    const mine = me().job ? pay(ix.job.get(me().job!)!) : 0;
    for (const j of c.jobs) {
      const want = [...new Set(j.requires.flatMap((r) => ('completedCourse' in r ? path(r.completedCourse) : [])).filter((k) => !passed(k)))];
      if (!want.length || (want.length > need && need < 1) || pay(j) <= mine || !free(j)) continue;
      const wait = j.requires.reduce((a, r) => ('stat' in r && r.gte ? Math.max(a, r.gte - (me().stats[r.stat as 'experience'] ?? 0)) : a), 0);
      const v = (pay(j) - mine) / (want.length + 0.6 + wait / 8) - (want.length > need ? 40 : 0);
      if (!best || v > best.v) best = { k: want[0]!, v };
    }
    if (best) return best.k;
    if (need > 0) return c.courses.filter((k) => !passed(k.id) && path(k.id).length === 1).sort((a, b) => (me().courses[b.id] ?? 0) - (me().courses[a.id] ?? 0) || near(a.location) - near(b.location))[0]?.id;
    return undefined;
  };
  const begun = (): string | undefined => c.courses.find((k) => (me().courses[k.id] ?? 0) > 0 && !passed(k.id))?.id;
  let courseNow = begun() ?? nextCourse();
  const study = (hours: number): void => {
    while (courseNow && hours > 0) {
      const k = courseNow;
      if (!me().enrolled.includes(k) && (me().stats.cash < (ix.loc.get(ix.course.get(k)!.location)?.enrolFee ?? 0) + (me().job ? 0 : 40) || !act('enrol', k))) return;
      if (!act('take-class', k)) return;
      hours -= ix.course.get(k)!.classHours;
      if (passed(k)) { courseNow = nPassed() < g.education || !me().job || pay(ix.job.get(me().job!)!) < 240 ? nextCourse() : undefined; if (!me().job || !easy) seek(); }
    }
  };
  const work = (n: number): void => { for (let i = 0; i < n; i++) if (!act('work-shift')) return; };

  // ---- rest: enough to stay well, or enough to finish
  const rests = (): { id: string; at: string; hours: number; cost: number; v: number }[] => c.locations.flatMap((l) => l.actions.filter((a) => a.tags?.includes('rest') && a.effects.length === 1 && 'stat' in a.effects[0]!)
    .map((a) => ({ id: a.id, at: l.id, hours: a.hours, cost: a.cost ?? 0, v: (a.effects[0] as { add: number }).add })));
  /** Rest until the week would still end on `target` vibes with every hour left after it spent working. */
  const rest = (target: number, keep: number): void => {
    const hourly = me().job ? pay(ix.job.get(me().job!)!) / 6 : 10;
    for (let i = 0; i < 9 && me().stats.vibes + homeVibes() - Math.ceil(left() / 6) < target; i++) {
      const opts = rests().filter((r) => me().stats.cash - r.cost >= keep).map((r) => ({ r, cost: ((r.hours + near(r.at)) * hourly + r.cost) / r.v })).sort((a, b) => a.cost - b.cost);
      if (!opts.some(({ r }) => act(r.id))) return;
    }
  };

  // ---- the week
  const forgets = easy && pct(12);
  const others = [money() >= g.money * 0.86, nPassed() >= g.education, !!me().job && (me().stats.reliability ?? 0) >= g.career - 4].filter(Boolean).length;
  const closing = others === 3;
  if (!me().job) seek();
  dress();
  if (me().job && !easy) seek(); else if (me().job && pct(60)) seek();
  const j = me().job ? ix.job.get(me().job!) : undefined;
  const wage = j ? pay(j) : 80;
  if (!forgets && me().stats.cash >= meals[0]!.price && (easy || near('burger-bunker') <= 3 || !j)) eat();
  const wantShifts = (): number => {
    const income = Math.ceil(Math.max(0, bills() + (courseNow && !me().enrolled.includes(courseNow) ? 125 : 0) - me().stats.cash) / wage);
    const steady = (me().stats.reliability ?? 0) < g.career + 4 ? 4 : 3;
    return Math.max(steady, income) + (easy ? (dice.next() % 3) - 1 : 0);
  };
  const studying = !!courseNow && (nPassed() < g.education || wage < 240);
  const calm = closing || me().met.includes('core-vibes') ? g.vibes + 1 : easy ? 8 : 13;
  if (studying && ix.course.get(courseNow!)!.location === me().location && me().stats.cash > meals[0]!.price + 125) { const n = wantShifts(); study(Math.max(0, left() - n * 6 - 8)); work(n); }
  else if (studying) { work(wantShifts()); if (!forgets) eat(); if (!closing) rest(calm, rent); study(left() - 1); }
  if (!forgets) eat();
  // somewhere nicer to live, when the wage carries it and there is time for it to pay back
  if ((!easy || pct(30)) && !closing && left() > 14) {
    const now = ix.housing.get(me().housing)!, stuck = ruts(ix, s, me()).find((r) => r.kind === 'home')!, rule = core.rut?.home;
    const drag = now.id === ix.tier1.id && rule && (stuck.vibes || stuck.soon) ? rule.vibes : 0; // a point of happiness is about an hour of rest
    const weeks = Math.min(8, (g.money * 0.9 - money()) / (wage * 4));
    const worth = (h: HousingDef): number => ((h.vibesPerWeek - now.vibesPerWeek + drag) * wage / 6 - (h.rent - now.rent)) * weeks - h.deposit;
    const best = c.housing.filter((h) => h.id !== now.id && !h.equity && me().stats.cash > h.deposit + h.rent + bills() - rent).sort((a, b) => worth(b) - worth(a))[0];
    if (best && worth(best) > 0) act('move-in', best.id);
  }
  // things that make home nicer, once there is money to spare
  if (!easy || pct(40)) for (const i of ['gym-pass', 'noise-cancelling-headphones', 'espresso-machine', 'hot-tub'])
    if (!me().items.some((x) => x.id === i) && me().stats.cash > price(i) * 2.5 + bills() && me().stats.vibes + homeVibes() < g.vibes + 5 && left() > 8) act('buy-item', i);
  const spare = closing ? Math.max(rent + 60, g.money * 0.9) : rent + 60;
  rest(calm, closing || !studying ? spare : rent);
  while (left() > 0 && act('work-shift')) { /* the rest of the week pays */ }
  if (!forgets && !covered()) eat();
  return plan;
}
