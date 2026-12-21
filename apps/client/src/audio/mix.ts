// Mixing. Channels (gain, filters, tremolo, pan, Haas width) feed four stereo buses: dry, reverb send, delay send and
// a "pump" bus that ducks on the kick. The master takes the buses through a generated-IR reverb, a ping-pong delay,
// a low-pass (for intro sweeps), a gentle compressor and a limiter.
//
// Songs render bar by bar (StemMix: channels and effects, out as main + pump stems) and the master dynamics run once over
// the summed stems (Master):
// small graphs render far faster than one graph holding every note of a song.
import { rng } from './core';

export interface MixDef {
  reverb?: { decay: number; predelay?: number; tone?: number; wet?: number };
  /** delay time in beats */
  delay?: { beats: number; feedback: number; tone?: number; wet?: number };
  comp?: { threshold: number; ratio: number; attack?: number; release?: number; knee?: number };
  /** sidechain-style ducking of channels marked pump, triggered by the kick */
  pump?: { depth: number; release: number };
  /** master gain before the compressor */
  drive?: number;
}

export interface ChannelDef {
  gain: number;
  pan?: number;
  rev?: number;
  dly?: number;
  pump?: boolean;
  lp?: number;
  hp?: number;
  /** channel tremolo (e-piano): one cycle every `beats` beats, phase locked to song time so loops stay seamless; depth 0..1 */
  trem?: { beats: number; depth: number };
  /** stereo width: a short Haas delay on the right side, ms */
  haas?: number;
}

export interface Buses { dry: AudioNode; rev: AudioNode; dly: AudioNode; pump: AudioNode }

/** Something voices can be routed into by channel name. */
export interface ChannelHost { channel(name: string, c: ChannelDef): AudioNode }

/** Build one channel strip into the buses. `t0` is the song time at context time 0 (for tremolo phase). */
export function channelStrip(ctx: BaseAudioContext, buses: Buses, c: ChannelDef, o: { bpm: number; t0: number; len: number }): AudioNode {
  const g = ctx.createGain();
  g.gain.value = c.gain;
  let tail: AudioNode = g;
  const chain = (n: AudioNode) => { tail.connect(n); tail = n; };
  if (c.hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = c.hp; chain(f); }
  if (c.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = c.lp; chain(f); }
  if (c.trem) {
    const tg = ctx.createGain();
    const rate = o.bpm / 60 / c.trem.beats;
    const n = Math.max(2, Math.ceil(o.len * 200));
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) curve[i] = 1 - (c.trem.depth / 2) * (1 - Math.cos(2 * Math.PI * rate * (o.t0 + (i / (n - 1)) * o.len)));
    tg.gain.setValueCurveAtTime(curve, 0, o.len);
    chain(tg);
  }
  const pan = ctx.createStereoPanner();
  pan.pan.value = c.pan ?? 0;
  chain(pan);
  const dest = c.pump ? buses.pump : buses.dry;
  if (c.haas) {
    const split = ctx.createChannelSplitter(2);
    const merge = ctx.createChannelMerger(2);
    const d = ctx.createDelay(0.05);
    d.delayTime.value = c.haas / 1000;
    pan.connect(split);
    split.connect(merge, 0, 0);
    split.connect(d, 1).connect(merge, 0, 1);
    merge.connect(dest);
  } else pan.connect(dest);
  if (c.rev) { const s = ctx.createGain(); s.gain.value = c.rev; pan.connect(s).connect(buses.rev); }
  if (c.dly) { const s = ctx.createGain(); s.gain.value = c.dly; pan.connect(s).connect(buses.dly); }
  return g;
}

/** Reverb and delay returns into `main`; dry into `main`; pump channels into `pump` (ducked later, by the master). */
export function fxBuses(ctx: BaseAudioContext, def: MixDef, bpm: number, main: AudioNode, pump: AudioNode): Buses {
  const rev = ctx.createGain();
  if (def.reverb) {
    const R = def.reverb;
    const conv = ctx.createConvolver();
    conv.buffer = impulse(ctx, R.decay, R.predelay ?? 0.015, R.tone ?? 0.5);
    const wet = ctx.createGain();
    wet.gain.value = R.wet ?? 1;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 220;
    rev.connect(hp).connect(conv).connect(wet).connect(main);
  }
  const dly = ctx.createGain();
  if (def.delay) {
    const D = def.delay;
    const time = (60 / bpm) * D.beats;
    const dl = ctx.createDelay(4); dl.delayTime.value = time;
    const dr = ctx.createDelay(4); dr.delayTime.value = time;
    const tone = 2000 + 6000 * (D.tone ?? 0.4);
    const lpL = ctx.createBiquadFilter(); lpL.type = 'lowpass'; lpL.frequency.value = tone;
    const lpR = ctx.createBiquadFilter(); lpR.type = 'lowpass'; lpR.frequency.value = tone;
    const fbL = ctx.createGain(); fbL.gain.value = D.feedback;
    const fbR = ctx.createGain(); fbR.gain.value = D.feedback;
    const merge = ctx.createChannelMerger(2);
    const wet = ctx.createGain(); wet.gain.value = D.wet ?? 1;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300;
    // mono into the left tap, then it bounces right, left, ...
    const mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit';
    dly.connect(mono).connect(hp).connect(dl);
    dl.connect(lpL);
    lpL.connect(merge, 0, 0);
    lpL.connect(fbR).connect(dr);
    dr.connect(lpR);
    lpR.connect(merge, 0, 1);
    lpR.connect(fbL).connect(dl);
    merge.connect(wet).connect(main);
    if (def.reverb) { const s = ctx.createGain(); s.gain.value = 0.25; wet.connect(s).connect(rev); }
  }
  return { dry: main, rev, dly, pump: def.pump ? pump : main };
}

/** Seconds the reverb and delay keep ringing after the last input. */
export function fxTail(def: MixDef, bpm: number): number {
  const r = def.reverb ? def.reverb.decay + (def.reverb.predelay ?? 0.015) : 0;
  const d = def.delay ? ((60 / bpm) * def.delay.beats * Math.log(0.001)) / Math.log(Math.max(0.01, def.delay.feedback)) : 0;
  return Math.max(r, d + (def.reverb ? 0.6 * def.reverb.decay : 0)) + 0.05;
}

/** Channel host for one bar's render: a 4-channel destination, main mix on 0-1 and the pump bus on 2-3. */
export class StemMix implements ChannelHost {
  readonly buses: Buses;
  private readonly chans = new Map<string, AudioNode>();
  constructor(readonly ctx: BaseAudioContext, def: MixDef, private readonly o: { bpm: number; t0: number; len: number }) {
    const merge = ctx.createChannelMerger(4);
    const stereo = (i: number) => {
      const g = ctx.createGain();
      g.channelCount = 2; g.channelCountMode = 'explicit';
      const sp = ctx.createChannelSplitter(2);
      g.connect(sp);
      sp.connect(merge, 0, i * 2);
      sp.connect(merge, 1, i * 2 + 1);
      return g;
    };
    this.buses = fxBuses(ctx, def, o.bpm, stereo(0), stereo(1));
    merge.connect(ctx.destination);
  }
  channel(name: string, c: ChannelDef): AudioNode {
    let n = this.chans.get(name);
    if (!n) { n = channelStrip(this.ctx, this.buses, c, this.o); this.chans.set(name, n); }
    return n;
  }
}

/** Master dynamics: pump bus ducking, a low-pass for sweeps, gentle compressor, limiter. */
export class Master {
  readonly input: GainNode;
  readonly pumpIn: GainNode;
  readonly lp: BiquadFilterNode;
  constructor(readonly ctx: BaseAudioContext, readonly def: MixDef, dest: AudioNode) {
    this.input = ctx.createGain();
    this.input.gain.value = def.drive ?? 1;
    this.pumpIn = ctx.createGain();
    this.pumpIn.connect(this.input);
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = 20000;
    this.lp.Q.value = 0.5;
    const c = def.comp ?? { threshold: -18, ratio: 2.5 };
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = c.threshold;
    comp.ratio.value = c.ratio;
    comp.knee.value = c.knee ?? 10;
    comp.attack.value = c.attack ?? 0.012;
    comp.release.value = c.release ?? 0.22;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -4;
    lim.knee.value = 2;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.08;
    // 1:1 FM puts a sideband at 0 Hz: block DC and sub rumble before the dynamics
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 32; hp.Q.value = 0.6;
    this.input.connect(hp).connect(this.lp).connect(comp).connect(lim).connect(dest);
  }
  /** Duck the pump bus at time t (once per kick). */
  duck(t: number): void {
    if (!this.def.pump) return;
    const p = this.pumpIn.gain;
    p.setTargetAtTime(1 - this.def.pump.depth, t, 0.004);
    p.setTargetAtTime(1, t + 0.03, this.def.pump.release / 3);
  }
}

/** Single-context mix (SFX and anything short): channels, effects and master in one graph. */
export class Mix implements ChannelHost {
  readonly master: Master;
  readonly buses: Buses;
  private readonly chans = new Map<string, AudioNode>();
  constructor(readonly ctx: BaseAudioContext, def: MixDef, private readonly bpm: number, dest: AudioNode, private readonly len: number) {
    this.master = new Master(ctx, def, dest);
    this.buses = fxBuses(ctx, def, bpm, this.master.input, this.master.pumpIn);
  }
  channel(name: string, c: ChannelDef): AudioNode {
    let n = this.chans.get(name);
    if (!n) { n = channelStrip(this.ctx, this.buses, c, { bpm: this.bpm, t0: 0, len: this.len }); this.chans.set(name, n); }
    return n;
  }
}

const irCache = new Map<string, Float32Array<ArrayBuffer>[]>();

/** Stereo reverb impulse: decaying seeded noise that darkens over time, plus a few early reflections. */
export function impulse(ctx: BaseAudioContext, decay: number, predelay: number, tone: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * (decay + predelay));
  const buf = ctx.createBuffer(2, len, sr);
  const key = `${sr}:${decay}:${predelay}:${tone}`;
  const hit = irCache.get(key);
  if (hit) { buf.copyToChannel(hit[0], 0); buf.copyToChannel(hit[1], 1); return buf; }
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const r = rng(1234 + ch * 77);
    const pd = Math.floor(predelay * sr);
    let lp = 0;
    for (let i = pd; i < len; i++) {
      const t = (i - pd) / sr;
      const env = Math.exp((-6.9 * t) / decay);
      const k = Math.max(0.04, (0.15 + 0.8 * tone) * Math.exp((-t * 2.2) / decay));
      lp += k * (r() * 2 - 1 - lp);
      d[i] = lp * env;
    }
    const taps = [0.011, 0.019, 0.027, 0.041, 0.053];
    taps.forEach((tp, j) => { const i = pd + Math.floor((tp + ch * 0.0037) * sr); if (i < len) d[i] += (0.5 - j * 0.07) * (j % 2 ? -1 : 1); });
  }
  irCache.set(key, [buf.getChannelData(0).slice(), buf.getChannelData(1).slice()]);
  return buf;
}
