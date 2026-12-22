import { SELF } from 'cloudflare:test';
import { content } from '@hustle/content';
import { rulesetHash } from '@hustle/engine';
import { RoomClient, WsTransport, autoplay, defaultBuild, driveBots, type SocketLike, type Timing } from '@hustle/net';

export const RULESET = rulesetHash(content);
export const FAST: Partial<Timing> = { pingMs: 800, deadMs: 4_000, hostGraceMs: 500, hashWaitMs: 1_500, readMs: 2_000, weekSec: 4, weekLateSec: 4 };
export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export async function until(cond: () => boolean, ms = 60_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) { if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await sleep(25); }
}

/** A real WebSocket into the local Worker, shaped as the `SocketLike` that `WsTransport` wants. */
export function workerSocket(url: string, origin = 'http://localhost'): SocketLike {
  const s: SocketLike = { readyState: 0, onopen: null, onmessage: null, onclose: null, onerror: null, send: () => {}, close: () => {} };
  void (async () => {
    try {
      const res = await SELF.fetch(url.replace(/^ws/, 'http'), { headers: { Upgrade: 'websocket', Origin: origin } });
      const ws = res.webSocket;
      if (!ws) { s.readyState = 3; s.onclose?.({ code: res.status === 404 ? 4004 : 1006, reason: String(res.status) }); return; }
      ws.accept();
      s.send = (d) => ws.send(d);
      s.close = (c, r) => { s.readyState = 3; try { ws.close(c, r); } catch { /* closed */ } };
      ws.addEventListener('message', (e) => s.onmessage?.({ data: e.data }));
      ws.addEventListener('close', (e) => { s.readyState = 3; s.onclose?.({ code: e.code, reason: e.reason }); });
      s.readyState = 1;
      s.onopen?.({});
    } catch { s.readyState = 3; s.onclose?.({ code: 1006, reason: 'fetch failed' }); }
  })();
  return s;
}

export async function createRoom(timing: Partial<Timing> = FAST, extra: Record<string, unknown> = {}): Promise<string> {
  const r = await SELF.fetch('http://localhost/api/room', { method: 'POST', headers: { Origin: 'http://localhost', 'x-test-ip': `ip-${Math.random()}` }, body: JSON.stringify({ timing, ...extra }) });
  if (r.status !== 200) throw new Error(`create failed ${r.status}`);
  return ((await r.json()) as { code: string }).code;
}

export const pid = (i: number): string => `dev${i}_serverx`;
export interface Player { client: RoomClient; transport: WsTransport; stop: () => void }
export function join(code: string, i: number, o: { afk?: () => boolean; timing?: Partial<Timing>; spectate?: boolean; deals?: boolean | 'ring'; known?: { week: number; hash: string } } = {}): Player {
  const transport = new WsTransport({ url: `ws://localhost/ws/${code}?p=1`, socket: (u) => workerSocket(u) });
  const client = new RoomClient({
    transport, identity: { pid: pid(i), token: `token-${i}-secretsecret`, name: `P${i + 1}` },
    build: defaultBuild(RULESET), timing: o.timing ?? FAST, spectate: o.spectate, known: o.known,
  });
  const timers = { now: () => Date.now(), later: (f: () => void, ms: number) => { const t = setTimeout(f, ms); return () => clearTimeout(t); } };
  const offs = [autoplay(client, { level: 'easy', thinkMs: [0, 120], timers, afk: o.afk, deals: o.deals }), driveBots(client, { thinkMs: [0, 120], timers })];
  const stop = () => offs.forEach((f) => f());
  return { client, transport, stop };
}
