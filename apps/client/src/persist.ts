import type { PlanStep } from '@hustle/engine';
import type { Mode } from './text';

const SAVE = 'hustle-town.save.v1';
const PREFS = 'hustle-town.prefs.v1';
const DRAFT = 'hustle-town.draft.v1';

export interface Prefs { mode: Mode }
export interface Draft { key: string; plan: PlanStep[] }
/** Everything a republish must keep: the engine snapshot (JSON string), prefs, and the plan being built. */
export interface Bundle { save?: string | null; prefs?: Prefs; draft?: Draft | null }

function get(k: string): string | null {
  try { return localStorage.getItem(k); } catch { return null; }
}
function put(k: string, v: string | null): void {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage may be blocked in a sandboxed iframe */ }
}

export const loadSave = (): string | null => get(SAVE);
export const storeSave = (json: string | null): void => put(SAVE, json);
export function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(get(PREFS) ?? '{}') as Partial<Prefs>;
    return { mode: p.mode === 'mild' ? 'mild' : 'spicy' };
  } catch { return { mode: 'spicy' }; }
}
export const storePrefs = (p: Prefs): void => put(PREFS, JSON.stringify(p));
export function loadDraft(): Draft | null {
  try { const d = JSON.parse(get(DRAFT) ?? 'null') as Draft | null; return d && Array.isArray(d.plan) ? d : null; } catch { return null; }
}
export const storeDraft = (d: Draft | null): void => put(DRAFT, d ? JSON.stringify(d) : null);
