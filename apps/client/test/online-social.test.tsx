// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '@hustle/content';
import { rulesetHash } from '@hustle/engine';
import { LocalHub, RoomClient, autoplay, defaultBuild } from '@hustle/net';
import { Online } from '../src/screens/Online';
import { ModeCtx } from '../src/ui';
import { loadCopy, saveCopy } from '../src/online/device';

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const q = (ref: string) => document.querySelector(`[data-ref~="${ref}"]`) as HTMLElement | null;
const RULESET = rulesetHash(content);

/** A table on an in-process room: the screen under test is the Host; two more devices play the other seats. */
async function table(mode: 'spicy' | 'mild' = 'mild') {
  let now = 1_000_000;
  const clock = { now: () => now, later: (f: () => void, ms: number) => { const t = setTimeout(f, Math.min(ms, 5)); return () => clearTimeout(t); } };
  const hub = new LocalHub('K7Q2M', { now: () => now }, () => 'abcdef0123456789');
  render(<ModeCtx.Provider value={mode}><Online initialCode="K7Q2M" onExit={() => {}} transportFor={() => hub.transport()} createRoom={async () => ({ code: 'K7Q2M' })} /></ModeCtx.Provider>);
  await waitFor(() => expect(q('screen:lobby')).not.toBeNull());      // the screen is first in, so it is the Host
  const others = [1, 2].map((i) => new RoomClient({ transport: hub.transport(), identity: { pid: `friend_device_${i}`, token: `friend-token-${i}-xyz`, name: `Fran${i}` }, build: defaultBuild(RULESET), timers: clock }));
  await waitFor(() => expect(hub.room.order).toHaveLength(3));
  return { hub, others, clock, now: () => now, advance: (ms: number) => { now += ms; hub.tick(); } };
}

describe('Online social UI on a LocalHub room', () => {
  it('lobby: chat works and the Host sees people to kick', async () => {
    localStorage.setItem('hustle-town.device.v1', JSON.stringify({ pid: 'host_device_1', token: 'host-token-1234567', name: 'Hosty' }));
    const t = await table();
    await waitFor(() => expect(q('screen:lobby')).not.toBeNull());
    act(() => t.others[0]!.say('hello table'));
    await waitFor(() => expect(q('chat:line')?.textContent).toContain('hello table'));
    const input = q('field:chat')!.querySelector('input')!;
    fireEvent.change(input, { target: { value: 'hi from the host' } });
    fireEvent.click(q('button:send-chat')!);
    await waitFor(() => expect(t.others[1]!.chat.map((l) => l.text)).toContain('hi from the host'));
    // the Host can kick a visitor; they are told for good
    expect(q('panel:lobby-people')).not.toBeNull();
    const kick = document.querySelector('[data-ref~="button:kick"][data-ref~="member:friend_device_2"]') as HTMLElement;
    fireEvent.click(kick);
    await waitFor(() => expect(t.others[1]!.denied).toBe('kicked'));
  });

  it('in a game the Host has tools: pause and end the game (each behind a confirm)', async () => {
    localStorage.setItem('hustle-town.device.v1', JSON.stringify({ pid: 'host_device_1', token: 'host-token-1234567', name: 'Hosty' }));
    const t = await table('spicy');
    await waitFor(() => expect(q('screen:lobby')).not.toBeNull());
    fireEvent.click(q('button:take-seat')!);
    t.others.forEach((o, i) => act(() => o.claimSeat(i + 1)));
    await waitFor(() => expect(t.hub.room.seats.filter((s) => s.kind === 'human')).toHaveLength(3));
    fireEvent.click(q('button:start-online')!);
    await waitFor(() => expect(t.hub.room.stage).toBe('draft'));
    t.others.forEach((o) => autoplay(o, { thinkMs: [0, 0], timers: t.clock }));
    await waitFor(() => expect(q('screen:draft')).not.toBeNull());
    expect(q('panel:host-tools')).not.toBeNull();
    fireEvent.click(q('button:pause')!);
    await waitFor(() => expect(t.hub.room.paused).toBe(true));
    await waitFor(() => expect(q('button:resume')).not.toBeNull());
    fireEvent.click(q('button:resume')!);
    await waitFor(() => expect(t.hub.room.paused).toBe(false));
    fireEvent.click(q('button:end-game')!);
    expect(q('button:confirm-end-game')).not.toBeNull();
    fireEvent.click(q('button:cancel-end-game')!);
    expect(t.hub.room.endAfter).toBe(false);
    expect(loadCopy('K7Q2M')).toBeNull();     // nothing verified yet
  });
});

describe('Re-host this game', () => {
  it('a room that is gone but has a copy on this device offers to re-host it; the copy goes to the server', async () => {
    localStorage.setItem('hustle-town.device.v1', JSON.stringify({ pid: 'host_device_1', token: 'host-token-1234567', name: 'Hosty' }));
    const copy = { week: 5, hash: 'abc123', seq: 40, state: '{}', started: {}, controllers: {}, seats: [] };
    saveCopy('ABCDE', copy as never);
    const posts: unknown[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: { method?: string; body?: string }) => {
      if (init?.method === 'POST') { posts.push(JSON.parse(init.body ?? '{}')); return { ok: true, status: 200, json: async () => ({ code: 'ABCDE', link: '' }) }; }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    render(<ModeCtx.Provider value="spicy"><Online onExit={() => {}} /></ModeCtx.Provider>);
    fireEvent.change(document.getElementById('room-code')!, { target: { value: 'ABCDE' } });
    await act(async () => { fireEvent.click(q('button:join-room')!); });
    await waitFor(() => expect(q('button:rehost-game')).not.toBeNull());
    expect(q('error:online')).not.toBeNull();
    await act(async () => { fireEvent.click(q('button:rehost-game')!); });
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({ code: 'ABCDE', rehost: { week: 5, hash: 'abc123' } });
    expect(loadCopy('ABCDE')?.hash).toBe('abc123');
  });
  it('without a copy there is nothing to re-host', async () => {
    localStorage.setItem('hustle-town.device.v1', JSON.stringify({ pid: 'host_device_1', token: 'host-token-1234567', name: 'Hosty' }));
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 404, json: async () => ({}) }));
    render(<ModeCtx.Provider value="mild"><Online onExit={() => {}} /></ModeCtx.Provider>);
    fireEvent.change(document.getElementById('room-code')!, { target: { value: 'ABCDE' } });
    await act(async () => { fireEvent.click(q('button:join-room')!); });
    await waitFor(() => expect(q('error:online')).not.toBeNull());
    expect(q('button:rehost-game')).toBeNull();
  });
});
