// Offline listening aids: levels, clipping, loop-seam match and audible length of a render.
import { measure, type Rendered, SR } from './render';

export interface Analysis {
  peakDb: number;
  loudDb: number;
  clipped: number;
  /** seconds until the sound stays 40 dB under its peak */
  audible: number;
  dur: number;
  loop?: { start: number; end: number; body: number; seamDb: number; jump: number };
}

const db = (x: number) => 20 * Math.log10(Math.max(1e-9, x));

export function analyse(r: Rendered): Analysis {
  const b = r.buffer;
  const L = b.getChannelData(0), R = b.getChannelData(1);
  const from = r.loop ? Math.round(r.loopStart * SR) : 0;
  const to = r.loop ? Math.round(r.loopEnd * SR) : b.length;
  const m = measure(b, from, to);
  let clipped = 0;
  let last = 0;
  const th = m.peak * 0.01;
  for (let i = 0; i < b.length; i++) {
    const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    if (a >= 0.999) clipped++;
    if (a > th) last = i;
  }
  const out: Analysis = { peakDb: db(m.peak), loudDb: m.loud, clipped, audible: last / SR, dur: b.length / SR };
  if (r.loop) {
    // the 4096 samples before the loop end (second pass) must match the 4096 before the loop start (first pass)
    const N = 4096;
    let e = 0, s = 0;
    for (let i = 1; i <= N; i++) for (const d of [L, R]) {
      const x = d[to - i], y = d[from - i];
      e += (x - y) * (x - y);
      s += y * y;
    }
    const jump = Math.max(Math.abs(L[to - 1] - L[from - 1]), Math.abs(R[to - 1] - R[from - 1]));
    out.loop = { start: r.loopStart, end: r.loopEnd, body: r.body, seamDb: 10 * Math.log10((e + 1e-12) / (s + 1e-12)), jump };
  }
  return out;
}
