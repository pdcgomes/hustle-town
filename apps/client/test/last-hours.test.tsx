// The end of the week: what still fits, short shifts, and that locking in is fine.
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { previewPlan, type GameState, type PlanStep } from '@hustle/engine';
import { newSession, play } from '../src/session';
import { candidates, whatFits } from '../src/planning';
import { Plan } from '../src/screens/Plan';

afterEach(cleanup);
function table(over = {}): GameState {
  let s = newSession({ seed: 'last-1', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true, level: 'sharp' }] });
  const g = s.state.players[0]!.offered;
  for (let a = 0; a < 5 && s.state.phase === 'goal-draft'; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) if (s.state.phase === 'goal-draft') s = play(s, { t: 'pick-goals', p: 'p1', goals: [g[a]!, g[b]!, g[c]!] });
  return { ...s.state, players: s.state.players.map((p) => (p.id === 'p1' ? { ...p, job: 'fry-cook', location: 'burger-bunker', hours: 58, items: [{ id: 'burner-phone' }], ...over } : p)) };
}
const shifts = (n: number): PlanStep[] => Array.from({ length: n }, () => ({ do: 'action', action: 'work-shift' }));
let now: PlanStep[] = [];
function Host({ state, start }: { state: GameState; start: PlanStep[] }) {
  const [plan, setPlan] = useState(start); now = plan;
  return <Plan state={state} me={state.players[0]!} plan={plan} setPlan={setPlan} onSubmit={() => {}} error={null} onHandOver={() => {}} onDeal={() => {}} bots={{}} />;
}

describe('two hours left', () => {
  it('offers the short shift first and the phone gigs, all of which really fit', () => {
    const s = table(), plan = shifts(7), pv = previewPlan(s, 'p1', plan);
    expect(pv.hoursLeft).toBe(2);
    const fits = whatFits(s, 'p1', plan, pv);
    expect(fits[0]!.c).toMatchObject({ short: 2 });
    expect(fits.some((f) => f.c.step.do === 'action' && f.c.step.action === 'gig')).toBe(true);
    for (const f of fits) expect(previewPlan(s, 'p1', [...plan, ...(f.here ? [] : [{ do: 'go', to: f.at } as PlanStep]), f.c.step]).steps.every((x) => !x.fail)).toBe(true);
  });
  it('one tap fills the week, then the screen says it is full', () => {
    render(<Host state={table()} start={shifts(7)} />);
    expect(document.querySelector('[data-ref="panel:last-hours"]')!.textContent).toContain('2 hours left');
    const b = document.querySelector('[data-ref="button:fit action:work-shift"]') as HTMLButtonElement;
    expect(b.textContent).toContain('Work 2 hours');
    fireEvent.click(b);
    expect(now).toHaveLength(8);
    expect(document.querySelector('[data-ref="line:week-full"]')).not.toBeNull();
  });
  it('stays quiet early in the week, and a normal shift keeps its name and its ×2 to ×5', () => {
    render(<Host state={table()} start={shifts(1)} />);
    expect(document.querySelector('[data-ref="panel:last-hours"]')).toBeNull();
    const s = table(), find = (n: number) => candidates(s, 'p1', shifts(n), previewPlan(s, 'p1', shifts(n))).find((c) => c.step.do === 'action' && c.step.action === 'work-shift')!;
    expect(find(1).most).toBe(5); expect(find(1).short).toBeUndefined();
    expect(find(5).most).toBe(2);
    expect(find(7).most).toBeUndefined(); expect(find(7).short).toBe(2);
  });
});
