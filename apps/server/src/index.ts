// Worker + Durable Object for Hustle Town online rooms. Routes:
//   POST /api/room        {timing?}  → {code, link}   (makes a room on a fresh code)
//   GET  /api/room/CODE              → summary, or 404 (a probe writes nothing)
//   GET  /ws/CODE  (Upgrade)         → the room's WebSocket (hibernating)
//   GET  /r/CODE                     → 302 to /#/r/CODE (the join link for the static client)
//   anything else                    → the client (static assets), when bound
// The Origin header is checked here, before any object is woken (pattern from Alfama Fighter's cup.js).
import { DurableObject } from 'cloudflare:workers';
import { CODE_RE, CLOSE, isCode, newCode } from '@hustle/net';
import { RoomHost, type Meta, type Sock, type Store } from './roomhost';
import type { LogEntry } from '@hustle/net';

export interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  ASSETS?: Fetcher;
  /** comma-separated extra origins allowed to talk to the Worker (the client's own host is always allowed) */
  ALLOWED_ORIGINS?: string;
  /** "1" in tests and local dev only: lets a create request shrink the room's timers */
  ALLOW_TEST_TIMING?: string;
}

const json = (status: number, body: unknown, extra: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });
const text = (status: number, body: string): Response => new Response(body, { status, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });

/** Same site, this computer's dev servers, or one of ALLOWED_ORIGINS. A request with no Origin (not a browser) passes. */
export function originAllowed(origin: string | null, selfUrl: string, extra?: string): boolean {
  if (!origin) return true;
  let host: URL;
  try { host = new URL(origin); } catch { return false; }
  if (host.host === new URL(selfUrl).host) return true;
  if (host.hostname === 'localhost' || host.hostname === '127.0.0.1' || host.hostname === '[::1]') return true;
  return (extra ?? '').split(',').map((s) => s.trim()).filter(Boolean).includes(host.origin);
}

const stubOf = (env: Env, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));
const cors = (origin: string | null): Record<string, string> => (origin ? { 'access-control-allow-origin': origin, vary: 'origin', 'access-control-allow-headers': 'content-type' } : {});

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('origin');
    const p = url.pathname;
    if (p === '/health') return text(200, 'ok');
    const isApi = p.startsWith('/api/') || p.startsWith('/ws/');
    if (isApi && !originAllowed(origin, request.url, env.ALLOWED_ORIGINS)) return text(403, 'origin');

    if (p === '/api/room') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors(origin), 'access-control-allow-methods': 'POST' } });
      if (request.method !== 'POST') return text(405, 'method');
      let body: { timing?: unknown } = {};
      try { body = (await request.json()) as typeof body; } catch { /* no body is fine */ }
      for (let i = 0; i < 6; i++) {
        const code = newCode((n) => crypto.getRandomValues(new Uint32Array(n)));
        const r = await stubOf(env, code).fetch('https://room/init', { method: 'POST', body: JSON.stringify({ code, timing: body.timing ?? {} }) });
        if (r.status === 200) return json(200, { code, link: `${url.origin}/#/r/${code}` }, cors(origin));
        if (r.status !== 409) return json(500, { error: 'room' }, cors(origin));
      }
      return json(503, { error: 'busy' }, cors(origin));
    }
    const m = /^\/(api\/room|ws|r)\/([^/]*)$/.exec(p);
    if (m) {
      const [, kind, code] = m;
      if (!CODE_RE.test(code!)) return text(400, 'bad code');
      if (kind === 'r') return Response.redirect(`${url.origin}/#/r/${code}`, 302);
      if (request.method !== 'GET') return text(405, 'method');
      if (kind === 'ws' && request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return text(426, 'websocket');
      return stubOf(env, code!).fetch(request);
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return text(404, 'not found');
  },
} satisfies ExportedHandler<Env>;

/** Per-socket attachment: survives hibernation. */
interface Att { conn: string; pid: string | null }

export class Room extends DurableObject<Env> {
  private host: RoomHost;
  private wrapped = new WeakMap<WebSocket, Sock>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const storage = ctx.storage;
    const store: Store = {
      async read() {
        const meta = await storage.get<Meta>('meta');
        if (!meta) return null;
        const rows = await storage.list<LogEntry>({ prefix: 'log:' });
        return { meta, log: [...rows.values()] };
      },
      async write(meta, entries) {
        const batch: Record<string, unknown> = {};
        if (meta) batch.meta = meta;
        for (const e of entries) batch[`log:${String(e.seq).padStart(7, '0')}`] = e;
        await storage.put(batch);
      },
      async wipe() { await storage.deleteAll(); },
      getAlarm: () => storage.getAlarm(),
      async setAlarm(at) { if (at === null) await storage.deleteAlarm(); else await storage.setAlarm(at); },
    };
    const rnd = (): string => { const a = crypto.getRandomValues(new Uint32Array(2)); return [...a].map((n) => n.toString(16).padStart(8, '0')).join(''); };
    this.host = new RoomHost({ store, sockets: () => this.ctx.getWebSockets().map((ws) => this.wrap(ws)), now: () => Date.now(), rnd, allowTiming: env.ALLOW_TEST_TIMING === '1' });
    ctx.blockConcurrencyWhile(() => this.host.load());
  }

  private wrap(ws: WebSocket): Sock {
    let s = this.wrapped.get(ws);
    if (!s) {
      const att = (ws.deserializeAttachment() as Att | null) ?? { conn: crypto.randomUUID(), pid: null };
      const sock: Sock = {
        conn: att.conn, pid: att.pid,
        send: (t) => { try { ws.send(t); } catch { /* gone: its close is on the way */ } },
        close: (code, reason) => { try { ws.close(code, reason); } catch { /* closed already */ } },
        save: () => ws.serializeAttachment({ conn: sock.conn, pid: sock.pid } satisfies Att),
      };
      s = sock;
      this.wrapped.set(ws, s);
    }
    return s;
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/init') {
      const { code, timing } = (await request.json()) as { code: string; timing?: Record<string, number> };
      if (!isCode(code)) return text(400, 'bad code');
      return (await this.host.make(code, timing ?? {})) ? text(200, 'made') : text(409, 'exists');
    }
    const summary = this.host.summary();
    if (!summary) return json(404, { error: 'no-such-room' }, cors(request.headers.get('origin')));   // writes nothing
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json(200, summary, cors(request.headers.get('origin')));
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    this.wrap(server).save();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') { ws.close(CLOSE.tooBig, 'text only'); return; }
    await this.host.message(this.wrap(ws), message);
  }
  override async webSocketClose(ws: WebSocket): Promise<void> { await this.host.closed(this.wrap(ws)); }
  override async webSocketError(ws: WebSocket): Promise<void> { await this.host.closed(this.wrap(ws)); }
  override async alarm(): Promise<void> { await this.host.alarm(); }
}

export { CODE_RE };
