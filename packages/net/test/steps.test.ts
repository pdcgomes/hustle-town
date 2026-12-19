import { describe, expect, it } from 'vitest';
import { hashState } from '@hustle/engine';
import { CLEAN_LINK, NASTY_LINK, WsTransport, type SocketLike, type Stage, type Timers } from '../src';
import { fullLog, makeTable, pidOf, playOut, reference } from './harness';

describe('kill the Host at every protocol step', () => {
  for (const stage of ['draft', 'planning', 'between'] as Stage[]) {
    it(`Host dies in ${stage}: another seat takes over, the game finishes, hashes agree`, () => {
      const seed = 40 + ['draft', 'planning', 'between'].indexOf(stage);
      const t = makeTable({ seed, humans: 3, bots: 1, link: CLEAN_LINK });

      let host = t.clients.findIndex((c) => c.isHost);
      t.net.runUntil(() => t.net.room.stage === stage, 3_600_000);
      expect(t.net.room.stage).toBe(stage);
      t.net.kill(pidOf(host), false);                                       // silently: no goodbye
      expect(playOut(t, 8 * 3600_000)).toBe(true);
      const changes = fullLog(t).filter((e) => e.t === 'HostChanged');
      expect(changes.length).toBeGreaterThanOrEqual(2);
      expect(t.net.room.host).not.toBe(pidOf(host));
      // the dead host's client is behind; revive it and it catches up from the log
      t.net.revive(pidOf(host));
      t.net.runUntil(() => t.clients[host]!.replica.lastSeq === t.net.room.seq, 120_000);
      const ref = reference(t);
      for (const c of t.clients) expect(hashState(c.replica.state!)).toBe(hashState(ref.state));
      expect(t.clients[host]!.isHost).toBe(false);
    });
  }

  it('the room crashes mid-week and comes back from storage: nothing is lost, plans stay hidden', () => {
    const t = makeTable({ seed: 77, humans: 3, link: NASTY_LINK });
    t.net.runUntil(() => t.net.room.stage === 'planning' && Object.keys(t.net.room.heldPlans).length > 0, 600_000);
    const before = JSON.stringify(t.net.room.heldPlans);
    t.net.crashRoom(2_000);
    t.net.run(2_100);
    expect(JSON.stringify(t.net.room.heldPlans)).toBe(before);
    expect(playOut(t)).toBe(true);
    const ref = reference(t);
    for (const c of t.clients) expect(hashState(c.replica.state!)).toBe(hashState(ref.state));
  });

  it('6 humans with an AFK seat: bots fill the missing plan at every deadline; the game still ends', () => {
    const t = makeTable({ seed: 78, humans: 6, afk: [5], link: CLEAN_LINK });
    expect(playOut(t)).toBe(true);
    const closes = fullLog(t).filter((e) => e.t === 'WeekClosed');
    expect(closes.length).toBeGreaterThan(3);
    for (const e of closes) if (e.t === 'WeekClosed') expect(e.body.botted).toEqual([pidOf(5)]);
  });
});

describe('WsTransport (fake sockets, fake clock)', () => {
  function fake() {
    const sockets: (SocketLike & { sent: string[] })[] = [];
    let now = 0; const q: { at: number; f: () => void; live: boolean }[] = [];
    const timers: Timers = { now: () => now, later: (f, ms) => { const e = { at: now + ms, f, live: true }; q.push(e); return () => { e.live = false; }; } };
    const advance = (ms: number) => { const end = now + ms; for (;;) { q.sort((a, b) => a.at - b.at); const e = q.find((x) => x.live && x.at <= end); if (!e) break; e.live = false; now = e.at; e.f(); } now = end; };
    const socket = (_u: string): SocketLike => {
      const s: SocketLike & { sent: string[] } = { readyState: 0, sent: [], onopen: null, onmessage: null, onclose: null, onerror: null, send(d: string) { s.sent.push(d); }, close() { s.readyState = 3; } };
      sockets.push(s); return s;
    };
    return { sockets, timers, advance, socket };
  }
  it('reconnects with 0, 0.5, 1, 2, 4, 5 s backoff and stops on a final close code', () => {
    const f = fake(); const states: string[] = [];
    const ws = new WsTransport({ url: 'ws://x/ws/ABCDE', socket: f.socket, timers: f.timers });
    ws.onStatus((s, i) => states.push(i?.code ? `${s}:${i.code}` : s));
    ws.connect();
    expect(f.sockets).toHaveLength(1);
    const drop = (code: number) => { const s = f.sockets[f.sockets.length - 1]!; s.readyState = 3; s.onclose?.({ code, reason: '' }); };
    drop(1006); f.advance(0); expect(f.sockets).toHaveLength(2);
    drop(1006); f.advance(499); expect(f.sockets).toHaveLength(2); f.advance(1); expect(f.sockets).toHaveLength(3);
    drop(1006); f.advance(1000); expect(f.sockets).toHaveLength(4);
    f.sockets[3]!.readyState = 1; f.sockets[3]!.onopen?.({});            // success resets the ladder
    drop(1006); f.advance(0); expect(f.sockets).toHaveLength(5);
    drop(4002); f.advance(60_000); expect(f.sockets).toHaveLength(5);    // replaced: final
    expect(states.at(-1)).toBe('closed:4002');
  });
});
