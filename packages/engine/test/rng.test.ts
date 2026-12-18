import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canonical, chance, fnv1a32, fnv1a64, hashState, pct, pickIndex, rng, sfc32, tr } from '../src';
import { started } from './util';

describe('hashes', () => {
  it('FNV-1a reference vectors', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(fnv1a32('a')).toBe(0xe40c292c);
    expect(fnv1a32('foobar')).toBe(0xbf9cf968);
    expect(fnv1a64('')).toBe('cbf29ce484222325');
    expect(fnv1a64('a')).toBe('af63dc4c8601ec8c');
    expect(fnv1a64('foobar')).toBe('85944171f73967e8');
  });
  it('hashes UTF-8 bytes (matches TextEncoder for 1–4 byte characters)', () => {
    const enc = (str: string) => { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(str)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
    for (const str of ['é', 'ß€', '日本', '😀 hustle', 'a|b']) expect(fnv1a32(str)).toBe(enc(str));
  });
  it('canonical JSON sorts keys and drops undefined', () => {
    expect(canonical({ b: 1, a: [2, { d: 1, c: undefined }], z: 'x' })).toBe('{"a":[2,{"d":1}],"b":1,"z":"x"}');
    expect(canonical([undefined])).toBe('[null]');
    expect(() => canonical({ a: NaN })).toThrow();
    expect(canonical(undefined)).toBe('null');
  });
  it('hashState is 16 hex chars and key-order independent', () => {
    const s = started(2);
    expect(hashState(s)).toMatch(/^[0-9a-f]{16}$/);
    const reordered = JSON.parse(JSON.stringify(s));
    reordered.config = Object.fromEntries(Object.entries(reordered.config).reverse());
    expect(hashState(reordered)).toBe(hashState(s));
  });
});

describe('rng', () => {
  it('sfc32 is deterministic and returns u32', () => {
    const a = sfc32(1, 2, 3, 4), b = sfc32(1, 2, 3, 4);
    for (let i = 0; i < 100; i++) { const x = a.next(); expect(x).toBe(b.next()); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(2 ** 32); expect(Number.isInteger(x)).toBe(true); }
  });
  it('sfc32 matches the reference first outputs', () => {
    // Reference values for sfc32(1,2,3,4): computed from the published algorithm.
    const r = sfc32(1, 2, 3, 4);
    const ref = (() => { let a = 1, b = 2, c = 3, d = 4; return () => { const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = ((c << 21) | (c >>> 11)); c = (c + t) | 0; return t >>> 0; }; })();
    for (let i = 0; i < 20; i++) expect(r.next()).toBe(ref());
  });
  it('streams are keyed by every part', () => {
    const base = () => rng('seed', 'salt', 3, 'step', 'p1', 0).next();
    expect(base()).toBe(base());
    const others = [rng('seed2', 'salt', 3, 'step', 'p1', 0), rng('seed', 'salt2', 3, 'step', 'p1', 0), rng('seed', 'salt', 4, 'step', 'p1', 0),
      rng('seed', 'salt', 3, 'asset', 'p1', 0), rng('seed', 'salt', 3, 'step', 'p2', 0), rng('seed', 'salt', 3, 'step', 'p1', 1), rng('seed', 'salt', 3, 'step')];
    for (const o of others) expect(o.next()).not.toBe(base());
    expect(rng('s', '', 0, 'goals', 'p', 0).next()).toBe(rng('s', '', 0, 'goals', 'p', 0).next());
  });
  it('first 12 outputs are discarded', () => {
    const raw = (() => { const key = 's|x|1|world|-|-'; return sfc32(fnv1a32(key + '#a'), fnv1a32(key + '#b'), fnv1a32(key + '#c'), 1); })();
    for (let i = 0; i < 12; i++) raw.next();
    expect(rng('s', 'x', 1, 'world').next()).toBe(raw.next());
  });
  it('pickIndex walks weights in order; chance is next % 100 < pct', () => {
    const fake = (v: number[]) => { let i = 0; return { next: () => v[i++ % v.length] as number }; };
    expect(pickIndex(fake([0]), [2, 3, 5])).toBe(0);
    expect(pickIndex(fake([1]), [2, 3, 5])).toBe(0);
    expect(pickIndex(fake([2]), [2, 3, 5])).toBe(1);
    expect(pickIndex(fake([4]), [2, 3, 5])).toBe(1);
    expect(pickIndex(fake([5]), [2, 3, 5])).toBe(2);
    expect(pickIndex(fake([19]), [2, 3, 5])).toBe(2); // 19 % 10 = 9
  });
  it('chance boundaries', () => {
    const fake = (v: number) => ({ next: () => v });
    expect(chance(fake(24), 25)).toBe(true);
    expect(chance(fake(25), 25)).toBe(false);
    expect(chance(fake(1234500), 0)).toBe(false);
    expect(chance(fake(99), 100)).toBe(true);
  });
});

describe('integer rules', () => {
  it('pct truncates toward zero and never yields -0', () => {
    expect(pct(7, 50)).toBe(3);
    expect(pct(-7, 50)).toBe(-3);
    expect(pct(1, 30)).toBe(0);
    expect(Object.is(pct(-1, 30), 0)).toBe(true);
    expect(Object.is(tr(-0.2), 0)).toBe(true);
    expect(pct(33, 100)).toBe(33);
  });
});

describe('purity', () => {
  it('engine source has no Math.random, Date, DOM or I/O', () => {
    const dir = new URL('../src/', import.meta.url);
    for (const f of readdirSync(dir)) {
      const src = readFileSync(new URL(f, dir), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(src, f).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now|\bwindow\b|\bdocument\b|\bfetch\(|from 'node:|\bprocess\./);
    }
  });
});
