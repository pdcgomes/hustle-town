import type { PlanStep } from './types';

export const MAX_PLAN_STEPS = 64;
/** Steps one player may take in a week, one at a time (hours run out long before; this stops free ones being spammed). */
export const MAX_ACTS = 250;
export const MAX_QTY = 1_000_000;
const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 64;
const keysOk = (o: object, allowed: string[]) => Object.keys(o).every((k) => allowed.includes(k));

export function isStep(x: unknown): x is PlanStep {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
  const o = x as Record<string, unknown>;
  if (o.do === 'go') return keysOk(o, ['do', 'to']) && isStr(o.to);
  if (o.do === 'interact') return keysOk(o, ['do', 'interaction', 'target']) && isStr(o.interaction) && isStr(o.target);
  if (o.do === 'action') {
    return keysOk(o, ['do', 'action', 'at', 'arg', 'qty']) && isStr(o.action) && (o.at === undefined || isStr(o.at))
      && (o.arg === undefined || isStr(o.arg))
      && (o.qty === undefined || (Number.isInteger(o.qty) && Math.abs(o.qty as number) <= MAX_QTY));
  }
  return false;
}
/** A plan of the wrong shape counts as missing. */
export const isPlan = (x: unknown): x is PlanStep[] => Array.isArray(x) && x.length <= MAX_PLAN_STEPS && x.every(isStep);
