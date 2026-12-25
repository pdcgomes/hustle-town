// The core game's screens: four goals that can be lost, rent, reliability, and nothing left over from the features that are off.
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { GAME_LENGTHS, content } from '@hustle/content';
import { previewPlan, type GameEvent } from '@hustle/engine';
import { GoalList, MeTab } from '../../src/Info';
import { buildHeadlines } from '../../src/headlines';
import { lengthNote } from '../../src/length';
import { candidates, holdsGoal, levelOf, nowOf, weekEnd } from '../../src/planning';
import { missingFor } from '../../src/refusals';
import { Board } from '../../src/screens/Board';
import { fromJson, newSession, play, routeOf, toJson } from '../../src/session';
import { buildStory } from '../../src/story';
import { IX, buyNote, shiftPay } from '../../src/text';
import { Live, table } from '../live';

afterEach(cleanup);
const q = (r: string) => document.querySelector<HTMLElement>(`[data-ref="${r}"]`);
const GOALS = ['core-money', 'core-vibes', 'core-education', 'core-career'];
/** A table where the person's stats are what they start with, plus these. */
const seat = (stats: Record<string, number>, over: object = {}) => table('go', { ...over, stats: stats as never });

it('starts straight in week 1 with the same four goals for everyone', () => {
  const s = newSession({ seed: 'go', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true, level: 'sharp' }] });
  expect(routeOf(s.state, s.botLevels)).toEqual({ kind: 'plan', who: 'p1' });
  for (const p of s.state.players) expect(p.goals).toEqual(GOALS);
});
it('the panel shows all four with where you stand, and no deals or mischief', () => {
  render(<Live start={table('go')} />);
  expect(GOALS.map((g) => q(`progress:${g}`)!.textContent)).toEqual(['Money$200/7k', 'Happiness25/40', 'Education0/40', 'Career0/40']);
  expect(q('button:deals')).toBeNull();
  fireEvent.click(q('button:goals')!);
  expect(q('goal:core-money')!.textContent).toContain('$200 / $7,000');
  expect(q('tab:me')!.textContent).toContain('Reliability20');
  expect(document.body.textContent).not.toMatch(/Mischief|Pranks|Deals|Clout|secret|for good/);
});
it('a goal reached can be lost again', () => {
  const up = seat({ vibes: 45 });
  expect(holdsGoal(up.state, up.state.players[0]!, 'core-vibes')).toBe(true);
  const down = seat({ vibes: 30 }, { met: ['core-vibes'] }), d = down.state.players[0]!;
  expect(holdsGoal(down.state, d, 'core-vibes')).toBe(false);
  expect(levelOf(down.state, d, 'core-vibes')).toMatchObject({ now: 30, need: 40, text: '30 / 40' });
  render(<GoalList state={down.state} p={d} />);
  expect(q('goal:core-vibes')!.textContent).toContain('30 / 40');
});
it('warns about rent you cannot pay, and shows what you owe', () => {
  const s = seat({ cash: 40 }, { owed: 90 }), p = s.state.players[0]!;
  const end = weekEnd(s.state, p, nowOf(s.state, 'p1'), 'mild');
  expect(end.text).toContain("Rent is $240 and you're $200 short");
  expect(end.warn).toBe(true);
  render(<MeTab state={s.state} me={p} />);
  expect(q('stat:owed')!.textContent).toBe('$90');
  expect(q('row:housing')!.textContent).toContain('you owe $90');
});
it('says how far a job can take you', () => {
  const s = seat({ reliability: 20, experience: 10 }, { job: 'fry-cook' });
  render(<MeTab state={s.state} me={s.state.players[0]!} />);
  expect(q('row:job')!.textContent).toContain(`$${shiftPay(IX.job.get('fry-cook')!)} for a 6h shift`);
  expect(q('row:room')!.textContent).toMatch(/\d+ experience and \d+ reliability/);
  const miss = missingFor(s.state, 'p1', 'store-director', 'mild');
  expect(miss.map((m) => m.kind)).toEqual(expect.arrayContaining(['course', 'reliability', 'experience']));
  expect(miss.find((m) => m.kind === 'reliability')!.text).toContain("your job can't take you that far");
});
it('the reports tell rent, sackings and lost goals', () => {
  const s = table('go').state;
  const at = (e: object): GameEvent => ({ week: 1, p: 'p1', ...e }) as GameEvent;
  const evs = [
    at({ e: 'rent-owed', short: 100, fee: 10, owed: 110 }), at({ e: 'rent-docked', amount: 40, owed: 70 }),
    at({ e: 'fired', job: 'fry-cook', why: 'unreliable' }), at({ e: 'goal-lost', goal: 'core-vibes' }),
    at({ e: 'doctor', cause: 'run-down', hours: 10, cost: 100 }),
  ];
  for (const m of ['spicy', 'mild'] as const) {
    const lines = buildStory(evs, s, 1, m, false).flatMap((x) => x.lines.map((l) => l.text)).join('\n');
    for (const w of ['$100 short on the rent', '$40 of it goes straight to the rent', 'too few shifts to rely on', 'Happiness', 'completely run down']) expect(lines).toContain(w);
    const heads = JSON.stringify(buildHeadlines(evs, s, 1, m).players[0]);
    expect(heads).toContain('Loses');
    expect(heads).toContain('Sacked');
  }
  // it costs $45, but they only had $30
  const brunch = buildHeadlines([at({ e: 'pool-event', event: 'weekend-brunch', pool: 'weekend' }), at({ e: 'stat', stat: 'cash', delta: -30, reason: 'weekend-brunch' })], s, 1, 'mild').players[0];
  expect(JSON.stringify(brunch)).toContain('Weekend: Bottomless Brunch (Cash −$30)');
});
it('the scoreboard shows reliability and says goals can slip', () => {
  render(<Board state={table('go').state} />);
  expect(q('table:scoreboard')!.textContent).toContain('Reliability');
  expect(document.body.textContent).toMatch(/all four goals/);
});
it('describes each length by its goals', () => {
  expect(lengthNote('quick')).toBe('$4,500, 30 happiness, 30 education and 30 reliability. Usually about 11 weeks.');
  expect(lengthNote('standard')).toContain('$7,000, 40 happiness, 40 education and 40 reliability');
});
it('plays a whole game against a person who only ever ends the week, and the save can be loaded', () => {
  let s = newSession({ seed: 'whole', length: 'quick', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true, level: 'sharp' }] });
  for (let i = 0; i < 60 && s.state.phase !== 'game-over'; i++) s = play(s, s.state.phase === 'week-end' ? { t: 'next-week' } : { t: 'submit-plan', p: 'p1', plan: [] });
  expect(s.state.phase).toBe('game-over');
  expect(s.state.winners).toEqual(['p2']);
  expect(fromJson(toJson(s))!.state).toEqual(s.state);
});
it('a rut is explained: a warning, the cost, Chip, and the week ahead', () => {
  const s = table('rut').state, at = (e: object): GameEvent => ({ week: 1, p: 'p1', ...e }) as GameEvent;
  for (const m of ['spicy', 'mild'] as const) {
    const evs = [at({ e: 'rut', kind: 'home', weeks: 3, vibes: 0 }), at({ e: 'rut', kind: 'meals', weeks: 2, vibes: 1 })];
    const heads = JSON.stringify(buildHeadlines(evs, s, 1, m).players[0]);
    expect(heads).toContain("still at Mum's, week 3. Next week it costs happiness");
    expect(heads).toContain('living on takeaway, week 2 (Happiness −1)');
    const story = buildStory(evs, s, 1, m, false).flatMap((x) => x.lines);
    expect(story.filter((l) => l.kind === 'bark')).toHaveLength(2); // Chip has something to say about each
  }
  const p = { ...s.players[0]!, ate: true, rut: { home: 3, job: 0, meals: 1 } }, now = { ...s, players: [p, ...s.players.slice(1)] };
  expect(weekEnd(now, p, previewPlan(now, 'p1', []), 'mild').text).toContain("Stuck in a rut: still at Mum's −2, living on takeaway −1. Happiness ends the week at about");
});

it('says a job wants a better address, and what a home is good for', () => {
  const all = Object.fromEntries(content.courses.map((c) => [c.id, c.classesNeeded])), s = seat({ reliability: 60, experience: 60, cash: 900 }, { courses: all, location: 'rent-a-hovel', items: [{ id: 'interview-outfit' }, { id: 'power-suit' }] });
  expect(missingFor(s.state, 'p1', 'loan-officer', 'mild')).toEqual([{ kind: 'address', text: 'A place of your own: from $200 a week and $200 up front at Rent-a-Hovel Realty' }]);
  expect(missingFor(s.state, 'p1', 'vp-of-regret', 'mild')[0]!.text).toMatch(/^A studio or better: from \$300 a week/);
  const note = (home: string, core = s.state.config.core) => buyNote({ do: 'action', action: 'move-in', arg: home }, s.state.players[0]!, 'mild', core);
  expect(note('roommate-room')).toBe('$200 a week, +1 happiness, good up to tier 4 jobs');
  expect(note('roommate-room', GAME_LENGTHS.quick.core)).toBe('$200 a week, +1 happiness, good for any job');
  expect(note('moms-basement')).toBe('$150 a week, −1 happiness');
  expect(note('owner-condo')).toBe('$5,000 up front, $200 a week, +8 happiness, good for any job');
});
it('kombucha stays on the menu after two, and says why there is no more', () => {
  const at = (used: object) => candidates(seat({ cash: 900 }, { location: 'kombucha-loft', used }).state, 'p1').find((c) => 'arg' in c.step && c.step.arg === 'kombucha-shot')!;
  const say = (used: object) => buyNote(at(used).step, seat({}, { used }).state.players[0]!);
  expect(at({}).fail).toBeUndefined();
  expect(say({})).toBe('+3 happiness, 2 left this week');
  expect(at({ '@buy:kombucha-shot': 2 }).fail).toBe('limit');
  expect(say({ '@buy:kombucha-shot': 2 })).toBe("2 a week, you've had them");
});

it('education is a score like the others: 10 for each course passed, and the goal is met exactly when the courses are', () => {
  const [a, b, c, d] = content.courses.map((k) => k.id), done = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, IX.course.get(id)!.classesNeeded]));
  const at = (ids: string[], extra = {}) => { const s = seat({}, { courses: { ...done(ids), ...extra } }).state; return { lv: levelOf(s, s.players[0]!, 'core-education')!, met: holdsGoal(s, s.players[0]!, 'core-education') }; };
  expect(at([a!, b!, c!], { [d!]: 1 })).toMatchObject({ lv: { now: 30, need: 40, text: '30 / 40' }, met: false });
  expect(at([a!, b!, c!, d!])).toMatchObject({ lv: { now: 40, need: 40 }, met: true });
  expect(lengthNote('long')).toContain('60 education');
});
