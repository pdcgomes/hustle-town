/** Seeded streams per engine-api §Randomness. Pure integer math. */
export function utf8(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0) as number;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}
export function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  const bytes = utf8(s);
  for (const b of bytes) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export function fnv1a64(s: string): string {
  let h = 0xcbf29ce484222325n;
  for (const b of utf8(s)) { h ^= BigInt(b); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
  return h.toString(16).padStart(16, '0');
}
export interface Rng { next(): number }

export function sfc32(a: number, b: number, c: number, d: number): Rng {
  return {
    next() {
      a |= 0; b |= 0; c |= 0; d |= 0;
      const t = (((a + b) | 0) + d) | 0;
      d = (d + 1) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      c = (c + t) | 0;
      return t >>> 0;
    },
  };
}
const part = (x: string | number | undefined): string => (x === undefined ? '-' : String(x));
/** rng(seed, salt, week, purpose, player?, index?). Absent parts are '-'; the empty salt stays empty. */
export function rng(seed: string, salt: string, week: number, purpose: string, player?: string, index?: string | number): Rng {
  const key = [seed, salt, week, purpose, part(player), part(index)].join('|');
  const r = sfc32(fnv1a32(key + '#a'), fnv1a32(key + '#b'), fnv1a32(key + '#c'), 1);
  for (let i = 0; i < 12; i++) r.next();
  return r;
}
/** Weighted pick: i = next() % Σweight; walk in array order. */
export function pickIndex(r: Rng, weights: number[]): number {
  let total = 0;
  for (const w of weights) total += w;
  let i = r.next() % total;
  for (let k = 0; k < weights.length; k++) {
    if (i < (weights[k] as number)) return k;
    i -= weights[k] as number;
  }
  return weights.length - 1;
}
/** Chance: next() % 100 < pct. */
export const chance = (r: Rng, pct: number): boolean => r.next() % 100 < pct;
