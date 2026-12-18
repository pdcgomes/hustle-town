#!/usr/bin/env node
// Bundles src/cli.ts (workspace TS sources + content JSON) with esbuild, then runs it. Workers reload the same bundle.
import { buildSync } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '.cache', 'cli.mjs');
mkdirSync(join(root, '.cache'), { recursive: true });
buildSync({ entryPoints: [join(root, 'src', 'cli.ts')], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: out, logLevel: 'error', external: ['node:*'] });
await import(pathToFileURL(out).href);
