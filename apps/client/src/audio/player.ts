// The game's sound: device settings (music choice, effects, volume), one looping theme, and one-shot effects.
// Everything is synthesised to buffers ahead of time; nothing sounds before the first tap (browsers require a gesture).
import { useSyncExternalStore } from 'react';
import { A_FM_CLASSIC } from './music/a-fm-classic';
import { C_LOUNGE_HUSTLE } from './music/c-lounge-hustle';
import { renderCue, renderSong, type Rendered } from './render';
import { buildSfx, SFX_FM, SFX_MIX } from './sfx';

export type MusicId = 'A' | 'C' | 'off';
export interface Sound { music: MusicId; sfx: boolean; vol: number }
/** The themes the player can pick, by mood board letter. */
export const MUSIC = { A: A_FM_CLASSIC, C: C_LOUNGE_HUSTLE } as const;
export const MUSIC_OPTIONS: { v: MusicId; label: string }[] = [{ v: 'A', label: 'Classic' }, { v: 'C', label: 'Lounge' }, { v: 'off', label: 'Off' }];

/** Music sits under the effects: both are rendered at about the same loudness. */
const MUSIC_GAIN = 0.5;
const STING_GAIN = 0.7;
/** The same effect asked for twice within this many ms plays once (a tap and the state change it caused). */
const REPEAT_MS = 60;

// ---------------------------------------------------------------- settings

const KEY = 'hustle-town.sound.v1';
const DEFAULT: Sound = { music: 'A', sfx: true, vol: 0.8 };
let cur: Sound | null = null;
const subs = new Set<() => void>();

function load(): Sound {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Sound>;
    return {
      music: MUSIC_OPTIONS.some((o) => o.v === p.music) ? p.music! : DEFAULT.music,
      sfx: typeof p.sfx === 'boolean' ? p.sfx : DEFAULT.sfx,
      vol: typeof p.vol === 'number' && p.vol >= 0 && p.vol <= 1 ? p.vol : DEFAULT.vol,
    };
  } catch { return { ...DEFAULT }; }
}
export const getSound = (): Sound => (cur ??= load());
export function setSound(patch: Partial<Sound>): void {
  cur = { ...getSound(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* storage may be blocked */ }
  subs.forEach((f) => f());
  if (master && ctx) master.gain.setTargetAtTime(cur.vol * cur.vol, ctx.currentTime, 0.02);
  if (patch.music !== undefined) void syncMusic();
  if (patch.sfx) void warmSfx();
}
/** Tests: forget the cached value so the next read re-reads storage. */
export const resetSound = (): void => { cur = null; subs.forEach((f) => f()); };
export const useSound = (): Sound => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getSound, getSound);

// ---------------------------------------------------------------- output

type Ctor = typeof AudioContext;
const Ctx = (): Ctor | undefined => (typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext);
let ctx: AudioContext | null = null;
let master: GainNode;
let musicBus: GainNode;
let started = false;

function unlock(): void {
  const C = Ctx();
  if (!C) return;
  if (!ctx) {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    // a game's sound is "ambient": it obeys the phone's silent switch and mixes with the player's own music
    try { if (nav.audioSession) nav.audioSession.type = 'ambient'; } catch { /* not supported */ }
    ctx = new C({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = getSound().vol ** 2;
    musicBus = ctx.createGain();
    musicBus.connect(master);
    master.connect(ctx.destination);
    void syncMusic();
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
}

/** Hook the page up once: unlock on the first gesture, go quiet in the background, prepare sounds while idle. */
export function startSound(): void {
  if (started || !Ctx()) return;
  started = true;
  for (const e of ['pointerdown', 'touchend', 'keydown'] as const) document.addEventListener(e, unlock, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend().catch(() => {}); else void ctx.resume().catch(() => {});
  });
  setTimeout(() => { void (async () => { await warmSfx(); const m = getSound().music; if (m !== 'off') await theme(m).catch(() => {}); })(); }, 600);
}

// ---------------------------------------------------------------- effects

const fx = new Map<string, Promise<Rendered>>();
export const SFX_IDS = SFX_FM.map((x) => x.id);
function effect(id: string): Promise<Rendered> | null {
  const def = SFX_FM.find((x) => x.id === id);
  if (!def) return null;
  let p = fx.get(id);
  if (!p) { p = renderCue(def.len, (c, mix) => buildSfx(c, mix, def), SFX_MIX); fx.set(id, p); p.catch(() => fx.delete(id)); }
  return p;
}
async function warmSfx(): Promise<void> {
  if (!getSound().sfx || !Ctx()) return;
  for (const id of SFX_IDS) { await effect(id)?.catch(() => {}); await new Promise((r) => setTimeout(r, 0)); }
}

function start(r: Rendered, to: AudioNode, gain = 1): AudioBufferSourceNode {
  const src = ctx!.createBufferSource();
  const g = ctx!.createGain();
  g.gain.value = gain;
  src.buffer = r.buffer;
  if (r.loop) { src.loop = true; src.loopStart = r.loopStart; src.loopEnd = r.loopEnd; }
  src.connect(g).connect(to);
  src.start();
  return src;
}

const lastAt = new Map<string, number>();
const listeners = new Set<(id: string) => void>();
/** Tests and debugging: hear about every effect the game asks for, even where there is no audio. */
export const onSfx = (f: (id: string) => void): (() => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** Play an effect now. Does nothing when effects are off or the page has not been tapped yet. */
export function sfx(id: string): void {
  if (!getSound().sfx) return;
  const now = performance.now();
  if (now - (lastAt.get(id) ?? -1e9) < REPEAT_MS) return;
  lastAt.set(id, now);
  listeners.forEach((f) => f(id));
  if (!ctx) return;
  void effect(id)?.then((r) => {
    // an effect that took too long to prepare would land out of place
    if (performance.now() - now < 400 && getSound().sfx) start(r, master);
  }).catch(() => {});
}

// ---------------------------------------------------------------- music

let themeCache: { id: MusicId; p: Promise<Rendered> } | null = null; // one theme at a time: each is about 20 MB of samples
function theme(id: Exclude<MusicId, 'off'>): Promise<Rendered> {
  if (themeCache?.id !== id) {
    const p = renderSong(MUSIC[id].theme);
    themeCache = { id, p };
    p.catch(() => { if (themeCache?.p === p) themeCache = null; });
  }
  return themeCache!.p;
}
const stings = new Map<string, Promise<Rendered>>();

let playing: { id: MusicId; src: AudioBufferSourceNode } | null = null;
async function syncMusic(): Promise<void> {
  if (!ctx) return;
  const want = getSound().music;
  if (playing?.id === want) return;
  if (playing) { stopWithFade(playing.src); playing = null; }
  if (want === 'off') { themeCache = null; return; }
  const r = await theme(want).catch(() => null);
  if (!r || getSound().music !== want || playing) return;
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setValueAtTime(MUSIC_GAIN, ctx.currentTime);
  playing = { id: want, src: start(r, musicBus) };
}
function stopWithFade(src: AudioBufferSourceNode): void {
  musicBus.gain.setTargetAtTime(0, ctx!.currentTime, 0.06);
  // the bus is shared, so cut the old source before the next theme can start on it
  const old = musicBus;
  musicBus = ctx!.createGain();
  musicBus.gain.value = MUSIC_GAIN;
  musicBus.connect(master);
  src.stop(ctx!.currentTime + 0.4);
  src.onended = () => old.disconnect();
}

/** The week-results fanfare in the chosen style; the theme steps aside for it. Returns how long it lasts (s). */
export async function sting(): Promise<number> {
  const m = getSound().music;
  if (m === 'off' || !ctx) { sfx('week-end'); return 1.4; }
  let p = stings.get(m);
  if (!p) { p = renderSong(MUSIC[m].sting, { kind: 'cue' }); stings.set(m, p); p.catch(() => stings.delete(m)); }
  const r = await p.catch(() => null);
  if (!r || getSound().music !== m) return 0;
  const g = musicBus.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(0, t, 0.08);
  g.setTargetAtTime(MUSIC_GAIN, t + r.body + r.intro, 0.5);
  start(r, master, STING_GAIN);
  return r.intro + r.body;
}

/** Tests and debugging: what is playing now. */
export const soundState = () => ({ ctx: ctx?.state ?? null, theme: playing?.id ?? null, prepared: fx.size, time: ctx?.currentTime ?? 0 });
