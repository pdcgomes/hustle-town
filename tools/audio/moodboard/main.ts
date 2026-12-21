// Hustle Town sound mood board: plays the in-house synth's music and SFX, one card per sound (data-ref anchors comments).
import { analyse } from '../../../apps/client/src/audio/analyse';
import { DIRECTIONS, type Item, ITEMS, SFX_FLAVOURS, songLength } from '../../../apps/client/src/audio/catalog';
import { type Rendered, toWav } from '../../../apps/client/src/audio/render';

const RUSH = 1.12;
const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const h = (tag: string, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtShort = (s: number) => (s < 1 ? `${Math.round(s * 1000)} ms` : `${s.toFixed(1)} s`);

// ---------------------------------------------------------------- audio

let ctx: AudioContext | null = null;
let master: GainNode;
let meter: AnalyserNode;
let volume = Number(localStorage.getItem('ht-mood-vol') ?? '0.8');

function unlock(): void {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  try { if (nav.audioSession) nav.audioSession.type = 'playback'; } catch { /* not supported */ }
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new C({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = volume * volume;
    meter = ctx.createAnalyser();
    meter.fftSize = 1024;
    master.connect(meter);
    master.connect(ctx.destination);
    queueMicrotask(warmUp);
  }
  if (ctx.state !== 'running') void ctx.resume();
  // a silent buffer started inside the gesture fully unlocks iOS
  const b = ctx.createBuffer(1, 1, ctx.sampleRate);
  const s = ctx.createBufferSource();
  s.buffer = b; s.connect(ctx.destination); s.start();
}
document.addEventListener('pointerdown', unlock, { capture: true });
document.addEventListener('touchend', unlock, { capture: true });
document.addEventListener('keydown', unlock, { capture: true });

const cache = new Map<string, Promise<Rendered>>();
const themeLru: string[] = [];
function rendered(it: Item, tempo: number): Promise<Rendered> {
  const key = `${it.id}@${tempo}`;
  let p = cache.get(key);
  if (!p) {
    p = it.render(tempo);
    cache.set(key, p);
    p.catch(() => cache.delete(key));
    if (it.kind === 'theme') {
      themeLru.push(key);
      while (themeLru.length > 3) cache.delete(themeLru.shift()!);
    }
  }
  return p;
}

let warmed = false;
async function warmUp(): Promise<void> {
  if (warmed) return;
  warmed = true;
  // let the first tap's render go first, then pre-render the short cues and SFX one at a time
  await new Promise((r) => setTimeout(r, 2500));
  for (const it of ITEMS.filter((i) => i.kind !== 'theme')) { await rendered(it, 1).catch(() => {}); await new Promise((r) => setTimeout(r, 0)); }
}

interface Playing { it: Item; tempo: number; src: AudioBufferSourceNode; r: Rendered; at: number }
let music: Playing | null = null;
let token = 0;

function stopMusic(): void {
  if (!music) return;
  try { music.src.stop(); } catch { /* already stopped */ }
  setCard(music.it.id, '');
  music = null;
  updateBar();
}

async function play(it: Item, tempo = 1): Promise<void> {
  unlock();
  if (!ctx) return;
  if (music && music.it.id === it.id && music.tempo === tempo) { stopMusic(); return; }
  const keep = it.kind === 'sfx' && overMusic();
  const my = ++token;
  if (!keep) stopMusic();
  setCard(it.id, 'busy');
  let r: Rendered;
  try { r = await rendered(it, tempo); } catch (e) { setCard(it.id, ''); showError(String(e)); return; }
  if (my !== token) { setCard(it.id, ''); return; } // a newer tap won
  if (!keep) stopMusic();
  const src = ctx.createBufferSource();
  src.buffer = r.buffer;
  if (r.loop) { src.loop = true; src.loopStart = r.loopStart; src.loopEnd = r.loopEnd; }
  src.connect(master);
  src.start();
  const p: Playing = { it, tempo, src, r, at: ctx.currentTime };
  if (it.kind === 'sfx') last = p; else music = p;
  setCard(it.id, 'playing');
  src.onended = () => {
    if (music === p) music = null;
    if (!(music && music.it.id === it.id)) setCard(it.id, '');
    updateBar();
  };
  updateBar(p);
}
let last: Playing | null = null;

const overMusic = () => ($<HTMLInputElement>('#over')?.checked ?? false);

// ---------------------------------------------------------------- UI

function setCard(id: string, state: '' | 'busy' | 'playing'): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.toggle('busy', state === 'busy');
  el.classList.toggle('playing', state === 'playing');
  const b = el.querySelector('.play');
  if (b) b.setAttribute('aria-pressed', state === 'playing' ? 'true' : 'false');
}

function showError(msg: string): void { $('#np-title').textContent = `Could not play: ${msg}`; }

function updateBar(p: Playing | null = music): void {
  const bar = $('#np');
  const cur = p ?? music ?? null;
  bar.classList.toggle('on', !!cur);
  $('#np-title').textContent = cur ? title(cur.it) + (cur.tempo !== 1 ? ' (rush hour)' : '') : 'Nothing playing. Tap a ▶ to listen.';
}

function title(it: Item): string {
  if (it.kind === 'sfx') return `SFX · ${SFX_FLAVOURS.find((f) => f.key === it.group)!.name} · ${it.title}`;
  const d = DIRECTIONS.find((x) => x.key === it.group)!;
  return `${d.key} · ${d.name} · ${it.title}`;
}

function tick(): void {
  requestAnimationFrame(tick);
  const t = $('#np-time');
  const fill = $('#np-meter i');
  const prog = $('#np-prog i');
  const p = music ?? (last && ctx && ctx.currentTime - last.at < last.r.buffer.duration ? last : null);
  if (!ctx || !p) { t.textContent = ''; fill.style.width = '0'; prog.style.width = '0'; return; }
  const el = ctx.currentTime - p.at;
  const r = p.r;
  if (r.loop) {
    const span = r.loopEnd - r.loopStart;
    let pos = el;
    let n = 1;
    if (el >= r.loopEnd) { n = 1 + Math.floor((el - r.loopStart) / span); pos = r.loopStart + ((el - r.loopStart) % span); }
    if (pos < r.intro) { t.textContent = `intro ${fmt(pos)}`; prog.style.width = '0'; }
    else {
      const m = (pos - r.intro) % r.body;
      t.textContent = `${fmt(m)} / ${fmt(r.body)} · pass ${n}`;
      prog.style.width = `${(m / r.body) * 100}%`;
    }
  } else {
    t.textContent = `${fmt(Math.min(el, r.buffer.duration))} / ${fmtShort(r.buffer.duration)}`;
    prog.style.width = `${Math.min(100, (el / r.buffer.duration) * 100)}%`;
  }
  const buf = new Float32Array(meter.fftSize);
  meter.getFloatTimeDomainData(buf);
  let s = 0;
  for (const v of buf) s += v * v;
  const lvl = Math.max(0, Math.min(1, (20 * Math.log10(Math.sqrt(s / buf.length) + 1e-6) + 48) / 45));
  fill.style.width = `${lvl * 100}%`;
}

function card(it: Item, meta: string, extra?: HTMLElement): HTMLElement {
  const btn = h('button', { class: 'play', 'aria-pressed': 'false', 'aria-label': `Play ${it.title}` }, h('span', { class: 'tri' }));
  const el = h('article', { class: `card ${it.kind}`, id: it.id, 'data-ref': it.ref },
    btn,
    h('div', { class: 'txt' }, h('h4', {}, it.title), h('p', { class: 'meta' }, meta), h('code', { class: 'ref' }, it.ref)),
  );
  if (extra) el.append(extra);
  btn.addEventListener('click', () => {
    const rush = el.querySelector('.seg button[aria-pressed="true"]')?.getAttribute('data-tempo');
    void play(it, rush ? Number(rush) : 1);
  });
  return el;
}

function build(): void {
  const musicRoot = $('#music');
  for (const d of DIRECTIONS) {
    const items = ITEMS.filter((i) => i.group === d.key && i.kind !== 'sfx');
    const L = songLength(d.theme);
    const sL = songLength(d.sting);
    const jL = songLength(d.jingle);
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Tempo' },
      h('button', { 'aria-pressed': 'true', 'data-tempo': '1' }, 'Normal'),
      h('button', { 'aria-pressed': 'false', 'data-tempo': String(RUSH) }, 'Rush hour +12%'));
    seg.querySelectorAll('button').forEach((b) => b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      const it = items[0];
      if (music && music.it.id === it.id) void play(it, Number(b.getAttribute('data-tempo')));
    }));
    const group = h('section', { class: 'dir', id: `music-${d.key}`, 'data-ref': `music:${d.key}` },
      h('header', {}, h('div', { class: 'letter' }, d.key), h('div', {}, h('h3', {}, d.name), h('p', { class: 'spec' }, d.spec), h('p', {}, d.blurb), h('code', { class: 'ref' }, `music:${d.key}`))),
      h('div', { class: 'cards' },
        card(items[0], `${fmt(L.intro)} intro + ${fmt(L.body)} loop`, seg),
        card(items[1], `≈${Math.round(sL.intro + sL.body + 0.5)} s, end of week`),
        card(items[2], `≈${Math.round(jL.intro + jL.body + 0.8)} s, entering a building`),
      ),
    );
    musicRoot.append(group);
  }
  const sfxRoot = $('#sfx');
  for (const f of SFX_FLAVOURS) {
    const grid = h('div', { class: 'grid' });
    const group = h('section', { class: 'flav', id: `sfx-${f.key}`, 'data-ref': `sfx:${f.key}` },
      h('header', {}, h('div', {}, h('h3', {}, f.name), h('p', {}, f.blurb), h('code', { class: 'ref' }, `sfx:${f.key}`))),
      grid,
    );
    for (const x of f.list) grid.append(card(ITEMS.find((i) => i.id === `sfx-${f.key}-${x.id}`)!, ''));
    const all = h('button', { class: 'btn' }, '▶ Play all in order');
    all.addEventListener('click', async () => {
      for (const x of f.list) {
        const it = ITEMS.find((i) => i.id === `sfx-${f.key}-${x.id}`)!;
        await play(it);
        const r = await rendered(it, 1);
        await new Promise((res) => setTimeout(res, Math.max(450, r.buffer.duration * 1000 + 250)));
      }
    });
    group.querySelector('header')!.append(all);
    sfxRoot.append(group);
  }
  const vol = $<HTMLInputElement>('#vol');
  vol.value = String(volume);
  vol.addEventListener('input', () => {
    volume = Number(vol.value);
    localStorage.setItem('ht-mood-vol', String(volume));
    if (ctx) master.gain.setTargetAtTime(volume * volume, ctx.currentTime, 0.02);
  });
  $('#stop').addEventListener('click', () => { stopMusic(); last = null; });
  // fill in SFX lengths once they've rendered (warm-up does this in the background)
  for (const it of ITEMS.filter((i) => i.kind === 'sfx')) {
    const meta = document.querySelector(`#${it.id} .meta`)!;
    meta.textContent = '';
    const poll = setInterval(() => {
      const p = cache.get(`${it.id}@1`);
      if (!p) return;
      clearInterval(poll);
      void p.then((r) => { meta.textContent = fmtShort(analyse(r).audible); });
    }, 400);
  }
  requestAnimationFrame(tick);
}

build();

// hooks for the offline check (tools/audio/check.mjs)
(window as unknown as Record<string, unknown>).__moodboard = {
  items: ITEMS.map(({ id, ref, kind }) => ({ id, ref, kind })),
  async analyse(id: string, tempo = 1) {
    const it = ITEMS.find((i) => i.id === id)!;
    const t0 = performance.now();
    const r = await it.render(tempo);
    return { ...analyse(r), ms: Math.round(performance.now() - t0) };
  },
  async wav(id: string) {
    const r = await ITEMS.find((i) => i.id === id)!.render(1);
    const bytes = toWav(r);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  },
};
