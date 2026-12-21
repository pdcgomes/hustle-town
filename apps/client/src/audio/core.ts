// Hustle Town audio: shared primitives. Deterministic: seeded RNG, no samples, no Date/Math.random.

/** Small seeded RNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Render sample rate. */
export const SR = 44100;

// ---------------------------------------------------------------- pitch

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function pitchClass(name: string): number {
  const m = /^([A-G])([#b]*)$/.exec(name);
  if (!m) throw new Error(`bad pitch class "${name}"`);
  let pc = PC[m[1]];
  for (const c of m[2]) pc += c === '#' ? 1 : -1;
  return (pc + 12) % 12;
}

/** "C4" = 60, "Eb5", "F#3". */
export function midi(name: string): number {
  const m = /^([A-G][#b]*)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note "${name}"`);
  const letter = m[1][0];
  let pc = PC[letter];
  for (const c of m[1].slice(1)) pc += c === '#' ? 1 : -1;
  return (parseInt(m[2], 10) + 1) * 12 + pc;
}

export const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

// ---------------------------------------------------------------- chords

const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7], maj: [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8],
  sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14],
  '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '69': [0, 4, 7, 9, 14], m69: [0, 3, 7, 9, 14],
  maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14], 'maj7#11': [0, 4, 7, 11, 18], maj13: [0, 4, 11, 14, 21],
  m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], m11: [0, 3, 7, 10, 14, 17], mmaj7: [0, 3, 7, 11],
  '7': [0, 4, 7, 10], '9': [0, 4, 7, 10, 14], '13': [0, 4, 7, 10, 14, 21], '7b9': [0, 4, 7, 10, 13],
  '7#9': [0, 4, 7, 10, 15], '7b13': [0, 4, 7, 10, 20], '7#5': [0, 4, 8, 10], '7#11': [0, 4, 7, 10, 18],
  '7sus4': [0, 5, 7, 10], '9sus4': [0, 5, 7, 10, 14], '13sus4': [0, 5, 7, 10, 14, 21],
  m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9],
};

export interface Chord { sym: string; root: number; iv: number[]; bass: number }

export function chord(sym: string): Chord {
  const [main, slash] = sym.split('/');
  const m = /^([A-G][#b]?)(.*)$/.exec(main);
  if (!m) throw new Error(`bad chord "${sym}"`);
  const root = pitchClass(m[1]);
  const iv = QUALITY[m[2]];
  if (!iv) throw new Error(`unknown chord quality "${m[2]}" in "${sym}"`);
  return { sym, root, iv, bass: slash ? pitchClass(slash) : root };
}

/** Interval of a named chord degree, falling back sensibly for sus/dim chords. */
export function degree(c: Chord, d: string): number {
  const has = (x: number) => c.iv.some((i) => i % 12 === x);
  switch (d) {
    case 'R': case '1': return 0;
    case '8': return 12;
    case '3': return has(4) ? 4 : has(3) ? 3 : has(5) ? 5 : 2;
    case '5': return has(7) ? 7 : has(6) ? 6 : has(8) ? 8 : 7;
    case '7': return has(10) ? 10 : has(11) ? 11 : has(9) ? 9 : 12;
    case 'b7': return 10;
    case '6': return 9;
    case '9': case '2': return has(1) && !has(2) ? 1 : 2;
    case '4': return 5;
    default: throw new Error(`bad degree "${d}"`);
  }
}

/**
 * Close voicing of a chord inside [lo, hi], led smoothly from the previous voicing.
 * Rootless when the chord has 4+ tones (the bass has the root); the 5th goes first when it's crowded.
 */
export function voicing(c: Chord, lo: number, hi: number, prev: number[] | null, opts: { rootless?: boolean; max?: number } = {}): number[] {
  const max = opts.max ?? 4;
  let iv = [...c.iv];
  if ((opts.rootless ?? true) && iv.length >= 4) iv = iv.filter((x) => x % 12 !== 0);
  if (iv.length > max) iv = iv.filter((x) => x !== 7);
  while (iv.length > max) iv.splice(iv.length - 2, 1);
  const pcs = [...new Set(iv.map((x) => (c.root + x) % 12))];
  const cands: number[][] = [];
  for (let r = 0; r < pcs.length; r++) {
    for (let oct = 0; oct < 2; oct++) {
      const out: number[] = [];
      let n = lo + ((pcs[r] - lo) % 12 + 12) % 12 + oct * 12;
      out.push(n);
      for (let k = 1; k < pcs.length; k++) {
        const pc = pcs[(r + k) % pcs.length];
        n = n + 1 + ((pc - (n + 1)) % 12 + 12) % 12;
        out.push(n);
      }
      if (out[out.length - 1] <= hi) cands.push(out);
    }
  }
  if (!cands.length) {
    const out = pcs.map((pc) => lo + ((pc - lo) % 12 + 12) % 12).sort((a, b) => a - b);
    return out;
  }
  const centre = (lo + hi) / 2;
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  let best = cands[0];
  let bestScore = Infinity;
  for (const v of cands) {
    let s = Math.abs(mean(v) - centre) * 0.6;
    if (prev && prev.length) s += Math.abs(mean(v) - mean(prev)) * 1.5 + Math.abs(v[v.length - 1] - prev[prev.length - 1]) * 0.5;
    if (s < bestScore) { bestScore = s; best = v; }
  }
  return best;
}

// ---------------------------------------------------------------- waveforms

export type Wave =
  | 'sine' | 'square' | 'saw' | 'tri'
  | 'half' | 'abs' | 'quarter' | 'fb1' | 'fb2' // OPL2-flavoured: half-sine, abs-sine, quarter-sine, operator feedback
  | 'p12' | 'p25' | 'p50' | 'ntri'; // chip: pulse duties, 4-bit stepped triangle

const waveCache = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();

function sampleWave(w: Wave, N: number): Float32Array {
  const out = new Float32Array(N);
  const TAU = Math.PI * 2;
  if (w === 'fb1' || w === 'fb2') {
    // operator self-feedback: y = sin(phase + beta * avg(last two outputs)), iterated until it settles
    const beta = w === 'fb1' ? 1.1 : 1.9;
    let y1 = 0, y2 = 0;
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < N; i++) {
        const y = Math.sin(TAU * i / N + beta * (y1 + y2) / 2);
        y2 = y1; y1 = y;
        if (pass === 3) out[i] = y;
      }
    }
    return out;
  }
  for (let i = 0; i < N; i++) {
    const x = i / N;
    const s = Math.sin(TAU * x);
    switch (w) {
      case 'half': out[i] = x < 0.5 ? s : 0; break;
      case 'abs': out[i] = Math.abs(s); break;
      case 'quarter': out[i] = (x % 0.5) < 0.25 ? Math.abs(s) : 0; break;
      case 'p12': out[i] = x < 0.125 ? 1 : -1; break;
      case 'p25': out[i] = x < 0.25 ? 1 : -1; break;
      case 'p50': out[i] = x < 0.5 ? 1 : -1; break;
      case 'ntri': { const k = Math.floor(x * 32); const v = k < 16 ? 15 - k : k - 16; out[i] = v / 7.5 - 1; break; }
      default: out[i] = s;
    }
  }
  return out;
}

export function periodicWave(ctx: BaseAudioContext, w: Wave): PeriodicWave {
  let m = waveCache.get(ctx);
  if (!m) { m = new Map(); waveCache.set(ctx, m); }
  const hit = m.get(w);
  if (hit) return hit;
  const N = 2048;
  const H = w.startsWith('p') || w === 'ntri' ? 160 : 64;
  const s = sampleWave(w, N);
  const re = new Float32Array(H + 1);
  const im = new Float32Array(H + 1);
  for (let k = 1; k <= H; k++) {
    let a = 0, b = 0;
    for (let i = 0; i < N; i++) {
      const ph = (2 * Math.PI * k * i) / N;
      a += s[i] * Math.cos(ph);
      b += s[i] * Math.sin(ph);
    }
    re[k] = (2 * a) / N;
    im[k] = (2 * b) / N;
  }
  const pw = ctx.createPeriodicWave(re, im);
  m.set(w, pw);
  return pw;
}

export function setWave(ctx: BaseAudioContext, osc: OscillatorNode, w: Wave): void {
  if (w === 'sine') osc.type = 'sine';
  else if (w === 'saw') osc.type = 'sawtooth';
  else if (w === 'tri') osc.type = 'triangle';
  else if (w === 'square' || w === 'p50') osc.type = 'square';
  else osc.setPeriodicWave(periodicWave(ctx, w));
}

// ---------------------------------------------------------------- noise

export type NoiseKind = 'white' | 'lfsr' | 'lfsr93';
const noiseCache = new WeakMap<BaseAudioContext, Map<NoiseKind, AudioBuffer>>();

/** One second of deterministic noise. lfsr/lfsr93 are 15-bit LFSR long and short ("metallic") modes. */
export function noiseBuffer(ctx: BaseAudioContext, kind: NoiseKind): AudioBuffer {
  let m = noiseCache.get(ctx);
  if (!m) { m = new Map(); noiseCache.set(ctx, m); }
  const hit = m.get(kind);
  if (hit) return hit;
  const len = ctx.sampleRate;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  if (kind === 'white') {
    const r = rng(0xc0ffee);
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
  } else {
    let reg = 1;
    const tap = kind === 'lfsr93' ? 6 : 1;
    const hold = 2; // a step every 2 samples: bright but not fizzy
    for (let i = 0; i < len; i++) {
      if (i % hold === 0) {
        const fb = (reg & 1) ^ ((reg >> tap) & 1);
        reg = (reg >> 1) | (fb << 14);
      }
      d[i] = reg & 1 ? 0.9 : -0.9;
    }
  }
  m.set(kind, buf);
  return buf;
}

// ---------------------------------------------------------------- envelopes

export interface Env { a: number; d: number; s: number; r: number }

/**
 * ADSR on an AudioParam. Decay and release are exponential (d and r are roughly the time to fall ~95%).
 * Returns the time the voice has gone quiet (about -50 dB), for stopping sources.
 */
export function adsr(p: AudioParam, t: number, dur: number, peak: number, e: Env): number {
  const a = Math.max(0.0015, e.a);
  const atk = Math.min(a, Math.max(dur, 0.0015));
  const pk = atk < a ? (peak * atk) / a : peak;
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(pk, t + atk);
  if (dur > atk + 0.001 && e.s < 0.999) p.setTargetAtTime(pk * e.s, t + atk, Math.max(0.001, e.d) / 3);
  const off = Math.max(t + atk + 0.0005, t + dur);
  p.setTargetAtTime(0, off, Math.max(0.004, e.r) / 3);
  // if sustain is zero the decay already ends the note
  const quiet = e.s <= 0.001 ? Math.min(off + e.r * 2, t + atk + e.d * 2.2) : off + e.r * 2;
  return Math.max(quiet, t + atk + 0.01) + 0.02;
}
