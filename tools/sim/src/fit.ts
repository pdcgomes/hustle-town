// Fits the sharp bot's tables: solo weeks per life goal (EST, head start OFF, median) and the head start's worth in weeks
// per difficulty (BONUS: mean weeks saved by the config head start, averaged over the goals of that difficulty).
// One-goal solo sharp games, goal forced. Never met = maxWeeks + 4.
import { content } from '@hustle/content';
import { playGame } from './play';

const games = Number(process.argv[2] ?? 300);
const base = { goalKeep: 1, goalOffer: content.goals.length };
const only = (process.argv[3] ?? '').split(',').filter(Boolean);
const run = (g: string, head: boolean) => {
  const w: number[] = [];
  for (let i = 0; i < games; i++) {
    const r = playGame({ seed: `fit-${i}`, seats: ['sharp'], config: head ? base : { ...base, headStart: {} }, goals: [[g]] });
    w.push(r.seats[0]!.met.includes(g) ? r.weeks : content.config.maxWeeks + 4);
  }
  w.sort((a, b) => a - b);
  return { med: w[Math.floor(w.length / 2)]!, mean: w.reduce((a, b) => a + b, 0) / w.length };
};
const est: Record<string, number> = {};
const saved: Record<string, number[]> = { '1': [], '2': [], '3': [] };
for (const g of content.goals.filter((x) => !only.length || only.includes(x.id))) {
  const off = run(g.id, false), on = run(g.id, true);
  est[g.id] = off.med;
  saved[String(g.difficulty)]!.push(off.mean - on.mean);
  console.error(g.id.padEnd(20), g.difficulty, 'est', off.med, 'mean', off.mean.toFixed(1), '->', on.mean.toFixed(1));
}
const bonus = Object.fromEntries(Object.entries(saved).map(([d, xs]) => [d, Math.round((100 * xs.reduce((a, b) => a + b, 0)) / Math.max(1, xs.length)) / 100]));
console.log(JSON.stringify({ est, bonus }));
