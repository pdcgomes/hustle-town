import type { Content } from '@hustle/content';
import { previewPlan, type GameState, type PlanStep, type PlayerState } from '@hustle/engine';
import { bix, closure, discount, holdsAll, travel, viewOf, worth, type BIx, type V } from './util';

/** Strategy knobs (the same ones tools/econ/model.py uses). A "level" or a "persona" is just a Params recipe. */
export interface Params {
  jobPref: 'wage' | 'tier' | 'none';
  maxShifts: number; minShifts: number;
  study: 'none' | 'career' | 'edu' | 'mixed' | 'list';
  studyHrs: number;
  courses: string[];          // priority list (prerequisites are added)
  posts: number; selfies: boolean; sponsor: boolean;
  gig: boolean;
  shop: string[];             // buy when affordable
  invest?: { asset: string; frac: number };
  bank?: number; bankFrom?: number;   // deposit cash above this (week ≥ bankFrom)
  house: number; houseForce: boolean; rentFrac: number;
  vmin: number; reserve: number; reckless: boolean;
  prune: boolean;             // remove steps previewPlan says would fail
  /** Eating: `smart` buys a fridge and stocks it when that pays, `counter` lives on takeaway, `none` forgets. */
  food: 'smart' | 'counter' | 'none';
  /** Actions a life goal counts, and how many are still missing. */
  practise: { id: string; left: number }[];
  /** Career tier a life goal asks for: from tier 3 on, study only for jobs that reach it. */
  wantTier?: number;
  idle?: number;              // hours deliberately left unused (easy bots)
}
export const DEFAULTS: Params = {
  jobPref: 'wage', maxShifts: 5, minShifts: 0, study: 'none', studyHrs: 0, courses: [], posts: 0, selfies: false, sponsor: true,
  gig: false, shop: [], house: 1, houseForce: false, rentFrac: 0.35, vmin: 40, reserve: 100, reckless: false, prune: true, food: 'smart', practise: [],
};

interface Rest { loc: string; id: string; hours: number; cost: number; vibes: number; limit: number; requires?: import('@hustle/content').Condition[] }
interface Static {
  jobs: { j: import('@hustle/content').JobDef; items: string[]; rest: import('@hustle/content').Condition[] }[];
  rests: Rest[];
  gigs: { g: import('@hustle/content').GigDef; rate: number }[];
  meals: { id: string; at: string; price: number; vibes: number }[];      // cheapest first
  groceries: { id: string; at: string; price: number; weeks: number }[];   // biggest first
  fridge?: { id: string; at: string; price: number };
}
const statics = new WeakMap<Content, Static>();
function staticOf(c: Content): Static {
  const hit = statics.get(c);
  if (hit) return hit;
  const jobs = c.jobs.map((j) => ({
    j, items: j.requires.flatMap((r) => ('hasItem' in r ? [r.hasItem] : [])), rest: j.requires.filter((r) => !('hasItem' in r)),
  }));
  const rests: Rest[] = [];
  for (const l of c.locations) for (const a of l.actions) {
    const vb = a.effects.reduce((x, e) => x + ('stat' in e && e.stat === 'vibes' ? e.add : 0), 0);
    if (vb > 0) rests.push({ loc: l.id, id: a.id, hours: a.hours, cost: a.cost ?? 0, vibes: vb, limit: a.limitPerWeek ?? 99, ...(a.requires ? { requires: a.requires } : {}) });
  }
  const gigs = c.gigs.map((g) => {
    const tw = g.surge.reduce((a, x) => a + x.weight, 0);
    return { g, rate: g.surge.reduce((a, x) => a + (x.weight * g.basePay * x.pct) / 100, 0) / (tw || 1) / g.hours };
  }).sort((a, b) => b.rate - a.rate);
  const shop = c.locations.flatMap((l) => (l.shop ?? []).map((i) => ({ at: l.id, d: c.items.find((x) => x.id === i)! })));
  const sum = (d: import('@hustle/content').ItemDef, k: 'eat' | 'groceries') => (d.consumable?.effects ?? []).reduce((a, e) => a + (k in e ? (e as Record<string, number>)[k]! : 0), 0);
  const meals = shop.filter(({ d }) => d.consumable?.effects.some((e) => 'eat' in e)).map(({ at, d }) => ({ id: d.id, at, price: d.price, vibes: sum(d, 'eat') })).sort((a, b) => a.price - b.price);
  const groceries = shop.filter(({ d }) => sum(d, 'groceries') > 0).map(({ at, d }) => ({ id: d.id, at, price: d.price, weeks: sum(d, 'groceries') })).sort((a, b) => b.weeks - a.weeks);
  const fr = shop.filter(({ d }) => d.keepsFood).sort((a, b) => a.d.price - b.d.price)[0];
  const st: Static = { jobs, rests, gigs, meals, groceries, ...(fr ? { fridge: { id: fr.d.id, at: fr.at, price: fr.d.price } } : {}) };
  statics.set(c, st);
  return st;
}

/** Cash a bot keeps after its first fridge and shop. */
const FRIDGE_SPARE = 150;

interface Task { loc: string; pri: number; steps: PlanStep[]; hours: number }
const act = (action: string, arg?: string, qty?: number, at?: string): PlanStep => ({ do: 'action', action, ...(at ? { at } : {}), ...(arg ? { arg } : {}), ...(qty !== undefined ? { qty } : {}) });

/** Visit locations nearest-first (ring distance), tasks at a location by priority. */
function sweep(ix: BIx, s: GameState, disc: number, from: string, tasks: Task[]): Task[] {
  const left = [...tasks], out: Task[] = [];
  let at = from;
  while (left.length) {
    let best = left[0]!.loc, bt = Infinity;
    for (const t of left) {
      const d = travel(ix, s, disc, at, t.loc) * 100 + t.pri;
      if (d < bt) { bt = d; best = t.loc; }
    }
    const here = left.filter((t) => t.loc === best).sort((a, b) => a.pri - b.pri);
    for (const t of here) left.splice(left.indexOf(t), 1);
    out.push(...here);
    at = best;
  }
  return out;
}

export function planKernel(s: GameState, me: PlayerState, P: Params, c: Content): PlanStep[] {
  const ix = bix(c);
  const st = staticOf(c);
  const v = viewOf(ix, me);
  const H = Math.max(0, me.hours - (P.idle ?? 0));
  const bp = s.config.burnoutHoursPct;
  const wk = (h: number) => (me.burnout && h > 0 ? Math.floor((h * bp + 99) / 100) : h);
  const weeksLeft = s.config.maxWeeks - s.week + 1;
  const home = ix.housing.get(v.housing)!;
  let budget = v.cash - (P.reserve + 2 * home.rent);
  const reserve = P.reserve + 2 * home.rent;
  const held = v.job ? ix.job.get(v.job) : undefined;
  // a job whose outfit is gone and out of reach pays nothing: look for another
  const outfits = (held ? st.jobs.find((x) => x.j.id === held.id)!.items : []).filter((i) => ix.item.get(i)?.category === 'outfit');
  const needOutfit = outfits.filter((i) => (me.items.find((x) => x.id === i)?.weeksLeft ?? (v.items.has(i) ? 99 : 0)) <= 1);
  const cur = needOutfit.some((i) => !v.items.has(i) && (ix.item.get(i)?.price ?? 1e9) > v.cash) ? undefined : held;
  const wageEff = cur?.wage ?? 12;
  const errands: Task[] = [];
  const proj: V = { ...v, items: new Set(v.items), done: new Set(v.done) };
  let hoursFixed = 0;

  // --- food: the fridge first, then a big shop, else a meal at the counter (it may dip into the reserve: hunger costs more)
  let mealVibes = 0;
  const fridge = me.items.some((i) => ix.item.get(i.id)?.keepsFood);
  if (P.food !== 'none' && !(fridge && me.groceries > 0)) {
    const last = s.config.maxWeeks - s.week + 1;
    const buys: string[] = [];
    let cash = v.cash - (fridge ? 0 : st.fridge?.price ?? 1e9), room = Math.min(s.config.foodWeeks, last);
    if (P.food === 'smart' && (fridge || last >= 5)) for (const g of st.groceries) while (g.weeks <= Math.max(room, last < 2 ? 0 : 2) && g.price <= cash && room > 0) { buys.push(g.id); cash -= g.price; room -= g.weeks; }
    if (buys.length && (fridge || cash >= FRIDGE_SPARE)) {
      const steps = [...(fridge ? [] : [act('buy-item', st.fridge!.id)]), ...buys.map((i) => act('buy-item', i))];
      errands.push({ loc: st.groceries[0]!.at, pri: 8, steps, hours: 0 });
      budget -= v.cash - cash; proj.cash = cash; proj.items.add(st.fridge!.id);
    } else {
      const rich = st.meals.filter((m) => m.price <= budget / 20), m = rich.sort((a, b) => b.vibes - a.vibes)[0] ?? st.meals[0];
      if (m) { errands.push({ loc: m.at, pri: 8, steps: [act('buy-item', m.id)], hours: 0 }); budget -= m.price; proj.cash -= m.price; mealVibes = m.vibes; }
    }
  } else if (P.food === 'none') mealVibes = -s.config.hungerVibes;
  for (const i of cur ? needOutfit : []) {
    errands.push({ loc: ix.shopAt.get(i)!, pri: 1, steps: [act('buy-item', i)], hours: 0 });
    budget -= ix.item.get(i)!.price; proj.cash -= ix.item.get(i)!.price; proj.items.add(i);
  }
  // --- practice a goal counts: as often as the week allows until it is done
  const practice: Record<string, number> = {};
  for (const x of P.practise) {
    const r = st.rests.find((q) => q.id === x.id);
    if (!r || !holdsAll(ix, s, proj, r.requires)) continue;
    const n = Math.min(r.limit, x.left, Math.max(0, Math.floor((proj.cash - 20) / Math.max(1, r.cost))));
    if (n <= 0) continue;
    practice[r.id] = n;
    errands.push({ loc: r.loc, pri: 7, steps: Array.from({ length: n }, () => act(r.id)), hours: n * r.hours });
    budget -= n * r.cost; proj.cash -= n * r.cost; mealVibes += n * r.vibes;
  }

  // --- housing
  const ch = ix.housing.get(v.housing)!;
  const income = cur ? cur.wage * cur.shiftHours * 3 : P.gig ? 220 : 120;
  let moveTo: string | undefined;
  for (const h of ix.tiers) {
    if (h.tier <= ch.tier || h.tier > P.house) continue;
    if ((P.houseForce || h.rent <= income * P.rentFrac) && proj.cash >= h.deposit + reserve + 2 * h.rent) moveTo = h.id;
  }
  if (moveTo) {
    const h = ix.housing.get(moveTo)!;
    errands.push({ loc: ix.service.get('lettings')!, pri: 0, steps: [act('move-in', moveTo)], hours: 2 });
    budget -= h.deposit; proj.cash -= h.deposit; proj.housing = moveTo;
  }
  // --- shopping
  for (const it of P.shop) {
    const d = ix.item.get(it), at = ix.shopAt.get(it);
    if (!d || !at || proj.items.has(it) || d.price > budget) continue;
    errands.push({ loc: at, pri: 1, steps: [act('buy-item', it)], hours: 0 });
    budget -= d.price; proj.cash -= d.price; proj.items.add(it);
  }
  // --- job
  let job = cur;
  let applyTask: Task | undefined;
  if (P.jobPref !== 'none') {
    const studyHrsGuess = P.studyHrs;
    let best: { j: typeof cur; key: [number, number]; miss: string[] } | undefined;
    for (const { j, items, rest } of st.jobs) {
      if (j.id !== v.job && (s.jobs[j.id]?.filled.length ?? 0) >= j.openings) continue;
      if (!holdsAll(ix, s, proj, rest)) continue;
      const missItems = items.filter((i) => !proj.items.has(i));
      if (missItems.length && missItems.reduce((a, i) => a + (ix.item.get(i)?.price ?? 1e9), 0) > budget) continue; // a job that needs nothing is open to the broke
      const trav = j.id === v.job ? 0 : travel(ix, s, discount(ix, proj), me.location, j.location);
      const sh = Math.min(P.maxShifts, Math.max(0, Math.floor((H - trav - studyHrsGuess - 8) / j.shiftHours)));
      const pay = j.wage * j.shiftHours * sh;
      const key: [number, number] = P.jobPref === 'tier' ? [j.tier, pay] : [pay, j.tier];
      if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && key[1] > best.key[1])) best = { j, key, miss: missItems };
    }
    if (best?.j && best.j.id !== v.job) {
      const j = best.j;
      const switchOk = !cur || (P.jobPref === 'tier' ? j.tier > cur.tier : j.wage * j.shiftHours > 1.2 * cur.wage * cur.shiftHours);
      if (switchOk) {
        for (const i of best.miss) {
          errands.push({ loc: ix.shopAt.get(i)!, pri: 1, steps: [act('buy-item', i)], hours: 0 });
          budget -= ix.item.get(i)!.price; proj.cash -= ix.item.get(i)!.price; proj.items.add(i);
        }
        job = j;
        applyTask = { loc: j.location, pri: 2, steps: [act('apply-job', j.id)], hours: 1 };
      }
    }
  }
  // --- study list
  /** What is left of a course, in money: fees plus hours. */
  const left1 = (k: { id: string; cost: number; classHours: number; classesNeeded: number }): number => (k.cost + 40 * k.classHours) * (k.classesNeeded - (me.courses[k.id] ?? 0)) + enrolDue(ix, me, k.id);
  const classesFor = (): string[] => {
    const out: string[] = [];
    const add = (id: string) => { for (const x of closure(ix, id, v.done)) if (!out.includes(x)) out.push(x); };
    for (const id of P.courses) add(id);
    if (P.study === 'career' || P.study === 'mixed') {
      const t = targetJob(ix, s, me, v, P, budget, weeksLeft, wageEff);
      if (t) for (const x of t) if (!out.includes(x)) out.push(x);
    }
    if (P.study === 'edu' || P.study === 'mixed') {
      const left = c.courses.filter((k) => !v.done.has(k.id) && !out.includes(k.id));
      left.sort((a, b) => {
        const pa = (me.courses[a.id] ?? 0) === 0 ? 1 : 0, pb = (me.courses[b.id] ?? 0) === 0 ? 1 : 0;
        if (pa && pb && (me.freeClasses ?? 0) > 0 && a.cost !== b.cost) return b.cost - a.cost; // spend the credits on the dearest modules
        return pa - pb || left1(a) - left1(b);
      });
      for (const k of left) out.push(k.id);
    }
    return out;
  };
  const studyList = P.studyHrs > 0 && P.study !== 'none' ? classesFor() : [];

  // --- rest candidates
  const restOpts: Rest[] = st.rests.filter((r) => holdsAll(ix, s, proj, r.requires));
  const anchor = job?.location ?? me.location;
  const disc = discount(ix, proj);
  const pickRests = (n: number): Rest[] => {
    const used: Record<string, number> = { ...practice }; const out: Rest[] = []; let spent = 0;
    for (let k = 0; k < n; k++) {
      let b: Rest | undefined, be = Infinity;
      for (const r of restOpts) {
        if ((used[r.id] ?? 0) >= r.limit || spent + r.cost > Math.max(0, budget)) continue;
        const e = (r.hours + travel(ix, s, disc, anchor, r.loc) * 0.5 + r.cost / Math.max(wageEff, 6)) / r.vibes;
        if (e < be) { be = e; b = r; }
      }
      if (!b) break;
      used[b.id] = (used[b.id] ?? 0) + 1; spent += b.cost; out.push(b);
    }
    return out;
  };

  // --- invest / bank tasks (fixed)
  const fixed: Task[] = [];
  if (P.invest) {
    const a = c.assets.find((x) => x.id === P.invest!.asset);
    const price = s.assets[P.invest.asset]?.price ?? 0;
    if (a && price > 0) {
      const held = v.units[a.id] ?? 0;
      const total = held * price + Math.max(0, proj.cash - reserve);
      const want = Math.floor((total * P.invest.frac) / price);
      let qty = want - held;
      const fee = s.config.assetFeePct;
      if (qty > 0) { while (qty > 0 && qty * price + Math.floor((qty * price * fee) / 100) > proj.cash - 20) qty--; }
      if (qty !== 0 && Math.abs(qty * price) >= 40) fixed.push({ loc: ix.service.get('exchange')!, pri: 9, steps: [act('trade-asset', a.id, qty)], hours: 0 });
    }
  }
  if (P.bank !== undefined && s.week >= (P.bankFrom ?? 0)) {
    const q = proj.cash - P.bank - reserve;
    if (q >= 150) fixed.push({ loc: ix.service.get('bank')!, pri: 9, steps: [act('deposit', undefined, q)], hours: 0 });
  }

  // --- gigs
  const gigsOpts = P.gig ? st.gigs.filter((x) => holdsAll(ix, s, proj, x.g.requires)) : [];

  // --- hours estimator + realiser
  interface Alloc { shifts: number; sf: number; pf: number; rests: number }
  const realise = (al: Alloc) => {
    const tasks: Task[] = [...errands];
    if (applyTask) tasks.push(applyTask);
    let sb = budget;
    let fc = me.freeClasses ?? 0; // each free class credit pays for one module
    const pv = { ...proj, done: new Set(proj.done) };
    if (job && al.shifts > 0) tasks.push({ loc: job.location, pri: 4, steps: Array.from({ length: al.shifts }, () => act('work-shift')), hours: al.shifts * job.shiftHours });
    // study
    let remain = P.studyHrs * al.sf;
    for (const id of studyList) {
      if (remain <= 0) break;
      const k = ix.course.get(id)!;
      if (!holdsAll(ix, s, pv, k.requires)) continue;
      const join = me.enrolled.includes(id) ? undefined : ix.loc.get(k.location)?.enrolFee, sb1 = sb - (join ?? 0);
      if (sb1 < 0) continue;
      const n = Math.min(Math.floor(remain / k.classHours), k.classesNeeded - (me.courses[id] ?? 0), k.limitPerWeek ?? 99, k.cost > 0 ? fc + Math.floor(sb1 / k.cost) : 99);
      if (n <= 0) continue;
      const onUs = k.cost > 0 ? Math.min(fc, n) : 0;
      fc -= onUs; sb = sb1 - (n - onUs) * k.cost;
      tasks.push({ loc: k.location, pri: 3, steps: [...(join !== undefined ? [act('enrol', id)] : []), ...Array.from({ length: n }, () => act('take-class', id))], hours: n * k.classHours });
      remain -= n * k.classHours;
      if ((me.courses[id] ?? 0) + n >= k.classesNeeded) pv.done.add(id);
    }
    // posts
    const np = Math.ceil(P.posts * al.pf);
    if (np > 0 || (P.sponsor && P.posts > 0 && al.pf > 0)) {
      const chouse = ix.service.get('content') ?? 'content-house';
      const steps: PlanStep[] = []; let hrs = 0;
      const pol = proj.items.has('ring-light');
      for (let i = 0; i < np && i < 6; i++) { steps.push(act(pol && i < 3 ? 'film-polished-video' : 'film-a-video')); hrs += 4; }
      if (P.sponsor) for (const [id, lim, h] of [['sponsored-post-mega', 1, 4], ['sponsored-post-big', 1, 3], ['sponsored-post-small', 2, 3]] as const) {
        const a = c.locations.find((l) => l.id === chouse)?.actions.find((x) => x.id === id);
        if (a && holdsAll(ix, s, proj, a.requires)) { for (let i = 0; i < lim; i++) steps.push(act(id)); hrs += lim * h; }
      }
      if (steps.length) tasks.push({ loc: chouse, pri: 5, steps, hours: hrs });
    }
    if (P.selfies && al.pf > 0) tasks.push({ loc: 'club-velvet-hangover', pri: 6, steps: [act('club-selfie'), act('club-selfie')], hours: 2 });
    const rests = pickRests(al.rests);
    for (const r of rests) tasks.push({ loc: r.loc, pri: 7, steps: [act(r.id)], hours: r.hours });
    tasks.push(...fixed);
    // Apply at the job centre instead of the workplace when we are already there or going there anyway (and not going to the workplace).
    const hub = c.config.jobCentre;
    if (applyTask && applyTask.loc !== hub && job) {
      const going = (l: string) => tasks.some((t) => t !== applyTask && t.loc === l);
      if ((me.location === hub || going(hub)) && me.location !== applyTask.loc && !going(applyTask.loc)) {
        tasks[tasks.indexOf(applyTask)] = { ...applyTask, loc: hub, steps: [act('apply-job', job.id, undefined, hub)] };
      }
    }
    const pre = sweep(ix, s, disc, me.location, tasks.filter((t) => t.pri <= 1));
    const ordered = [...pre, ...sweep(ix, s, disc, pre.length ? pre[pre.length - 1]!.loc : me.location, tasks.filter((t) => t.pri > 1))];
    // hours
    let at = me.location, clock = 0;
    const steps: PlanStep[] = [];
    for (const t of ordered) { clock += travel(ix, s, disc, at, t.loc) + wk(t.hours); at = t.loc; steps.push(...t.steps); }
    // vibes estimate
    let vib = v.vibes + mealVibes;
    const hz = ix.housing.get(proj.housing)!;
    vib += hz.vibesPerWeek + (job ? job.vibesPerShift * al.shifts : 0);
    for (const i of proj.items) vib += ix.item.get(i)?.passive?.vibesPerWeek ?? 0;
    for (const r of rests) vib += r.vibes;
    return { steps, clock, at, vib };
  };
  const fill = (r: { steps: PlanStep[]; clock: number; at: string; vib: number }, shifts: number) => {
    let left = H - r.clock;
    if (P.gig && gigsOpts.length) {
      const used: Record<string, number> = {};
      for (let guard = 0; guard < 12; guard++) {
        const o = gigsOpts.find((x) => (used[x.g.id] ?? 0) < (x.g.limitPerWeek ?? 3) && wk(x.g.hours) <= left);
        if (!o) break;
        r.steps.push(act('gig', o.g.id)); used[o.g.id] = (used[o.g.id] ?? 0) + 1; left -= wk(o.g.hours);
        r.vib += o.g.vibes ?? 0;
      }
    }
    if (job && shifts > 0 && job.location === r.at) {
      // extra shifts only when still sustainable; gentle: one more if time allows and vibes stay high
      const sh = wk(job.shiftHours);
      while (left >= sh && shifts < P.maxShifts && r.vib + job.vibesPerShift >= P.vmin) { r.steps.push(act('work-shift')); left -= sh; shifts++; r.vib += job.vibesPerShift; }
    }
    // hours that would go to waste: a short shift takes whatever is left (sharp players only; easy bots leave slack on purpose)
    if (job && !P.idle && P.maxShifts > 0 && left > travel(ix, s, disc, r.at, job.location) && r.vib + job.vibesPerShift >= P.vmin) r.steps.push(act('work-shift'));
    return r.steps;
  };

  let chosen: PlanStep[] | undefined;
  const ladder: [number, number][] = [[1, 1], [0.5, 0.5], [0, 0]];
  const maxS = job ? P.maxShifts : 0, minS = job ? Math.min(P.minShifts, maxS) : 0;
  outer: for (const [sf, pf] of ladder) {
    for (let shifts = maxS; shifts >= minS; shifts--) {
      for (let rests = 0; rests <= 8; rests++) {
        const r = realise({ shifts, sf, pf, rests });
        if (r.clock > H) break;
        if (P.reckless || r.vib >= P.vmin) { chosen = fill(r, shifts); break outer; }
      }
    }
  }
  if (!chosen) {
    let best = realise({ shifts: 0, sf: 0, pf: 0, rests: 0 });
    for (let rests = 1; rests <= 8; rests++) { const r = realise({ shifts: 0, sf: 0, pf: 0, rests }); if (r.clock > H) break; best = r; }
    chosen = best.steps;
  }
  if (!P.prune) return chosen;
  // previewPlan clones the whole state: only ask when something could really fail (money tight, a contested opening, a closure)
  const risky = s.world.active.length > 0 || chosen.some((x) => x.do === 'action' && (x.action === 'apply-job' || x.action === 'trade-asset')) || estSpend(ix, me, chosen) > v.cash * 0.7;
  return risky ? pruneFails(s, me.id, chosen, c) : chosen;
}

/** Cheapest path to a better job: its missing course chain (port of model.py pick_target_job). */
function targetJob(ix: BIx, s: GameState, me: PlayerState, v: V, P: Params, budget: number, weeksLeft: number, wageEff: number): string[] | undefined {
  const cur = v.job ? ix.job.get(v.job)?.wage ?? 0 : 0;
  const curTier = v.job ? ix.job.get(v.job)?.tier ?? 0 : 0;
  let best: { score: number; miss: string[] } | undefined;
  for (const j of ix.c.jobs) {
    if (P.wantTier && curTier < P.wantTier ? curTier >= 3 && j.tier < P.wantTier : j.wage <= cur) continue;
    const miss: string[] = [];
    for (const r of j.requires) if ('completedCourse' in r) for (const x of closure(ix, r.completedCourse, v.done)) if (!miss.includes(x)) miss.push(x);
    if (!miss.length) continue;
    const cl = j.requires.find((r) => 'stat' in r && r.stat === 'clout' && r.gte !== undefined);
    if (cl && 'gte' in cl && (cl.gte ?? 0) > v.clout + 300 * weeksLeft) continue;
    const items = j.requires.flatMap((r) => ('hasItem' in r && !v.items.has(r.hasItem) ? [r.hasItem] : []));
    const left = (k: string): number => ix.course.get(k)!.classesNeeded - (me.courses[k] ?? 0);
    const cost = miss.reduce((a, k) => a + ix.course.get(k)!.cost * left(k) + enrolDue(ix, me, k), 0) + items.reduce((a, i) => a + (ix.item.get(i)?.price ?? 0), 0);
    const hrs = miss.reduce((a, k) => a + ix.course.get(k)!.classHours * left(k), 0);
    const gain = (j.wage - Math.max(cur, 12)) * 36;
    let score = (gain * Math.max(1, weeksLeft - hrs / 8)) / (cost + hrs * wageEff + 1);
    if (P.jobPref === 'tier') score *= 1 + j.tier * 0.15;
    if ((s.jobs[j.id]?.filled.length ?? 0) >= j.openings) score *= 0.4;
    if (!best || score > best.score) best = { score, miss };
  }
  void budget;
  return best?.miss;
}

/** The enrolment fee a course would still cost this player. */
const enrolDue = (ix: BIx, me: PlayerState, course: string): number => (me.enrolled.includes(course) ? 0 : ix.loc.get(ix.course.get(course)?.location ?? '')?.enrolFee ?? 0);

function estSpend(ix: BIx, me: PlayerState, plan: PlanStep[]): number {
  let t = 0;
  let fc = me.freeClasses ?? 0;
  for (const x of plan) {
    if (x.do !== 'action') continue;
    if (x.action === 'buy-item') t += ix.item.get(x.arg ?? '')?.price ?? 0;
    else if (x.action === 'move-in') t += ix.housing.get(x.arg ?? '')?.deposit ?? 0;
    else if (x.action === 'take-class') { const k = ix.course.get(x.arg ?? '')?.cost ?? 0; if (fc > 0 && k > 0) fc--; else t += k; }
    else if (x.action === 'enrol') t += enrolDue(ix, me, x.arg ?? '');
    else if (x.action === 'deposit') t += x.qty ?? 0;
    else { const a = ix.c.locations.flatMap((l) => l.actions).find((k) => k.id === x.action); t += a?.cost ?? 0; }
  }
  return t;
}

/** Drop steps previewPlan says fail (broke, no-time, …), a few rounds, so the plan wastes no hours on dead steps. */
export function pruneFails(s: GameState, p: string, plan: PlanStep[], c: Content): PlanStep[] {
  let cur = plan;
  for (let i = 0; i < 3 && cur.length; i++) {
    const pv = previewPlan(s, p, cur, c);
    const bad = new Set(pv.steps.filter((x) => x.fail).map((x) => x.i));
    if (!bad.size) break;
    cur = cur.filter((_, k) => !bad.has(k));
  }
  return cur;
}
export { worth };
