// The audio engine's composing side is pure data: check every cue parses, fits its bars and lays out seamless loops.
import { describe, expect, it } from 'vitest';
import { DIRECTIONS, ITEMS, songLength } from '../src/audio/catalog';
import { chord, midi, voicing } from '../src/audio/core';
import { barSamples, bassline, mel, plan, validate } from '../src/audio/seq';

describe('audio DSL', () => {
  it('parses notes, chords and melodies, and rejects ragged bars', () => {
    expect(midi('C4')).toBe(60);
    expect(midi('Bb3')).toBe(58);
    expect(chord('F/A').bass).toBe(9);
    expect(mel('C5:4 ~:4 r:8')).toEqual([{ step: 0, len: 8, midi: 72, vel: 0.8 }]);
    expect(() => mel('C5:3 | D5:13')).toThrow(/bar line/);
    expect(() => bassline('C7', 'R:4 5:4', { lo: 36 })).toThrow(/8 steps/);
  });
  it('leads voicings smoothly inside their range', () => {
    const v1 = voicing(chord('Dm7'), 57, 72, null);
    const v2 = voicing(chord('G7'), 57, 72, v1);
    for (const v of [v1, v2]) for (const n of v) { expect(n).toBeGreaterThanOrEqual(57); expect(n).toBeLessThanOrEqual(72); }
    const move = v1.reduce((a, n, i) => a + Math.abs(n - v2[i]), 0);
    expect(move).toBeLessThanOrEqual(6);
  });
});

describe('music directions', () => {
  it('has four directions, each with a theme, a sting and a jingle, and ids for every card', () => {
    expect(DIRECTIONS.map((d) => d.key)).toEqual(['A', 'B', 'C', 'D']);
    expect(new Set(ITEMS.map((i) => i.ref)).size).toBe(ITEMS.length);
    expect(ITEMS.filter((i) => i.kind === 'sfx')).toHaveLength(42);
  });
  for (const d of DIRECTIONS) {
    it(`${d.key} ${d.name}: valid, 30-60 s loop, cues of the right length`, () => {
      for (const s of [d.theme, d.sting, d.jingle]) validate(s);
      const t = songLength(d.theme);
      expect(t.body).toBeGreaterThanOrEqual(30);
      expect(t.body).toBeLessThanOrEqual(60);
      const st = songLength(d.sting);
      expect(st.intro + st.body).toBeGreaterThan(3);
      expect(st.intro + st.body).toBeLessThan(5.5);
      const j = songLength(d.jingle);
      expect(j.intro + j.body).toBeLessThan(3);
    });
    it(`${d.key}: the wrap after the loop replays the loop's first bars exactly`, () => {
      const p = plan(d.theme, 1, 3);
      const first = p.bars.filter((b) => b.at >= p.intro).slice(0, 3).map((b) => b.key);
      expect(p.bars.slice(-3).map((b) => b.key)).toEqual(first);
      expect(p.body % barSamples(d.theme)).toBe(0);
    });
  }
});
