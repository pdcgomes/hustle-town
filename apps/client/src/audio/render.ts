// Offline rendering: songs and cues render to AudioBuffers, loops are cut seamlessly, levels are normalised.
import { SR } from './core';
import { fxTail, Master, Mix, type MixDef, StemMix } from './mix';
import { barLength, type BarPlan, plan, playBar, type Song, stepSeconds } from './seq';

export { SR };
/** seconds of loop body replayed after the end so reverb/delay tails wrap into the loop start */
const WRAP = 6;

export type Kind = 'music' | 'cue' | 'sfx';
/** gated loudness targets (dBFS) and the peak ceiling */
const TARGET: Record<Kind, number> = { music: -17, cue: -17, sfx: -16 };
const CEILING = 0.891; // -1 dBFS

export interface Rendered {
  buffer: AudioBuffer;
  loop: boolean;
  loopStart: number;
  loopEnd: number;
  /** seconds */
  intro: number;
  body: number;
  stats: Stats;
}
export interface Stats { peak: number; loud: number; gain: number; dur: number }

type OfflineCtor = typeof OfflineAudioContext;
function offline(len: number, channels = 2): OfflineAudioContext {
  const C: OfflineCtor = (globalThis as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor }).OfflineAudioContext
    ?? (globalThis as unknown as { webkitOfflineAudioContext: OfflineCtor }).webkitOfflineAudioContext;
  return new C(channels, Math.max(1, Math.ceil(len * SR)), SR);
}

/** Loudness weighting (roughly K-weighting): 2nd-order high-pass ~100 Hz, then a +4 dB shelf above ~1.5 kHz. */
function weigh(x: Float32Array, from: number, to: number): Float32Array {
  const out = new Float32Array(to - from);
  const biquad = (b0: number, b1: number, b2: number, a1: number, a2: number, src: Float32Array, dst: Float32Array) => {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < src.length; i++) {
      const v = src[i];
      const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = y;
      dst[i] = y;
    }
  };
  const w = (2 * Math.PI * 100) / SR, q = 0.5, al = Math.sin(w) / (2 * q), cw = Math.cos(w), a0 = 1 + al;
  biquad((1 + cw) / 2 / a0, -(1 + cw) / a0, (1 + cw) / 2 / a0, (-2 * cw) / a0, (1 - al) / a0, x.subarray(from, to), out);
  const A = Math.pow(10, 4 / 40), ws = (2 * Math.PI * 1500) / SR, as = Math.sin(ws) / 2 * Math.SQRT2, cs = Math.cos(ws), sA = 2 * Math.sqrt(A) * as;
  const b0 = A * ((A + 1) + (A - 1) * cs + sA), b1 = -2 * A * ((A - 1) + (A + 1) * cs), b2 = A * ((A + 1) + (A - 1) * cs - sA);
  const c0 = (A + 1) - (A - 1) * cs + sA, c1 = 2 * ((A - 1) - (A + 1) * cs), c2 = (A + 1) - (A - 1) * cs - sA;
  biquad(b0 / c0, b1 / c0, b2 / c0, c1 / c0, c2 / c0, out, out);
  return out;
}

/** Peak, and gated weighted loudness: mean power of the 50 ms windows within 30 dB of the loudest, as dB. */
export function measure(buf: AudioBuffer, from = 0, to = buf.length): { peak: number; loud: number } {
  const L0 = buf.getChannelData(0);
  const R0 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L0;
  let peak = 0;
  for (let i = from; i < to; i++) { const m = Math.max(Math.abs(L0[i]), Math.abs(R0[i])); if (m > peak) peak = m; }
  const L = weigh(L0, from, to), R = R0 === L0 ? L : weigh(R0, from, to);
  const win = Math.floor(SR * 0.05);
  const wins: number[] = [];
  for (let i = 0; i < L.length; i += win) {
    let s = 0;
    const e = Math.min(L.length, i + win);
    for (let j = i; j < e; j++) s += L[j] * L[j] + R[j] * R[j];
    wins.push(s / (2 * (e - i)));
  }
  const top = Math.max(...wins, 1e-12);
  const gated = wins.filter((w) => w > top * 0.001);
  const ms = gated.reduce((a, b) => a + b, 0) / Math.max(1, gated.length);
  return { peak, loud: 10 * Math.log10(ms + 1e-12) };
}

function normalise(buf: AudioBuffer, kind: Kind, from: number, to: number): Stats {
  const m = measure(buf, from, to);
  let gain = Math.pow(10, (TARGET[kind] - m.loud) / 20);
  if (m.peak * gain > CEILING) gain = CEILING / m.peak;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= gain;
  }
  return { peak: m.peak * gain, loud: m.loud + 20 * Math.log10(gain), gain, dur: buf.length / SR };
}

/** Trim a one-shot's silent tail (below -66 dB of peak) and fade the last 30 ms. */
function trim(buf: AudioBuffer, ctxLen: number): AudioBuffer {
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  const th = peak * 0.0005;
  let last = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = d.length - 1; i > last; i--) if (Math.abs(d[i]) > th) { last = i; break; }
  }
  const len = Math.min(ctxLen, last + Math.floor(SR * 0.02));
  const fade = Math.floor(SR * 0.03);
  const out = new AudioBuffer({ numberOfChannels: buf.numberOfChannels, length: Math.max(1, len), sampleRate: SR });
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c).subarray(0, len);
    const o = out.getChannelData(c);
    o.set(d);
    for (let i = 0; i < fade && i < len; i++) o[len - 1 - i] *= i / fade;
  }
  return out;
}

/** Weighted loudness the summed bars are brought to before the master's compressor (dB). */
const PREMASTER = -20;

/** How many bars render at once (each in its own small OfflineAudioContext). */
const PARALLEL = 4;

/**
 * Render a song. Each bar renders on its own (notes, channel strips, reverb and delay, with their tails) into a main
 * and a pump stem; bars are overlap-added, then the master (pump, sweep, compressor, limiter) runs once.
 * Loops render as [intro][body][the first WRAP s of the body again] and loop over [intro + WRAP, intro + body + WRAP],
 * so every tail that rings past the loop end is already under the loop start. Replayed bars reuse the first pass.
 */
export async function renderSong(song: Song, o: { tempo?: number; kind?: Kind } = {}): Promise<Rendered> {
  const tempo = o.tempo ?? 1;
  const sps = stepSeconds(song, tempo);
  const bpm = 240 / (sps * 16); // the bar-quantised tempo, so tremolo and delay lock to the bars
  const looped = song.loopFrom != null;
  const barS = sps * 16;
  const p = plan(song, tempo, looped ? Math.ceil(WRAP / barS) : 0);
  const fxT = fxTail(song.mix, bpm);
  const total = looped ? p.intro + p.body + Math.round(WRAP * SR) : p.bars.length * p.barLen + Math.round((fxT + 3) * SR);
  const pumped = !!song.mix.pump;
  const final = offline(total / SR);
  const mainBuf = final.createBuffer(2, total, SR);
  const pumpBuf = pumped ? final.createBuffer(2, total, SR) : null;
  const stems = [mainBuf.getChannelData(0), mainBuf.getChannelData(1), ...(pumpBuf ? [pumpBuf.getChannelData(0), pumpBuf.getChannelData(1)] : [])];
  const kicks: number[] = [];

  const done = new Map<string, Promise<{ buf: AudioBuffer; kicks: number[] }>>();
  const renderBar = (bp: BarPlan) => {
    let pr = done.get(bp.key);
    if (!pr) {
      pr = (async () => {
        const len = barLength(song, bp, sps) + fxT;
        const ctx = offline(len, 4);
        const host = new StemMix(ctx, song.mix, { bpm, t0: bp.at / SR, len });
        const k = playBar(ctx, host, song, bp, sps);
        return { buf: await ctx.startRendering(), kicks: k };
      })();
      done.set(bp.key, pr);
    }
    return pr;
  };
  let next = 0;
  const worker = async () => {
    while (next < p.bars.length) {
      const bp = p.bars[next++];
      const { buf, kicks: k } = await renderBar(bp);
      for (const t of k) kicks.push(bp.at / SR + t);
      const n = Math.min(buf.length, total - bp.at);
      for (let c = 0; c < stems.length; c++) {
        const src = buf.getChannelData(c);
        const dst = stems[c];
        for (let i = 0; i < n; i++) dst[bp.at + i] += src[i];
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  done.clear();

  const master = new Master(final, song.mix, final.destination);
  // feed the master a consistent level, so its compressor works the same in every song and the limiter only shaves peaks
  const pw = (b: AudioBuffer) => Math.pow(10, measure(b).loud / 10);
  const pre = 10 * Math.log10(pw(mainBuf) + (pumpBuf ? pw(pumpBuf) : 0));
  master.input.gain.value = (song.mix.drive ?? 1) * Math.pow(10, (PREMASTER - pre) / 20);
  const play = (b: AudioBuffer, to: AudioNode) => { const s = final.createBufferSource(); s.buffer = b; s.connect(to); s.start(0); };
  play(mainBuf, master.input);
  if (pumpBuf) {
    play(pumpBuf, master.pumpIn);
    for (const t of kicks.sort((a, b) => a - b)) master.duck(t);
  }
  for (const s of p.sweeps) {
    const f = master.lp.frequency;
    f.setValueAtTime(s.from, s.at / SR);
    f.exponentialRampToValueAtTime(s.to, (s.at + s.len) / SR);
    f.setValueAtTime(20000, (s.at + s.len) / SR + 0.001);
  }
  let buf = await final.startRendering();
  const introS = p.intro / SR;
  const bodyS = p.body / SR;
  if (!looped) {
    buf = trim(buf, buf.length);
    const stats = normalise(buf, o.kind ?? 'cue', 0, buf.length);
    return { buffer: buf, loop: false, loopStart: 0, loopEnd: buf.length / SR, intro: introS, body: bodyS, stats };
  }
  const ls = p.intro + Math.round(WRAP * SR);
  const le = ls + p.body;
  const stats = normalise(buf, o.kind ?? 'music', ls, le);
  return { buffer: buf, loop: true, loopStart: ls / SR, loopEnd: le / SR, intro: introS, body: bodyS, stats };
}

/** Render a one-shot built directly against a context (SFX). */
export async function renderCue(maxLen: number, build: (ctx: BaseAudioContext, mix: Mix) => void, mixDef: MixDef, kind: Kind = 'sfx'): Promise<Rendered> {
  const ctx = offline(maxLen + 1.5);
  const mix = new Mix(ctx, mixDef, 120, ctx.destination, maxLen + 1.5);
  build(ctx, mix);
  let buf = await ctx.startRendering();
  buf = trim(buf, buf.length);
  const stats = normalise(buf, kind, 0, buf.length);
  return { buffer: buf, loop: false, loopStart: 0, loopEnd: buf.length / SR, intro: 0, body: buf.length / SR, stats };
}

/** 16-bit stereo WAV. For loops: intro, the body, then the body again so the seam can be heard. */
export function toWav(r: Rendered): Uint8Array {
  const b = r.buffer;
  const segs: [number, number][] = r.loop
    ? [[0, Math.round(r.loopEnd * SR)], [Math.round(r.loopStart * SR), Math.round(r.loopEnd * SR)]]
    : [[0, b.length]];
  const n = segs.reduce((a, [s, e]) => a + e - s, 0);
  const out = new Uint8Array(44 + n * 4);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, SR, true);
  v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  const L = b.getChannelData(0), R = b.getChannelData(1);
  let o = 44;
  for (const [s, e] of segs) for (let i = s; i < e; i++) {
    v.setInt16(o, Math.max(-1, Math.min(1, L[i])) * 32767, true);
    v.setInt16(o + 2, Math.max(-1, Math.min(1, R[i])) * 32767, true);
    o += 4;
  }
  return out;
}
