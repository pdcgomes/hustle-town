// Builds the self-contained sound mood board: dist/moodboard/index.html (inline JS, CSS and font).
// Usage: node tools/audio/build.mjs
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const require = createRequire(join(root, 'apps/client/package.json'));
const { build } = require(require.resolve('esbuild', { paths: [require.resolve('vite')] }));

const js = await build({
  entryPoints: [join(here, 'moodboard/main.ts')], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none',
});
const fontDir = dirname(require.resolve('@fontsource/pixelify-sans/package.json'));
const font = (w) => `data:font/woff2;base64,${readFileSync(join(fontDir, `files/pixelify-sans-latin-${w}-normal.woff2`)).toString('base64')}`;
const css = (await build({ stdin: { contents: readFileSync(join(here, 'moodboard/style.css'), 'utf8'), loader: 'css' }, minify: true, write: false })).outputFiles[0].text
  .replace('/*FONT400*/', font(400)).replace('/*FONT700*/', font(700));
let sha = 'nogit';
try { sha = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch { /* not a checkout */ }
const html = readFileSync(join(here, 'moodboard/index.html'), 'utf8')
  .replace('/*CSS*/', () => css)
  .replace('/*BUILD*/', `${sha} · ${new Date().toISOString().slice(0, 10)}`)
  .replace('/*JS*/', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
const out = join(root, 'dist/moodboard/index.html');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`wrote ${out} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
