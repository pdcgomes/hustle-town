// Contract v0.3.11: a shift that does not fit the week is cut to the hours left and paid in proportion.
import { describe, expect, it } from 'vitest';
import { previewPlan, type GameState } from '../src';
import { C, act, evs, go, player, started, week } from './util';

const A = 'ann-id1', B = 'bob-id1';
const job = C.jobs.find((j) => j.id === 'fry-cook')!;
const at = (hours: number, over: Record<string, unknown> = {}): GameState => {
  const s = structuredClone(started(2, { config: { personalEventPct: 0 } }));
  Object.assign(player(s, A), { job: job.id, location: job.location, hours, ...over }); s.jobs[job.id]!.filled.push(A);
  return s;
};
const shift = act('work-shift');
const cash = (s: GameState, r: { events: any[] }) => evs(r.events, 'stat').filter((e: any) => e.p === A && e.reason === 'work-shift' && e.stat === 'cash').map((e: any) => e.delta);

describe('short shifts', () => {
  it('a shift that fits is a normal one', () => {
    const p = previewPlan(at(job.shiftHours), A, [shift]).steps[0]!;
    expect(p).toMatchObject({ hours: job.shiftHours }); expect(p.short).toBeUndefined();
  });
  it('two hours left: two hours of pay, and the week is full', () => {
    const s = at(job.shiftHours + 2), plan = [shift, shift, shift];
    const pv = previewPlan(s, A, plan);
    expect(pv.steps[1]).toMatchObject({ hours: 2, short: true });
    expect(pv.hoursLeft).toBe(0);
    expect(pv.steps[2]!.fail).toBe('no-time');
    const r = week(s, { [A]: plan, [B]: [] });
    expect(cash(s, r)).toEqual([job.wage * job.shiftHours, job.wage * 2]);
    expect(evs(r.events, 'action').filter((e: any) => e.p === A).map((e: any) => e.short)).toEqual([undefined, 2]);
  });
  it('the trip comes out of the hours first; no time left after it means no shift', () => {
    const far = C.locations.find((l) => l.id !== job.location && previewPlan(at(60), A, [go(l.id)]).steps[0]!.travel === 2)!.id;
    expect(previewPlan(at(5, { location: far }), A, [shift]).steps[0]).toMatchObject({ hours: 5, travel: 2, short: true });
    expect(previewPlan(at(2, { location: far }), A, [shift]).steps[0]!.fail).toBe('no-time');
  });
  it('burnt out, the same hours earn half as much', () => {
    const s = at(4, { burnout: true });
    expect(cash(s, week(s, { [A]: [shift], [B]: [] }))).toEqual([job.wage * 2]);
  });
  it('counts as turning up for work, and other actions are never cut short', () => {
    const s = at(1, { idleWeeks: 1 });
    expect(player(week(s, { [A]: [shift], [B]: [] }).state, A).idleWeeks).toBe(0);
    expect(previewPlan(at(1, { location: 'club-velvet-hangover' }), A, [act('dance-it-off')]).steps[0]!.fail).toBe('no-time');
  });
});
