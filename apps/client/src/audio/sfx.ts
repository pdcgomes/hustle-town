// SFX: an sfxr-style parametric voice (pitch sweeps, arps, vibrato, filter sweeps, noise bursts) plus tiny FM/chip note
// sequences. Two flavours: "fm" (bloopy FM mallets and keys) and "chip" (crunchy pulses and LFSR noise).
import { midi as m, mtof, noiseBuffer, type NoiseKind, rng, setWave, type Wave } from './core';
import { Mix, type MixDef } from './mix';
import { CHIP, type ChipPatch, FM, type FMPatch, KITS, type Kit, playDrum, playNote, type DrumName } from './voices';

export interface Blip {
  wave: Wave;
  /** start pitch (note name or Hz) and optional end pitch for an exponential sweep */
  f: string | number;
  to?: string | number;
  at?: number;
  dur: number;
  vol?: number;
  attack?: number;
  /** fraction of dur held at full level before the decay (sfxr "sustain") */
  sus?: number;
  /** semitone offsets stepped at arpRate (sfxr arpeggio) */
  arp?: number[];
  arpRate?: number;
  vib?: [number, number];
  lp?: [number, number];
  pan?: number;
}
export interface Hiss { at?: number; dur: number; kind?: NoiseKind; type?: BiquadFilterType; f: number; to?: number; q?: number; vol?: number; rate?: number; rateTo?: number; attack?: number }

const hz = (x: string | number) => (typeof x === 'number' ? x : mtof(m(x)));

export class SfxKit {
  private readonly r = rng(7);
  constructor(readonly ctx: BaseAudioContext, readonly out: AudioNode, readonly wet: AudioNode) {}

  blip(b: Blip): void {
    const { ctx } = this;
    const t = b.at ?? 0;
    const o = ctx.createOscillator();
    setWave(ctx, o, b.wave);
    const f0 = hz(b.f);
    o.frequency.setValueAtTime(f0, t);
    if (b.to != null) o.frequency.exponentialRampToValueAtTime(hz(b.to), t + b.dur);
    if (b.arp) {
      const step = 1 / (b.arpRate ?? 30);
      b.arp.forEach((s, i) => o.frequency.setValueAtTime(f0 * Math.pow(2, s / 12), t + i * step));
    }
    if (b.vib) {
      const l = ctx.createOscillator(); l.frequency.value = b.vib[0];
      const g = ctx.createGain(); g.gain.value = b.vib[1];
      l.connect(g).connect(o.detune); l.start(t); l.stop(t + b.dur + 0.01);
    }
    const g = ctx.createGain();
    const vol = b.vol ?? 0.5;
    const a = b.attack ?? 0.002;
    const hold = t + a + (b.dur - a) * (b.sus ?? 0.3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.setValueAtTime(vol, hold);
    g.gain.exponentialRampToValueAtTime(0.0005, t + b.dur);
    g.gain.setValueAtTime(0, t + b.dur + 0.001);
    let head: AudioNode = o;
    if (b.lp) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(b.lp[0], t); f.frequency.exponentialRampToValueAtTime(b.lp[1], t + b.dur);
      head.connect(f); head = f;
    }
    head.connect(g);
    this.route(g, b.pan);
    o.start(t); o.stop(t + b.dur + 0.02);
  }

  hiss(h: Hiss): void {
    const { ctx } = this;
    const t = h.at ?? 0;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, h.kind ?? 'white');
    src.playbackRate.setValueAtTime(h.rate ?? 1, t);
    if (h.rateTo) src.playbackRate.exponentialRampToValueAtTime(h.rateTo, t + h.dur);
    const f = ctx.createBiquadFilter();
    f.type = h.type ?? 'bandpass';
    f.frequency.setValueAtTime(h.f, t);
    if (h.to) f.frequency.exponentialRampToValueAtTime(h.to, t + h.dur);
    f.Q.value = h.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(h.vol ?? 0.4, t + (h.attack ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0005, t + h.dur);
    g.gain.setValueAtTime(0, t + h.dur + 0.001);
    src.connect(f).connect(g);
    this.route(g);
    src.start(t, this.r() * 0.5); src.stop(t + h.dur + 0.02);
  }

  /** One note (or several, an array) on an FM or chip patch. */
  note(p: FMPatch | ChipPatch, n: string | string[], at: number, dur: number, vel = 0.8, o: { wet?: boolean; arp?: boolean } = {}): void {
    const dest = o.wet ? this.wet : this.out;
    const ns = (Array.isArray(n) ? n : [n]).map(m);
    if (o.arp && p.kind === 'chip') playNote(this.ctx, dest, p, at, ns[0], dur, { vel, chord: ns });
    else for (const x of ns) playNote(this.ctx, dest, p, at, x, dur, { vel });
  }

  /** Notes in sequence: [[note, at, dur], ...] */
  seq(p: FMPatch | ChipPatch, notes: [string | string[], number, number][], vel = 0.8, o: { wet?: boolean; arp?: boolean } = {}): void {
    for (const [n, at, d] of notes) this.note(p, n, at, d, vel, o);
  }

  drum(kit: Kit, h: DrumName, at: number, vel = 0.8): void {
    playDrum(this.ctx, this.wet, kit[h]!, at, vel, this.r);
  }

  private route(n: AudioNode, pan?: number): void {
    if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; n.connect(p).connect(this.out); }
    else n.connect(this.out);
  }
}

export interface Sfx { id: string; name: string; len: number; build: (s: SfxKit) => void }

export const SFX_MIX: MixDef = { reverb: { decay: 0.6, wet: 0.6, tone: 0.5 }, comp: { threshold: -14, ratio: 2 } };

export function buildSfx(ctx: BaseAudioContext, mix: Mix, sfx: Sfx): void {
  const out = mix.channel('dry', { gain: 1, rev: 0.05 });
  const wet = mix.channel('wet', { gain: 1, rev: 0.22 });
  sfx.build(new SfxKit(ctx, out, wet));
}

// ---------------------------------------------------------------- patches tuned short for SFX

const shorten = (p: FMPatch, d: number, r: number): FMPatch => ({ ...p, layers: p.layers.map((L) => ({ ...L, car: { ...L.car, d: Math.min(L.car.d, d), r: Math.min(L.car.r, r) } })) });
const tick = shorten(FM.marimba, 0.18, 0.05);
const mallet = shorten(FM.marimba, 0.32, 0.08);
const chime = shorten(FM.bell, 0.7, 0.25);
const glass: FMPatch = { kind: 'fm', ksl: 0.2, layers: [{ car: { ratio: 1, a: 0.001, d: 0.32, s: 0, r: 0.1 }, mod: { ratio: 7, index: 1.1, a: 0.001, d: 0.2, s: 0.1, r: 0.1 }, level: 0.6 }] };
const keys = shorten(FM.epiano, 1.0, 0.18);
const vib = shorten(FM.vibes, 0.6, 0.15);
const vibS = shorten(FM.vibes, 0.28, 0.07);
const chimeS = shorten(FM.bell, 0.3, 0.08);
const sq = CHIP.sq50;
const pul: ChipPatch = { ...CHIP.sq25, vib: undefined, env: { a: 0.002, d: 0.15, s: 0.6, r: 0.03 } };
const thin: ChipPatch = { ...CHIP.sq12, env: { a: 0.002, d: 0.2, s: 0.7, r: 0.04 } };
const tri: ChipPatch = { ...CHIP.tri, env: { a: 0.002, d: 0.2, s: 0.8, r: 0.03 } };

// ---------------------------------------------------------------- FM flavour

export const SFX_FM: Sfx[] = [
  { id: 'tap', name: 'UI tap', len: 0.3, build: (s) => s.note(tick, 'G6', 0, 0.03, 0.6) },
  { id: 'open', name: 'Open location', len: 0.5, build: (s) => {
    s.seq(mallet, [['C6', 0, 0.05], ['G6', 0.06, 0.08]], 0.75);
    s.hiss({ dur: 0.22, f: 700, to: 3200, q: 1.5, vol: 0.12, attack: 0.08 });
  } },
  { id: 'close', name: 'Close window', len: 0.4, build: (s) => {
    s.seq(mallet, [['G6', 0, 0.05], ['C6', 0.06, 0.07]], 0.6);
    s.hiss({ dur: 0.16, f: 3000, to: 700, q: 1.5, vol: 0.08, attack: 0.02 });
  } },
  { id: 'step', name: 'Walk step', len: 0.2, build: (s) => {
    s.note(FM.wood, 'E4', 0, 0.03, 0.5);
    s.hiss({ dur: 0.05, type: 'lowpass', f: 700, vol: 0.18 });
  } },
  { id: 'arrive', name: 'Arrive at a stop', len: 0.6, build: (s) => s.seq(vibS, [['E6', 0, 0.06], ['B6', 0.07, 0.1]], 0.75) },
  { id: 'buy', name: 'Buy (cha-ching)', len: 0.7, build: (s) => {
    s.note(FM.wood, 'C6', 0, 0.02, 0.6);
    s.hiss({ at: 0.015, dur: 0.07, type: 'highpass', f: 4500, vol: 0.45 });
    s.seq(glass, [['B6', 0.06, 0.05], ['E7', 0.11, 0.1]], 0.85);
  } },
  { id: 'work', name: 'Work shift done', len: 0.9, build: (s) => {
    s.seq(keys, [['C5', 0, 0.3], ['E5', 0.05, 0.25], ['G5', 0.1, 0.2]], 0.7);
    s.note(chime, 'C7', 0.15, 0.1, 0.5, { wet: true });
  } },
  { id: 'class', name: 'Class done', len: 0.9, build: (s) => {
    s.seq(mallet, [['C6', 0, 0.04], ['E6', 0.045, 0.04], ['G6', 0.09, 0.04], ['B6', 0.135, 0.04], ['D7', 0.18, 0.1]], 0.7);
    s.note(glass, 'D7', 0.18, 0.12, 0.6, { wet: true });
  } },
  { id: 'hired', name: 'Get hired', len: 1.2, build: (s) => {
    s.seq(FM.stab, [[['F4', 'A4', 'C5'], 0, 0.09], [['G4', 'B4', 'D5'], 0.12, 0.09], [['C5', 'E5', 'G5', 'C6'], 0.24, 0.4]], 0.85);
    s.note(chime, 'G6', 0.24, 0.2, 0.5, { wet: true });
  } },
  { id: 'fired', name: 'Fired', len: 1.0, build: (s) => {
    s.seq(keys, [['D5', 0, 0.12], ['Bb4', 0.09, 0.12], ['G4', 0.18, 0.4]], 0.75);
    s.blip({ wave: 'sine', f: 'G2', to: 55, at: 0.18, dur: 0.35, vol: 0.7, sus: 0.2 });
  } },
  { id: 'deal-offer', name: 'Deal offered', len: 0.6, build: (s) => s.seq(vibS, [['E6', 0, 0.08], ['A6', 0.12, 0.1]], 0.8) },
  { id: 'deal-yes', name: 'Deal accepted', len: 0.6, build: (s) => {
    s.seq(mallet, [['G5', 0, 0.05], ['C6', 0.06, 0.05], ['E6', 0.12, 0.1]], 0.75);
    s.note(glass, 'E7', 0.12, 0.06, 0.45);
  } },
  { id: 'deal-no', name: 'Deal declined', len: 0.4, build: (s) => s.seq(FM.pluck, [['A4', 0, 0.06], ['E4', 0.1, 0.09]], 0.7) },
  { id: 'sabotage', name: 'Sabotage hit', len: 0.5, build: (s) => {
    s.blip({ wave: 'fb2', f: 900, to: 70, dur: 0.28, vol: 0.45, sus: 0.1, lp: [4000, 300] });
    s.hiss({ dur: 0.22, f: 1600, to: 250, q: 0.8, vol: 0.4 });
    s.note(FM.wood, 'C4', 0, 0.03, 0.8);
  } },
  { id: 'blocked', name: 'Blocked / error', len: 0.4, build: (s) => s.seq(FM.buzz, [['A3', 0, 0.07], ['A3', 0.11, 0.09]], 0.7) },
  { id: 'goal', name: 'Goal met', len: 1.6, build: (s) => {
    s.seq(keys, [['C5', 0, 0.6], ['E5', 0.05, 0.55], ['G5', 0.1, 0.5], ['B5', 0.15, 0.45], ['D6', 0.2, 0.4]], 0.65);
    s.seq(chime, [['G6', 0.28, 0.2], ['C7', 0.36, 0.3]], 0.55, { wet: true });
  } },
  { id: 'week-start', name: 'Week starts', len: 1.3, build: (s) => {
    s.seq(mallet, [['C6', 0, 0.06], ['D6', 0.08, 0.06], ['G6', 0.16, 0.1]], 0.75);
    s.note(keys, ['F4', 'A4', 'C5', 'E5'], 0.16, 0.5, 0.6);
  } },
  { id: 'week-end', name: 'Week ends / results', len: 1.6, build: (s) => {
    s.note(keys, ['D4', 'F4', 'A4', 'C5'], 0, 0.17, 0.6);
    s.note(keys, ['G4', 'B4', 'D5', 'F5'], 0.2, 0.17, 0.6);
    s.note(keys, ['C4', 'E4', 'G4', 'B4', 'D5'], 0.4, 0.6, 0.65);
    s.note(chime, 'E6', 0.4, 0.3, 0.5, { wet: true });
  } },
  { id: 'won', name: 'Game won', len: 2.6, build: (s) => {
    s.seq(FM.brass, [['G4', 0, 0.09], ['C5', 0.1, 0.09], ['E5', 0.2, 0.09], ['G5', 0.3, 0.14]], 0.8);
    s.note(FM.brass, ['C5', 'E5', 'G5', 'C6'], 0.48, 0.8, 0.85);
    s.note(FM.bass, 'C2', 0.48, 0.8, 0.8);
    s.seq(chime, [['C7', 0.48, 0.2], ['E7', 0.58, 0.2], ['G7', 0.68, 0.3]], 0.45, { wet: true });
    s.drum(KITS.fm, 'cr', 0.48, 0.7);
    s.drum(KITS.fm, 'k', 0.48, 0.9);
  } },
  { id: 'lost', name: 'Game lost', len: 2.4, build: (s) => {
    s.note(keys, ['Ab3', 'C4', 'F4'], 0, 0.6, 0.6);
    s.note(keys, ['G3', 'C4', 'E4'], 0.65, 1.0, 0.55);
    s.seq(vib, [['Eb5', 0, 0.3], ['D5', 0.33, 0.3], ['C5', 0.65, 0.8]], 0.55, { wet: true });
  } },
  { id: 'ping', name: 'Notification / chat ping', len: 0.5, build: (s) => s.seq(chimeS, [['B6', 0, 0.05], ['E7', 0.07, 0.07]], 0.6) },
];

// ---------------------------------------------------------------- chip flavour

export const SFX_CHIP: Sfx[] = [
  { id: 'tap', name: 'UI tap', len: 0.1, build: (s) => s.blip({ wave: 'p12', f: 1400, dur: 0.028, vol: 0.45, sus: 0.6 }) },
  { id: 'open', name: 'Open location', len: 0.2, build: (s) => s.blip({ wave: 'p25', f: 'C6', arp: [0, 4, 7, 12], arpRate: 32, dur: 0.13, vol: 0.45, sus: 0.6 }) },
  { id: 'close', name: 'Close window', len: 0.2, build: (s) => s.blip({ wave: 'p25', f: 'C6', arp: [12, 7, 4, 0], arpRate: 32, dur: 0.13, vol: 0.4, sus: 0.6 }) },
  { id: 'step', name: 'Walk step', len: 0.1, build: (s) => {
    s.hiss({ dur: 0.025, kind: 'lfsr', type: 'highpass', f: 2500, vol: 0.35 });
    s.blip({ wave: 'ntri', f: 180, to: 80, dur: 0.04, vol: 0.6, sus: 0.2 });
  } },
  { id: 'arrive', name: 'Arrive at a stop', len: 0.3, build: (s) => s.seq(pul, [['G5', 0, 0.05], ['D6', 0.06, 0.14]], 0.75) },
  { id: 'buy', name: 'Buy (cha-ching)', len: 0.35, build: (s) => {
    s.hiss({ dur: 0.05, kind: 'lfsr93', type: 'highpass', f: 3000, vol: 0.35 });
    s.blip({ wave: 'p25', f: 'A6', arp: [0, 7, 12, 16, 19], arpRate: 45, at: 0.03, dur: 0.25, vol: 0.4, sus: 0.5 });
  } },
  { id: 'work', name: 'Work shift done', len: 0.4, build: (s) => s.seq(pul, [['C5', 0, 0.045], ['E5', 0.05, 0.045], ['G5', 0.1, 0.045], ['C6', 0.15, 0.16]], 0.75) },
  { id: 'class', name: 'Class done', len: 0.55, build: (s) => {
    s.seq(thin, ['C6', 'D6', 'E6', 'F6', 'G6', 'A6', 'B6'].map((n, i) => [n, i * 0.03, 0.026] as [string, number, number]), 0.7);
    s.blip({ wave: 'p12', f: 'C7', at: 0.21, dur: 0.25, vol: 0.4, sus: 0.6, vib: [9, 25] });
  } },
  { id: 'hired', name: 'Get hired', len: 0.8, build: (s) => {
    s.note(CHIP.sq12, ['F5', 'A5', 'C6'], 0, 0.1, 0.8, { arp: true });
    s.note(CHIP.sq12, ['G5', 'B5', 'D6'], 0.12, 0.1, 0.8, { arp: true });
    s.note(CHIP.sq12, ['C6', 'E6', 'G6'], 0.24, 0.35, 0.85, { arp: true });
    s.seq(tri, [['F3', 0, 0.1], ['G3', 0.12, 0.1], ['C3', 0.24, 0.35]], 0.9);
  } },
  { id: 'fired', name: 'Fired', len: 0.6, build: (s) => {
    s.blip({ wave: 'p50', f: 700, to: 110, dur: 0.45, vol: 0.4, sus: 0.5, vib: [12, 40] });
    s.hiss({ at: 0.35, dur: 0.15, kind: 'lfsr', type: 'lowpass', f: 1200, vol: 0.4, rate: 0.4 });
  } },
  { id: 'deal-offer', name: 'Deal offered', len: 0.3, build: (s) => s.seq(pul, [['E6', 0, 0.045], ['A6', 0.05, 0.045], ['E6', 0.1, 0.045], ['A6', 0.15, 0.08]], 0.7) },
  { id: 'deal-yes', name: 'Deal accepted', len: 0.25, build: (s) => {
    s.blip({ wave: 'p12', f: 500, to: 2000, dur: 0.09, vol: 0.4, sus: 0.8 });
    s.blip({ wave: 'p25', f: 'C7', at: 0.1, dur: 0.1, vol: 0.4, sus: 0.4 });
  } },
  { id: 'deal-no', name: 'Deal declined', len: 0.25, build: (s) => s.seq(sq, [['G4', 0, 0.06], ['D4', 0.08, 0.1]], 0.7) },
  { id: 'sabotage', name: 'Sabotage hit', len: 0.45, build: (s) => {
    s.hiss({ dur: 0.38, kind: 'lfsr', type: 'lowpass', f: 8000, to: 600, vol: 0.55, rate: 1, rateTo: 0.08 });
    s.blip({ wave: 'p50', f: 400, to: 55, dur: 0.22, vol: 0.4, sus: 0.2 });
  } },
  { id: 'blocked', name: 'Blocked / error', len: 0.25, build: (s) => {
    s.blip({ wave: 'p50', f: 'A2', dur: 0.07, vol: 0.45, sus: 0.9, lp: [2500, 2500] });
    s.blip({ wave: 'p50', f: 'A2', at: 0.1, dur: 0.09, vol: 0.45, sus: 0.9, lp: [2500, 2500] });
  } },
  { id: 'goal', name: 'Goal met', len: 0.9, build: (s) => {
    s.seq(pul, [['C6', 0, 0.035], ['E6', 0.04, 0.035], ['G6', 0.08, 0.035], ['B6', 0.12, 0.035], ['C7', 0.16, 0.035]], 0.7);
    s.note(CHIP.sq12, ['C6', 'E6', 'G6', 'B6'], 0.2, 0.5, 0.75, { arp: true });
    s.note(tri, 'C4', 0.2, 0.45, 0.8);
  } },
  { id: 'week-start', name: 'Week starts', len: 0.7, build: (s) => {
    s.blip({ wave: 'p12', f: 200, to: 1600, dur: 0.15, vol: 0.35, sus: 0.8 });
    s.seq(pul, [['G5', 0.16, 0.05], ['C6', 0.22, 0.05], ['E6', 0.28, 0.2]], 0.75);
  } },
  { id: 'week-end', name: 'Week ends / results', len: 0.8, build: (s) => {
    s.seq(pul, [['E6', 0, 0.07], ['D6', 0.08, 0.07], ['B5', 0.16, 0.07], ['C6', 0.24, 0.32]], 0.75);
    s.seq(tri, [['G3', 0, 0.2], ['C3', 0.24, 0.32]], 0.9);
  } },
  { id: 'won', name: 'Game won', len: 2.3, build: (s) => {
    const ch: [string[], number, number][] = [[['C5', 'E5', 'G5'], 0, 0.22], [['F5', 'A5', 'C6'], 0.25, 0.22], [['G5', 'B5', 'D6'], 0.5, 0.22], [['C6', 'E6', 'G6'], 0.75, 0.9]];
    for (const [n, at, d] of ch) s.note(CHIP.sq12, n, at, d, 0.7, { arp: true });
    s.seq(CHIP.lead, [['G5', 0, 0.11], ['C6', 0.125, 0.11], ['A5', 0.25, 0.22], ['B5', 0.5, 0.22], ['C6', 0.75, 0.9]], 0.85);
    s.seq(tri, [['C3', 0, 0.22], ['F3', 0.25, 0.22], ['G3', 0.5, 0.22], ['C3', 0.75, 0.9]], 0.9);
    s.drum(KITS.chip, 'cr', 0.75, 0.8);
    s.drum(KITS.chip, 'k', 0.75, 0.9);
  } },
  { id: 'lost', name: 'Game lost', len: 1.5, build: (s) => {
    s.seq({ ...CHIP.lead, scoop: undefined }, [['E5', 0, 0.16], ['C5', 0.18, 0.16], ['A4', 0.36, 0.16], ['G#4', 0.54, 0.7]], 0.75);
    s.seq(tri, [['A2', 0, 0.5], ['E2', 0.54, 0.7]], 0.9);
  } },
  { id: 'ping', name: 'Notification / chat ping', len: 0.15, build: (s) => {
    s.blip({ wave: 'p12', f: 1320, dur: 0.04, vol: 0.4, sus: 0.6 });
    s.blip({ wave: 'p12', f: 1760, at: 0.05, dur: 0.06, vol: 0.4, sus: 0.5 });
  } },
];

export { Mix };
