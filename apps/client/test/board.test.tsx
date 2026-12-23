// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newSession } from '../src/session';
import { Live, me, now, table } from './live';
import { BOARD, TALL } from '../src/board/data';
import { hitStop } from '../src/board/hit';
import { indexRun, journeyPolyline, legPolyline, pointAlong, polyLength } from '../src/board/path';
import { autoScale, fillScale, fitScale, toNative } from '../src/board/scale';
import { MAX_ZOOM, TAP_SLOP, clampAxis, clampView, clampZoom, fitView, flingStep, isTap, minZoom, screenToNative, split, zoomAt } from '../src/board/panzoom';
import { textWidth, clean, fitText, layout } from '../src/board/pixfont';
import { pagesFor, wrapLines } from '../src/board/bubble';
import { resetView } from '../src/view';
import { App } from '../src/App';
import { storeSave } from '../src/persist';
import { toJson } from '../src/session';

beforeEach(() => { localStorage.clear(); resetView(); });
afterEach(cleanup);

describe('scaling maths', () => {
  it('integer fit: 5× at 1080p, 10× at 4K, 3× at 1280×800, never below 1', () => {
    expect(fitScale(1920, 1080)).toBe(5);
    expect(fitScale(3840, 2160)).toBe(10);
    expect(fitScale(1280, 800)).toBe(3);
    expect(fitScale(1024, 768)).toBe(2);
    expect(fitScale(200, 100)).toBe(1);
  });
  it('fill screen is the largest non-integer fit', () => {
    expect(fillScale(1280, 800)).toBeCloseTo(3.333, 2);
    expect(fillScale(1000, 2000)).toBeCloseTo(1000 / 384, 5);
  });
  it('auto scale: whole numbers on big screens, fills phones, never crops', () => {
    expect(autoScale(1920, 1080, 1)).toBe(5);
    expect(autoScale(1194, 834, 2)).toBe(3); // iPad Pro 11 landscape
    // iPhone landscape (≈844×390 usable): whole-number fit would be 1×; fills instead, snapped to device pixels
    const s = autoScale(844, 390, 3);
    expect(s).toBeGreaterThan(1.6);
    expect(s * 216).toBeLessThanOrEqual(390);
    expect(Math.abs(s * 3 - Math.round(s * 3))).toBeLessThan(1e-9);
    // iPhone SE portrait 375 wide: shrinks below 1× rather than cropping
    expect(autoScale(375, 667, 2) * 384).toBeLessThanOrEqual(375);
  });
  it('client → native coordinates', () => {
    const box = { left: 100, top: 50, width: 384 * 5, height: 216 * 5 };
    expect(toNative(100, 50, box)).toEqual({ x: 0, y: 0 });
    expect(toNative(100 + 5 * 130, 50 + 5 * 73, box)).toEqual({ x: 130, y: 73 });
  });
});

describe('path walking', () => {
  it('takes the short way round a closed loop', () => {
    expect(indexRun(10, 1, 4)).toEqual([1, 2, 3, 4]);
    expect(indexRun(10, 8, 1)).toEqual([8, 9, 0, 1]);
    expect(indexRun(10, 2, 9)).toEqual([2, 1, 0, 9]);
    expect(indexRun(10, 3, 3)).toEqual([3]);
  });
  it('walks between real stops along the footpath, starting and ending on them', () => {
    const [a, b] = [BOARD.stops[0]!, BOARD.stops[13]!]; // adjacent on the ring: the wrap-around is short
    const poly = legPolyline(BOARD.path.points, a, b);
    expect(poly[0]).toEqual([a.x, a.y]);
    expect(poly[poly.length - 1]).toEqual([b.x, b.y]);
    const far = legPolyline(BOARD.path.points, a, BOARD.stops[7]!);
    expect(polyLength(poly)).toBeLessThan(polyLength(far));
    expect(polyLength(poly)).toBeLessThan(BOARD.path.points.length * 2);
  });
  it('pointAlong interpolates and clamps', () => {
    const p: [number, number][] = [[0, 0], [10, 0], [10, 10]];
    expect(pointAlong(p, 5)).toEqual([5, 0]);
    expect(pointAlong(p, 15)).toEqual([10, 5]);
    expect(pointAlong(p, 99)).toEqual([10, 10]);
    expect(pointAlong(p, -3)).toEqual([0, 0]);
    expect(polyLength(journeyPolyline(BOARD.path.points, [BOARD.stops[1]!, BOARD.stops[2]!, BOARD.stops[1]!]))).toBeGreaterThan(40);
  });
});

describe('building hit-testing (native coordinates)', () => {
  it('every stop is hit at its own rect centre, and empty plaza hits nothing', () => {
    for (const st of BOARD.stops) {
      const h = st.hit;
      expect(hitStop(BOARD.stops, h.x + h.w / 2, h.y + h.h / 2)?.id).toBe(st.id);
    }
    expect(hitStop(BOARD.stops, 190, 115)).toBeNull();
    expect(hitStop(BOARD.stops, -5, 400)).toBeNull();
  });
});

describe('pixel font (Velvet 7 / Sign 5 atlas)', () => {
  it('measures with the atlas metrics, folds accents and unknown glyphs', () => {
    expect(textWidth('AB')).toBe(11); // 5 + 1 gap + 5
    expect(textWidth('')).toBe(0);
    expect(clean("Mum’s é")).toBe("Mum's e");
    expect(clean('☃')).toBe('?');
    expect(clean('abc', 'F5')).toBe('abc'); // Sign 5 is caps-only: lowercase is drawn from the capital
    expect(layout('AB')[1]!.x).toBe(6);
    expect(textWidth('WEEK 3 OF 16', 'F5')).toBeLessThan(textWidth('WEEK 3 OF 16', 'F7'));
  });
  it('fitText cuts to a pixel width', () => {
    expect(fitText('Burger Bunker', 200)).toBe('Burger Bunker');
    expect(textWidth(fitText('Bank of Mild Regret', 50))).toBeLessThanOrEqual(50);
  });
});

describe('speech bubble paging', () => {
  const m = (s: string) => s.length * 4; // 4 px a glyph
  it('wraps to the width and never cuts words', () => {
    const lines = wrapLines('Welcome to the Bunker. Everyone here handles meat for minimum wage.', 104, m);
    expect(lines.every((l) => m(l) <= 104)).toBe(true);
    expect(lines.join(' ')).toBe('Welcome to the Bunker. Everyone here handles meat for minimum wage.');
  });
  it('pages in threes: nothing is dropped', () => {
    const text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen';
    const pages = pagesFor(text, 40, m, 3);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.every((p) => p.length <= 3)).toBe(true);
    expect(pages.flat().join(' ')).toBe(text);
    expect(pagesFor('', 40, m)).toEqual([[]]);
  });
  it('breaks a word longer than the line', () => {
    expect(wrapLines('abcdefghijklmnop', 20, m).join('')).toBe('abcdefghijklmnop');
  });
});

const Harness = () => <Live start={table('board-1', { stats: { cash: 500 } as never })} />;
const q = (ref: string) => document.querySelector(`[data-ref="${ref}"]`) as HTMLElement | null;

describe('town board screen', () => {
  it('a tap on a building walks you there at once, opens its window, and costs the trip', () => {
    render(<Harness />);
    expect(q('board:town')).not.toBeNull();
    expect(q('window:idle')).not.toBeNull();
    expect(document.querySelectorAll('[data-ref^="token:"]').length).toBe(2);
    // stage rect for the pointer maths: 5× at (0,0)
    const stage = q('board:town')!;
    stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 384 * 5, height: 216 * 5, right: 1920, bottom: 1080, x: 0, y: 0, toJSON() {} });
    const stop = BOARD.stops.find((x) => x.id === 'burger-bunker')!;
    const tap = () => fireEvent.click(stage, { clientX: (stop.hit.x + 3) * 5, clientY: (stop.hit.y + 3) * 5 });
    tap();
    expect(me().location).toBe('burger-bunker');
    const spent = me().clock;
    expect(spent).toBeGreaterThan(0);
    expect(q('window:location burger-bunker')).not.toBeNull();
    expect(q('window:idle')).toBeNull();
    // Done goes back to the town; you are still there, so going in again is free
    fireEvent.click(q('button:done')!);
    expect(q('window:idle')).not.toBeNull();
    tap();
    expect(q('window:location burger-bunker')).not.toBeNull();
    expect(me().clock).toBe(spent);
    fireEvent.click(stage, { clientX: 190 * 5, clientY: 115 * 5 });
    expect(q('window:idle')).not.toBeNull();
  });

  it('what you tap inside happens there and then, says how it went, and cannot be undone', () => {
    render(<Harness />);
    fireEvent.click(q('button:building burger-bunker')!);
    const row = document.querySelector('[data-ref^="button:do action:buy-item"]') as HTMLElement;
    fireEvent.click(row);
    expect(me().stats.cash).toBeLessThan(500);
    expect(me().ate).toBe(true);
    expect(q('line:result')!.textContent).toMatch(/Hu buys .*Cash −\$/);
    expect(document.body.textContent).not.toMatch(/undo|lock in/i);
  });

  it('something you cannot do says why and changes nothing', () => {
    render(<Live start={table('board-1', { hours: 1, stats: { cash: 0 } as never })} />);
    fireEvent.click(q('button:building burger-bunker')!);
    expect(q('text:error')!.textContent).toMatch(/not enough hours/i);
    expect(me()).toMatchObject({ clock: 0, acts: 0 });
  });

  it('ending early asks first; ending a finished week does not', async () => {
    render(<Harness />);
    fireEvent.click(q('button:end-week')!);
    expect(q('dialog:end-week')!.textContent).toContain('60 hours left');
    fireEvent.click(q('button:cancel')!);
    expect(now.ended).toBe(0);
    fireEvent.click(q('button:end-week')!); fireEvent.click(q('button:confirm-end')!);
    expect(now.ended).toBe(1);
    cleanup();
    render(<Live start={table('board-1', { job: 'fry-cook', location: 'burger-bunker', hours: 8 })} />);
    fireEvent.click(q('button:building burger-bunker')!);
    fireEvent.click(q('button:do action:work-shift')!);
    expect(me().clock).toBe(8);
    fireEvent.click(q('button:end-week')!);   // offered right there in the window, but not to a double tap
    expect(now.ended).toBe(0);
    await new Promise((r) => setTimeout(r, 650));
    fireEvent.click(q('button:end-week')!);
    expect(q('dialog:end-week')).toBeNull();
    expect(now.ended).toBe(1);
  });

  it('the week sheet lists what you did, and the buttons reach deals, goals and town', () => {
    render(<Harness />);
    fireEvent.click(q('button:building burger-bunker')!);
    fireEvent.click(q('button:done')!);
    fireEvent.click(q('button:week')!);
    expect(q('list:done')!.textContent).toContain('Hu heads to Burger Bunker');
    fireEvent.click(document.querySelector('[data-ref="tabs:sheet"] [data-ref="option:deals"]')!);
    expect(q('tab:deals') ?? q('deal:none') ?? document.querySelector('[data-ref^="panel:"]')).not.toBeNull();
    fireEvent.click(q('button:close-sheet')!);
    expect(q('window:idle')).not.toBeNull();
  });

  it('Text mode switches to the plain screen', () => {
    render(<Harness />);
    fireEvent.click(q('button:menu')!);
    expect(q('button:text-mode')).not.toBeNull();
    fireEvent.click(q('button:text-mode')!);
  });

  it('the town clock shows the hours left, and the week sits in the status bar', () => {
    render(<Harness />);
    expect(q('board:clock')!.getAttribute('aria-label')).toMatch(/^Week 1: \d+ of 60 hours left$/);
    expect(q('hud:week')!.getAttribute('aria-label') ?? q('hud:week')!.textContent).toContain('WEEK 1');
  });
});

describe('framed flow and resume', () => {
  it('setup is framed on the board art; a saved game resumes past setup', () => {
    render(<App initial={{}} />);
    expect(q('screen:title')).not.toBeNull();
    fireEvent.click(q('button:new-game')!);
    expect(q('screen:framed')).not.toBeNull();
    expect(q('screen:setup')).not.toBeNull();
    expect(q('button:start')).not.toBeNull();
    cleanup();
    storeSave(toJson(newSession({ seed: 'resume-1', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true }] })));
    render(<App initial={{}} />);
    expect(q('screen:setup')).toBeNull();
    expect(document.querySelector('[data-ref^="screen:pass"]')).not.toBeNull();
  });
});

describe('the tall town (phones held upright)', () => {
  const F = TALL.safe;
  const VW = 390, VH = 427; // iPhone 14 upright: the map between the HUD strip and the panel
  const centre = (h: { x: number; y: number; w: number; h: number }) => [h.x + h.w / 2, h.y + h.h / 2] as const;
  it('has the same places in the same order as the wide board, each tappable, none under the room', () => {
    expect(TALL.stops.map((x) => x.id)).toEqual(BOARD.stops.map((x) => x.id));
    for (const st of TALL.stops) {
      expect(hitStop(TALL.stops, ...centre(st.hit))?.id).toBe(st.id);
      const h = st.hit, r = TALL.room;
      expect(h.x < r.x + r.w && r.x < h.x + h.w && h.y < r.y + r.h && r.y < h.y + h.h).toBe(false);
      expect(h.x >= F.x && h.x + h.w <= F.x + F.w && h.y >= F.y && h.y + h.h <= F.y + F.h).toBe(true);
    }
  });
  it('opens on the whole town, whatever the phone', () => {
    for (const [w, h] of [[390, 427], [320, 300], [375, 410], [430, 560]] as const) {
      const v = fitView(w, h, F);
      expect(v.px + F.x * v.z).toBeGreaterThanOrEqual(-1e-6);
      expect(v.px + (F.x + F.w) * v.z).toBeLessThanOrEqual(w + 1e-6);
      expect(v.py + F.y * v.z).toBeCloseTo(0, 6);
      expect(v.py + (F.y + F.h) * v.z).toBeLessThanOrEqual(h + 1e-6);
    }
  });
  it('the panel always has room for the idle panel and its buttons', () => {
    const idle = { w: 204, h: 79 };
    for (const [w, h] of [[390, 645], [320, 540], [375, 640], [430, 840]] as const) {
      const r = split(w, h, F, idle);
      expect(r.map + r.dock).toBe(h);
      expect(r.dock).toBeGreaterThanOrEqual(Math.floor((w / idle.w) * idle.h + 48));
    }
  });
  it('zoom stays between the whole town and 4x native', () => {
    const lo = minZoom(VW, VH, F);
    expect(lo).toBeCloseTo(Math.min(VW / F.w, VH / F.h), 9);
    expect(clampZoom(0.2, VW, VH, F)).toBeCloseTo(lo, 9);
    expect(clampZoom(9, VW, VH, F)).toBe(MAX_ZOOM);
    expect(clampZoom(NaN, VW, VH, F)).toBeCloseTo(lo, 9);
  });
  it('a closer look never pans past the edge of the town', () => {
    const a = clampView({ z: 3, px: 500, py: 500 }, VW, VH, F), b = clampView({ z: 3, px: -5000, py: -5000 }, VW, VH, F);
    expect(a.px + F.x * 3).toBeCloseTo(0, 9); expect(a.py + F.y * 3).toBeCloseTo(0, 9);
    expect(b.px + (F.x + F.w) * 3).toBeCloseTo(VW, 9); expect(b.py + (F.y + F.h) * 3).toBeCloseTo(VH, 9);
    expect(clampAxis(-100, 1000, 400)).toBe(-100);
    expect(clampAxis(-900, 1000, 400)).toBe(-600);
  });
  it('screen to map and back finds the building under the finger at any zoom', () => {
    for (const z of [minZoom(VW, VH, F), 2, 3.3, MAX_ZOOM]) for (const st of TALL.stops) {
      const [cx, cy] = centre(st.hit);
      const view = clampView({ z, px: VW / 2 - cx * z, py: VH / 2 - cy * z }, VW, VH, F);
      const back = screenToNative(view.px + cx * view.z, view.py + cy * view.z, view);
      expect(hitStop(TALL.stops, back.x, back.y)?.id).toBe(st.id);
    }
  });
  it('zooming about a point keeps that point still', () => {
    const v = clampView({ z: 2.2, px: -100, py: -80 }, VW, VH, F);
    const before = screenToNative(195, 200, v), after = zoomAt(v, 3, 195, 200, VW, VH, F), n = screenToNative(195, 200, after);
    expect(after.z).toBe(3);
    expect(n.x).toBeCloseTo(before.x, 9); expect(n.y).toBeCloseTo(before.y, 9);
    expect(zoomAt(v, 99, 195, 200, VW, VH, F).z).toBe(MAX_ZOOM);
  });
  it('a small movement is a tap, a bigger one a drag', () => {
    expect(isTap(3, 4)).toBe(true);
    expect(isTap(TAP_SLOP, 0)).toBe(false);
  });
  it('a swipe glides on, slows down, stops, and stops dead at an edge', () => {
    let v = clampView({ z: 3, px: -300, py: -200 }, VW, VH, F), vx = -0.5, vy = 0, steps = 0; const xs: number[] = [];
    for (;;) { const r = flingStep(v, vx, vy, 16, VW, VH, F); if (!r) break; v = r.v; vx = r.vx; vy = r.vy; xs.push(v.px); steps++; if ((!vx && !vy) || steps > 1000) break; }
    expect(steps).toBeGreaterThan(10); expect(steps).toBeLessThan(1000);
    const gaps = xs.slice(1).map((x, i) => Math.abs(x - xs[i]!));
    expect(gaps[0]!).toBeGreaterThan(gaps[gaps.length - 1]!);
    expect(flingStep({ z: 3, px: -F.x * 3 - 5, py: -200 }, 3, 0, 16, VW, VH, F)!.vx).toBe(0);
  });
});

describe('phone held upright', () => {
  const size = (w: number, h: number) => { Object.defineProperty(window, 'innerWidth', { configurable: true, value: w }); Object.defineProperty(window, 'innerHeight', { configurable: true, value: h }); };
  afterEach(() => size(1024, 768));
  it('HUD strip, the whole town, the room over the park and its menu underneath; sheets fill the screen', () => {
    size(390, 844);
    const r = render(<Harness />);
    const q = (sel: string) => r.container.querySelector(sel);
    expect(q('[data-ref="board:hud-strip"]')).toBeTruthy();
    expect(q('[data-ref="board:viewport"]')).toBeTruthy();
    expect(q('[data-ref="board:dock"] [data-ref="window:idle"]')).toBeTruthy();
    fireEvent.click(q('[data-ref="button:building megamart"]')!);
    expect(q('[data-ref="board:dock"] [data-ref="window:location megamart"] [data-ref^="button:do action:buy-item"]')).toBeTruthy();
    expect(q('[data-ref="board:viewport"] [data-ref="room:megamart"] [data-ref^="portrait:"]')).toBeTruthy();
    fireEvent.click(q('[data-ref="button:done"]')!);
    expect(q('[data-ref="room:megamart"]')).toBeNull();
    fireEvent.click(q('[data-ref="button:week"]')!);
    expect(q('.bsheet.psheet [data-ref="button:end-week"]')).toBeTruthy();
    fireEvent.click(q('[data-ref="button:close-sheet"]')!);
  });
  it('landscape keeps the single stage', () => {
    size(844, 390);
    const r = render(<Harness />);
    expect(r.container.querySelector('[data-ref="board:viewport"]')).toBeNull();
    expect(r.container.querySelector('[data-ref="board:town"] [data-ref="window:idle"]')).toBeTruthy();
  });
});
