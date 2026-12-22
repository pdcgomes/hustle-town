// The end of the week: what still fits, short shifts, and that stopping is fine.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { previewPlan, type PlanStep } from '@hustle/engine';
import { candidates, nowOf, whatFits } from '../src/planning';
import { setView } from '../src/view';
import { Live, me, table } from './live';

beforeEach(() => setView({ text: true }));
afterEach(() => { cleanup(); setView({ text: false }); });
/** At work with `left` hours of a 58-hour week to go. */
const working = (left: number) => table('last-1', { job: 'fry-cook', location: 'burger-bunker', hours: 58, clock: 58 - left, items: [{ id: 'burner-phone' }] });

describe('two hours left', () => {
  it('offers the short shift first and the phone gigs, all of which really fit', () => {
    const s = working(2).state;
    expect(nowOf(s, 'p1').hoursLeft).toBe(2);
    const fits = whatFits(s, 'p1');
    expect(fits[0]!.c).toMatchObject({ short: 2 });
    expect(fits.some((f) => f.c.step.do === 'action' && f.c.step.action === 'gig')).toBe(true);
    for (const f of fits) expect(previewPlan(s, 'p1', [...(f.here ? [] : [{ do: 'go', to: f.at } as PlanStep]), f.c.step]).steps.every((x) => !x.fail)).toBe(true);
  });
  it('one tap works them, then the screen says the week is over', () => {
    render(<Live start={working(2)} />);
    expect(document.querySelector('[data-ref="panel:last-hours"]')!.textContent).toContain('2 hours left');
    const b = document.querySelector('[data-ref="button:fit action:work-shift"]') as HTMLButtonElement;
    expect(b.textContent).toContain('Work 2 hours');
    fireEvent.click(b);
    expect(me().clock).toBe(58);
    expect(document.querySelector('[data-ref="line:week-full"]')).not.toBeNull();
  });
  it('stays quiet early in the week, and a normal shift keeps its name and its ×2 to ×5', () => {
    render(<Live start={working(50)} />);
    expect(document.querySelector('[data-ref="panel:last-hours"]')).toBeNull();
    const shift = (left: number) => candidates(working(left).state, 'p1').find((c) => c.step.do === 'action' && c.step.action === 'work-shift')!;
    expect(shift(50).most).toBe(5); expect(shift(50).short).toBeUndefined();
    expect(shift(18).most).toBe(2);
    expect(shift(2).most).toBeUndefined(); expect(shift(2).short).toBe(2);
  });
});
