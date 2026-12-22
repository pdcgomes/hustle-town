import type { Mode } from './text';

const SAVE = 'hustle-town.save.v1';
const PREFS = 'hustle-town.prefs.v1';

export interface Prefs { mode: Mode }
/** Everything a republish must keep: the engine snapshot (JSON string) and prefs. */
export interface Bundle { save?: string | null; prefs?: Prefs }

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
