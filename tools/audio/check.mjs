// Offline check of every sound on the mood board: renders each one in headless Chromium (OfflineAudioContext) and
// fails if anything is silent, clips, has a loop seam, or runs long. Optionally writes WAVs of the four themes.
// Usage: node tools/audio/check.mjs [--wav <dir>] [--shots <dir>]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const page = join(here, '..', '..', 'dist/moodboard/index.html');
if (!existsSync(page)) { console.error('build first: node tools/audio/build.mjs'); process.exit(2); }
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const require = createRequire(import.meta.url);
const pwPath = process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright';
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '/opt/pw-browsers';
const { chromium } = require(pwPath);

const browser = await chromium.launch();
const ctx = await browser.newContext();
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(String(e)));
await p.goto(pathToFileURL(page).href);
const items = await p.evaluate(() => window.__moodboard.items);
const fails = [];
const rows = [];
for (const it of items) {
  const tempos = it.kind === 'theme' ? [1, 1.12] : [1];
  for (const tempo of tempos) {
    const a = await p.evaluate(([id, t]) => window.__moodboard.analyse(id, t), [it.id, tempo]);
    const tag = `${it.ref}${tempo !== 1 ? '@rush' : ''}`;
    const bad = [];
    if (a.loudDb < -30) bad.push(`quiet ${a.loudDb.toFixed(1)} dB`);
    if (a.clipped > 0 || a.peakDb > -0.5) bad.push(`clips (${a.clipped} samples, peak ${a.peakDb.toFixed(2)} dB)`);
    if (it.kind === 'theme') {
      const loopS = a.loop.end - a.loop.start;
      if (Math.abs(loopS - a.loop.body) > 1 / 44100) bad.push(`loop ${loopS} != body ${a.loop.body}`);
      if (a.loop.seamDb > -40) bad.push(`seam mismatch ${a.loop.seamDb.toFixed(1)} dB`);
      if (tempo === 1 && (a.loop.body < 30 || a.loop.body > 60)) bad.push(`body ${a.loop.body.toFixed(1)} s outside 30-60`);
    }
    if (it.kind === 'sting' && (a.audible < 3.5 || a.audible > 7)) bad.push(`sting ${a.audible.toFixed(2)} s`);
    if (it.kind === 'jingle' && (a.audible < 2 || a.audible > 4)) bad.push(`jingle ${a.audible.toFixed(2)} s`);
    if (it.kind === 'sfx' && a.audible > 2.6) bad.push(`sfx ${a.audible.toFixed(2)} s`);
    rows.push({ tag, kind: it.kind, loud: a.loudDb.toFixed(1), peak: a.peakDb.toFixed(2), len: (a.loop ? a.loop.body : a.audible).toFixed(2), seam: a.loop ? a.loop.seamDb.toFixed(0) : '', ms: a.ms, ok: bad.length ? 'FAIL ' + bad.join('; ') : 'ok' });
    if (bad.length) fails.push(`${tag}: ${bad.join('; ')}`);
  }
}
console.table(rows);
const sfx = rows.filter((r) => r.kind === 'sfx');
const short = sfx.filter((r) => Number(r.len) < 0.4).length;
console.log(`SFX under 400 ms: ${short}/${sfx.length}`);
if (short < sfx.length / 2) fails.push(`only ${short}/${sfx.length} SFX under 400 ms`);

const wavDir = arg('--wav');
if (wavDir) {
  mkdirSync(wavDir, { recursive: true });
  for (const it of items.filter((i) => i.kind !== 'sfx')) {
    const b64 = await p.evaluate((id) => window.__moodboard.wav(id), it.id);
    writeFileSync(join(wavDir, `${it.id}.wav`), Buffer.from(b64, 'base64'));
  }
  console.log(`WAVs (themes: intro + loop twice, to hear the seam) in ${wavDir}`);
}
const shots = arg('--shots');
if (shots) {
  mkdirSync(shots, { recursive: true });
  const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await m.goto(pathToFileURL(page).href);
  await m.screenshot({ path: join(shots, 'iphone.png'), fullPage: true });
  const d = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await d.goto(pathToFileURL(page).href);
  await d.screenshot({ path: join(shots, 'desktop.png'), fullPage: true });
}
await browser.close();
if (errors.length) fails.push(...errors.map((e) => `page error: ${e}`));
if (fails.length) { console.error(`\n${fails.length} problem(s):\n- ${fails.join('\n- ')}`); process.exit(1); }
console.log(`\nAll ${rows.length} renders OK.`);
