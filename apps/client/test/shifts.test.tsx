// ×2 to ×5 beside a shift, and the Quick head start on the goal card.
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { GAME_LENGTHS } from '@hustle/content';
import { previewPlan, type GameEvent, type GameState, type PlanStep } from '@hustle/engine';
import { newSession, play } from '../src/session';
import { candidates } from '../src/planning';
import { Plan } from '../src/screens/Plan';
import { mergeHeadStarts } from '../src/story';
import { describeGrant, headStartOf } from '../src/text';

afterEach(cleanup);
const q = (ref: string) => document.querySelector(`[data-ref="${ref}"]`) as HTMLButtonElement;

function working(): GameState {
  let s = newSession({ seed: 'sh-1', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true, level: 'sharp' }] });
  const goals = s.state.players[0]!.offered;
  for (let a = 0; a < 5 && s.state.phase === 'goal-draft'; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) if (s.state.phase === 'goal-draft') s = play(s, { t: 'pick-goals', p: 'p1', goals: [goals[a]!, goals[b]!, goals[c]!] });
  return { ...s.state, players: s.state.players.map((p) => (p.id === 'p1' ? { ...p, job: 'fry-cook', location: 'burger-bunker', hours: 60 } : p)) };
}
const seen: { plan: PlanStep[] } = { plan: [] };
function Host({ state }: { state: GameState }) {
  const [plan, setPlan] = useState<PlanStep[]>([]);
  seen.plan = plan;
  return <Plan state={state} me={state.players[0]!} plan={plan} setPlan={setPlan} onSubmit={() => {}} error={null} onHandOver={() => {}} onDeal={() => {}} bots={{}} />;
}

describe('several shifts in one tap', () => {
  it('adds that many, and offers only what still fits in the week', () => {
    const state = working();
    render(<Host state={state} />);
    const at = (n: number) => document.querySelector(`[data-ref^="button:add action:work-shift"][data-ref$=" times:${n}"]`) as HTMLButtonElement;
    expect([2, 3, 4, 5].map((n) => at(n).disabled)).toEqual([false, false, false, false]);
    fireEvent.click(at(4));
    expect(seen.plan).toEqual(Array.from({ length: 4 }, () => ({ do: 'action', action: 'work-shift' })));
    // 60 hours, 8 a shift: seven fit, so three are left
    expect([2, 3, 4, 5].map((n) => at(n).disabled)).toEqual([false, false, true, true]);
    fireEvent.click(at(3));
    const pv = previewPlan(state, 'p1', seen.plan);
    expect(seen.plan).toHaveLength(7);
    expect(pv.steps.every((s) => !s.fail)).toBe(true);
    expect(at(2)).toBeNull();
    fireEvent.click(q('button:undo'));
    expect(seen.plan).toHaveLength(6);
  });
  it('only shifts get it', () => {
    const state = working();
    for (const c of candidates(state, 'p1', [], previewPlan(state, 'p1', []))) expect(c.most !== undefined).toBe(c.step.do === 'action' && c.step.action === 'work-shift');
  });
});

describe('Quick head starts', () => {
  const state = working();
  const quick = { ...state, config: { ...state.config, ...GAME_LENGTHS.quick } };
  it('the goal card says what is already passed, in Quick only', () => {
    expect(describeGrant(headStartOf(quick, 'big-brain'))).toMatch(/^\$300, \+40 XP, 3 courses already passed \(.+, .+, .+\)$/);
    expect(describeGrant(headStartOf(quick, 'top-brass'))).toContain('2 courses already passed');
    expect(describeGrant(headStartOf(state, 'big-brain'))).toBe('$300, +40 XP');
  });
  it('the weekly report never mentions them: they would give the goal away', () => {
    const ev = [{ week: 0, p: 'p1', e: 'head-start', goal: 'big-brain', grant: headStartOf(quick, 'big-brain') }, { week: 0, p: 'p1', e: 'head-start', goal: 'x', grant: { cash: 100 } }] as unknown as GameEvent[];
    expect(mergeHeadStarts(ev)).toMatchObject([{ grant: { cash: 400, experience: 40 } }]);
    expect(JSON.stringify(mergeHeadStarts(ev))).not.toContain('courses');
  });
});
