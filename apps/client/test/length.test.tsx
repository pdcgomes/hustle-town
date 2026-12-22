// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { GAME_LENGTHS, content } from '@hustle/content';
import type { GameState } from '@hustle/engine';
import { App } from '../src/App';
import { resetView } from '../src/view';

const q = (ref: string) => document.querySelector(`[data-ref="${ref}"]`) as HTMLElement;
beforeEach(() => { localStorage.clear(); resetView(); });
afterEach(cleanup);

for (const length of ['quick', 'standard', 'long'] as const) {
  it(`starts a ${length} game with its goals and week limit`, () => {
    render(<App initial={{}} />);
    fireEvent.click(q('button:new-game'));
    fireEvent.click(q('toggle:length').querySelector(`[data-ref="option:${length}"]`)!);
    const want = { ...content.config, ...GAME_LENGTHS[length] };
    expect(q('line:length').textContent).toContain(`${want.goalKeep} goals`);
    fireEvent.click(q('button:start'));
    fireEvent.click(q('button:ready'));
    const st = (window.__hustle!.state as () => GameState)();
    expect(st.config.maxWeeks).toBe(want.maxWeeks);
    expect(document.querySelectorAll('[data-ref^="goal:"]')).toHaveLength(want.goalOffer);
    for (let i = 0; i < want.goalOffer; i++) {
      const b = [...document.querySelectorAll<HTMLButtonElement>('[data-ref^="goal:"]')].find((x) => !x.disabled && x.getAttribute('aria-pressed') !== 'true');
      if (b && document.querySelectorAll('[data-ref^="goal:"][aria-pressed="true"]').length < want.goalKeep) fireEvent.click(b);
    }
    fireEvent.click(q('button:confirm-goals'));
    expect((window.__hustle!.state as () => GameState)().players[0]!.goals).toHaveLength(want.goalKeep);
  });
}
