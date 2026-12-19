// Device-level view settings (not game state): text mode and fill-screen. A tiny external store so Online and App share it.
import { useSyncExternalStore } from 'react';

export interface View { text: boolean; fill: boolean }
const KEY = 'hustle-town.view.v1';
let cur: View | null = null;
const subs = new Set<() => void>();

function load(): View {
  try { const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<View>; return { text: !!p.text, fill: !!p.fill }; } catch { return { text: false, fill: false }; }
}
export const getView = (): View => (cur ??= load());
export function setView(patch: Partial<View>): void {
  cur = { ...getView(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* storage may be blocked */ }
  subs.forEach((f) => f());
}
/** Tests: forget the cached value so the next read re-reads storage. */
export const resetView = (): void => { cur = null; subs.forEach((f) => f()); };
export const useView = (): View => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getView, getView);
