import { content } from '@hustle/content';
import {
  apply, botGoals, createGame, hashState, legalSteps, nextToPlay, previewPlan, type Command, type CreateOpts, type GameState, type PlanStep,
} from '../src';

/** Tiny seeded PRNG for *test* strategies (mulberry32). The engine never sees it. */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const WEIGHT: Record<string, number> = { 'work-shift': 7, 'apply-job': 3, 'take-class': 3, 'buy-item': 1, deposit: 2, withdraw: 1, 'trade-asset': 1, 'move-in': 1, gig: 3 };

/** A random but reasonable plan for p from the start-of-week state, built with legalSteps + previewPlan. */
export function randomPlan(s: GameState, p: string, rnd: () => number, maxSteps = 14): PlanStep[] {
  const plan: PlanStep[] = [];
  let at = s.players.find((x) => x.id === p)!.location;
  let used = 0;
  const hours = s.players.find((x) => x.id === p)!.hours;
  for (let i = 0; i < maxSteps && used < hours; i++) {
    const cands = legalSteps(s, p, at, used, content).filter((x) => !(x.do === 'action' && x.at !== undefined)); // job-centre applications are tested directly; keep the goldens' strategy stable
    if (cands.length === 0) break;
    const w = cands.map((c) => (c.do === 'go' ? 2 : c.do === 'interact' ? 1 : (WEIGHT[c.action] ?? 1.5)));
    let r = rnd() * w.reduce((a, b) => a + b, 0), k = 0;
    while (k < w.length - 1 && r >= (w[k] as number)) { r -= w[k] as number; k++; }
    plan.push(cands[k] as PlanStep);
    const pv = previewPlan(s, p, plan, content);
    const last = pv.steps[pv.steps.length - 1]!;
    if (last.fail) { plan.pop(); continue; }
    used = pv.hoursUsed; at = last.at;
  }
  return plan;
}

const accepted = (s: GameState, cmd: Command) => apply(s, cmd, content).events[0]?.e !== 'cmd-rejected';

export interface Script { name: string; opts: CreateOpts; strategySeed: number }
export interface Golden { name: string; opts: CreateOpts; log: Command[]; hashes: string[]; winners: string[]; finalHash: string; weeks: number }

/** Plays a whole game with random strategies (also proposing deals) and returns the command log. */
export function playScript(sc: Script): Golden {
  const rnd = mulberry(sc.strategySeed);
  let s = createGame(content, sc.opts);
  const log: Command[] = [];
  const hashes: string[] = [];
  const push = (cmd: Command) => { log.push(cmd); s = apply(s, cmd, content).state; };
  for (const p of s.players) if (s.phase === 'goal-draft' && p.goals.length === 0) {
    const offered = [...p.offered].sort(() => rnd() - 0.5);
    const pick = rnd() < 0.5 ? botGoals(s, p.id, content) : (() => {
      for (let i = 0; i < offered.length; i++) for (let j = i + 1; j < offered.length; j++) for (let k = j + 1; k < offered.length; k++) {
        const g = [offered[i]!, offered[j]!, offered[k]!];
        if (accepted(s, { t: 'pick-goals', p: p.id, goals: g })) return g;
      }
      return botGoals(s, p.id, content);
    })();
    push({ t: 'pick-goals', p: p.id, goals: pick });
  }
  if (s.phase === 'goal-draft') push({ t: 'close-draft' });
  let n = 0;
  while (s.phase !== 'game-over' && n++ < 40) {
    const ids = s.players.map((p) => p.id);
    if (ids.length > 1 && rnd() < 0.7) {
      const [from, to] = [ids[Math.floor(rnd() * ids.length)]!, ids[Math.floor(rnd() * ids.length)]!];
      const deal = `deal-${s.week}-${log.length}`;
      const prop: Command = { t: 'propose-deal', p: from, deal, interaction: rnd() < 0.5 ? 'collab-video' : 'rent-split', target: to };
      if (accepted(s, prop)) {
        push(prop);
        const ans: Command = { t: 'answer-deal', p: to, deal, accept: rnd() < 0.7 };
        if (accepted(s, ans)) push(ans);
      }
    }
    const order = [...ids].sort(() => rnd() - 0.5);
    for (const p of order) {
      if (s.mode === 'sequential') break;
      if (rnd() < 0.9) push({ t: 'submit-plan', p, plan: randomPlan(s, p, rnd) });
    }
    if (s.mode === 'sequential') {
      for (let who = nextToPlay(s); who && rnd() < 0.95; who = nextToPlay(s)) push({ t: 'submit-plan', p: who, plan: randomPlan(s, who, rnd) });
    }
    const saltHex = Array.from({ length: 16 }, () => '0123456789abcdef'[Math.floor(rnd() * 16)]).join('');
    push({ t: 'close-week', ...(s.mode === 'simultaneous' ? { salt: saltHex } : {}) });
    hashes.push(hashState(s));
    if (s.phase === 'week-end') push({ t: 'next-week' });
  }
  return { name: sc.name, opts: sc.opts, log, hashes, winners: s.winners ?? [], finalHash: hashState(s), weeks: s.week };
}
