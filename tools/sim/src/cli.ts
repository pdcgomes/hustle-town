import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { content } from '@hustle/content';
import { parseArgs, runRange, type Args } from './lib';
import type { GameRec } from './play';
import { aggregate, format } from './stats';

async function main(): Promise<void> {
  const a = parseArgs(process.argv.slice(2));
  const t0 = performance.now();
  const W = Math.min(a.workers, a.games);
  const per = Math.ceil(a.games / W);
  const parts = await Promise.all(Array.from({ length: W }, (_, w) => new Promise<GameRec[]>((res, rej) => {
    const from = w * per, to = Math.min(a.games, from + per);
    const wk = new Worker(new URL(import.meta.url), { workerData: { a, from, to } });
    wk.on('message', res); wk.on('error', rej);
  })));
  const ms = performance.now() - t0;
  const rep = aggregate(parts.flat(), (g) => content.goals.find((x) => x.id === g)?.family, Number(a.config.maxWeeks ?? content.config.maxWeeks));
  console.log(a.json ? JSON.stringify({ args: a, ms: Math.round(ms), gamesPerSec: Math.round((a.games * 1000) / ms), report: rep }, null, 1) : format(rep, ms));
}

if (isMainThread) main().catch((e) => { console.error(String(e instanceof Error ? e.message : e)); process.exit(1); });
else { const d = workerData as { a: Args; from: number; to: number }; parentPort!.postMessage(runRange(d.a, d.from, d.to)); }
