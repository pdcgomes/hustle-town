// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetView, setView } from '../src/view';
import { App } from '../src/App';
import { hitTest, refChainOf } from '../src/refs';
import { fromJson, newSession, play, playOn, routeOf, toJson } from '../src/session';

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

  it('a human can pick goals and submit a plan; the bot plays around them', () => {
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
  it('human seat: privacy screen, goals, builds and submits a plan, sees the story', () => {
    render(<App initial={{}} />);
    fireEvent.click(document.querySelector('[data-ref="button:new-game"]')!);
    fireEvent.click(screen.getByText('Start game'));
    // pass screen then draft
    expect(screen.getByText(/Pass the device to/)).toBeTruthy();
    fireEvent.click(screen.getByText(/I'm Alex/));
    const offer = document.querySelectorAll('[data-ref="panel:offer"] button');
    expect(offer.length).toBe(content.config.goalOffer);
    // click until 3 are picked (blocked ones are disabled)
    for (const b of Array.from(offer)) {
      if (!(b as HTMLButtonElement).disabled && document.querySelectorAll('[data-ref="panel:offer"] [aria-pressed="true"]').length < content.config.goalKeep) fireEvent.click(b);
    }
    fireEvent.click(screen.getByText('Lock in my goals'));
    // plan privacy screen
    fireEvent.click(screen.getByText(/I'm Alex/));
    expect(document.querySelector('[data-ref^="screen:plan"]')).toBeTruthy();
    // add the first travel option, then work-ish step if any
    const opt = document.querySelector('[data-ref="group:go"] button') as HTMLButtonElement;
    fireEvent.click(opt);
    expect(document.querySelectorAll('[data-ref="list:steps"] li[data-ref^="step:1"]').length).toBe(1);
    // refs: every step carries a semantic chain
    const chain = refChainOf(document.querySelector('[data-ref^="step:1"]'));
    expect(chain.join(' > ')).toMatch(/^app > screen:plan.* > panel:steps > list:steps > step:1 go to:/);
    expect(hitTest(1, 1)).toEqual([]); // jsdom has no layout: must not throw
    fireEvent.click(screen.getByText('Undo'));
    fireEvent.click(document.querySelector('[data-ref="group:go"] button')!);
    fireEvent.click(screen.getByText('Lock in plan'));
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
