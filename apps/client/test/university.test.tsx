// The university: enrol, take modules one at a time or a few at once, get certified, see what it opens.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { opens } from '../src/screens/Certified';
import { candidates } from '../src/planning';
import { setView } from '../src/view';
import { Live, me, table } from './live';

const q = (ref: string) => document.querySelector(`[data-ref="${ref}"]`) as HTMLButtonElement | null;
const student = (over: object = {}) => table('uni-1', { location: 'polytechnic', stats: { cash: 900, experience: 0 } as never, ...over });

for (const text of [true, false]) describe(text ? 'text screen' : 'town board', () => {
  beforeEach(() => setView({ text }));
  afterEach(() => { cleanup(); setView({ text: false }); });
  const enter = () => { if (!text) fireEvent.click(q('button:building polytechnic')!); };

  it('nothing before you enrol; then modules, one tap each or several; then the certificate and what it opens', () => {
    render(<Live start={student()} />); enter();
    expect(q('option:action:enrol course:intro-adulting')!.textContent).toContain('then 4 modules at $20');
    expect(q('option:action:enrol course:business-admin')!.textContent).toContain('needs How to Open Your Own Post');
    expect(q('button:do action:take-class course:intro-adulting')).toBeNull();
    fireEvent.click(q('button:do action:enrol course:business-admin')!);
    expect(me()).toMatchObject({ enrolled: [], stats: { cash: 900 } });
    fireEvent.click(q('button:do action:enrol course:intro-adulting')!);
    expect(me()).toMatchObject({ enrolled: ['intro-adulting'], stats: { cash: 850 }, clock: 0 });
    expect(q('button:do action:enrol course:intro-adulting')).toBeNull();
    fireEvent.click(q('button:do action:take-class course:intro-adulting')!);
    expect(me()).toMatchObject({ courses: { 'intro-adulting': 1 }, stats: { cash: 830 }, clock: 2 });
    expect(document.querySelector('[data-ref="option:action:take-class course:intro-adulting"]')!.textContent).toContain('module 2 of 4');
    expect(q('button:do action:take-class course:intro-adulting times:4')!.disabled).toBe(true);   // only three left
    fireEvent.click(q('button:do action:take-class course:intro-adulting times:3')!);
    expect(q('line:result')!.textContent).toContain('3 modules of How to Open Your Own Post (4 of 4)');
    const d = q('dialog:certified course:intro-adulting')!;
    expect(d.textContent).toContain('Certified!');
    expect(d.querySelector('[data-ref="course:business-admin"]')!.textContent).toContain('ready');
    expect(d.querySelector('[data-ref="job:bank-teller"]')!.textContent).toContain('still needs 20 experience');
    fireEvent.click(q('button:certified-ok')!);
    expect(q('dialog:certified course:intro-adulting')).toBeNull();
    expect(q('button:do action:take-class course:intro-adulting')).toBeNull();
    // the next course wants its own enrolment, and so does one alongside it
    for (const id of ['business-admin', 'coding-bootcamp']) { fireEvent.click(q(`button:do action:enrol course:${id}`)!); fireEvent.click(q(`button:do action:take-class course:${id}`)!); }
    expect(me().courses).toMatchObject({ 'business-admin': 1, 'coding-bootcamp': 1 });
    expect(me().stats.cash).toBe(770 - 2 * 50 - 2 * 70);
  });
});

it('open courses come before locked ones, and a short purse limits how many modules one tap takes', () => {
  const s = student({ enrolled: ['business-admin'], courses: { 'intro-adulting': 4 }, stats: { cash: 150 } }).state;
  const study = candidates(s, 'p1').filter((c) => c.group === 'study');
  expect(study.map((c) => !c.fail)).toEqual([true, true, false, false, false, false]);
  expect(study[0]!.most).toBe(2);
  expect(study[1]!.step).toMatchObject({ action: 'enrol', arg: 'coding-bootcamp' });
});
it('says what a certificate leads to', () => {
  const o = opens(student({ courses: { mba: 9 } }).state, 'p1', 'mba');
  expect(o.jobs.map((j) => j.it.id).sort()).toEqual(['chief-hustle-officer', 'dean-of-vibes']);
});
