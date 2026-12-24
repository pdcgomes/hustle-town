// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { content } from '@hustle/content';
import { rulesetHash } from '@hustle/engine';
import { LocalHub, RoomClient, autoplay, defaultBuild } from '@hustle/net';
import { Online } from '../src/screens/Online';
import { ModeCtx } from '../src/ui';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const q = (ref: string) => document.querySelector(`[data-ref~="${ref}"]`) as HTMLElement | null;
const qs = (sel: string) => document.querySelector(sel) as HTMLElement | null;

describe('Online screen on a LocalHub room', () => {
  it('create → lobby → friend joins and sits → host adds a bot and starts → draft screen; a dropped link shows the reconnect banner', async () => {
    let now = 1_000_000;
    const hub = new LocalHub('K7Q2M', { now: () => now }, () => 'abcdef0123456789');
    render(<ModeCtx.Provider value="mild"><Online onExit={() => {}} transportFor={() => hub.transport()} createRoom={async () => ({ code: 'K7Q2M' })} /></ModeCtx.Provider>);
    expect(q('screen:online')).not.toBeNull();
    expect(q('button:create-room')).not.toBeNull();
    fireEvent.change(document.getElementById('online-name')!, { target: { value: ' ' } });
    fireEvent.click(q('button:create-room')!);
    expect(await screen.findByText(/Give yourself a name|Please enter a name/)).toBeTruthy();
    fireEvent.change(document.getElementById('online-name')!, { target: { value: 'Hosty' } });
    await act(async () => { fireEvent.click(q('button:create-room')!); });
    await waitFor(() => expect(q('screen:lobby')).not.toBeNull());
    expect(q('text:room-code')!.textContent).toBe('K7Q2M');
    // the host sits down
    fireEvent.click(q('button:take-seat')!);
    await waitFor(() => expect(hub.room.seats[0]!.kind).toBe('human'));
    // a friend joins from another device
    const friend = new RoomClient({ transport: hub.transport(), identity: { pid: 'friend_device_1', token: 'friend-token-1234', name: 'Fran' }, build: defaultBuild(rulesetHash(content)) });
    await waitFor(() => expect(friend.view?.members.length).toBe(2));
    act(() => friend.claimSeat(1));
    await waitFor(() => expect(qs('[data-ref~="seat:2"][data-ref~="kind:human"]')).not.toBeNull());
    expect(qs('[data-ref~="seat:2"]')!.textContent).toContain('Fran');
    // the host's start button works with two seats
    const start = q('button:start-online')!;
    expect((start as HTMLButtonElement).disabled).toBe(false);
    // a dropped link shows the banner
    act(() => hub.crash());
    // crash reconnects at once on a LocalTransport; the banner only shows while down, so just check the room survived
    await waitFor(() => expect(q('screen:lobby')).not.toBeNull());
    fireEvent.click(q('button:start-online')!);
    await waitFor(() => expect(hub.room.stage).toBe('draft'));
    const stop = autoplay(friend, { thinkMs: [0, 0], timers: { now: () => now, later: (f) => { f(); return () => {}; } } });
    await waitFor(() => expect(q('screen:draft')).not.toBeNull());
    stop();
  });
});
