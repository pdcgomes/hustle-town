// Fits the sharp bot's EST table (solo weeks per life goal): one-goal solo sharp games, goal forced, median week it is met.
import { content } from '@hustle/content';
import { playGame } from './play';

const games = Number(process.argv[2] ?? 300);
const cfg = { goalKeep: 1, goalOffer: content.goals.length };
const out: Record<string, number> = {};
for (const g of content.goals) {
  const w: number[] = [];
  for (let i = 0; i < games; i++) {
    const r = playGame({ seed: `fit-${i}`, seats: ['sharp'], config: cfg, goals: [[g.id]] });
    w.push(r.seats[0]!.met.includes(g.id) ? r.weeks : content.config.maxWeeks + 4); // never met: past the cap
  }
  w.sort((a, b) => a - b);
  out[g.id] = w[Math.floor(w.length / 2)]!;
}
console.log(JSON.stringify(out));
