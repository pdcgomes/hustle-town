import { content } from '@hustle/content';
import { createGame } from '@hustle/engine';
import { describe, expect, it } from 'vitest';
import { fromJson, handOver, newSession, play, playOn, routeOf, settle, takeBack, toJson, type Session } from '../src/session';

function pickLegal(offered: string[]): string[] {
  const fams = new Set<string>();
  const out: string[] = [];
  for (const id of offered) {
    const f = content.goals.find((g) => g.id === id)?.family;
    if (f && fams.has(f)) continue;
    if (f) fams.add(f);
    out.push(id);
    if (out.length === content.config.goalKeep) break;
  }
  return out;
}
const finish = (s: Session): Session => {
  for (let i = 0; i < 40 && s.state.phase !== 'game-over'; i++) s = playOn(s);
  return s;
};
const mine = (s: Session, p: string, t: string) => s.log.filter((c) => c.t === t && 'p' in c && c.p === p).length;

describe('client-played bots', () => {
  it('human vs sharp: the bot is a human seat in the engine and the client plays it', () => {
    let s = newSession({ seed: 'hb-1', seats: [{ name: 'Hu', bot: false }, { name: 'Sh', bot: true, level: 'sharp' }] });
    expect(s.state.players[1]!.bot).toBeUndefined();
    expect(s.botLevels).toEqual({ p2: 'sharp' });
    expect(s.state.players[1]!.goals.length).toBe(content.config.goalKeep); // picked at once
    s = play(s, { t: 'pick-goals', p: 'p1', goals: pickLegal(s.state.players[0]!.offered) });
    for (let w = 1; w <= 3; w++) {
      expect(routeOf(s.state, s.botLevels)).toMatchObject({ kind: 'plan', who: 'p1' });
      s = play(s, { t: 'submit-plan', p: 'p1', plan: [] });
      expect(routeOf(s.state, s.botLevels)?.kind).toBe('weekEnd');
      expect(mine(s, 'p2', 'submit-plan')).toBe(w);
      s = play(s, { t: 'next-week' });
    }
    expect(s.state.week).toBe(4);
    expect(s.state.players[1]!.stats.cash).not.toBe(s.state.players[0]!.stats.cash);
    const back = fromJson(toJson(s))!;
    expect(back.botLevels).toEqual({ p2: 'sharp' });
    expect(back.state.week).toBe(4);
  });

  it('4 bots (2 easy, 2 sharp) reach game over', () => {
    const seats = (['easy', 'easy', 'sharp', 'sharp'] as const).map((level, i) => ({ name: `B${i}`, bot: true, level }));
    const s = finish(newSession({ seed: 'four-1', seats }));
    expect(s.state.phase).toBe('game-over');
    expect(s.state.winners?.length).toBeGreaterThan(0);
    expect(s.log.some((c) => c.t === 'submit-plan' && c.p === 'p3')).toBe(true);
  });

  it('hand over mid-game and take back', () => {
    let s = newSession({ seed: 'ho-1', seats: [{ name: 'Hu', bot: false }, { name: 'Sh', bot: true, level: 'sharp' }] });
    s = play(s, { t: 'pick-goals', p: 'p1', goals: pickLegal(s.state.players[0]!.offered) });
    s = handOver(s, 'p1', 'easy');
    expect(routeOf(s.state, s.botLevels)?.kind).toBe('weekEnd');
    s = play(s, { t: 'next-week' });
    expect(s.state.week).toBe(2);
    expect(routeOf(s.state, s.botLevels)?.kind).toBe('weekEnd'); // both bots played week 2 already
    s = takeBack(s, 'p1');
    s = play(s, { t: 'next-week' });
    expect(routeOf(s.state, s.botLevels)).toMatchObject({ kind: 'plan', who: 'p1' });
    expect(finish(handOver(s, 'p1', 'sharp')).state.phase).toBe('game-over');
  });

  it('old saves (engine bot, no botLevels) still load and finish', () => {
    const opts = { seed: 'old-1', mode: 'sequential' as const, players: [
      { id: 'p1', name: 'A', avatar: 'avatar-1', bot: 'easy' as const }, { id: 'p2', name: 'B', avatar: 'avatar-2', bot: 'easy' as const }] };
    const legacy: Session = { opts, log: [], state: createGame(content, opts), events: [], botLevels: {} };
    const json = JSON.stringify((({ botLevels: _b, ...rest }) => rest)(JSON.parse(toJson(settle(legacy))) as Record<string, unknown>));
    const s = fromJson(json)!;
    expect(s.botLevels).toEqual({});
    expect(finish(s).state.phase).toBe('game-over');
  });
});
