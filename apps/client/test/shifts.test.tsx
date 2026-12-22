// ×2 to ×5 beside a shift, and the Quick head start on the goal card.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { GAME_LENGTHS } from '@hustle/content';
import type { GameEvent } from '@hustle/engine';
import { Live, me, table } from './live';
import { setView } from '../src/view';
import { candidates } from '../src/planning';
import { mergeHeadStarts } from '../src/story';
import { describeGrant, headStartOf } from '../src/text';

afterEach(() => { cleanup(); setView({ text: false }); });
const q = (ref: string) => document.querySelector(`[data-ref="${ref}"]`) as HTMLButtonElement;

const working = () => table('sh-1', { job: 'fry-cook', location: 'burger-bunker', hours: 60 });
beforeEach(() => setView({ text: true }));

describe('several shifts in one tap', () => {
  it('works that many at once, and offers only what still fits in the week', () => {
    render(<Live start={working()} />);
    const at = (n: number) => document.querySelector(`[data-ref="button:do action:work-shift times:${n}"]`) as HTMLButtonElement;
    expect([2, 3, 4, 5].map((n) => at(n).disabled)).toEqual([false, false, false, false]);
    fireEvent.click(at(4));
    expect(me()).toMatchObject({ clock: 32, acts: 4 });
    expect(q('line:result').textContent).toContain('4 times');
    // 60 hours, 8 a shift: seven fit, so three are left
    expect([2, 3, 4, 5].map((n) => at(n).disabled)).toEqual([false, false, true, true]);
    fireEvent.click(at(3));
    expect(me().clock).toBe(56);
    expect(at(2)).toBeNull();
  });
  it('only shifts and modules get it', () => {
    for (const c of candidates(working().state, 'p1')) expect(c.most !== undefined).toBe(c.step.do === 'action' && ['work-shift', 'take-class'].includes(c.step.action));
  });
});

describe('Quick head starts', () => {
  const state = working().state;
  const quick = { ...state, config: { ...state.config, ...GAME_LENGTHS.quick } };
  it('the goal card says what is already passed, in Quick only', () => {
    expect(describeGrant(headStartOf(quick, 'big-brain'))).toMatch(/^\$150, \+40 XP, 3 courses already passed \(.+, .+, .+\)$/);
    expect(describeGrant(headStartOf(quick, 'top-brass'))).toContain('1 course already passed');
    expect(describeGrant(headStartOf(state, 'big-brain'))).toBe('$150, +40 XP');
  });
  it('the weekly report never mentions them: they would give the goal away', () => {
    const ev = [{ week: 0, p: 'p1', e: 'head-start', goal: 'big-brain', grant: headStartOf(quick, 'big-brain') }, { week: 0, p: 'p1', e: 'head-start', goal: 'x', grant: { cash: 100 } }] as unknown as GameEvent[];
    expect(mergeHeadStarts(ev)).toMatchObject([{ grant: { cash: 250, experience: 40 } }]);
    expect(JSON.stringify(mergeHeadStarts(ev))).not.toContain('courses');
  });
});
