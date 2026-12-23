// The town clock: a full turn is a week of hours, red for what is gone, grey for what was lost before it began.
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { hand, wedge } from '../src/board/WeekClock';
import { BOARD, TALL } from '../src/board/data';
import { Live, me, table } from './live';

afterEach(cleanup);
const q = (r: string) => document.querySelector<HTMLElement>(`[data-ref="${r}"]`);
const label = () => q('board:clock')!.getAttribute('aria-label');

describe('the wedge', () => {
  it('fills clockwise from the top, evenly, and all the way round', () => {
    const all = wedge(0, 1).length;
    expect(wedge(0, 0)).toEqual([]);
    expect(all).toBe(wedge(0, 0.25).length * 4);       // the four quarters are the same size
    expect(wedge(0, 0.25).every((p) => p.x >= 0 && p.y < 0)).toBe(true);
    for (let h = 1, was = 0; h <= 60; h++) { const n = wedge(0, h / 60).length; expect(n).toBeGreaterThanOrEqual(was); was = n; }
  });
  it('hours lost beforehand come first, in their own colour', () => {
    const w = wedge(1 / 3, 1 / 2);
    expect(w.filter((p) => p.c === 'lost').length).toBe(wedge(0, 1 / 3).length);
    expect(w.length).toBe(wedge(0, 1 / 2).length);
  });
  it('the hand turns about the middle pixel', () => {
    expect(hand(0).at(-1)!.map(Math.abs)).toEqual([0, 5]);
    expect(hand(0.25).at(-1)!.map(Math.abs)).toEqual([5, 0]);
  });
});

it('spending hours moves it at once', () => {
  render(<Live start={table('clock')} />);
  const before = me().clock;
  expect(label()).toBe(`Week 1: ${60 - before} of 60 hours left`);
  fireEvent.click(q('button:building megamart')!);
  expect(me().clock).toBeGreaterThan(before);
  expect(label()).toBe(`Week 1: ${me().hours - me().clock} of 60 hours left`);
});

it('on an upright phone the location window opens under the clock, never over it', () => {
  expect(TALL.clock.y + TALL.clock.h).toBeLessThanOrEqual(TALL.room.y);
  for (const b of [BOARD, TALL]) expect(b.clock.dial.x - b.clock.x).toBe((b.clock.w - 1) / 2);
});
