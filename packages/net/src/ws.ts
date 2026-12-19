// WsTransport: the browser's (or Node's) WebSocket behind `Transport`. Reconnect shape taken from Alfama Fighter's
// CupClient: backoff 0, 0.5, 1, 2, 4, 5 s; final close codes (4001–4009) are not retried; injected socket and timers.
import { PROTOCOL_V, type ClientMsg, type ServerMsg } from './protocol';
import { isFinal, realTimers, type Status, type StatusInfo, type Timers, type Transport, type Unsub } from './transport';

export interface SocketLike {
  readyState: number;
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e: { code: number; reason: string }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}
export interface WsOpts { url: string; socket?: (url: string) => SocketLike; timers?: Timers }
const BACKOFF = [0, 500, 1000, 2000, 4000, 5000];
const OPEN = 1;

/** `https://host` or `http://host:8787` → `wss://host/ws/CODE`. */
export function wsUrl(base: string, code: string): string {
  const b = base.replace(/\/+$/, '').replace(/^http/, 'ws');
  return `${/^wss?:/.test(b) ? b : `wss://${b}`}/ws/${code}?p=${PROTOCOL_V}`;
}

export class WsTransport implements Transport {
  private msgs = new Set<(m: ServerMsg) => void>();
  private stats = new Set<(s: Status, i?: StatusInfo) => void>();
  private ws: SocketLike | null = null;
  private tries = 0;
  private wanted = false;
  private stopRetry: (() => void) | null = null;
  private tm: Timers;
  constructor(private o: WsOpts) { this.tm = o.timers ?? realTimers; }

  private emit(s: Status, info?: StatusInfo): void { for (const f of [...this.stats]) f(s, info); }
  connect(): void { this.wanted = true; this.open(); }
  private open(): void {
    this.stopRetry = null;
    if (!this.wanted) return;
    this.emit(this.tries === 0 ? 'connecting' : 'reconnecting');
    let ws: SocketLike;
    try {
      ws = this.o.socket ? this.o.socket(this.o.url) : (new (globalThis as unknown as { WebSocket: new (u: string) => SocketLike }).WebSocket(this.o.url));
    } catch { this.again(); return; }
    this.ws = ws;
    ws.onopen = () => { if (this.ws === ws) { this.tries = 0; this.emit('live'); } };
    ws.onmessage = (e) => {
      if (this.ws !== ws || typeof e.data !== 'string') return;
      let m: ServerMsg;
      try { m = JSON.parse(e.data) as ServerMsg; } catch { return; }
      for (const f of [...this.msgs]) f(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (isFinal(e.code)) { this.wanted = false; this.emit('closed', { code: e.code }); return; }
      this.again();
    };
    ws.onerror = () => {};
  }
  private again(): void {
    if (!this.wanted) return;
    this.emit('reconnecting');
    const wait = BACKOFF[Math.min(this.tries, BACKOFF.length - 1)]!;
    this.tries++;
    this.stopRetry = this.tm.later(() => this.open(), wait);
  }
  send(m: ClientMsg): void { if (this.ws && this.ws.readyState === OPEN) this.ws.send(JSON.stringify(m)); }
  reset(): void {
    const ws = this.ws;
    this.ws = null;
    if (ws) try { ws.close(4000, 'silent'); } catch { /* already closed */ }
    this.stopRetry?.();
    this.again();
  }
  close(): void {
    this.wanted = false; this.stopRetry?.();
    const ws = this.ws; this.ws = null;
    if (ws) try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    this.emit('closed');
  }
  onMessage(cb: (m: ServerMsg) => void): Unsub { this.msgs.add(cb); return () => void this.msgs.delete(cb); }
  onStatus(cb: (s: Status, i?: StatusInfo) => void): Unsub { this.stats.add(cb); return () => void this.stats.delete(cb); }
}
