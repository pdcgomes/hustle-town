// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { NAMES, randomName } from '../src/names';
import { Online } from '../src/screens/Online';
import { saveName } from '../src/online/device';
import { resetView } from '../src/view';

const q = <T extends HTMLElement>(ref: string) => document.querySelector<T>(`[data-ref="${ref}"]`)!;
const field = (n: number) => q<HTMLInputElement>(`field:name seat:${n}`);
beforeEach(() => { localStorage.clear(); resetView(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('random names', () => {
  it('are short, all different, and never one already taken', () => {
    expect(new Set(NAMES).size).toBe(NAMES.length);
    for (const n of NAMES) expect(n.length, n).toBeLessThanOrEqual(10);
    expect(randomName(NAMES.slice(1))).toBe(NAMES[0]);
  });
  it('fill every seat, change on a tap of the portrait, and leave a typed name alone', () => {
    render(<App initial={{}} />);
    fireEvent.click(q('button:new-game'));
    for (let i = 0; i < 4; i++) fireEvent.click(q('button:more'));
    const all = [1, 2, 3, 4, 5, 6].map((n) => field(n).value);
    expect(new Set(all).size).toBe(6);
    for (const n of all) expect(NAMES).toContain(n);
    fireEvent.click(q('button:new-name seat:2'));
    expect(field(2).value).not.toBe(all[1]);
    expect(field(3).value).toBe(all[2]);
    fireEvent.change(field(1), { target: { value: 'Jo' } });
    fireEvent.click(q('button:new-name seat:3'));
    expect(field(1).value).toBe('Jo');
  });
  it('come out different the next time you start a game', () => {
    const roll = vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<App initial={{}} />);
    fireEvent.click(q('button:new-game'));
    const first = field(1).value;
    cleanup(); roll.mockReturnValue(0.5);
    render(<App initial={{}} />);
    fireEvent.click(q('button:new-game'));
    expect(field(1).value).not.toBe(first);
  });
  it('online: made up for a new device, yours once you have one, and a join link waits for you to choose', () => {
    const transportFor = vi.fn();
    render(<Online initialCode="K7Q2M" onExit={() => {}} transportFor={transportFor as never} />);
    const name = () => document.getElementById('online-name') as HTMLInputElement;
    const was = name().value;
    expect(NAMES).toContain(was);
    expect(q('screen:online')).toBeTruthy();   // not whisked into the room under a made-up name
    fireEvent.click(q('button:new-name'));
    expect(name().value).not.toBe(was);
    cleanup(); saveName('Jo');
    render(<Online onExit={() => {}} />);
    expect(name().value).toBe('Jo');
  });
});
