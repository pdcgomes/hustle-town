// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetView, setView } from '../src/view';
import { App } from '../src/App';
import { hitTest, refChainOf } from '../src/refs';
import { fromJson, handOver, newSession, play, playOn, routeOf, run, toJson } from '../src/session';

beforeEach(() => { localStorage.clear(); resetView(); setView({ text: true }); });
afterEach(cleanup);

describe('UI state layer', () => {
  it('plays a 2-player all-bot game to the end', () => {
    let s = newSession({ seed: 'smoke-1', seats: [{ name: 'A', bot: true }, { name: 'B', bot: true }] });
    let guard = 0;
    while (routeOf(s.state)?.kind !== 'over' && guard++ < 40) s = playOn(s);
    expect(s.state.phase).toBe('game-over');
    expect(s.state.winners?.length).toBeGreaterThan(0);
    // save/resume round trips
    const back = fromJson(toJson(s));
    expect(back?.state.phase).toBe('game-over');
    expect(back?.events.length).toBe(s.events.length);
  });

  it('a human can pick goals and end a week; the bot plays around them', () => {
    let s = newSession({ seed: 'smoke-2', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true }] });
    const r = routeOf(s.state);
    expect(r).toMatchObject({ kind: 'draft', who: 'p1' });
    const me = s.state.players[0]!;
    // the engine's own family rule picks the legal set
    const goals = pickLegal(s.state.players[0]!.offered);
    s = play(s, { t: 'pick-goals', p: me.id, goals });
    expect(routeOf(s.state)).toMatchObject({ kind: 'plan', who: 'p1' });
    s = play(s, { t: 'submit-plan', p: 'p1', plan: [] });
    expect(routeOf(s.state)?.kind).toBe('weekEnd');
  });
});

import { content } from '@hustle/content';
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

describe('UI', () => {
  it('a half-played week survives a reload', () => {
    let s = newSession({ seed: 'smoke-3', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true }] });
    s = play(s, { t: 'pick-goals', p: 'p1', goals: pickLegal(s.state.players[0]!.offered) });
    s = run(s, { t: 'act', p: 'p1', step: { do: 'go', to: 'burger-bunker' } });
    const back = fromJson(toJson(s))!;
    expect(back.state.players[0]).toMatchObject({ location: 'burger-bunker', acts: 1 });
    expect(back.state.players[0]!.clock).toBeGreaterThan(0);
    expect(routeOf(back.state, back.botLevels)).toMatchObject({ kind: 'plan', who: 'p1' });
  });
  it('a bot can take over half-way through a week', () => {
    let s = newSession({ seed: 'smoke-4', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true, level: 'sharp' }] });
    s = play(s, { t: 'pick-goals', p: 'p1', goals: pickLegal(s.state.players[0]!.offered) });
    s = run(s, { t: 'act', p: 'p1', step: { do: 'go', to: 'burger-bunker' } });
    s = handOver(s, 'p1', 'sharp');
    expect(s.state.phase).toBe('week-end');
    expect(s.events.filter((e) => e.e === 'step-failed' && e.p === 'p1')).toEqual([]);
  });
  it('human seat: privacy screen, goals, plays a week and ends it, sees the story', () => {
    render(<App initial={{}} />);
    fireEvent.click(document.querySelector('[data-ref="button:new-game"]')!);
    fireEvent.click(screen.getByText('Start game'));
    // pass screen then draft
    expect(screen.getByText(/Pass the device to/)).toBeTruthy();
    fireEvent.click(document.querySelector('[data-ref="button:ready"]')!);
    const offer = document.querySelectorAll('[data-ref="panel:offer"] button');
    expect(offer.length).toBe(content.config.goalOffer);
    // click until 3 are picked (blocked ones are disabled)
    for (const b of Array.from(offer)) {
      if (!(b as HTMLButtonElement).disabled && document.querySelectorAll('[data-ref="panel:offer"] [aria-pressed="true"]').length < content.config.goalKeep) fireEvent.click(b);
    }
    fireEvent.click(screen.getByText('Lock in my goals'));
    // plan privacy screen
    fireEvent.click(document.querySelector('[data-ref="button:ready"]')!);
    expect(document.querySelector('[data-ref^="screen:turn"]')).toBeTruthy();
    // one tap and you are there
    fireEvent.click(document.querySelector('[data-ref="group:go"] button')!);
    const did = document.querySelector('[data-ref="list:done"] [data-ref^="event:moved"]');
    expect(did).toBeTruthy();
    // refs: everything done carries a semantic chain
    expect(refChainOf(did).join(' > ')).toMatch(/^app > screen:turn.* > panel:week > list:done > event:moved to:/);
    expect(hitTest(1, 1)).toEqual([]); // jsdom has no layout: must not throw
    fireEvent.click(document.querySelector('[data-ref="button:end-week"]')!);
    fireEvent.click(document.querySelector('[data-ref="button:confirm-end"]')!);
    // resolution story, then scoreboard, then next week pass screen
    expect(screen.getByText(/what happened/)).toBeTruthy();
    fireEvent.click(screen.getByText('Scoreboard'));
    expect(within(document.body).getByText(/Scoreboard/)).toBeTruthy();
    expect(localStorage.getItem('hustle-town.save.v1')).toContain('"v":1');
    fireEvent.click(screen.getByText(/Next week/));
    expect(screen.getByText(/Pass the device to/)).toBeTruthy();
  });

  it('all-bot table runs to game over through the UI', () => {
    render(<App initial={{}} />);
    fireEvent.click(document.querySelector('[data-ref="button:new-game"]')!);
    // flip seat 1 to bot
    const seatBtn = document.querySelector('[data-ref="toggle:seat-kind seat:1"] [data-ref="option:bot"]') as HTMLButtonElement;
    fireEvent.click(seatBtn);
    fireEvent.click(screen.getByText('Watch the bots'));
    for (let i = 0; i < 40 && !document.querySelector('[data-ref="screen:game-over"]'); i++) {
      if (screen.queryByText('See who won')) { fireEvent.click(screen.getByText('See who won')); continue; }
      if (screen.queryByText('Scoreboard')) fireEvent.click(screen.getByText('Scoreboard'));
      const next = screen.queryByText(/Next week/);
      if (next) fireEvent.click(next);
    }
    expect(document.querySelector('[data-ref="screen:game-over"]')).toBeTruthy();
  });
});
