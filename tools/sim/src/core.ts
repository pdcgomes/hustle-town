// Balance runs for the core game: node tools/sim/bin/core.mjs [--games N] [--length quick|standard|long] [--seats sharp,easy] [--config a=1,core.x=2,core.goals.money=3] [--trace]
import { content as c, GAME_LENGTHS, isGameLength, type Config, type CoreRules, type GameLength, type Level } from '@hustle/content';
import { apply, createGame, fnv1a64, ixOf, levelValue, type GameEvent, type GameState, type PlanStep } from '@hustle/engine';
import { planWeek, type BotKind } from '@hustle/bots';

const arg = (k: string, d: string): string => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1] ?? d; };
const LEVELS: Level[] = ['money', 'vibes', 'education', 'career'];
const games = Number(arg('games', '100')), length = arg('length', 'standard'), seats = arg('seats', 'sharp,sharp,sharp,sharp').split(',') as BotKind[], trace = process.argv.includes('--trace');
if (!isGameLength(length)) throw new Error(`unknown length ${length}`);
const ix = ixOf(c);

function configOf(l: GameLength): Partial<Config> {
  const cfg = structuredClone({ core: c.config.core, ...GAME_LENGTHS[l] }) as Record<string, unknown> & { core: CoreRules };
  for (const kv of arg('config', '').split(',').filter(Boolean)) {
    const [k = '', v] = kv.split('='), path = k.split('.');
    let o = cfg as Record<string, unknown>;
    for (const p of path.slice(0, -1)) o = o[p] as Record<string, unknown>;
    o[path.at(-1)!] = Number(v);
  }
  return cfg as Partial<Config>;
}
const config = configOf(length);

interface Seat { kind: BotKind; hungry: number; doctor: number; owedWeeks: number; fired: number; slips: Record<string, number>; first: Record<string, number>; cash: number[]; pay: number[]; jobs: string[]; home: string; won: boolean; fails: number; rut: Record<string, number>; left: number }
const all: { weeks: number; byGoals: boolean; seats: Seat[] }[] = [];
const short = (plan: PlanStep[]): string => plan.map((x) => (x.do !== 'action' ? x.do : x.action === 'work-shift' ? 'W' : x.action === 'take-class' ? 'C' : x.arg ? `${x.action === 'buy-item' ? '$' : x.action + ':'}${x.arg}` : x.action)).join(' ').replace(/\b(W|C)( \1)*\b/g, (m) => m[0]! + m.split(' ').length);

for (let n = 0; n < games; n++) {
  const seed = `${arg('seed', 'core')}-${n}`;
  let s: GameState = createGame(c, { seed, mode: 'simultaneous', config, players: seats.map((_, i) => ({ id: `p${i}`, name: `Bot ${i}`, avatar: `default${i}` })) });
  const rec: Seat[] = seats.map((kind) => ({ kind, hungry: 0, doctor: 0, owedWeeks: 0, fired: 0, slips: {}, first: {}, cash: [], pay: [], jobs: [], home: '', won: false, fails: 0, rut: {}, left: 0 }));
  while (s.phase === 'planning') {
    const plans = seats.map((k, i) => planWeek(s, `p${i}`, k, c));
    let ev: GameEvent[] = [];
    plans.forEach((plan, i) => { s = apply(s, { t: 'submit-plan', p: `p${i}`, plan }, c).state; });
    const r = apply(s, { t: 'close-week', salt: fnv1a64(`${seed}|${s.week}`).padStart(16, '0').slice(-16) }, c);
    s = r.state; ev = r.events;
    for (const e of ev) {
      const q = e.p ? rec[Number(e.p.slice(1))] : undefined;
      if (!q) continue;
      if (e.e === 'hungry') q.hungry++; else if (e.e === 'doctor') q.doctor++; else if (e.e === 'rent-owed') q.owedWeeks++; else if (e.e === 'fired') q.fired++;
      else if (e.e === 'step-failed') q.fails++; else if (e.e === 'rut') { if (e.vibes) q.rut[e.kind] = (q.rut[e.kind] ?? 0) + 1; }
      else if (e.e === 'goal-lost') q.slips[e.goal!] = (q.slips[e.goal!] ?? 0) + 1; else if (e.e === 'goal-met') q.first[e.goal!] ??= s.week;
      else if (e.e === 'hired') q.jobs.push(e.job);
    }
    s.players.forEach((p, i) => {
      const j = p.job ? ix.job.get(p.job) : undefined;
      rec[i]!.cash.push(levelValue(ix, s, p, 'money')); rec[i]!.pay.push(j ? j.wage * (j.paidHours ?? j.shiftHours) : 0); rec[i]!.home = p.housing; if (p.housing !== ix.tier1.id) rec[i]!.left ||= s.week;
      if (trace) console.log(`${p.id} w${s.week} ${p.clock}/${p.hours}h ${LEVELS.map((l) => l.slice(0, 3) + ' ' + levelValue(ix, s, p, l)).join(', ')} owed ${p.owed} xp ${p.stats.experience} ${p.job ?? '-'} | ${short(plans[i]!)} | ${ev.filter((e) => e.p === p.id && ['hungry', 'doctor', 'fired', 'rent-owed', 'goal-lost', 'goal-met', 'step-failed'].includes(e.e)).map((e) => e.e + ('goal' in e ? ':' + e.goal : '')).join(' ')}`);
    });
    if (s.phase === 'week-end') s = apply(s, { t: 'next-week' }, c).state;
  }
  s.players.forEach((p, i) => { rec[i]!.won = !!s.winners?.includes(p.id); });
  all.push({ weeks: s.week, byGoals: s.players.some((p) => p.met.length === p.goals.length), seats: rec });
}
const mean = (x: number[]): number => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
const q = (x: number[], f: number): number => [...x].sort((a, b) => a - b)[Math.floor(f * (x.length - 1))] ?? 0;
const w = all.map((g) => g.weeks);
console.log(`${length} [${seats}] ${arg('config', '')}: weeks ${q(w, .1)}/${q(w, .5)}/${q(w, .9)}, hit the limit ${(100 * mean(all.map((g) => +!g.byGoals))).toFixed(0)}%`);
for (const kind of new Set(seats)) {
  const x = all.flatMap((g) => g.seats.filter((k) => k.kind === kind));
  const at = (l: (k: Seat) => number[], n: number): string => { const v = x.map((k) => l(k)[n - 1]).filter((k): k is number => k !== undefined); return v.length ? String(Math.round(q(v, .5))) : '-'; };
  const count = (l: string[]): string => Object.entries(l.reduce<Record<string, number>>((a, k) => ({ ...a, [k]: (a[k] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, n]) => `${k} ${(100 * n / x.length).toFixed(0)}%`).join(', ');
  console.log(`  ${kind}: wins ${(100 * mean(x.map((k) => +k.won))).toFixed(0)}% | money wk 2,4,6,8,10,12: ${[2, 4, 6, 8, 10, 12].map((n) => at((k) => k.cash, n)).join(', ')} | shift pay: ${[2, 4, 6, 8, 10, 12].map((n) => at((k) => k.pay, n)).join(', ')}`);
  console.log(`    per game: hungry ${mean(x.map((k) => k.hungry)).toFixed(1)}, doctor ${mean(x.map((k) => k.doctor)).toFixed(1)}, weeks owing rent ${mean(x.map((k) => k.owedWeeks)).toFixed(1)}, fired ${mean(x.map((k) => k.fired)).toFixed(2)}, lost a goal ${(100 * mean(x.map((k) => +(Object.keys(k.slips).length > 0)))).toFixed(0)}% (${count(x.flatMap((k) => Object.keys(k.slips)))}), failed steps ${mean(x.map((k) => k.fails)).toFixed(2)}`);
  console.log(`    first week each goal held (median): ${LEVELS.map((l) => `${l} ${q(x.map((k) => k.first[`core-${l}`]).filter((k): k is number => !!k), .5)} (${(100 * mean(x.map((k) => +!!k.first[`core-${l}`]))).toFixed(0)}%)`).join(', ')}`);
  const out = x.map((k) => k.left).filter(Boolean);
  console.log(`    weeks in a rut per game: ${['home', 'job', 'meals'].map((k) => `${k} ${mean(x.map((y) => y.rut[k] ?? 0)).toFixed(1)}`).join(', ')} | moved out ${(100 * out.length / x.length).toFixed(0)}%, week ${q(out, .5)}`);
  console.log(`    jobs held: ${count(x.flatMap((k) => [...new Set(k.jobs)]))} | last home: ${count(x.map((k) => k.home))}`);
}
