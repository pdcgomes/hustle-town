// Regenerates packages/bots/src/est.json: the sharp draft's estimated solo weeks per life goal.
// For every goal, plays solo sharp games with only that goal kept (forced) and records the median week it is met
// (never met = maxWeeks + 4). Refit after any goal or economy change.
// Note: a calibration stage that nudged estimates until every goal was kept >=15% did not converge. The draft takes the
// cheapest legal hand, so it is an argmin over a near-total order and the slowest ~5 goals cannot reach 15% by table alone.
// est.json = { est: solo weeks per goal (head start off), bonus: weeks the head start saves per difficulty }.
// Usage: node tools/sim/bin/fit-est.mjs [gamesPerGoal=300]
import { buildSync } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { renameSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '.cache', 'fit.mjs');
mkdirSync(join(root, '.cache'), { recursive: true });
buildSync({ entryPoints: [join(root, 'src', 'fit.ts')], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: `${out}.${process.pid}.tmp`, logLevel: 'error', external: ['node:*'] });
renameSync(`${out}.${process.pid}.tmp`, out); // whole or not at all: several runs may start at once
const fit = JSON.parse(execFileSync('node', [out, process.argv[2] ?? '300'], { encoding: 'utf8' }));
const sorted = { est: Object.fromEntries(Object.entries(fit.est).sort(([a], [b]) => a.localeCompare(b))), bonus: fit.bonus };
const dest = join(root, '..', '..', 'packages', 'bots', 'src', 'est.json');
writeFileSync(dest, JSON.stringify(sorted, null, 1) + '\n');
console.log(JSON.stringify(sorted));
