// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { content } from '@hustle/content';
import { resetView, setView } from '../src/view';
import { App } from '../src/App';
import { newSession, play, routeOf } from '../src/session';

beforeEach(() => { localStorage.clear(); resetView(); setView({ text: true }); });
afterEach(cleanup);

const legal = (offered: string[]): string[] => {
  const fams = new Set<string>(), out: string[] = [];
  for (const id of offered) {
    const f = content.goals.find((g) => g.id === id)?.family;
    if (f && fams.has(f)) continue;
    if (f) fams.add(f);
    out.push(id);
    if (out.length === content.config.goalKeep) break;
  }
  return out;
};

describe('deals (session layer)', () => {
  it('a bot answers a human offer at once; the deal settles at week end', () => {
    let s = newSession({ seed: 'dl-1', seats: [{ name: 'Hu', bot: false }, { name: 'Dm', bot: true, level: 'sharp' }] });
    s = play(s, { t: 'pick-goals', p: 'p1', goals: legal(s.state.players[0]!.offered) });
    const ids = ['collab-video', 'rent-split'].filter((it) => !s.state.pending.deals.some((d) => d.interaction === it));
    s = play(s, { t: 'propose-deal', p: 'p1', deal: `p1-p2-${ids[0]}`, interaction: ids[0]!, target: 'p2' });
    const d = s.state.pending.deals.find((x) => x.from === 'p1' && x.to === 'p2');
    expect(d && d.status !== 'open').toBe(true); // answered, not left hanging
    s = play(s, { t: 'submit-plan', p: 'p1', plan: [] });
    expect(routeOf(s.state, s.botLevels)?.kind).toBe('weekEnd');
    if (d!.status === 'accepted') expect(s.state.pending.deals.find((x) => x.id === d!.id)!.status).toBe('settled');
  });
});

describe('deals (UI, two humans)', () => {
  it('proposing → accepting → settled shows in the story', () => {
    render(<App initial={{}} />);
    fireEvent.click(document.querySelector('[data-ref="button:new-game"]')!);
    fireEvent.click(document.querySelector('[data-ref="toggle:seat-kind seat:2"] [data-ref="option:human"]')!);
    fireEvent.click(screen.getByText('Start game'));
    const pickGoals = () => {
      for (const b of Array.from(document.querySelectorAll('[data-ref="panel:offer"] button'))) {
        if (!(b as HTMLButtonElement).disabled && document.querySelectorAll('[data-ref="panel:offer"] [aria-pressed="true"]').length < content.config.goalKeep) fireEvent.click(b);
      }
      fireEvent.click(screen.getByText('Lock in my goals'));
    };
    for (let i = 0; i < 2; i++) { fireEvent.click(document.querySelector('[data-ref="button:ready"]')!); pickGoals(); }
    // first player: offer a collab video to the other
    fireEvent.click(document.querySelector('[data-ref="button:ready"]')!);
    const first = document.querySelector('[data-ref^="screen:turn"]')!.getAttribute('data-ref')!;
    fireEvent.click(document.querySelector('[data-ref="tabs:turn"] [data-ref="option:deals"]')!);
    expect(document.querySelector('[data-ref="deal:none"]')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-ref^="button:partner"]')!);
    fireEvent.click(document.querySelector('[data-ref="button:pick-deal collab-video"]')!);
    fireEvent.click(document.querySelector('[data-ref="button:offer-deal"]')!);
    expect(document.querySelector('[data-ref^="deal:"][data-ref$="status:open"]')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-ref="tabs:turn"] [data-ref="option:week"]')!);
    fireEvent.click(document.querySelector('[data-ref="button:end-week"]')!);
    fireEvent.click(document.querySelector('[data-ref="button:confirm-end"]')!);
    // second player sees only their offer, accepts it
    fireEvent.click(document.querySelector('[data-ref="button:ready"]')!);
    expect(document.querySelector('[data-ref^="screen:turn"]')!.getAttribute('data-ref')).not.toBe(first);
    expect(document.querySelector('[data-ref="banner:offers"]')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-ref="button:see-offers"]')!);
    fireEvent.click(document.querySelector('[data-ref="button:accept-deal"]')!);
    expect(document.querySelector('[data-ref$="status:accepted"]')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-ref="tabs:turn"] [data-ref="option:week"]')!);
    fireEvent.click(document.querySelector('[data-ref="button:end-week"]')!);
    fireEvent.click(document.querySelector('[data-ref="button:confirm-end"]')!);
    // a headline says so, and the full story tells it
    expect(document.querySelectorAll('[data-ref="headline:deal"]').length).toBe(2);
    fireEvent.click(document.querySelector('[data-ref="button:full-story"]')!);
    expect(document.querySelector('[data-ref^="event:deal-offered"]')).toBeTruthy();
    expect(document.querySelector('[data-ref^="event:deal-settled"]')?.textContent).toMatch(/close it/);
  });
});
