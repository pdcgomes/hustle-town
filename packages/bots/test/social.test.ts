import { describe, expect, it } from 'vitest';
import { content } from '@hustle/content';
import { apply, createGame, fnv1a64, isPlan, validate, type Command, type GameEvent, type GameState } from '@hustle/engine';
import { dealMoves, dealPass, pickGoals, pickSabotage, planWeek, socialOf, type BotKind } from '../src';

function start(seed: string, seats: BotKind[]): GameState {
  const ids = seats.map((_, i) => `p${i}`);
  let s = createGame(content, { seed, mode: 'simultaneous', players: ids.map((id) => ({ id, name: id, avatar: 'a' })) });
  ids.forEach((id, i) => { s = apply(s, { t: 'pick-goals', p: id, goals: pickGoals(s, id, seats[i]!, content) }, content).state; });
  return s;
}
const kindsOf = (seats: BotKind[]) => Object.fromEntries(seats.map((k, i) => [`p${i}`, k]));

/** Play a game with deals on; returns every event and the commands the bots sent. */
function game(seed: string, seats: BotKind[], social = true) {
  let s = start(seed, seats);
  const events: GameEvent[] = [], cmds: Command[] = [];
  const exec = (st: GameState, cmd: Command) => { const r = apply(st, cmd, content); events.push(...r.events); cmds.push(cmd); return r.state; };
  for (let g = 0; s.phase === 'planning' && g < 40; g++) {
    if (social) s = dealPass(s, kindsOf(seats), content, exec, { propose: true });
    seats.forEach((k, i) => {
      const plan = planWeek(s, `p${i}`, k, content, { social });
      expect(isPlan(plan)).toBe(true);
      s = exec(s, { t: 'submit-plan', p: `p${i}`, plan });
    });
    const r = apply(s, { t: 'close-week', salt: fnv1a64(`${seed}|${s.week}`).padStart(16, '0') }, content);
    events.push(...r.events); s = r.state;
    if (s.phase === 'week-end') s = apply(s, { t: 'next-week' }, content).state;
  }
  return { s, events, cmds };
}

describe('bots: deals', () => {
  it('economy-only personas stay out of it', () => {
    expect(socialOf('balanced')).toEqual({ propose: 'none', answer: 'none', sabotage: 'none' });
    expect(socialOf('sharp').propose).toBe('smart');
  });

  it('a dealmaker offers; every command the bots send is accepted by the engine', () => {
    for (const seed of ['d1', 'd2', 'd3']) {
      const { events, cmds } = game(seed, ['dealmaker', 'sharp', 'easy']);
      expect(events.filter((e) => e.e === 'cmd-rejected')).toEqual([]);
      expect(cmds.some((c) => c.t === 'propose-deal')).toBe(true);
      expect(cmds.some((c) => c.t === 'answer-deal')).toBe(true);
    }
  });

  it('deals settle between bots and move stats', () => {
    const { events } = game('d4', ['dealmaker', 'dealmaker']);
    expect(events.some((e) => e.e === 'deal-settled' && e.ok)).toBe(true);
    expect(events.some((e) => e.e === 'stat' && (e.reason === 'collab-video' || e.reason === 'rent-split'))).toBe(true);
  });

  it('is deterministic and answers an open offer once, within the accept limit', () => {
    const seats: BotKind[] = ['dealmaker', 'easy', 'sharp'];
    let s = start('d5', seats);
    const a = dealMoves(s, 'p0', 'dealmaker', content, { propose: true });
    expect(dealMoves(s, 'p0', 'dealmaker', content, { propose: true })).toEqual(a);
    for (const cmd of a) { expect(validate(s, cmd, content)).toBeNull(); s = apply(s, cmd, content).state; }
    for (const cmd of dealMoves(s, 'p1', 'easy', content)) s = apply(s, cmd, content).state;
    const accepted = (who: string) => s.pending.deals.filter((d) => d.status === 'accepted' && (d.from === who || d.to === who)).length;
    for (const p of ['p0', 'p1', 'p2']) expect(accepted(p)).toBeLessThanOrEqual(2);
    expect(s.pending.deals.filter((d) => d.to === 'p1' && d.status === 'open')).toEqual([]);
  });

  it('never proposes after plans are in, or to a seat that has already played', () => {
    let s = start('d6', ['dealmaker', 'sharp']);
    s = apply(s, { t: 'submit-plan', p: 'p1', plan: [] }, content).state;
    expect(dealMoves(s, 'p0', 'dealmaker', content, { propose: true })).toEqual([]);
  });
});

describe('bots: sabotage', () => {
  it('no-social plans never contain an interaction; social plans stay valid', () => {
    let seen = 0;
    for (const seed of ['s1', 's2', 's3']) {
      let s = start(seed, ['saboteur', 'sharp', 'easy']);
      for (let w = 0; w < 6 && s.phase === 'planning'; w++) {
        for (const [i, k] of (['saboteur', 'sharp', 'easy'] as BotKind[]).entries()) {
          expect(planWeek(s, `p${i}`, k, content, { social: false }).some((x) => x.do === 'interact')).toBe(false);
          const plan = planWeek(s, `p${i}`, k, content);
          expect(isPlan(plan)).toBe(true);
          expect(planWeek(s, `p${i}`, k, content)).toEqual(plan);
          seen += plan.filter((x) => x.do === 'interact').length;
          s = apply(s, { t: 'submit-plan', p: `p${i}`, plan }, content).state;
        }
        s = apply(s, { t: 'close-week', salt: fnv1a64(`${seed}|${w}`).padStart(16, '0') }, content).state;
        if (s.phase === 'week-end') s = apply(s, { t: 'next-week' }, content).state;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('only picks a target who lacks the counter item, and never itself', () => {
    const s = start('s4', ['saboteur', 'sharp', 'easy']);
    for (const x of pickSabotage(s, 'p0', 'saboteur', content)) {
      expect(x.target).not.toBe('p0');
      const it = content.interactions.find((i) => i.id === x.interaction)!;
      expect(s.players.find((p) => p.id === x.target)!.items.some((i) => i.id === it.counteredBy)).toBe(false);
    }
    expect(pickSabotage(s, 'p1', 'balanced', content)).toEqual([]);
  });
});
