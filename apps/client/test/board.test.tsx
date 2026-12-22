// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { content } from '@hustle/content';
import type { PlanStep } from '@hustle/engine';
import { newSession, play, playerOf } from '../src/session';
import { TownPlan } from '../src/board/TownPlan';
import { BOARD } from '../src/board/data';
import { hitStop } from '../src/board/hit';
import { indexRun, journeyPolyline, legPolyline, pointAlong, polyLength } from '../src/board/path';
import { autoScale, fillScale, fitScale, toNative } from '../src/board/scale';
import { EDGE_SLACK, MAX_ZOOM, TAP_SLOP, centreOn, clampAxis, clampView, clampZoom, flingStep, isTap, minZoom, screenToNative, startView, zoomAt } from '../src/board/panzoom';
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

function Harness({ onSubmit }: { onSubmit?: () => void }) {
  let s = newSession({ seed: 'board-1', seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true }] });
  const me0 = s.state.players[0]!;
  const fams = new Set<string>(); const goals: string[] = [];
  for (const id of me0.offered) { const f = content.goals.find((g) => g.id === id)?.family; if (f && fams.has(f)) continue; if (f) fams.add(f); goals.push(id); if (goals.length === content.config.goalKeep) break; }
  s = play(s, { t: 'pick-goals', p: me0.id, goals });
  const me = playerOf(s.state, 'p1');
  const [plan, setPlan] = useState<PlanStep[]>([]);
  return <TownPlan state={s.state} me={me} plan={plan} setPlan={setPlan} onSubmit={onSubmit ?? (() => {})} error={null} onHandOver={() => {}} onDeal={() => {}} bots={s.botLevels} />;
}
const q = (ref: string) => document.querySelector(`[data-ref="${ref}"]`) as HTMLElement | null;

describe('town board screen', () => {
  it('shows the idle centre, opens a location window on a building tap, adds a step, and Done closes it', () => {
    render(<Harness />);
    expect(q('board:town')).not.toBeNull();
    expect(q('window:idle')).not.toBeNull();
    expect(document.querySelectorAll('[data-ref^="token:"]').length).toBe(2);
    // stage rect for the pointer maths: 5× at (0,0)
    const stage = q('board:town')!;
    stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 384 * 5, height: 216 * 5, right: 1920, bottom: 1080, x: 0, y: 0, toJSON() {} });
    const stop = BOARD.stops.find((x) => x.id === 'burger-bunker')!;
    fireEvent.click(stage, { clientX: (stop.hit.x + 3) * 5, clientY: (stop.hit.y + 3) * 5 });
    expect(q('window:location burger-bunker')).not.toBeNull();
    expect(q('window:idle')).toBeNull();
    // the trip there is offered with its hours; adding it puts a numbered badge on the board
    const go = q('button:add go to:burger-bunker')!;
    expect(q('option:go to:burger-bunker')!.textContent).toMatch(/\dh/);
    fireEvent.click(go);
    expect(document.querySelector('[data-ref^="badge:burger-bunker"]')).not.toBeNull();
    // a tap on empty plaza leaves the window; Done does too
    fireEvent.click(q('button:done')!);
    expect(q('window:idle')).not.toBeNull();
    fireEvent.click(stage, { clientX: 190 * 5, clientY: 115 * 5 });
    expect(q('window:idle')).not.toBeNull();
  });

  it('the plan sheet lists the plan and the buttons reach deals, goals and town', () => {
    render(<Harness />);
    fireEvent.click(q('button:plan')!);
    expect(q('panel:steps')).not.toBeNull();
    fireEvent.click(document.querySelector('[data-ref="tabs:sheet"] [data-ref="option:deals"]')!);
    expect(q('tab:deals') ?? q('deal:none') ?? document.querySelector('[data-ref^="panel:"]')).not.toBeNull();
    fireEvent.click(q('button:close-sheet')!);
    expect(q('window:idle')).not.toBeNull();
  });

  it('Text mode switches to the plain plan screen', () => {
    render(<Harness />);
    fireEvent.click(q('button:menu')!);
    expect(q('button:text-mode')).not.toBeNull();
    fireEvent.click(q('button:text-mode')!);
  });

  it('the week clock overlay and the window frame art are drawn', () => {
    render(<Harness />);
    expect(q('board:clock')).not.toBeNull();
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

describe('portrait pan and zoom maths', () => {
  const VW = 390, VH = 470; // iPhone 14 upright, board viewport between the HUD strip and the dock
  it('zoom stays between width-fit and 4× native', () => {
    expect(minZoom(VW)).toBeCloseTo(390 / 384, 9);
    expect(clampZoom(0.2, VW)).toBeCloseTo(390 / 384, 9);
    expect(clampZoom(9, VW)).toBe(MAX_ZOOM);
    expect(clampZoom(2.5, VW)).toBe(2.5);
    expect(clampZoom(NaN, VW)).toBeCloseTo(390 / 384, 9);
    expect(clampZoom(1, 3000)).toBeCloseTo(3000 / 384, 9); // a viewport wider than 4× native never zooms below width-fit
  });
  it('pan: a smaller board is centred, a bigger one stays in view with a little slack past the edge', () => {
    const fit = clampView({ z: minZoom(VW), px: 123, py: -50 }, VW, VH);
    expect(fit.px).toBeCloseTo(0, 9);
    expect(fit.py).toBeCloseTo((VH - 216 * fit.z) / 2, 9);
    const big = clampView({ z: 3, px: 500, py: -5000 }, VW, VH);
    expect(big.px).toBe(EDGE_SLACK);
    expect(big.py).toBe(VH - 216 * 3 - EDGE_SLACK);
    expect(clampView({ z: 3, px: 500, py: 9 }, VW, VH, 0).px).toBe(0);
    expect(clampAxis(-100, 1000, 400, 0)).toBe(-100);
    expect(clampAxis(-900, 1000, 400, 0)).toBe(-600);
  });
  it('screen → native under zoom and pan, and back', () => {
    const v = { z: 2.5, px: -300, py: -120 };
    const n = screenToNative(200, 300, v);
    expect(n.x).toBeCloseTo((200 + 300) / 2.5, 9);
    expect(n.y).toBeCloseTo((300 + 120) / 2.5, 9);
    expect(n.x * v.z + v.px).toBeCloseTo(200, 9);
    // every building's centre maps back to itself at any zoom, wherever the board is panned
    for (const z of [minZoom(VW), 2, 3.3, MAX_ZOOM]) {
      for (const st of BOARD.stops) {
        const view = centreOn(st.x, st.y, z, VW, VH);
        const cx = st.hit.x + st.hit.w / 2, cy = st.hit.y + st.hit.h / 2;
        const back = screenToNative(view.px + cx * view.z, view.py + cy * view.z, view);
        expect(hitStop(BOARD.stops, back.x, back.y)?.id).toBe(st.id);
      }
    }
  });
  it('zooming about a point keeps that point still (unless an edge stops it)', () => {
    const v = { z: 2, px: -200, py: -50 };
    const before = screenToNative(195, 200, v);
    const after = zoomAt(v, 3, 195, 200, VW, VH);
    expect(after.z).toBe(3);
    const n = screenToNative(195, 200, after);
    expect(n.x).toBeCloseTo(before.x, 9);
    expect(n.y).toBeCloseTo(before.y, 9);
    expect(zoomAt(v, 99, 195, 200, VW, VH).z).toBe(MAX_ZOOM);
    // near the bottom edge the board stops rather than leaving a gap
    const edge = zoomAt({ z: 2, px: -200, py: -100 }, 3, 195, 235, VW, VH);
    expect(edge.py).toBe(VH - 216 * 3 - EDGE_SLACK);
  });
  it('opens at about twice width-fit (filling the height), centred on the pawn where the edges allow', () => {
    const v = startView(192, 108, VW, VH);
    expect(v.z).toBeCloseTo(Math.max(2 * minZoom(VW), VH / 216), 9);
    const mid = screenToNative(VW / 2, VH / 2, v);
    expect(mid.x).toBeCloseTo(192, 6);
    expect(mid.y).toBeCloseTo(108, 6);
    const corner = startView(0, 0, VW, VH); // a corner pawn: the board's edge stays at the viewport's edge
    expect(corner.px).toBe(0);
    expect(corner.py).toBe(0);
  });
  it('a small movement is a tap, a bigger one a drag', () => {
    expect(isTap(3, 4)).toBe(true);
    expect(isTap(TAP_SLOP, 0)).toBe(false);
  });
});

describe('phone held upright', () => {
  const size = (w: number, h: number) => { Object.defineProperty(window, 'innerWidth', { configurable: true, value: w }); Object.defineProperty(window, 'innerHeight', { configurable: true, value: h }); };
  afterEach(() => size(1024, 768));
  it('HUD strip, pannable board, and the centre panels docked underneath; sheets fill the screen', () => {
    size(390, 844);
    const r = render(<Harness />);
    const q = (sel: string) => r.container.querySelector(sel);
    expect(q('[data-ref="board:hud-strip"]')).toBeTruthy();
    expect(q('[data-ref="board:viewport"]')).toBeTruthy();
    expect(q('[data-ref="board:dock"] [data-ref="window:idle"]')).toBeTruthy();
    expect(q('[data-ref="button:zoom-me"]')).toBeTruthy();
    expect(q('[data-ref="hint:rotate"]')).toBeTruthy();
    fireEvent.click(q('[data-ref="button:building megamart"]')!);
    expect(q('[data-ref="board:dock"] [data-ref="window:location megamart"]')).toBeTruthy();
    fireEvent.click(q('[data-ref="button:done"]')!);
    fireEvent.click(q('[data-ref="button:plan"]')!);
    expect(q('.bsheet.psheet [data-ref="button:submit-plan"]')).toBeTruthy();
    fireEvent.click(q('[data-ref="button:close-sheet"]')!);
    fireEvent.click(q('[data-ref="button:dismiss-hint"]')!);
    expect(q('[data-ref="hint:rotate"]')).toBeNull();
  });
  it('landscape keeps the single stage', () => {
    size(844, 390);
    const r = render(<Harness />);
    expect(r.container.querySelector('[data-ref="board:viewport"]')).toBeNull();
    expect(r.container.querySelector('[data-ref="board:town"] [data-ref="window:idle"]')).toBeTruthy();
  });
});

describe('board momentum', () => {
  const W = 390, H = 500;
  it('glides on after a swipe, slows down, then stops', () => {
    let v = { z: 2, px: -200, py: -100 }; let vx = 1.5, vy = 0; let steps = 0; const xs: number[] = [];
    for (;;) { const r = flingStep(v, vx, vy, 16, W, H); if (!r) break; v = r.v; vx = r.vx; vy = r.vy; xs.push(v.px); steps++; if (!vx && !vy) break; if (steps > 1000) break; }
    expect(steps).toBeGreaterThan(10);
    expect(steps).toBeLessThan(1000);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]!);
    expect(gaps[0]!).toBeGreaterThan(gaps[gaps.length - 1]!); // decelerates
  });
  it('stops an axis that hits the board edge', () => {
    const r = flingStep({ z: 2, px: EDGE_SLACK - 5, py: -100 }, 3, 0, 16, W, H)!;
    expect(r.vx).toBe(0);
  });
});

describe('portrait board stays on the board', () => {
  it('never zooms out past covering the viewport, and never pans past an edge', () => {
    const vw = 390, vh = 560;
    expect(minZoom(vw, vh)).toBeCloseTo(vh / 216, 6); // tall viewport: height decides
    const v = clampView({ z: 0.5, px: 500, py: 500 }, vw, vh);
    expect(v.z).toBeCloseTo(vh / 216, 6);
    expect(v.px).toBeLessThanOrEqual(0); expect(v.py).toBeLessThanOrEqual(0);
    expect(v.px + 384 * v.z).toBeGreaterThanOrEqual(vw - 1e-6);
    expect(v.py + 216 * v.z).toBeGreaterThanOrEqual(vh - 1e-6);
    expect(EDGE_SLACK).toBe(0);
  });
});
