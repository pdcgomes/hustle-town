// Turned down for a job: free, in person, and told exactly what's missing.
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { content } from '@hustle/content';
import { meets } from '@hustle/engine';
import { HUB_LINES, KEEPER_LINES, missingFor, refusalLine, type Lack } from '../src/refusals';
import { candidates } from '../src/planning';
import { cfg } from '../src/text';
import { setView } from '../src/view';
import { Live, me, now, table } from './live';

afterEach(() => { cleanup(); setView({ text: false }); });
const q = (r: string) => document.querySelector<HTMLElement>(`[data-ref="${r}"]`);
const at = (location: string, over = {}) => table('refused', { location, stats: { cash: 200, savings: 0, vibes: 60, clout: 0, experience: 0 } as never, ...over });

describe('what is missing', () => {
  it('names every gap in order, with how to close it', () => {
    const s = at('burger-bunker', { job: 'fry-cook', courses: {} }).state;
    const xp = content.jobs.find((j) => j.id === 'fry-cook')!.xpPerShift;
    expect(missingFor(s, 'p1', 'franchise-manager', 'spicy')).toEqual([
      { kind: 'course', text: 'Diploma in Business Administration-ish: 6 modules at the Polytechnic, after Intro to Adulting 101' },
      { kind: 'outfit', text: expect.stringMatching(/: \$200 at MegaMart$/) },
      { kind: 'experience', text: `140 more experience: about ${Math.ceil(140 / xp)} shifts in your job` },
    ]);
    expect(missingFor(at('burger-bunker', { courses: { 'intro-adulting': 4, 'business-admin': 2 } }).state, 'p1', 'franchise-manager', 'spicy')[0]!.text).toBe('Diploma in Business Administration-ish: 4 of 6 modules to go, at the Polytechnic');
    const idle = at('burger-bunker').state;
    expect(missingFor(idle, 'p1', 'content-producer', 'spicy').map((x) => x.text)).toEqual([expect.any(String), '1,200 more clout: film and post at Content House', '120 more experience: work shifts to earn it']);
    expect(missingFor(idle, 'p1', 'fry-cook', 'spicy')).toEqual([]);
  });
  it('agrees with the rules for every job', () => {
    for (const over of [{}, { courses: Object.fromEntries(content.courses.map((c) => [c.id, c.classesNeeded])), stats: { vibes: 10, clout: 5000, experience: 500 } }]) {
      const s = at('burger-bunker', over).state;
      for (const j of content.jobs) expect(missingFor(s, 'p1', j.id, 'mild').length, j.id).toBe(j.requires.filter((c) => !meets(s, 'p1', c)).length);
    }
  });
  it('says who has the job when it is taken', () => {
    const s = at('burger-bunker').state, j = content.jobs.find((x) => x.id === 'fry-cook')!;
    s.jobs['fry-cook']!.filled = Array.from({ length: j.openings }, () => 'p2');
    expect(missingFor(s, 'p1', 'fry-cook', 'spicy').at(-1)).toMatchObject({ kind: 'opening', text: expect.stringContaining('Bo') });
  });
});

describe('the lines', () => {
  const sets = [...Object.values(HUB_LINES), ...Object.values(KEEPER_LINES).flatMap((k) => [k.unqualified, k.full])];
  it('cover every workplace, stay short, and have a joke of their own for each setting', () => {
    for (const l of new Set(content.jobs.map((j) => j.location))) if (l !== cfg.jobCentre) expect(KEEPER_LINES[l], l).toBeTruthy();
    expect(sets.flat().length).toBe(45);
    for (const [a, b] of sets.flat()) { expect(a).not.toBe(b); for (const x of [a, b]) expect(x.replace(' :)', '').split(/\s+/).length, x).toBeLessThanOrEqual(15); }
  });
  it('none comes back before its set is used up', () => {
    for (const k of Object.keys(HUB_LINES) as Lack[]) expect(refusalLine(cfg.jobCentre, k, 'spicy')).not.toBe(refusalLine(cfg.jobCentre, k, 'spicy'));
  });
});

describe.each([['board', false], ['text', true]] as const)('at a workplace, %s screen', (_n, text) => {
  it('jobs out of reach are listed last; tapping one opens the dialog and costs nothing', () => {
    setView({ text });
    render(<Live start={at('burger-bunker')} />);
    if (!text) fireEvent.click(q('button:building burger-bunker')!);
    const c = candidates(now.s.state, 'p1');
    expect(c.slice(-2).map((x) => (x.step as { arg?: string }).arg)).toEqual(['shift-supervisor', 'franchise-manager']);
    const before = JSON.stringify(now.s.state);
    fireEvent.click(q('button:do action:apply-job job:shift-supervisor')!);
    expect(q('dialog:refused job:shift-supervisor')!.textContent).toContain('Not this time');
    expect(document.querySelectorAll('[data-ref^="missing:"]').length).toBe(2);
    expect(JSON.stringify(now.s.state)).toBe(before);
    fireEvent.click(q('button:refused-ok')!);
    expect(q('dialog:refused job:shift-supervisor')).toBeNull();
    fireEvent.click(q('button:do action:apply-job job:fry-cook')!);
    expect(me().job).toBe('fry-cook');
    expect(me().clock).toBe(1);
  });
});

it('at the job centre the board stays open after a no, shows tiers, and still hires', () => {
  render(<Live start={at(cfg.jobCentre)} />);
  fireEvent.click(q(`button:building ${cfg.jobCentre}`)!);
  expect(candidates(now.s.state, 'p1').some((c) => c.fail && c.step.do === 'action' && c.step.action === 'apply-job')).toBe(false);
  fireEvent.click(q('button:job-board')!);
  expect([...q('panel:job-board')!.querySelectorAll('*')].filter((e) => e.getAttribute('aria-label') === 'Tier 6' || (!e.children.length && e.textContent === 'Tier 6')).length).toBe(content.jobs.filter((j) => j.tier === 6).length);
  fireEvent.click(q('option:action:apply-job job:vp-of-regret')!);
  expect(q('dialog:refused job:vp-of-regret')).not.toBeNull();
  fireEvent.click(q('button:refused-ok')!);
  expect(q('panel:job-board')).not.toBeNull();
  expect(me().clock).toBe(0);
  fireEvent.click(q('option:action:apply-job job:coat-check')!);
  expect(me().job).toBe('coat-check');
});
