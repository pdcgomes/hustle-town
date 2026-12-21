// Song format and a small composing DSL. Time is in steps (16th notes); 16 steps a bar of 4/4.
import { chord, type Chord, degree, hash, midi, rng, SR, voicing } from './core';
import type { ChannelDef, ChannelHost, MixDef } from './mix';
import { drumLength, type DrumName, type Kit, noteLength, type Patch, playDrum, playNote } from './voices';

export const BAR = 16;

export interface NoteEv { step: number; len: number; midi: number; vel: number; chord?: number[] }
export interface DrumEv { step: number; hit: DrumName; vel: number }
export interface Pattern {
  bars: number;
  notes: Record<string, NoteEv[]>;
  drums?: DrumEv[];
  /** master low-pass sweep across the pattern: [fromHz, toHz] */
  sweep?: [number, number];
}
export interface Channel extends ChannelDef { patch: Patch }
export interface Song {
  id: string;
  bpm: number;
  /** 0..1 of a step (16ths) or of an 8th (8ths): how late the off-beat lands */
  swing: number;
  swingUnit: 8 | 16;
  channels: Record<string, Channel>;
  kit: Kit;
  drumBus?: ChannelDef;
  mix: MixDef;
  patterns: Record<string, Pattern>;
  order: string[];
  /** index into order where the loop restarts; null for one-shot cues */
  loopFrom: number | null;
  humanize?: { ms: number; vel: number };
}

// ---------------------------------------------------------------- DSL

const tokens = (s: string) => s.trim().split(/\s+/).filter(Boolean);

/**
 * Melody: "r:2 C5:1 D5 [F5,A5]:4 ~:2 >G5:2 ?E5:1 |". Duration (steps) carries over; "~" ties onto the previous note;
 * ">" accents, "?" ghosts; "|" asserts a bar line.
 */
export function mel(src: string, o: { vel?: number; shift?: number } = {}): NoteEv[] {
  const out: NoteEv[] = [];
  let pos = 0;
  let dur = 2;
  let last: NoteEv[] = [];
  for (const tok of tokens(src)) {
    if (tok === '|') { if (pos % BAR) throw new Error(`bar line at step ${pos} in "${src.slice(0, 60)}"`); continue; }
    let t = tok;
    let vel = o.vel ?? 0.8;
    if (t[0] === '>') { vel = Math.min(1, vel + 0.2); t = t.slice(1); }
    if (t[0] === '?') { vel *= 0.55; t = t.slice(1); }
    const [p, d] = t.split(':');
    if (d) dur = parseFloat(d);
    if (p === '~') { for (const n of last) n.len += dur; pos += dur; continue; }
    if (p !== 'r') {
      const ps = p.startsWith('[') ? p.slice(1, -1).split(',') : [p];
      last = ps.map((n) => ({ step: pos, len: dur, midi: midi(n) + (o.shift ?? 0), vel }));
      out.push(...last);
    } else last = [];
    pos += dur;
  }
  if (pos % BAR) throw new Error(`melody ends mid-bar (${pos} steps): "${src.slice(0, 60)}"`);
  return out;
}

export interface ChordEv { step: number; len: number; c: Chord; n: number }

/** Progression: bars split by "|", chords in a bar share it evenly unless given ":steps". */
export function prog(src: string): ChordEv[] {
  const out: ChordEv[] = [];
  let pos = 0;
  for (const bar of src.split('|').map((b) => b.trim()).filter(Boolean)) {
    const tk = tokens(bar);
    const fixed = tk.map((x) => (x.includes(':') ? parseFloat(x.split(':')[1]) : 0));
    const free = fixed.filter((f) => !f).length;
    const rest = BAR - fixed.reduce((a, b) => a + b, 0);
    tk.forEach((x, i) => {
      const len = fixed[i] || rest / free;
      out.push({ step: pos, len, c: chord(x.split(':')[0]), n: tk.length });
      pos += len;
    });
  }
  return out;
}

function chordAt(p: ChordEv[], step: number, len: number): ChordEv {
  let cur = p[0];
  for (const c of p) if (c.step <= step) cur = c;
  // anticipation: a hit within 2 steps of the next change that rings across it takes the next chord
  const nxt = p.find((c) => c.step > step);
  if (nxt && nxt.step - step <= 2 && step + len > nxt.step) return nxt;
  return cur;
}

function rhythmCells(r: string | string[], bars: number): string {
  // each entry is one or more whole bars; short entries are padded with rests
  const list = (Array.isArray(r) ? r : [r]).map((x) => x.replace(/[\s|]/g, '')).map((x) => x.padEnd(Math.max(BAR, Math.ceil(x.length / BAR) * BAR), '.'));
  let s = '';
  for (let b = 0; s.length < bars * BAR; b++) s += list[b % list.length];
  return s.slice(0, bars * BAR);
}

const velOf = (ch: string, base: number) => (ch === 'X' ? Math.min(1, base + 0.2) : ch === 'g' ? base * 0.5 : ch === 'o' ? base * 0.75 : base);

/** True if a chord tone would grind against the melody: a semitone (or minor 9th) under it, or a semitone above it. */
const grinds = (v: number, m: number) => { const d = m - v; return (d > 0 && d % 12 === 1 && d < 26) || d === -1; };

/** Drop voicing notes that grind against melody notes sounding during [step, step + len). Keeps at least two notes. */
function clearMelody(v: number[], avoid: NoteEv[] | undefined, step: number, len: number): number[] {
  if (!avoid) return v;
  const mel = avoid.filter((n) => n.step < step + len && n.step + n.len > step).map((n) => n.midi);
  const out = v.filter((x) => !mel.some((m) => grinds(x, m)));
  return out.length >= 2 ? out : v;
}

/** Chord hits on a rhythm ("x-..x-.." per bar; "-" holds, X accent, g ghost). Voicings are led smoothly. */
export function comp(src: string | ChordEv[], rhythm: string | string[], o: { lo: number; hi: number; vel?: number; gate?: number; asArp?: boolean; max?: number; rootless?: boolean; avoid?: NoteEv[] }): NoteEv[] {
  const p = typeof src === 'string' ? prog(src) : src;
  const total = p[p.length - 1].step + p[p.length - 1].len;
  const r = rhythmCells(rhythm, total / BAR);
  const out: NoteEv[] = [];
  let prev: number[] | null = null;
  for (let i = 0; i < r.length; i++) {
    const ch = r[i];
    if (ch === '.' || ch === '-') continue;
    let len = 1;
    while (i + len < r.length && r[i + len] === '-') len++;
    const c = chordAt(p, i, len).c;
    const v0 = voicing(c, o.lo, o.hi, prev, { max: o.max, rootless: o.rootless });
    prev = v0;
    const v = clearMelody(v0, o.avoid, i, len);
    const vel = velOf(ch, o.vel ?? 0.7);
    const l = len * (o.gate ?? 0.9);
    if (o.asArp) out.push({ step: i, len: l, midi: v[0], vel, chord: v });
    else for (const m of v) out.push({ step: i, len: l, midi: m, vel });
  }
  return out;
}

/** Sustained chords, one per chord change (pads, organ). */
export function pads(src: string | ChordEv[], o: { lo: number; hi: number; vel?: number; gate?: number; max?: number; rootless?: boolean; avoid?: NoteEv[] }): NoteEv[] {
  const p = typeof src === 'string' ? prog(src) : src;
  const out: NoteEv[] = [];
  let prev: number[] | null = null;
  for (const c of p) {
    const v0 = voicing(c.c, o.lo, o.hi, prev, { max: o.max, rootless: o.rootless });
    prev = v0;
    // a long pad meets many melody notes: drop only what grinds
    for (const m of clearMelody(v0, o.avoid, c.step, c.len)) out.push({ step: c.step, len: c.len * (o.gate ?? 0.98), midi: m, vel: o.vel ?? 0.6 });
  }
  return out;
}

/** Arpeggio through the current chord's tones (ascending, 1-2 octaves) on a rhythm. */
export function arp(src: string | ChordEv[], rhythm: string | string[], o: { lo: number; octaves?: number; vel?: number; gate?: number; order?: 'up' | 'updown' }): NoteEv[] {
  const p = typeof src === 'string' ? prog(src) : src;
  const total = p[p.length - 1].step + p[p.length - 1].len;
  const r = rhythmCells(rhythm, total / BAR);
  const out: NoteEv[] = [];
  let k = 0;
  let cur: Chord | null = null;
  for (let i = 0; i < r.length; i++) {
    const ch = r[i];
    if (ch === '.' || ch === '-') continue;
    let len = 1;
    while (i + len < r.length && r[i + len] === '-') len++;
    const c = chordAt(p, i, len).c;
    if (c !== cur) { cur = c; k = 0; }
    const tones: number[] = [];
    for (let oc = 0; oc < (o.octaves ?? 2); oc++) for (const iv of c.iv) {
      const m = o.lo + ((c.root + iv - o.lo) % 12 + 12) % 12 + oc * 12 + (iv >= 12 ? 12 : 0);
      if (!tones.includes(m)) tones.push(m);
    }
    tones.sort((a, b) => a - b);
    let idx = k % tones.length;
    if (o.order === 'updown') { const n = tones.length * 2 - 2; const j = k % n; idx = j < tones.length ? j : n - j; }
    out.push({ step: i, len: len * (o.gate ?? 0.8), midi: tones[idx], vel: velOf(ch, o.vel ?? 0.6) });
    k++;
  }
  return out;
}

/**
 * Bass line from chords. Pattern tokens "R:3 8:1 r:2 5:2 a:2" (degrees R 3 5 7 8 9 b7 6 4; "a" walks a half step into the
 * next chord's root; "^"/"_" shift an octave; "?" ghosts). Give one pattern, or [single-chord bar, two-chord bar].
 */
export function bassline(src: string | ChordEv[], pats: string | string[], o: { lo: number; vel?: number; gate?: number; alt?: string[] }): NoteEv[] {
  const p = typeof src === 'string' ? prog(src) : src;
  const total = p[p.length - 1].step + p[p.length - 1].len;
  const list = Array.isArray(pats) ? pats : [pats];
  const out: NoteEv[] = [];
  let prevNote = o.lo + 7;
  for (let bar = 0; bar * BAR < total; bar++) {
    const b0 = bar * BAR;
    const two = p.filter((c) => c.step >= b0 && c.step < b0 + BAR).length > 1;
    let pat = list.length > 1 && two ? list[1] : list[0];
    if (o.alt && bar % 2 === 1) pat = o.alt[two && o.alt.length > 1 ? 1 : 0];
    let pos = 0;
    let dur = 4;
    for (let tok of tokens(pat)) {
      if (tok === '|') continue;
      let vel = o.vel ?? 0.8;
      let oct = 0;
      while (/^[?^_>]/.test(tok)) {
        if (tok[0] === '?') vel *= 0.55;
        if (tok[0] === '>') vel = Math.min(1, vel + 0.15);
        if (tok[0] === '^') oct += 12;
        if (tok[0] === '_') oct -= 12;
        tok = tok.slice(1);
      }
      const [d, l] = tok.split(':');
      if (l) dur = parseFloat(l);
      const step = b0 + pos;
      if (d !== 'r') {
        const ce = chordAt(p, step, dur);
        const c = ce.c;
        const root = o.lo + ((c.bass - o.lo) % 12 + 12) % 12;
        let m: number;
        if (d === 'a' || d === 'A') {
          const nx = p.find((x) => x.step >= step + dur) ?? p[0];
          const tr = o.lo + ((nx.c.bass - o.lo) % 12 + 12) % 12;
          m = d === 'A' || prevNote > tr ? tr + 1 : tr - 1;
          if (m < o.lo - 2) m = tr + 1;
        } else m = (d === 'R' ? root : c.bass === c.root ? root + degree(c, d) : o.lo + ((c.root - o.lo) % 12 + 12) % 12 + degree(c, d));
        m += oct;
        out.push({ step, len: dur * (o.gate ?? 0.85), midi: m, vel });
        prevNote = m;
      }
      pos += dur;
    }
    if (pos !== BAR) throw new Error(`bass pattern is ${pos} steps: "${pat}"`);
  }
  return out;
}

/** Drum grid: {k: "x...x...", s: "....x..."} per bar (repeats; "|" and spaces ignored; X accent, x, o medium, g ghost). */
export function beat(map: Partial<Record<DrumName, string | string[]>>, bars: number): DrumEv[] {
  const out: DrumEv[] = [];
  for (const [hit, src] of Object.entries(map) as [DrumName, string | string[]][]) {
    const r = rhythmCells(src, bars);
    for (let i = 0; i < r.length; i++) if (r[i] !== '.' && r[i] !== '-') out.push({ step: i, hit, vel: velOf(r[i], 0.8) });
  }
  return out.sort((a, b) => a.step - b.step);
}

/** Shift events by bars (to stitch tracks together). */
export const at = <T extends { step: number }>(bars: number, evs: T[]): T[] => evs.map((e) => ({ ...e, step: e.step + bars * BAR }));
export const join = <T extends { step: number }>(...parts: [number, T[]][]): T[] => parts.flatMap(([b, e]) => at(b, e));

// ---------------------------------------------------------------- timing

/** Bars are a whole number of samples, so every bar of a loop renders identically and loop points are exact. */
export function barSamples(song: Song, tempo = 1): number { return Math.round((SR * 240) / (song.bpm * tempo)); }
export function stepSeconds(song: Song, tempo = 1): number { return barSamples(song, tempo) / SR / BAR; }

/** Time of a step from its bar's start (steps within a bar; swing lands on off-beats). */
export function stepTime(song: Song, step: number, sps: number): number {
  let t = step * sps;
  const s = Math.round(step);
  if (Math.abs(step - s) < 1e-6) {
    if (song.swingUnit === 16 && s % 2 === 1) t += song.swing * sps;
    if (song.swingUnit === 8 && s % 4 === 2) t += song.swing * 2 * sps;
  }
  return t;
}

export function songSteps(song: Song): { intro: number; body: number } {
  const bars = (names: string[]) => names.reduce((a, n) => a + song.patterns[n].bars, 0);
  const lf = song.loopFrom ?? song.order.length;
  return { intro: bars(song.order.slice(0, lf)) * BAR, body: bars(song.order.slice(lf)) * BAR };
}

export function validate(song: Song): void {
  for (const [name, p] of Object.entries(song.patterns)) {
    const lim = p.bars * BAR;
    for (const [ch, evs] of Object.entries(p.notes)) {
      if (!song.channels[ch]) throw new Error(`${song.id}/${name}: unknown channel ${ch}`);
      for (const e of evs) if (e.step < 0 || e.step >= lim) throw new Error(`${song.id}/${name}/${ch}: note at step ${e.step} outside ${lim}`);
    }
    for (const d of p.drums ?? []) {
      if (d.step >= lim) throw new Error(`${song.id}/${name}: drum at ${d.step} outside ${lim}`);
      if (!song.kit[d.hit]) throw new Error(`${song.id}: kit has no ${d.hit}`);
    }
  }
  for (const n of song.order) if (!song.patterns[n]) throw new Error(`${song.id}: order names missing pattern ${n}`);
}

// ---------------------------------------------------------------- bar-by-bar plan

export interface BarPlan {
  /** bars with the same key render identically (the replayed wrap reuses the first pass) */
  key: string;
  /** start, in samples from the song start */
  at: number;
  pattern: Pattern;
  bar: number;
}
export interface SongPlan { bars: BarPlan[]; barLen: number; intro: number; body: number; sweeps: { at: number; len: number; from: number; to: number }[] }

/** Lay out every bar; for loops, `wrapBars` bars of the loop body are appended after the end. */
export function plan(song: Song, tempo: number, wrapBars: number): SongPlan {
  validate(song);
  const barLen = barSamples(song, tempo);
  const { intro, body } = songSteps(song);
  const introBars = intro / BAR;
  const bars: BarPlan[] = [];
  const sweeps: SongPlan['sweeps'] = [];
  let pos = 0;
  const push = (name: string, b: number, loopPos: number) => {
    const p = song.patterns[name];
    if (b === 0 && p.sweep && bars.length === pos) sweeps.push({ at: pos * barLen, len: p.bars * barLen, from: p.sweep[0], to: p.sweep[1] });
    bars.push({ key: `${name}:${b}:${loopPos}`, at: pos * barLen, pattern: p, bar: b });
    pos++;
  };
  for (const n of song.order) for (let b = 0; b < song.patterns[n].bars; b++) push(n, b, pos);
  if (song.loopFrom != null && wrapBars > 0) {
    let k = 0;
    outer: for (;;) for (const n of song.order.slice(song.loopFrom)) for (let b = 0; b < song.patterns[n].bars; b++) {
      if (k >= wrapBars) break outer;
      push(n, b, introBars + k);
      k++;
    }
  }
  return { bars, barLen, intro: intro / BAR * barLen, body: body / BAR * barLen, sweeps };
}

/** Seconds a bar's render must run to catch every note's release. */
export function barLength(song: Song, bp: BarPlan, sps: number): number {
  const lo = bp.bar * BAR;
  let end = BAR * sps;
  for (const [name, evs] of Object.entries(bp.pattern.notes)) {
    const patch = song.channels[name].patch;
    for (const e of evs) if (e.step >= lo && e.step < lo + BAR) {
      const t = stepTime(song, e.step - lo, sps);
      end = Math.max(end, t + noteLength(patch, stepTime(song, e.step - lo + e.len, sps) - t) + 0.01);
    }
  }
  for (const d of bp.pattern.drums ?? []) if (d.step >= lo && d.step < lo + BAR) end = Math.max(end, stepTime(song, d.step - lo, sps) + drumLength(song.kit[d.hit]!) + 0.01);
  return end;
}

/** Schedule one bar at context time 0. Returns its kick times (for the master's pump). */
export function playBar(ctx: BaseAudioContext, host: ChannelHost, song: Song, bp: BarPlan, sps: number): number[] {
  const lo = bp.bar * BAR;
  const r = rng(hash(`${song.id}:${bp.key}`));
  const hum = song.humanize ?? { ms: 3, vel: 0.06 };
  const drumBus = host.channel('__drums', song.drumBus ?? { gain: 0.9, rev: 0.12 });
  const pans = new Map<DrumName, AudioNode>();
  const kicks: number[] = [];
  for (const [name, evs] of Object.entries(bp.pattern.notes)) {
    const ch = song.channels[name];
    const out = host.channel(name, ch);
    for (const e of evs) {
      if (e.step < lo || e.step >= lo + BAR) continue;
      const jt = r(), jv = r();
      const t0 = stepTime(song, e.step - lo, sps);
      const t = Math.max(0, t0 + (jt - 0.5) * 2 * hum.ms / 1000);
      const dur = stepTime(song, e.step - lo + e.len, sps) - t0;
      const vel = Math.max(0.05, Math.min(1, e.vel * (1 + (jv - 0.5) * 2 * hum.vel)));
      playNote(ctx, out, ch.patch, t, e.midi, dur, { vel, chord: e.chord });
    }
  }
  for (const d of bp.pattern.drums ?? []) {
    if (d.step < lo || d.step >= lo + BAR) continue;
    const jt = r(), jv = r(), jn = r();
    const t = Math.max(0, stepTime(song, d.step - lo, sps) + (jt - 0.5) * hum.ms / 1000);
    const vel = Math.max(0.05, Math.min(1, d.vel * (1 + (jv - 0.5) * 2 * hum.vel)));
    const spec = song.kit[d.hit]!;
    let out = drumBus;
    if (spec.pan) {
      let n = pans.get(d.hit);
      if (!n) { const p = ctx.createStereoPanner(); p.pan.value = spec.pan; p.connect(drumBus); n = p; pans.set(d.hit, n); }
      out = n;
    }
    playDrum(ctx, out, spec, t, vel, () => jn);
    if (d.hit === 'k') kicks.push(t);
  }
  return kicks;
}
