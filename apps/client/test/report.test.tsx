// The payoff: short headlines first, the culprit named, goals on the scoreboard, last week readable while planning, two people a device.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { GameEvent, GameState } from '@hustle/engine';
import { App } from '../src/App';
import { buildHeadlines, hitText, MAX_HEADLINES } from '../src/headlines';
import { buildStory, lastPlaceBark } from '../src/story';
import { Board } from '../src/screens/Board';
import { Resolve } from '../src/screens/Resolve';
import { fromJson, newSession, play, routeOf, toJson, type Session } from '../src/session';
import { weekPops } from '../src/board/pops';
import { content } from '@hustle/content';

beforeEach(() => { localStorage.clear(); localStorage.setItem('hustle-town.view.v1', JSON.stringify({ text: true })); });
afterEach(cleanup);
const q = (ref: string) => document.querySelector(`[data-ref="${ref}"]`);

/** Four sharp bots, every week end on the way. */
function weeks(seed: string): { state: GameState; events: GameEvent[] }[] {
  let s = newSession({ seed, seats: ['A', 'B', 'C', 'D'].map((name) => ({ name, bot: true, level: 'sharp' as const })) });
  const out: { state: GameState; events: GameEvent[] }[] = [];
  for (let i = 0; i < 40; i++) {
    out.push({ state: s.state, events: s.events });
    if (routeOf(s.state, s.botLevels)?.kind !== 'weekEnd') break;
    s = play(s, { t: 'next-week' });
  }
  return out;
}

describe('headlines', () => {
  it('a four-player report stays under 150 words, three headlines a player at most, in both variants', () => {
    let words = 0, n = 0, most = 0;
    for (const seed of ['hl-1', 'hl-2']) for (const w of weeks(seed)) for (const mode of ['spicy', 'mild'] as const) {
      const news = buildHeadlines(w.events, w.state, w.state.week, mode, w.state.phase === 'game-over');
      expect(news.players).toHaveLength(4);
      for (const p of news.players) { expect(p.lines.length).toBeGreaterThan(0); expect(p.lines.length).toBeLessThanOrEqual(MAX_HEADLINES); expect(JSON.stringify(p)).not.toMatch(/undefined|NaN|\{\w+\}/); }
      const text = [...news.town.flatMap((l) => [l.text, l.sub ?? '']), ...news.players.flatMap((p) => [...p.lines.flatMap((l) => [l.text, l.sub ?? '']), ...p.chips.map((c) => c.text)]), news.bark ?? ''].join(' ');
      const k = text.split(/\s+/).filter(Boolean).length;
      words += k; n++; most = Math.max(most, k);
    }
    console.log(`words per report: mean ${Math.round(words / n)}, most ${most} over ${n}`);
    expect(words / n).toBeLessThan(150);
  }, 30_000);

  it('the victim is told who did it and what it cost, in the headline and in the full story', () => {
    const { state } = weeks('hl-3')[1]!;
    const [a, b] = state.players;
    const ev = [
      { week: state.week, hour: 9, p: a!.id, e: 'interacted', interaction: 'slander-post', target: b!.id, blocked: false },
      { week: state.week, hour: 9, p: b!.id, e: 'stat', stat: 'clout', delta: -450, reason: 'slander-post' },
    ] as GameEvent[];
    const news = buildHeadlines(ev, state, state.week, 'mild');
    expect(news.players[1]!.lines[0]!.text).toBe('Gossiped about online by A: Clout −450');
    expect(news.players[0]!.lines[0]!.text).toBe('Gossips about B online');
    const line = buildStory(ev, state, state.week, 'mild', false).find((s) => s.id === `player:${b!.id}`)!.lines[0]!;
    expect(line.text).toMatch(/^A pranked B/);
    expect(line.chips).toEqual([{ good: false, text: 'Clout −450' }]);
    for (const it of content.interactions.filter((x) => x.kind === 'sabotage')) for (const m of ['spicy', 'mild'] as const) for (const side of ['did', 'got'] as const) expect(hitText(it.id, side, 'Zed', m)).toContain('Zed');
  });

  it('three head starts are told once, added up', () => {
    const { state } = weeks('hl-4')[0]!;
    const p = state.players[0]!.id;
    const ev = [1, 2, 3].map((k) => ({ week: 0, p, e: 'head-start', goal: `g${k}`, grant: { cash: 300, experience: 40 } })) as unknown as GameEvent[];
    const lines = buildStory(ev, { ...state, week: 1 }, 1, 'mild', false).flatMap((s) => s.lines).filter((l) => l.ref === 'event:head-start');
    expect(lines.map((l) => l.text)).toEqual([expect.stringContaining('$900, +120 XP')]);
  });

  it('another player\'s goal is never named before the end', () => {
    for (const w of weeks('hl-5')) if (w.state.phase !== 'game-over') {
      const text = JSON.stringify(buildHeadlines(w.events, w.state, w.state.week, 'mild'));
      for (const l of text.match(/Reaches a life goal[^"]*/g) ?? []) expect(l).toMatch(/^Reaches a life goal! \d of 3$/);
    }
  });

  it('pops follow the walk: money at each stop, a word for a new job', () => {
    const ev = [
      { week: 2, hour: 0, p: 'p1', e: 'stat', stat: 'cash', delta: -50, reason: 'x' }, { week: 2, hour: 2, p: 'p1', e: 'moved', from: 'a', to: 'b' },
      { week: 2, hour: 3, p: 'p1', e: 'hired', job: 'j' }, { week: 2, hour: 5, p: 'p1', e: 'moved', from: 'b', to: 'c' }, { week: 2, hour: 6, p: 'p1', e: 'stat', stat: 'cash', delta: 1200, reason: 'y' },
      { week: 2, p: 'p1', e: 'stat', stat: 'cash', delta: -90, reason: 'rent' },
    ] as GameEvent[];
    const poly = (ids: string[]): [number, number][] => ids.map((_, i) => [i * 10, 0]);
    expect(weekPops(ev, 2, poly, 'mild')).toEqual({ p1: [{ d: 0, text: '-$50', good: false }, { d: 10, text: 'HIRED!', good: true }, { d: 20, text: '+$1,200', good: true }] });
  });
});

describe('scoreboard', () => {
  it('ranks by goals met, then net worth; shows pips for everyone and who is one goal away', () => {
    const { state } = weeks('sb-1')[2]!;
    const s: GameState = { ...state, players: state.players.map((p, i) => ({ ...p, met: p.goals.slice(0, [0, 2, 1, 1][i]!), stats: { ...p.stats, cash: [90000, 0, 100, 5000][i]! } })) };
    render(<Board state={s} />);
    expect(Array.from(document.querySelectorAll('.board .who b')).map((x) => x.textContent)).toEqual(['B', 'D', 'C', 'A']);
    expect(Array.from(document.querySelectorAll('.board .goalpips')).map((x) => x.getAttribute('aria-label'))).toEqual(['2 of 3 goals met', '1 of 3 goals met', '1 of 3 goals met', '0 of 3 goals met']);
    expect(q('line:one-away')!.textContent).toMatch(/^B: one goal/);
    const sum = [{ week: s.week, e: 'week-summary', netWorth: Object.fromEntries(s.players.map((p, i) => [p.id, [90000, 0, 100, 5000][i]!])) }] as GameEvent[];
    expect(lastPlaceBark(s, sum, 'mild')?.who).toBe(s.players[0]!.id);
  });
});

describe('report screens', () => {
  it('opens on headlines, with the full story a tap away', () => {
    const w = weeks('rs-1')[3]!;
    render(<Resolve state={w.state} events={w.events} onNext={() => {}} />);
    expect(document.querySelectorAll('[data-ref^="panel:headlines player:"]')).toHaveLength(4);
    expect(document.querySelector('[data-ref^="panel:story"]')).toBeNull();
    fireEvent.click(q('button:full-story')!);
    expect(document.querySelector('[data-ref^="panel:story"]')).not.toBeNull();
    fireEvent.click(q('button:headlines')!);
    expect(document.querySelector('[data-ref^="panel:story"]')).toBeNull();
  });

  it('last week can be read again during your turn, also after a reload', () => {
    let s: Session = newSession({ seed: 'lw-1', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true, level: 'sharp' }] });
    s = play(s, { t: 'pick-goals', p: 'p1', goals: legal(s.state.players[0]!.offered) });
    s = play(s, { t: 'submit-plan', p: 'p1', plan: [] });
    expect(s.lastWeek).toBeUndefined();
    s = play(s, { t: 'next-week' });
    expect(s.lastWeek).toMatchObject({ week: 1, phase: 'week-end' });
    expect(fromJson(toJson(s))!.lastWeek).toEqual(s.lastWeek);
    render(<App initial={{ save: toJson(s) }} />);
    if (q('button:ready')) fireEvent.click(q('button:ready')!);
    fireEvent.click(q('button:last-week')!);
    expect(q('screen:resolve week:1')).not.toBeNull();
    fireEvent.click(screen.getByText('Back to your week'));
    expect(q('screen:turn who:p1')).not.toBeNull();
  });
});

describe('two people to a device', () => {
  it('a third Human is not on offer; the way online is', () => {
    render(<App initial={{}} />);
    fireEvent.click(q('button:new-game')!);
    for (let i = 0; i < 2; i++) fireEvent.click(q('button:more')!);
    const human = (n: number) => document.querySelector(`[data-ref="toggle:seat-kind seat:${n}"] [data-ref="option:human"]`) as HTMLButtonElement;
    expect(human(3).disabled).toBe(false);
    fireEvent.click(human(2));
    expect([1, 2, 3, 4].map((n) => human(n).disabled)).toEqual([false, false, true, true]);
    fireEvent.click(document.querySelector('[data-ref="toggle:seat-kind seat:1"] [data-ref="option:bot"]')!);
    expect(human(3).disabled).toBe(false);
    fireEvent.click(q('button:setup-online')!);
    expect(q('screen:online')).not.toBeNull();
  });
});

function legal(offered: string[]): string[] {
  const fams = new Set<string>(), out: string[] = [];
  for (const id of offered) {
    const f = content.goals.find((g) => g.id === id)?.family;
    if (f && fams.has(f)) continue;
    if (f) fams.add(f);
    out.push(id);
    if (out.length === content.config.goalKeep) break;
  }
  return out;
}
