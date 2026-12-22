// Contract v0.4.0: `act` does one thing at once; `submit-plan` ends the week.
import { describe, expect, it } from 'vitest';
import { apply, previewPlan, validate, type GameState, type PlanStep } from '../src';
import { C, SALT, act, evs, go, player, run, started } from './util';

const A = 'ann-id1', B = 'bob-id1';
const job = C.jobs.find((j) => j.id === 'fry-cook')!;
const hot = (over = {}): GameState => started(2, { mode: 'sequential', config: { personalEventPct: 0, ...over } });
const does = (p: string, step: PlanStep) => ({ t: 'act' as const, p, step });

describe('act', () => {
  it('moves you at once: the hours are gone and there is no way back', () => {
    const s0 = hot(), first = validate(s0, does(A, go('bank-of-mild-regret'))) ? B : A;
    const pv = previewPlan(s0, first, [go('bank-of-mild-regret')]);
    const r = apply(s0, does(first, go('bank-of-mild-regret')));
    expect(player(r.state, first)).toMatchObject({ location: 'bank-of-mild-regret', clock: pv.hoursUsed, acts: 1 });
    expect(previewPlan(r.state, first, [])).toMatchObject({ hoursUsed: pv.hoursUsed, hoursLeft: 60 - pv.hoursUsed });
    expect(r.state.phase).toBe('planning');
  });
  it('one at a time comes to exactly the same week as the same steps handed in together', () => {
    const steps = [act('apply-job', 'fry-cook'), act('work-shift'), act('work-shift'), act('buy-item', C.locations.find((l) => l.id === job.location)!.shop![0]), go('bank-of-mild-regret')];
    const s = hot(), p = validate(s, does(A, steps[0]!)) ? B : A;
    const one = run(s, ...steps.map((x) => does(p, x)), { t: 'submit-plan', p, plan: [] });
    const all = run(s, { t: 'submit-plan', p, plan: steps });
    expect(player(one.state, p)).toEqual(player(all.state, p));
    expect(one.events).toEqual(all.events);
  });
  it('a step that cannot be done costs nothing', () => {
    const s = hot(), p = validate(s, does(A, go('bank-of-mild-regret'))) ? B : A;
    const r = apply(s, does(p, act('work-shift')));
    expect(evs(r.events, 'step-failed')).toHaveLength(1);
    expect(player(r.state, p).clock).toBe(0);
  });
  it('is refused out of turn, after your week has ended, and for nonsense', () => {
    const s = hot(), p = validate(s, does(A, go('bank-of-mild-regret'))) ? B : A, q = p === A ? B : A;
    expect(validate(s, does(q, go('bank-of-mild-regret')))?.why).toBe('rule');
    const done = apply(s, { t: 'submit-plan', p, plan: [] }).state;
    expect(validate(done, does(p, go('bank-of-mild-regret')))?.detail).toMatch(/already played/);
    expect(validate(done, does(q, go('bank-of-mild-regret')))).toBeNull();
    expect(validate(s, { t: 'act', p, step: { do: 'fly' } } as never)?.why).toBe('shape');
  });
  it('the clock starts again next week', () => {
    let s = hot(); const p = validate(s, does(A, go('bank-of-mild-regret'))) ? B : A;
    s = run(s, does(p, go('bank-of-mild-regret')), { t: 'submit-plan', p, plan: [] }, { t: 'close-week' }, { t: 'next-week' }).state;
    expect(player(s, p)).toMatchObject({ clock: 0, acts: 0 });
  });
});

describe('act, everyone at once', () => {
  const salted = (p: string, step: PlanStep, salt = SALT) => ({ t: 'act' as const, p, step, salt });
  it('needs the room’s dice; anyone may go at any time; the first to a job gets it', () => {
    const c0 = started(2, { config: { personalEventPct: 0 } });
    expect(validate(c0, does(A, go('bank-of-mild-regret')))?.why).toBe('shape');
    const one = C.jobs.find((j) => j.openings === 1 && !j.requires.length);
    let s = run(c0, salted(B, go('bank-of-mild-regret')), salted(A, go('bank-of-mild-regret'))).state;
    expect([player(s, A).location, player(s, B).location]).toEqual(['bank-of-mild-regret', 'bank-of-mild-regret']);
    if (one) {
      const r = run(s, salted(B, act('apply-job', one.id)), salted(A, act('apply-job', one.id))); s = r.state;
      expect(s.jobs[one.id]!.filled).toEqual([B]);
      expect(evs(r.events, 'step-failed')).toMatchObject([{ p: A, why: 'job-full' }]);
    }
  });
  it('out of time: what you did stands and nothing is added; an empty chair is played for', () => {
    const r = run(started(2, { config: { personalEventPct: 0 } }), salted(A, go('bank-of-mild-regret')), { t: 'close-week', salt: SALT });
    expect(evs(r.events, 'action').some((e) => e.p === A)).toBe(false);
    expect(player(r.state, A).location).toBe('bank-of-mild-regret');
    expect(evs(r.events, 'action').some((e) => e.p === B)).toBe(true);
  });
  it('dice follow the salt of the act', () => {
    const s = started(2); player(s, A).items.push({ id: 'burner-phone' });
    const pay = (x: string) => evs(apply(s, salted(A, act('gig', 'cold-fry-courier'), x)).events, 'stat').map((e: any) => e.delta).join();
    expect(new Set(Array.from({ length: 20 }, (_, i) => pay(i.toString(16).padStart(16, '0')))).size).toBeGreaterThan(1);
  });
});
