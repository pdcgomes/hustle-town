// @vitest-environment jsdom
// The game asks for the right effect at the right moment. jsdom has no audio, so we listen to the requests.
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GameEvent } from '@hustle/engine';
import { App } from '../src/App';
import { buttonSound, listenForButtons, weekSounds } from '../src/audio/cues';
import { MUSIC, MUSIC_OPTIONS, SFX_IDS, getSound, onSfx, resetSound } from '../src/audio/player';
import { resetView } from '../src/view';

const q = (ref: string) => document.querySelector(`[data-ref="${ref}"]`) as HTMLElement;
let heard: string[] = [];
let off: (() => void)[] = [];
beforeEach(() => { localStorage.clear(); resetView(); resetSound(); heard = []; off = [onSfx((id) => heard.push(id)), listenForButtons()]; });
afterEach(() => { off.forEach((f) => f()); cleanup(); });

describe('sound settings', () => {
  it('starts with FM Classic and effects on; the choice is kept on the device', () => {
    render(<App initial={{}} />);
    fireEvent.click(q('button:options'));
    expect(getSound()).toMatchObject({ music: 'A', sfx: true });
    fireEvent.click(q('toggle:music').querySelector('[data-ref="option:C"]')!);
    resetSound();
    expect(getSound().music).toBe('C');
    fireEvent.click(q('button:back'));
    fireEvent.click(q('button:new-game'));
    fireEvent.click(q('button:menu'));
    fireEvent.click(q('toggle:sfx').querySelector('[data-ref="option:off"]')!);
    heard = [];
    fireEvent.click(q('button:more'));
    expect(heard).toEqual([]);
  });
  it('offers the two themes the Director picked, plus off', () => {
    expect(MUSIC_OPTIONS.map((o) => o.v)).toEqual(['A', 'C', 'off']);
    expect(Object.values(MUSIC).map((d) => d.name)).toEqual(['FM Classic', 'Lounge Hustle']);
  });
  it('ignores damaged settings', () => {
    localStorage.setItem('hustle-town.sound.v1', '{"music":"Z","sfx":3,"vol":9}');
    resetSound();
    expect(getSound()).toEqual({ music: 'A', sfx: true, vol: 0.8 });
  });
});

describe('cues', () => {
  it('maps buttons to effects that exist', () => {
    expect(buttonSound('button:add action:buy-item item:x')).toBe('buy');
    expect(buttonSound('button:add action:buy-item item:x', true)).toBe('blocked');
    expect(buttonSound('button:add go to:bank')).toBe('arrive');
    expect(buttonSound('button:add-bot easy seat:2')).toBe('tap');
    expect(buttonSound('button:close-now')).toBe('tap');
    expect(buttonSound('button:decline-deal')).toBe('deal-no');
    for (const r of ['button:new-game', 'button:options', 'button:play-online', 'button:building bank']) expect(buttonSound(r)).toBe('open');
    for (const r of ['button:back', 'button:menu-title', 'button:close-menu']) expect(buttonSound(r)).toBe('close');
    for (const r of ['button:done', 'button:start', 'button:accept-deal', 'button:offer-deal', 'button:job-board', 'button:add action:work-shift', 'button:add action:take-class course:x', '']) expect(SFX_IDS).toContain(buttonSound(r));
  });
  it('a week report only sounds off about the people on this device', () => {
    const ev = [
      { week: 2, p: 'p1', e: 'hired', job: 'j' }, { week: 2, p: 'p2', e: 'fired', job: 'j' }, { week: 1, p: 'p1', e: 'goal-met' },
      { week: 2, p: 'p2', e: 'interacted', interaction: 'x', target: 'p1', blocked: false },
    ] as GameEvent[];
    expect(weekSounds(ev, 2, (p) => p === 'p1')).toEqual(['sabotage', 'hired']);
    expect(weekSounds(ev, 2, () => true)).toEqual(['sabotage', 'fired', 'hired']);
  });
});
