// @vitest-environment jsdom
// The front door: what the title offers, where it leads, and what goes past it.
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { content } from '@hustle/content';
import { App } from '../src/App';
import { storeSave } from '../src/persist';
import { newSession, toJson } from '../src/session';
import { resetView, setView } from '../src/view';
import { tapSize, uiUnit } from '../src/board/scale';

const q = (ref: string) => document.querySelector(`[data-ref="${ref}"]`) as HTMLElement;
const save = () => storeSave(toJson(newSession({ seed: 'title-1', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true }] })));
beforeEach(() => { localStorage.clear(); resetView(); location.hash = ''; });
afterEach(() => { cleanup(); location.hash = ''; });

describe('title screen', () => {
  it('comes first; no Continue without a saved game', () => {
    render(<App initial={{}} />);
    expect(q('screen:title')).not.toBeNull();
    expect(q('art:title')).not.toBeNull();
    expect(q('button:resume')).toBeNull();
    expect([...q('panel:main-menu').querySelectorAll('button')].map((b) => b.dataset.ref)).toEqual(['button:new-game', 'button:play-online', 'button:how-to-play', 'button:options']);
  });
  it('new game, options and online each open, and lead back', () => {
    render(<App initial={{}} />);
    fireEvent.click(q('button:new-game'));
    expect(q('screen:setup')).not.toBeNull();
    fireEvent.click(q('button:back'));
    fireEvent.click(q('button:options'));
    for (const r of ['toggle:music', 'toggle:sfx', 'field:volume', 'toggle:text-mode', 'button:text-mode', 'button:fill-screen']) expect(q(r), r).not.toBeNull();
    fireEvent.click(q('button:back'));
    fireEvent.click(q('button:play-online'));
    expect(q('screen:online')).not.toBeNull();
    fireEvent.click(q('button:menu'));
    fireEvent.click(q('panel:menu').querySelector('[data-ref="button:menu-title"]')!);
    expect(q('screen:title')).not.toBeNull();
  });
  it('MENU leaves a running game for the title, and Continue picks it up again', () => {
    save();
    render(<App initial={{}} />);
    expect(q('screen:title')).toBeNull(); // a reload goes straight back into the game
    fireEvent.click(q('button:menu'));
    fireEvent.click(q('panel:menu').querySelector('[data-ref="button:menu-title"]')!);
    expect(q('button:resume').textContent).toMatch(/Continue.*goals.*Hu, Bo/);
    fireEvent.click(q('button:resume'));
    expect(document.querySelector('[data-ref^="screen:pass"]')).not.toBeNull();
  });
  it('How to play opens on top, from the title and from a running game, and closing it changes nothing underneath', () => {
    render(<App initial={{}} />);
    fireEvent.click(q('button:how-to-play'));
    const text = q('screen:how-to-play').textContent!;
    expect(text).toContain(`${content.config.hoursPerWeek} hours`);
    expect(text).toContain(`${content.config.hungerHours} hours of the following week`);
    fireEvent.click(q('overlay:how-to-play').querySelector('[data-ref="button:back"]')!);
    expect(q('screen:how-to-play')).toBeNull();
    expect(q('screen:title')).not.toBeNull();
    cleanup(); save();
    render(<App initial={{}} />);
    const now = () => (window.__hustle!.state as () => unknown)();
    const before = now();
    fireEvent.click(q('button:menu'));
    fireEvent.click(q('button:menu-help'));
    expect(q('screen:how-to-play')).not.toBeNull();
    expect(document.querySelector('[data-ref^="screen:pass"]')).not.toBeNull();
    fireEvent.click(q('overlay:how-to-play').querySelector('[data-ref="button:back"]')!);
    expect(document.querySelector('[data-ref^="screen:pass"]')).not.toBeNull();
    expect(now()).toBe(before);
  });
  it('a join link goes past it', () => {
    location.hash = '#/r/K7Q2M';
    render(<App initial={{}} />);
    expect(q('screen:title')).toBeNull();
  });
  it('text mode gets the same menu without pictures', () => {
    setView({ text: true });
    render(<App initial={{}} />);
    expect(q('art:title')).toBeNull();
    expect(document.querySelector('.px')).toBeNull();
    fireEvent.click(q('button:new-game'));
    expect(q('screen:setup').querySelector('img')).toBeNull();
  });
});

describe('menu sizes', () => {
  it('type stays readable and lands on whole device pixels where it can', () => {
    expect(uiUnit(3, 1)).toBe(2);
    expect(uiUnit(3, 2)).toBe(2);
    expect(uiUnit(2.5, 2)).toBe(1.5);
    expect(uiUnit(1.574, 3)).toBeCloseTo(4 / 3, 9);
    for (const s of [1, 1.5, 2, 4, 7]) for (const d of [1, 2, 3]) expect(uiUnit(s, d)).toBeGreaterThanOrEqual(1.3);
    expect(uiUnit(1, 3, true)).toBeGreaterThanOrEqual(1.45);
    expect(tapSize(1, true)).toBeGreaterThanOrEqual(40);
  });
});
