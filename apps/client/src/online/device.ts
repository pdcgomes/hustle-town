// Device-local identity and where the server is. No accounts in v1: a random id and secret live in localStorage;
// the room binds a seat to the id and the secret proves it on reconnect (docs/network-architecture.md §4).
const KEY = 'hustle-town.device.v1';
const LAST = 'hustle-town.room.v1';
const SERVER = 'hustle-town.server.v1';
/** Where the rooms live once deployed (apps/server/README.md). Used when the page isn't served by the Worker itself. */
export const DEFAULT_SERVER = 'https://hustle-rooms.pdcgomes-uk.workers.dev';

import type { Snapshot } from '@hustle/net';

export interface Device { pid: string; token: string; name: string }

function get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function put(k: string, v: string | null): void { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage blocked */ } }
function rand(n: number): string {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return [...b].map((x) => (x % 36).toString(36)).join('');
}

export function loadDevice(): Device {
  try {
    const d = JSON.parse(get(KEY) ?? 'null') as Partial<Device> | null;
    if (d && typeof d.pid === 'string' && typeof d.token === 'string') return { pid: d.pid, token: d.token, name: typeof d.name === 'string' ? d.name : '' };
  } catch { /* fall through to a fresh one */ }
  const d: Device = { pid: `d${rand(15)}`, token: rand(32), name: '' };
  put(KEY, JSON.stringify(d));
  return d;
}
export function saveName(name: string): Device { const d = { ...loadDevice(), name }; put(KEY, JSON.stringify(d)); return d; }

export const lastRoom = (): string | null => get(LAST);
export const rememberRoom = (code: string | null): void => put(LAST, code);

/** `?server=URL` (remembered) beats everything; a dev page on this computer talks to `wrangler dev` on :8787. */
export function serverBase(loc: Pick<Location, 'search' | 'hostname' | 'port' | 'origin' | 'protocol'> = location): string {
  const q = new URLSearchParams(loc.search).get('server');
  if (q) { put(SERVER, q); return q; }
  const kept = get(SERVER);
  if (kept) return kept;
  if (loc.protocol !== 'http:' && loc.protocol !== 'https:') return DEFAULT_SERVER;
  if ((loc.hostname === 'localhost' || loc.hostname === '127.0.0.1') && loc.port !== '8787') return 'http://localhost:8787';
  return loc.origin;
}

export class ServerSaid extends Error { constructor(readonly status: number) { super(`The server said ${status}`); } }
export async function createRoomOnServer(base: string, timing?: Record<string, number>, extra: { rehost?: Snapshot; code?: string } = {}): Promise<{ code: string; link: string }> {
  const r = await fetch(`${base.replace(/\/+$/, '')}/api/room`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...(timing ? { timing } : {}), ...extra }) });
  if (!r.ok) throw new ServerSaid(r.status);
  return (await r.json()) as { code: string; link: string };
}

/** This device's own copy of a room's game: the newest verified week close. "Re-host this game" starts a room from it. */
const COPY = (code: string): string => `hustle-town.copy.${code}.v1`;
export function loadCopy(code: string): Snapshot | null {
  try {
    const s = JSON.parse(get(COPY(code)) ?? 'null') as Snapshot | null;
    return s && typeof s.hash === 'string' && typeof s.state === 'string' && Number.isInteger(s.week) ? s : null;
  } catch { return null; }
}
export const saveCopy = (code: string, snap: Snapshot): void => put(COPY(code), JSON.stringify(snap));
export const forgetCopy = (code: string): void => put(COPY(code), null);
export async function probeRoom(base: string, code: string): Promise<boolean> {
  const r = await fetch(`${base.replace(/\/+$/, '')}/api/room/${code}`);
  return r.ok;
}

/** Which surface the page was on last (so a reload in the middle of an online game goes back to it). */
const SURFACE = 'hustle-town.surface.v1';
export const lastSurface = (): 'online' | 'hotseat' => (get(SURFACE) === 'online' ? 'online' : 'hotseat');
export const rememberSurface = (s: 'online' | 'hotseat'): void => put(SURFACE, s);
