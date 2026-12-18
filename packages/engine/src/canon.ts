import { fnv1a64 } from './rng';
/** Canonical JSON: sorted keys, no spaces, undefined dropped. */
export function canonical(x: unknown): string {
  if (x === null || typeof x !== 'object') {
    if (typeof x === 'number' && !Number.isFinite(x)) throw new Error('non-finite number in state');
    return JSON.stringify(x === undefined ? null : x);
  }
  if (Array.isArray(x)) return '[' + x.map((v) => canonical(v === undefined ? null : v)).join(',') + ']';
  const o = x as Record<string, unknown>;
  const parts: string[] = [];
  for (const k of Object.keys(o).sort()) if (o[k] !== undefined) parts.push(JSON.stringify(k) + ':' + canonical(o[k]));
  return '{' + parts.join(',') + '}';
}
export const hashOf = (x: unknown): string => fnv1a64(canonical(x));

/** Deep copy of plain JSON state (no structuredClone: keeps the engine free of host globals). */
export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
