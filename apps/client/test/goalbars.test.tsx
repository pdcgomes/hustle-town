// The panel under the map: your three goals with how far along each is; tap for the details.
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { goalPoints } from '../src/planning';
import { BOARD } from '../src/board/data';
import { textWidth } from '../src/board/pixfont';
import { IX, goalName } from '../src/text';
import { Live, me, now, table } from './live';

afterEach(cleanup);
const q = (r: string) => document.querySelector<HTMLElement>(`[data-ref="${r}"]`);

it('shows every goal by name with its progress, and opens the goals when tapped', () => {
  render(<Live start={table('goals')} />);
  expect(me().goals.length).toBe(3);
  for (const g of me().goals) {
    const row = q(`progress:${g}`)!;
    expect(row.textContent).toContain(goalName(g, 'spicy'));
    expect(row.querySelector('i')!.style.width).toBe(`${Math.floor(goalPoints(now.s.state, 'p1', g) / 100)}%`);
  }
  expect(document.querySelectorAll('[data-ref^="turn:"]').length).toBe(2);
  fireEvent.click(q('button:goals')!);
  expect(q('list:goals player:p1')).not.toBeNull();
});
it('a met goal is full and says so', () => {
  const s = table('goals'), g = s.state.players[0]!.goals[0]!;
  s.state.players[0]!.met = [g];
  render(<Live start={s} />);
  expect(q(`progress:${g}`)!.querySelector('i')!.style.width).toBe('100%');
  expect(q('button:goals')!.getAttribute('aria-label')).toContain(`${goalName(g, 'spicy')} met`);
});
it('with five goals it shows three, unfinished ones first', () => {
  const s = table('goals'), p = s.state.players[0]!;
  p.goals = [...p.goals, ...[...IX.goal.keys()].filter((g) => !p.goals.includes(g)).slice(0, 2)];
  p.met = [p.goals[0]!, p.goals[2]!];
  render(<Live start={s} />);
  expect([...document.querySelectorAll('[data-ref^="progress:"]')].map((e) => e.getAttribute('data-ref')!.slice(9))).toEqual([p.goals[1], p.goals[3], p.goals[4]]);
  expect(q('text:goals')!.getAttribute('aria-label') ?? q('text:goals')!.textContent).toContain('GOALS 2 OF 5');
});
it('every goal name fits in front of its bar', () => {
  for (const id of IX.goal.keys()) for (const m of ['spicy', 'mild'] as const) expect(textWidth(goalName(id, m)), id).toBeLessThanOrEqual(BOARD.idle.bar.x - BOARD.idle.goals.x - 3);
});
