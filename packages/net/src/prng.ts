// Small seeded PRNG for the simulated network and the tests (the engine has its own for the game).
export interface Prng { next(): number; int(lo: number, hi: number): number; hex16(): string; chance(p: number): boolean }
export function prng(seed: number): Prng {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const hex = (): string => Math.floor(next() * 0x100000000).toString(16).padStart(8, '0');
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    hex16: () => hex() + hex(),
    chance: (p) => next() < p,
  };
}
