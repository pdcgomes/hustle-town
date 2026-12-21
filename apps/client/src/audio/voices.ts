// Voices: a 2-operator FM voice (OPL2-flavoured), chip voices (pulse, stepped triangle) and synthesised drums.
import { adsr, type Env, mtof, noiseBuffer, type NoiseKind, rng, setWave, type Wave } from './core';

// ---------------------------------------------------------------- FM

export interface FMOp extends Env { ratio: number; wave?: Wave; index?: number; fixed?: number }
export interface FMLayer { car: FMOp; mod: FMOp & { index: number }; level: number; detune?: number }
export interface FMPatch {
  kind: 'fm';
  layers: FMLayer[];
  /** vibrato: rate Hz, depth cents, delay s */
  vib?: { rate: number; depth: number; delay: number };
  /** index falls this much per octave above middle C (OPL key scaling) */
  ksl?: number;
  /** how much velocity drives brightness, 0..1 */
  velIndex?: number;
  /** pitch drops in from this many semitones (bass slides, brass scoops) */
  scoop?: { semis: number; time: number };
}

export interface ChipPatch {
  kind: 'chip';
  wave: Wave;
  env: Env;
  level: number;
  vib?: { rate: number; depth: number; delay: number };
  /** second oscillator detuned in cents (a thicker "modern" pulse) */
  thick?: { cents: number; wave?: Wave; level: number };
  /** chord arpeggio speed in Hz when a note carries a chord */
  arpRate?: number;
  scoop?: { semis: number; time: number };
  /** pitch falls by this many semitones over the note (chip drops) */
  drop?: number;
}

export type Patch = FMPatch | ChipPatch;

const op = (ratio: number, a: number, d: number, s: number, r: number, wave: Wave = 'sine'): FMOp => ({ ratio, a, d, s, r, wave });
const mod = (ratio: number, index: number, a: number, d: number, s: number, r: number, wave: Wave = 'sine') => ({ ratio, index, a, d, s, r, wave });

/** The FM patch set. Ratios and indices are hand-tuned; all 2-op per layer (OPL2), some use two layers (OPL3 4-op style). */
export const FM = {
  epiano: { kind: 'fm', ksl: 0.35, velIndex: 0.7, layers: [
    { car: op(1, 0.002, 2.6, 0, 0.3), mod: mod(1, 1.5, 0.001, 0.9, 0.25, 0.3), level: 0.85 },
    { car: op(1, 0.001, 0.5, 0, 0.12), mod: mod(14, 0.22, 0.001, 0.07, 0, 0.05), level: 0.22, detune: 3 },
  ] },
  rhodes: { kind: 'fm', ksl: 0.4, velIndex: 0.8, layers: [
    { car: op(1, 0.002, 3.2, 0, 0.35), mod: mod(1, 1.1, 0.001, 1.2, 0.3, 0.3), level: 0.8 },
    { car: op(2, 0.001, 0.8, 0, 0.2, 'half'), mod: mod(1, 0.6, 0.001, 0.3, 0, 0.1), level: 0.18, detune: -4 },
  ] },
  bass: { kind: 'fm', ksl: 0, velIndex: 0.6, layers: [
    { car: op(1, 0.003, 0.9, 0.45, 0.07), mod: mod(1, 2.4, 0.001, 0.22, 0.3, 0.07, 'fb1'), level: 1 },
  ] },
  slap: { kind: 'fm', ksl: 0, velIndex: 0.8, scoop: { semis: -0.6, time: 0.03 }, layers: [
    { car: op(1, 0.002, 0.7, 0.3, 0.06), mod: mod(2, 3.0, 0.001, 0.09, 0.18, 0.05), level: 0.9 },
    { car: op(0.5, 0.004, 0.9, 0.5, 0.08), mod: mod(1, 0.7, 0.001, 0.3, 0.2, 0.08), level: 0.55 },
  ] },
  upright: { kind: 'fm', ksl: 0, velIndex: 0.5, layers: [
    { car: op(1, 0.006, 0.9, 0.12, 0.09), mod: mod(1, 1.1, 0.002, 0.12, 0.15, 0.06), level: 1 },
    { car: op(1, 0.001, 0.05, 0, 0.03), mod: mod(5, 0.9, 0.001, 0.03, 0, 0.02), level: 0.22 },
  ] },
  brass: { kind: 'fm', ksl: 0.2, velIndex: 0.6, vib: { rate: 5.2, depth: 9, delay: 0.25 }, scoop: { semis: -1, time: 0.045 }, layers: [
    { car: op(1, 0.035, 0.4, 0.75, 0.11), mod: mod(1, 2.6, 0.05, 0.35, 0.55, 0.1), level: 0.85 },
  ] },
  stab: { kind: 'fm', ksl: 0.2, velIndex: 0.6, layers: [
    { car: op(1, 0.012, 0.25, 0.4, 0.08), mod: mod(1, 3.2, 0.015, 0.18, 0.35, 0.07), level: 0.8 },
    { car: op(2, 0.012, 0.2, 0.2, 0.06), mod: mod(1, 1.4, 0.01, 0.12, 0.2, 0.05), level: 0.3, detune: 6 },
  ] },
  horn: { kind: 'fm', ksl: 0.3, velIndex: 0.5, vib: { rate: 4.8, depth: 11, delay: 0.3 }, scoop: { semis: -0.7, time: 0.06 }, layers: [
    { car: op(1, 0.045, 0.5, 0.7, 0.14), mod: mod(1, 1.5, 0.06, 0.4, 0.5, 0.12, 'half'), level: 0.85 },
  ] },
  organ: { kind: 'fm', ksl: 0.1, velIndex: 0.2, layers: [
    { car: op(1, 0.008, 0.2, 1, 0.07), mod: mod(2, 0.8, 0.005, 0.1, 1, 0.07), level: 0.5 },
    { car: op(2, 0.008, 0.2, 1, 0.07, 'half'), mod: mod(1, 0.4, 0.005, 0.1, 1, 0.07), level: 0.3, detune: 4 },
  ] },
  bell: { kind: 'fm', ksl: 0.4, velIndex: 0.5, layers: [
    { car: op(1, 0.001, 2.2, 0, 0.9), mod: mod(3.5, 2.6, 0.001, 1.3, 0.1, 0.6), level: 0.6 },
  ] },
  vibes: { kind: 'fm', ksl: 0.4, velIndex: 0.5, layers: [
    { car: op(1, 0.002, 1.6, 0, 0.5), mod: mod(4, 0.9, 0.001, 0.25, 0.05, 0.2), level: 0.75 },
    { car: op(1, 0.001, 0.12, 0, 0.05), mod: mod(10, 0.4, 0.001, 0.04, 0, 0.02), level: 0.15 },
  ] },
  marimba: { kind: 'fm', ksl: 0.5, velIndex: 0.5, layers: [
    { car: op(1, 0.001, 0.38, 0, 0.12), mod: mod(4, 1.3, 0.001, 0.06, 0, 0.04), level: 0.9 },
  ] },
  lead: { kind: 'fm', ksl: 0.25, velIndex: 0.5, vib: { rate: 5.6, depth: 13, delay: 0.22 }, layers: [
    { car: op(1, 0.008, 0.5, 0.7, 0.09), mod: mod(1, 1.25, 0.008, 0.35, 0.65, 0.08, 'fb1'), level: 0.75 },
  ] },
  whistle: { kind: 'fm', ksl: 0.3, velIndex: 0.3, vib: { rate: 5.8, depth: 16, delay: 0.18 }, layers: [
    { car: op(1, 0.02, 0.4, 0.8, 0.1), mod: mod(2, 0.35, 0.02, 0.3, 0.6, 0.08), level: 0.7 },
  ] },
  pad: { kind: 'fm', ksl: 0.2, velIndex: 0.2, vib: { rate: 4.2, depth: 6, delay: 0.4 }, layers: [
    { car: op(1, 0.35, 1.5, 0.75, 0.7), mod: mod(1, 1.0, 0.4, 1.5, 0.7, 0.6, 'abs'), level: 0.42, detune: -7 },
    { car: op(1, 0.35, 1.5, 0.75, 0.7), mod: mod(2, 0.5, 0.4, 1.5, 0.7, 0.6), level: 0.42, detune: 7 },
  ] },
  pluck: { kind: 'fm', ksl: 0.4, velIndex: 0.6, layers: [
    { car: op(1, 0.001, 0.4, 0, 0.06), mod: mod(3, 2.0, 0.001, 0.1, 0.05, 0.04), level: 0.8 },
  ] },
  wood: { kind: 'fm', ksl: 0, velIndex: 0.3, layers: [
    { car: op(1, 0.001, 0.07, 0, 0.03), mod: mod(3.13, 2.2, 0.001, 0.03, 0, 0.02), level: 0.9 },
  ] },
  buzz: { kind: 'fm', ksl: 0, velIndex: 0.3, layers: [
    { car: op(1, 0.004, 0.3, 0.8, 0.04), mod: mod(1.414, 3.5, 0.002, 0.2, 0.8, 0.04), level: 0.7 },
  ] },
} satisfies Record<string, FMPatch>;

export const CHIP = {
  sq25: { kind: 'chip', wave: 'p25', env: { a: 0.004, d: 0.35, s: 0.6, r: 0.05 }, level: 0.42, vib: { rate: 6, depth: 14, delay: 0.2 } },
  sq12: { kind: 'chip', wave: 'p12', env: { a: 0.002, d: 0.2, s: 0.5, r: 0.04 }, level: 0.38, arpRate: 40 },
  sq50: { kind: 'chip', wave: 'p50', env: { a: 0.002, d: 0.25, s: 0.55, r: 0.04 }, level: 0.32 },
  lead: { kind: 'chip', wave: 'p25', env: { a: 0.004, d: 0.4, s: 0.65, r: 0.07 }, level: 0.4, vib: { rate: 5.8, depth: 15, delay: 0.2 }, scoop: { semis: -1, time: 0.04 } },
  wide: { kind: 'chip', wave: 'p25', env: { a: 0.006, d: 0.5, s: 0.7, r: 0.12 }, level: 0.3, vib: { rate: 5.5, depth: 10, delay: 0.25 }, thick: { cents: 9, wave: 'p12', level: 0.7 } },
  arp: { kind: 'chip', wave: 'p12', env: { a: 0.002, d: 0.12, s: 0.35, r: 0.03 }, level: 0.3, arpRate: 36 },
  tri: { kind: 'chip', wave: 'ntri', env: { a: 0.002, d: 0.3, s: 0.85, r: 0.03 }, level: 0.9 },
  blip: { kind: 'chip', wave: 'p50', env: { a: 0.001, d: 0.06, s: 0, r: 0.02 }, level: 0.35 },
} satisfies Record<string, ChipPatch>;

export interface NoteOpts { chord?: number[]; vel: number; seed?: number }

/** Play one note of any patch. Returns the time it has gone quiet. */
export function playNote(ctx: BaseAudioContext, out: AudioNode, p: Patch, t: number, m: number, dur: number, o: NoteOpts): number {
  return p.kind === 'fm' ? playFM(ctx, out, p, t, m, dur, o.vel) : playChip(ctx, out, p, t, m, dur, o);
}

function vibrato(ctx: BaseAudioContext, t: number, end: number, v: { rate: number; depth: number; delay: number }, targets: AudioParam[]): void {
  if (end - t < v.delay + 0.05) return;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = v.rate;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.setValueAtTime(0, t + v.delay);
  g.gain.linearRampToValueAtTime(v.depth, t + v.delay + 0.25);
  lfo.connect(g);
  for (const p of targets) g.connect(p);
  lfo.start(t);
  lfo.stop(end);
}

export function playFM(ctx: BaseAudioContext, out: AudioNode, p: FMPatch, t: number, m: number, dur: number, vel: number): number {
  const f0 = mtof(m);
  const ksl = Math.pow(2, -(p.ksl ?? 0) * Math.max(0, (m - 60) / 12));
  const vi = p.velIndex ?? 0.5;
  const amp = 0.3 + 0.7 * vel;
  let end = t;
  const detunes: AudioParam[] = [];
  const stops: OscillatorNode[] = [];
  for (const L of p.layers) {
    const f = f0 * Math.pow(2, (L.detune ?? 0) / 1200);
    const car = ctx.createOscillator();
    setWave(ctx, car, L.car.wave ?? 'sine');
    car.frequency.value = f * L.car.ratio;
    const mo = ctx.createOscillator();
    setWave(ctx, mo, L.mod.wave ?? 'sine');
    const mf = L.mod.fixed ?? f * L.mod.ratio;
    mo.frequency.value = mf;
    const mg = ctx.createGain();
    const idx = L.mod.index * ksl * (1 - vi + vi * vel);
    adsr(mg.gain, t, dur, idx * mf, L.mod);
    mo.connect(mg).connect(car.frequency);
    const ag = ctx.createGain();
    const e = adsr(ag.gain, t, dur, L.level * amp, L.car);
    car.connect(ag).connect(out);
    end = Math.max(end, e);
    detunes.push(car.detune, mo.detune);
    stops.push(car, mo);
  }
  if (p.scoop) {
    for (const d of detunes) { d.setValueAtTime(p.scoop.semis * 100, t); d.linearRampToValueAtTime(0, t + p.scoop.time); }
  }
  if (p.vib) vibrato(ctx, t, end, p.vib, detunes);
  for (const o of stops) { o.start(t); o.stop(end); }
  return end;
}

export function playChip(ctx: BaseAudioContext, out: AudioNode, p: ChipPatch, t: number, m: number, dur: number, o: NoteOpts): number {
  const amp = p.level * (0.35 + 0.65 * o.vel);
  const g = ctx.createGain();
  const end = adsr(g.gain, t, dur, amp, p.env);
  g.connect(out);
  const oscs: OscillatorNode[] = [];
  const mk = (w: Wave, cents: number, lvl: number) => {
    const osc = ctx.createOscillator();
    setWave(ctx, osc, w);
    osc.detune.value = cents;
    if (lvl === 1) osc.connect(g);
    else { const lg = ctx.createGain(); lg.gain.value = lvl; osc.connect(lg).connect(g); }
    oscs.push(osc);
    return osc;
  };
  mk(p.wave, 0, 1);
  if (p.thick) mk(p.thick.wave ?? p.wave, p.thick.cents, p.thick.level);
  const notes = o.chord && o.chord.length > 1 ? o.chord : [m];
  for (const osc of oscs) {
    const f = osc.frequency;
    if (notes.length > 1) {
      const step = 1 / (p.arpRate ?? 40);
      let i = 0;
      for (let tt = t; tt < end; tt += step) f.setValueAtTime(mtof(notes[i++ % notes.length]), tt);
    } else {
      f.setValueAtTime(mtof(m), t);
      if (p.drop) f.exponentialRampToValueAtTime(mtof(m - p.drop), t + Math.max(0.02, dur));
    }
    if (p.scoop) { osc.detune.setValueAtTime(osc.detune.value + p.scoop.semis * 100, t); osc.detune.linearRampToValueAtTime(osc.detune.value, t + p.scoop.time); }
  }
  if (p.vib && notes.length === 1) vibrato(ctx, t, end, p.vib, oscs.map((x) => x.detune));
  for (const osc of oscs) { osc.start(t); osc.stop(end); }
  return end;
}

// ---------------------------------------------------------------- drums

export type DrumName = 'k' | 's' | 'h' | 'oh' | 'hp' | 'c' | 'r' | 'cr' | 'rim' | 'sh' | 'tl' | 'th' | 'br';

export interface DrumSpec {
  tone?: { wave: Wave; f0: number; f1: number; sweep: number; decay: number; level: number };
  noise?: { kind: NoiseKind; rate?: number; type: BiquadFilterType; freq: number; q?: number; decay: number; level: number; claps?: number; attack?: number };
  metal?: { base: number; freq: number; decay: number; level: number };
  gain?: number;
  pan?: number;
}
export type Kit = Partial<Record<DrumName, DrumSpec>>;

const tone = (wave: Wave, f0: number, f1: number, sweep: number, decay: number, level: number) => ({ wave, f0, f1, sweep, decay, level });

export const KITS = {
  /** OPL rhythm-mode flavour: sine kicks, FM-ish snare, thin hats */
  fm: {
    k: { tone: tone('sine', 140, 48, 0.035, 0.32, 1), noise: { kind: 'white', type: 'lowpass', freq: 1200, decay: 0.02, level: 0.25 } },
    s: { tone: tone('tri', 230, 175, 0.03, 0.1, 0.55), noise: { kind: 'white', type: 'bandpass', freq: 2600, q: 0.7, decay: 0.16, level: 0.75 } },
    h: { noise: { kind: 'white', type: 'highpass', freq: 7500, decay: 0.045, level: 0.4 }, pan: 0.25 },
    oh: { noise: { kind: 'white', type: 'highpass', freq: 7000, decay: 0.28, level: 0.33 }, pan: 0.25 },
    c: { noise: { kind: 'white', type: 'bandpass', freq: 1500, q: 1.2, decay: 0.16, level: 0.9, claps: 3 } },
    cr: { metal: { base: 1, freq: 7500, decay: 1.4, level: 0.35 }, noise: { kind: 'white', type: 'highpass', freq: 5000, decay: 1.2, level: 0.22 }, pan: -0.3 },
    tl: { tone: tone('sine', 190, 120, 0.06, 0.22, 0.8), pan: -0.25 },
    th: { tone: tone('sine', 280, 180, 0.06, 0.2, 0.75), pan: 0.2 },
    rim: { tone: tone('tri', 820, 780, 0.01, 0.035, 0.5), noise: { kind: 'white', type: 'bandpass', freq: 3000, decay: 0.02, level: 0.3 } },
    sh: { noise: { kind: 'white', type: 'bandpass', freq: 6500, q: 1.5, decay: 0.05, level: 0.35, attack: 0.012 }, pan: 0.35 },
  },
  /** chip: triangle thump kick, LFSR noise snare and hats */
  chip: {
    k: { tone: tone('ntri', 160, 40, 0.03, 0.18, 1.1) },
    s: { tone: tone('p50', 220, 150, 0.02, 0.05, 0.25), noise: { kind: 'lfsr', rate: 0.5, type: 'lowpass', freq: 9000, decay: 0.15, level: 0.65 } },
    h: { noise: { kind: 'lfsr', rate: 1, type: 'highpass', freq: 6000, decay: 0.035, level: 0.38 }, pan: 0.2 },
    oh: { noise: { kind: 'lfsr', rate: 1, type: 'highpass', freq: 5000, decay: 0.22, level: 0.28 }, pan: 0.2 },
    c: { noise: { kind: 'lfsr', rate: 0.35, type: 'bandpass', freq: 1800, q: 0.8, decay: 0.12, level: 0.9, claps: 2 } },
    cr: { noise: { kind: 'lfsr93', rate: 0.7, type: 'highpass', freq: 3000, decay: 0.9, level: 0.3 }, pan: -0.2 },
    tl: { tone: tone('ntri', 220, 110, 0.08, 0.16, 0.9) },
    th: { tone: tone('ntri', 330, 170, 0.08, 0.14, 0.85) },
    rim: { noise: { kind: 'lfsr93', rate: 1, type: 'bandpass', freq: 2500, decay: 0.03, level: 0.4 } },
    sh: { noise: { kind: 'lfsr', rate: 1, type: 'highpass', freq: 8000, decay: 0.03, level: 0.22 }, pan: 0.3 },
  },
  /** brushes, ride and a soft kick for the lounge */
  jazz: {
    k: { tone: tone('sine', 95, 50, 0.04, 0.3, 0.85) },
    s: { noise: { kind: 'white', type: 'bandpass', freq: 3200, q: 0.5, decay: 0.2, level: 0.42, attack: 0.02 }, pan: 0.1 },
    br: { noise: { kind: 'white', type: 'bandpass', freq: 4200, q: 0.6, decay: 0.12, level: 0.2, attack: 0.04 }, pan: 0.1 },
    r: { metal: { base: 1, freq: 9000, decay: 0.75, level: 0.26 }, noise: { kind: 'white', type: 'highpass', freq: 9000, decay: 0.18, level: 0.1 }, pan: 0.35 },
    hp: { noise: { kind: 'white', type: 'bandpass', freq: 8000, q: 1, decay: 0.05, level: 0.22 }, pan: -0.3 },
    rim: { tone: tone('tri', 760, 720, 0.01, 0.04, 0.45), noise: { kind: 'white', type: 'bandpass', freq: 2600, decay: 0.03, level: 0.25 }, pan: 0.1 },
    cr: { metal: { base: 0.8, freq: 6500, decay: 1.6, level: 0.3 }, pan: -0.3 },
    tl: { tone: tone('sine', 160, 120, 0.05, 0.25, 0.7), pan: -0.2 },
    th: { tone: tone('sine', 230, 180, 0.05, 0.22, 0.65), pan: 0.2 },
  },
  /** modern: punchy kick with click, layered clap, crisp hats */
  modern: {
    k: { tone: tone('sine', 165, 46, 0.028, 0.38, 1.15), noise: { kind: 'white', type: 'highpass', freq: 2500, decay: 0.012, level: 0.3 } },
    s: { tone: tone('tri', 200, 170, 0.02, 0.09, 0.4), noise: { kind: 'white', type: 'bandpass', freq: 2200, q: 0.6, decay: 0.2, level: 0.7 } },
    c: { noise: { kind: 'white', type: 'bandpass', freq: 1300, q: 1, decay: 0.2, level: 1, claps: 3 }, gain: 0.9 },
    h: { noise: { kind: 'white', type: 'highpass', freq: 9000, decay: 0.04, level: 0.32 }, pan: 0.2 },
    oh: { noise: { kind: 'white', type: 'highpass', freq: 8000, decay: 0.22, level: 0.3 }, metal: { base: 1.2, freq: 10000, decay: 0.2, level: 0.1 }, pan: 0.2 },
    sh: { noise: { kind: 'white', type: 'bandpass', freq: 7000, q: 1.2, decay: 0.055, level: 0.3, attack: 0.015 }, pan: -0.3 },
    cr: { metal: { base: 1, freq: 7000, decay: 1.8, level: 0.28 }, noise: { kind: 'white', type: 'highpass', freq: 6000, decay: 1.5, level: 0.2 }, pan: -0.25 },
    tl: { tone: tone('sine', 150, 95, 0.05, 0.3, 0.85), pan: -0.25 },
    th: { tone: tone('sine', 220, 150, 0.05, 0.26, 0.8), pan: 0.25 },
    rim: { tone: tone('tri', 900, 850, 0.01, 0.03, 0.4), pan: 0.1 },
  },
} satisfies Record<string, Kit>;

const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];

/** One drum hit; `r` is a deterministic per-hit RNG (noise start offset). Returns the time it has gone quiet. */
export function playDrum(ctx: BaseAudioContext, out: AudioNode, d: DrumSpec, t: number, vel: number, r: () => number): number {
  let end = t + 0.05;
  const v = vel * (d.gain ?? 1);
  if (d.tone) {
    const T = d.tone;
    const o = ctx.createOscillator();
    setWave(ctx, o, T.wave);
    o.frequency.setValueAtTime(T.f0, t);
    o.frequency.setTargetAtTime(T.f1, t, T.sweep);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(T.level * v, t + 0.0015);
    g.gain.setTargetAtTime(0, t + 0.0015, T.decay / 3);
    o.connect(g).connect(out);
    const e = t + T.decay * 2.2;
    o.start(t); o.stop(e);
    end = Math.max(end, e);
  }
  if (d.noise) {
    const N = d.noise;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, N.kind);
    src.playbackRate.value = N.rate ?? 1;
    const f = ctx.createBiquadFilter();
    f.type = N.type;
    f.frequency.value = N.freq;
    f.Q.value = N.q ?? 0.707;
    const g = ctx.createGain();
    const a = N.attack ?? 0.001;
    const pk = N.level * v;
    g.gain.setValueAtTime(0, t);
    if (N.claps) {
      for (let i = 0; i < N.claps; i++) {
        const tt = t + i * 0.011;
        g.gain.setValueAtTime(0.0001, tt);
        g.gain.linearRampToValueAtTime(pk * (i === N.claps - 1 ? 1 : 0.8), tt + 0.001);
        g.gain.setTargetAtTime(0.0001, tt + 0.001, 0.003);
      }
      const tt = t + N.claps * 0.011;
      g.gain.setValueAtTime(pk * 0.9, tt);
      g.gain.setTargetAtTime(0, tt, N.decay / 3);
    } else {
      g.gain.linearRampToValueAtTime(pk, t + a);
      g.gain.setTargetAtTime(0, t + a, N.decay / 3);
    }
    src.connect(f).connect(g).connect(out);
    const e = t + a + (N.claps ? 0.04 : 0) + N.decay * 2.2;
    src.start(t, r() * 0.8);
    src.stop(e);
    end = Math.max(end, e);
  }
  if (d.metal) {
    const M = d.metal;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = M.freq; bp.Q.value = 0.9;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = M.freq * 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(M.level * v, t + 0.001);
    g.gain.setTargetAtTime(M.level * v * 0.35, t + 0.001, 0.012);
    g.gain.setTargetAtTime(0, t + 0.02, M.decay / 3);
    bp.connect(hp).connect(g).connect(out);
    const e = t + M.decay * 2.2;
    for (const f of METAL) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f * M.base;
      o.connect(bp);
      o.start(t); o.stop(e);
    }
    end = Math.max(end, e);
  }
  return end;
}

export { rng };

// ---------------------------------------------------------------- length estimates (mirror adsr/playDrum)

function envEnd(e: Env, dur: number): number {
  const atk = Math.min(Math.max(0.0015, e.a), Math.max(dur, 0.0015));
  const off = Math.max(atk + 0.0005, dur);
  const quiet = e.s <= 0.001 ? Math.min(off + e.r * 2, atk + e.d * 2.2) : off + e.r * 2;
  return Math.max(quiet, atk + 0.01) + 0.02;
}

/** Seconds from note-on until a note of this patch is silent. */
export function noteLength(p: Patch, dur: number): number {
  return p.kind === 'fm' ? Math.max(...p.layers.map((L) => envEnd(L.car, dur))) : envEnd(p.env, dur);
}

export function drumLength(d: DrumSpec): number {
  let e = 0.05;
  if (d.tone) e = Math.max(e, d.tone.decay * 2.2);
  if (d.noise) e = Math.max(e, (d.noise.attack ?? 0.001) + (d.noise.claps ? 0.04 : 0) + d.noise.decay * 2.2);
  if (d.metal) e = Math.max(e, d.metal.decay * 2.2);
  return e;
}
