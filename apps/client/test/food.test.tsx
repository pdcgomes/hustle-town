// Food, burnout and outfit warnings during your week, and how the week's news tells them.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { previewPlan, type GameEvent, type GameState, type PlanStep, type PlayerState } from '@hustle/engine';
import { Live, me, table as sit } from './live';
import { setView } from '../src/view';
import { candidates, wearingOut, weekEnd } from '../src/planning';
import { buildHeadlines } from '../src/headlines';
import { buildStory } from '../src/story';
import { buyNote, describeConds, failText, IX } from '../src/text';

afterEach(() => { cleanup(); setView({ text: false }); });
const table = (over: Partial<PlayerState> = {}): GameState => sit('food-1', { ...over, stats: { cash: 500, ...(over.stats ?? {}) } as PlayerState['stats'] }).state;
const eat: PlanStep[] = [{ do: 'go', to: 'burger-bunker' }, { do: 'action', action: 'buy-item', arg: 'burger-combo' }];
const end = (s: GameState, plan: PlanStep[] = []) => weekEnd(s, s.players[0]!, previewPlan(s, 'p1', plan), 'mild');

describe('the week-end line', () => {
  it('turns from hungry to fed when you eat', () => {
    const s = table();
    expect(end(s)).toMatchObject({ hungry: true, warn: true, food: 'HUNGRY' });
    expect(end(s, eat)).toMatchObject({ hungry: false, warn: false, food: 'FED' });
    setView({ text: true });
    render(<Live start={sit('food-1', { location: 'burger-bunker', stats: { cash: 500 } as PlayerState['stats'] })} />);
    expect(document.querySelector('[data-ref="line:week-end food:hungry"]')!.textContent).toContain('20 hours short');
    fireEvent.click(document.querySelector('[data-ref="button:do action:buy-item item:burger-combo"]')!);
    expect(me().ate).toBe(true);
    expect(document.querySelector('[data-ref="line:week-end food:ate"]')).not.toBeNull();
  });
  it('warns before burnout, and about groceries with no fridge', () => {
    const low = table({ stats: { vibes: 36 } as PlayerState['stats'] });
    expect(end(low, eat).text).toContain('Happiness ends the week at');
    const lower = table({ stats: { vibes: 30 } as PlayerState['stats'] });
    expect(end(lower, eat)).toMatchObject({ burnout: true, warn: true });
    expect(end(table({ groceries: 2 }), eat).text).toContain('will spoil');
    expect(end(table({ groceries: 2, items: [{ id: 'mini-fridge' }] })).text).toContain('Fed from the fridge (1 week left)');
  });
});

describe('work outfits', () => {
  const job = [...IX.job.values()].find((j) => j.requires?.some((c) => 'hasItem' in c && c.hasItem === 'interview-outfit'))!;
  it('the shift stays on the menu and says what is missing', () => {
    const s = table({ job: job.id, location: job.location });
    const c = candidates(s, 'p1').find((x) => x.step.do === 'action' && x.step.action === 'work-shift')!;
    expect(failText(c.fail!, c.step, s.players[0])).toBe('Needs a work outfit');
  });
  it('warns in the last two weeks', () => {
    const at = (weeksLeft: number) => wearingOut(table({ job: job.id, items: [{ id: 'interview-outfit', weeksLeft }] }).players[0]!);
    expect(at(3)).toBeNull();
    expect(at(2)).toEqual({ item: 'interview-outfit', weeks: 2 });
  });
});

it('says what food and fridges do, and counts visits in goals', () => {
  const p = table().players[0]!;
  expect(buyNote({ do: 'action', action: 'buy-item', arg: 'burger-combo' }, p)).toBe('meal, +3 happiness');
  expect(buyNote({ do: 'action', action: 'buy-item', arg: 'groceries-small' }, p)).toBe('2 weeks of food, needs a fridge');
  expect(describeConds(IX.goal.get('gym-rat')!.target, 'mild')).toContain(', 8 times');
});

it('the paper and the full story tell every new event, spicy and mild', () => {
  const s = table();
  const evs = [
    { e: 'hungry', hours: 20 }, { e: 'food-spoiled', weeks: 2 }, { e: 'doctor', cause: 'spoiled', hours: 10, cost: 120 }, { e: 'wearing-out', item: 'interview-outfit', weeks: 2 },
  ].map((x) => ({ ...x, p: 'p1', week: 1 })) as unknown as GameEvent[];
  for (const m of ['spicy', 'mild'] as const) {
    const news = buildHeadlines(evs, s, 1, m).players[0]!.lines.map((l) => l.ref);
    expect(news).toEqual(['headline:doctor cause:spoiled', 'headline:hungry', 'headline:food-spoiled']);
    const lines = buildStory(evs, s, 1, m, false).flatMap((x) => x.lines);
    for (const e of ['hungry', 'food-spoiled', 'doctor', 'wearing-out']) {
      expect(lines.some((l) => l.ref.startsWith(`event:${e}`))).toBe(true);
      expect(lines.some((l) => l.ref === `bark:${e}`)).toBe(true);
    }
  }
});
