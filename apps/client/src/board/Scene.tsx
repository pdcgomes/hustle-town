import { RotateHint } from './RotateHint';
import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { GameState } from '@hustle/engine';
import { useMode, MenuCtx } from '../ui';
import { setView, useView } from '../view';
import { BOARD, boardImage, clockImage, type Rect, type Stop } from './data';
import { hitStop } from './hit';
import { COL, PixelText, ScaleCtx, useScale } from './Pix';
import { textWidth, type FontId } from './pixfont';
import { Token } from './Token';
import { SoundControls } from './SoundControls';
import { useWalkSound } from '../audio/hooks';
import { usePortraitPhone, useStageScale, useViewport, useWalkers } from './hooks';
import { EDGE_SLACK, FLING_HOLD_MS, FLING_MAX, FLING_MIN, centreOn, clampView, flingStep, isTap, screenToNative, startView, zoomAt, type View } from './panzoom';
/** On phones held upright the HUD is drawn on its own strip, so the board art's own HUD band never shows. */
const TOP = BOARD.hud.y + BOARD.hud.h;
import { NATIVE_H, NATIVE_W, toNative } from './scale';
import { useContext } from 'react';
import type { Pt } from './path';

export const rectStyle = (r: Rect, s: number): CSSProperties => ({ position: 'absolute', left: r.x * s, top: r.y * s, width: r.w * s, height: r.h * s });

export interface HudItem { text: string; color?: string }
export interface MenuItem { ref: string; label: string; run: () => void }

export interface SceneProps {
  state: GameState;
  /** Left-to-right HUD items (short pixel text). */
  hud: HudItem[];
  /** Polylines the tokens walk (one point = standing still). */
  journeys: Record<string, Pt[]>;
  runKey: string;
  animate: boolean;
  activePlayer?: string;
  /** Numbered stops of the plan, drawn as badges. */
  badges?: { stop: string; n: number }[];
  /** Planned route, drawn dotted. */
  route?: Pt[];
  selected?: string | null;
  onStop: (s: Stop) => void;
  onBackground?: () => void;
  children?: ReactNode;
  onWalkEnd?: () => void;
  /** Footsteps while the pawns walk (off while something covers the board). */
  steps?: boolean;
  /** Extra entries for the MENU popover (e.g. the room's chat and host tools online). */
  menuItems?: MenuItem[];
  /** Phone held upright: the part of the stage (native rect) the children live in, shown at full screen width under the board. Null: nothing docked. */
  dock?: Rect | null;
}

/** The scaled stage: backdrop, board art, tokens, HUD, and whatever overlays the screen puts on top. A phone held upright gets a pannable, zoomable board instead. */
export function Scene(p: SceneProps) {
  const portrait = usePortraitPhone();
  const view = useView();
  return portrait && !view.text ? <PortraitScene {...p} /> : <LandscapeScene {...p} />;
}

/** Pawns sharing a stop fan out a little. */
function useSlots(p: SceneProps): Record<string, [number, number]> {
  return useMemo(() => {
    const at: Record<string, number> = {};
    const m: Record<string, [number, number]> = {};
    for (const pl of p.state.players) {
      const pt = p.journeys[pl.id];
      const key = pt ? `${pt[pt.length - 1]![0]},${pt[pt.length - 1]![1]}` : pl.location;
      const k = at[key] = (at[key] ?? -1) + 1;
      m[pl.id] = [(k % 3) * 5 - 5, Math.floor(k / 3) * 3];
    }
    return m;
  }, [p.state.players, p.journeys]);
}

/** Everything drawn on the town in native coordinates (art, clock, route, outlines, badges, pawns), at the current ScaleCtx. */
function TownLayers({ p, hover, pos }: { p: SceneProps; hover: string | null; pos: Record<string, Pt> }) {
  const s = useScale();
  const mild = useMode() === 'mild';
  const stops = BOARD.stops;
  const slot = useSlots(p);
  const outline = (id: string | null | undefined, cls: string) => {
    const st = stops.find((x) => x.id === id);
    return st ? <div key={cls} className={`hitbox ${cls}`} style={rectStyle(st.hit, s)} /> : null;
  };
  return (
    <>
      <img className="art" data-ref="board:art" alt="" draggable={false} src={boardImage(BOARD, mild)} />
      {BOARD.clock && clockImage(p.state.week) && <img className="art clockart" data-ref="board:clock" alt={`Week ${p.state.week}`} draggable={false} src={clockImage(p.state.week)} style={rectStyle(BOARD.clock, s)} />}
      {p.route && p.route.length > 1 && (
        <svg className="route" data-ref="board:route" viewBox={`0 0 ${NATIVE_W} ${NATIVE_H}`} shapeRendering="crispEdges">
          <polyline points={p.route.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="#14081c" strokeWidth="3" strokeLinejoin="round" opacity=".5" />
          <polyline points={p.route.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="#ffe27a" strokeWidth="1" strokeDasharray="2 2" strokeLinejoin="round" />
        </svg>
      )}
      {hover && hover !== p.selected && outline(hover, 'hover')}
      {outline(p.selected, 'sel')}
      {p.badges?.map((b) => {
        const st = stops.find((x) => x.id === b.stop);
        return st ? <div key={`${b.stop}${b.n}`} className="badge" data-ref={`badge:${b.stop} step:${b.n}`} style={{ left: (st.x + 3) * s, top: (st.y - 9) * s }}><PixelText text={String(b.n)} color="#14081c" shadow="#ffe27a" /></div> : null;
      })}
      {p.state.players.map((pl, i) => {
        const at = pos[pl.id] ?? [stops.find((x) => x.id === pl.location)?.x ?? 0, stops.find((x) => x.id === pl.location)?.y ?? 0];
        const off = slot[pl.id] ?? [0, 0];
        return <Token key={pl.id} index={i} x={at[0] + off[0]} y={at[1] + off[1]} active={pl.id === p.activePlayer} dataRef={`token:${pl.id}`} label={pl.name} />;
      })}
    </>
  );
}

/** Keyboard / screen-reader access to the buildings: the pointer path does the real hit-testing. */
function BuildingList({ onStop }: { onStop: (s: Stop) => void }) {
  return (
    <ul className="sr-only" data-ref="list:buildings">
      {BOARD.stops.map((st) => <li key={st.id}><button type="button" data-ref={`button:building ${st.id}`} data-hit="ui" onClick={(e) => { e.stopPropagation(); onStop(st); }}>{st.id}</button></li>)}
    </ul>
  );
}

function LandscapeScene(p: SceneProps) {
  const view = useView();
  const s = useStageScale(view.fill);
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const { pos, walking } = useWalkers(p.journeys, p.runKey, p.animate);
  useWalkSound(!!p.steps && p.animate, walking);
  const [menu, setMenu] = useState(false);

  const nativeAt = useCallback((cx: number, cy: number) => toNative(cx, cy, ref.current!.getBoundingClientRect()), []);
  const stops = BOARD.stops;
  const click = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('[data-hit="ui"]')) return;
    const n = nativeAt(e.clientX, e.clientY);
    const st = hitStop(stops, n.x, n.y);
    if (st) p.onStop(st); else p.onBackground?.();
  };
  const move = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const n = nativeAt(e.clientX, e.clientY);
    setHover(hitStop(stops, n.x, n.y)?.id ?? null);
  };

  return (
    <ScaleCtx.Provider value={s}>
      <div className="backdrop" data-ref="board:backdrop" style={{ ['--s' as string]: s }}>
        <div ref={ref} className="stage" data-ref="board:town" data-scale={s} style={{ width: NATIVE_W * s, height: NATIVE_H * s }} onClick={click} onPointerMove={move} onPointerLeave={() => setHover(null)}>
          <TownLayers p={p} hover={hover} pos={pos} />
          <Hud hud={p.hud} onMenu={() => setMenu((m) => !m)} />
          {p.children}
          <BuildingList onStop={p.onStop} />
        </div>
        {menu && <MenuPop onClose={() => setMenu(false)} items={p.menuItems ?? []} />}
      </div>
    </ScaleCtx.Provider>
  );
}

/** Native width the HUD needs for its items and the MENU button (portrait scales the strip to fill the screen width). */
export function hudNeed(hud: HudItem[]): number {
  const [first, ...rest] = hud;
  return 3 + (first ? textWidth(first.text) + 10 : 0) + rest.reduce((a, h) => a + textWidth(h.text) + 8, 0) + 27 + 8;
}

/** The HUD as its own strip across the top of the screen, as big as the screen width allows. */
export const hudScale = (hud: HudItem[], width: number): number => Math.max(1, Math.min(3, width / Math.max(150, hudNeed(hud))));
export function PortraitHud({ hud, width, onMenu }: { hud: HudItem[]; width: number; onMenu: () => void }) {
  const hs = hudScale(hud, width);
  return (
    <ScaleCtx.Provider value={hs}>
      <div className="phud" data-ref="board:hud-strip" style={{ height: BOARD.hud.h * hs, ['--s' as string]: hs }}>
        <Hud hud={hud} onMenu={onMenu} w={width / hs} />
      </div>
    </ScaleCtx.Provider>
  );
}

/** Whether the board is laid out for a phone held upright (sheets then fill the screen instead of sitting on the stage). */
export const PortraitCtx = createContext(false);

/**
 * Phone held upright: the HUD strip on top, a board you can drag and pinch in the middle, and the centre panel
 * (idle panel or location window, the `dock` rect of the stage) at full screen width underneath.
 */
function PortraitScene(p: SceneProps) {
  const vp = useViewport();
  const mild = useMode() === 'mild';
  const [menu, setMenu] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const { pos, walking } = useWalkers(p.journeys, p.runKey, p.animate);
  useWalkSound(!!p.steps && p.animate, walking);
  const box = useRef<HTMLDivElement>(null);
  const [vs, setVs] = useState<{ v: View; w: number; h: number } | null>(null);
  const cur = useRef(vs);
  cur.current = vs;
  const set = (v: View) => setVs((o) => (o ? { ...o, v } : o));

  const me = p.state.players.find((x) => x.id === p.activePlayer) ?? p.state.players[0];
  const home = BOARD.stops.find((x) => x.id === me?.location);
  // measure the board viewport; keep the same board point in the middle when it changes size (a panel opening below)
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      setVs((o) => {
        if (o && o.w === w && o.h === h) return o;
        if (!o) return { v: startView(home?.x ?? NATIVE_W / 2, home?.y ?? NATIVE_H / 2, w, h, TOP), w, h };
        const c = screenToNative(o.w / 2, o.h / 2, o.v);
        return { v: centreOn(c.x, c.y, o.v.z, w, h, TOP), w, h };
      });
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    window.addEventListener('resize', fit);
    return () => { ro?.disconnect(); window.removeEventListener('resize', fit); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // gestures: one finger drags, two pinch, a press that barely moves is a tap on a building
  const ptrs = useRef(new Map<number, { x: number; y: number; sx: number; sy: number }>());
  const gest = useRef({ moved: false, multi: false });
  // momentum: smoothed drag velocity (px/ms) and the running glide
  const vel = useRef({ vx: 0, vy: 0, t: 0 });
  const glide = useRef(0);
  const stopGlide = () => { if (glide.current) cancelAnimationFrame(glide.current); glide.current = 0; };
  useEffect(() => stopGlide, []);
  const startGlide = (vx0: number, vy0: number) => {
    stopGlide();
    let vx = vx0, vy = vy0, last = performance.now();
    const tick = (now: number) => {
      const st = cur.current;
      if (!st) { glide.current = 0; return; }
      const r = flingStep(st.v, vx, vy, Math.min(48, now - last), st.w, st.h, TOP);
      last = now;
      if (!r) { glide.current = 0; return; }
      set(r.v);
      vx = r.vx; vy = r.vy;
      glide.current = vx || vy ? requestAnimationFrame(tick) : 0;
    };
    glide.current = requestAnimationFrame(tick);
  };
  const local = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const two = () => { const [a, b] = [...ptrs.current.values()]; return { mx: (a!.x + b!.x) / 2, my: (a!.y + b!.y) / 2, d: Math.hypot(a!.x - b!.x, a!.y - b!.y) }; };
  const down = (e: React.PointerEvent) => {
    if (!cur.current) return;
    stopGlide();
    vel.current = { vx: 0, vy: 0, t: performance.now() };
    const q = local(e);
    box.current?.setPointerCapture?.(e.pointerId);
    ptrs.current.set(e.pointerId, { ...q, sx: q.x, sy: q.y });
    if (ptrs.current.size === 1) gest.current = { moved: false, multi: false };
    else gest.current.multi = true;
  };
  const move = (e: React.PointerEvent) => {
    const st = cur.current;
    if (!st) return;
    const q = local(e);
    const pt = ptrs.current.get(e.pointerId);
    if (!pt) {
      if (e.pointerType !== 'touch') { const n = screenToNative(q.x, q.y, st.v); setHover(hitStop(BOARD.stops, n.x, n.y)?.id ?? null); }
      return;
    }
    if (ptrs.current.size >= 2) {
      const before = two();
      pt.x = q.x; pt.y = q.y;
      const after = two();
      if (before.d > 0) {
        const z = zoomAt(st.v, st.v.z * (after.d / before.d), before.mx, before.my, st.w, st.h, TOP);
        set(clampView({ z: z.z, px: z.px + after.mx - before.mx, py: z.py + after.my - before.my }, st.w, st.h, EDGE_SLACK, TOP));
      }
      return;
    }
    const dx = q.x - pt.x, dy = q.y - pt.y;
    pt.x = q.x; pt.y = q.y;
    { // smoothed velocity for the release fling
      const now = performance.now(), dt = Math.max(1, now - vel.current.t), a = 0.6;
      vel.current = { vx: a * (dx / dt) + (1 - a) * vel.current.vx, vy: a * (dy / dt) + (1 - a) * vel.current.vy, t: now };
    }
    if (!gest.current.moved && !isTap(q.x - pt.sx, q.y - pt.sy)) gest.current.moved = true;
    if (gest.current.moved || gest.current.multi) set(clampView({ ...st.v, px: st.v.px + dx, py: st.v.py + dy }, st.w, st.h, EDGE_SLACK, TOP));
  };
  const up = (e: React.PointerEvent, cancel = false) => {
    const pt = ptrs.current.get(e.pointerId);
    ptrs.current.delete(e.pointerId);
    const st = cur.current;
    if (!pt || !st || cancel || ptrs.current.size > 0) return;
    if (gest.current.moved && !gest.current.multi) {
      const held = performance.now() - vel.current.t > FLING_HOLD_MS;
      const sp = Math.hypot(vel.current.vx, vel.current.vy);
      if (!held && sp > FLING_MIN) { const f = Math.min(1, FLING_MAX / sp); startGlide(vel.current.vx * f, vel.current.vy * f); }
      return;
    }
    if (gest.current.moved || gest.current.multi) return;
    const q = local(e);
    const n = screenToNative(q.x, q.y, st.v);
    const hit = hitStop(BOARD.stops, n.x, n.y);
    if (hit) p.onStop(hit); else p.onBackground?.();
  };
  // mouse wheel / trackpad pinch zooms about the pointer
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      const st = cur.current;
      if (!st) return;
      e.preventDefault();
      stopGlide();
      const q = local(e);
      set(zoomAt(st.v, st.v.z * Math.exp(-e.deltaY * 0.002), q.x, q.y, st.w, st.h, TOP));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const zoomBy = (f: number) => { stopGlide(); const st = cur.current; if (st) set(zoomAt(st.v, st.v.z * f, st.w / 2, st.h / 2, st.w, st.h, TOP)); };
  const findMe = () => {
    stopGlide();
    const st = cur.current;
    const at = (me && pos[me.id]) ?? (home ? [home.x, home.y] : undefined);
    if (st && at) set(centreOn(at[0], at[1], st.v.z, st.w, st.h, TOP));
  };

  const z = vs?.v.z ?? 1;
  const d = p.dock ? vp.w / p.dock.w : vp.w / NATIVE_W;
  const dockH = p.dock ? Math.round(p.dock.h * d) : 0;
  return (
    <PortraitCtx.Provider value>
      <div className="backdrop pmode" data-ref="board:backdrop" style={{ ['--s' as string]: z, ['--phud-h' as string]: `${BOARD.hud.h * hudScale(p.hud, vp.w)}px` }}>
        <PortraitHud hud={p.hud} width={vp.w} onMenu={() => setMenu((m) => !m)} />
        <div className="pview-wrap">
          <div ref={box} className="pview" data-ref="board:viewport" data-zoom={z.toFixed(3)}
            onPointerDown={down} onPointerMove={move} onPointerUp={(e) => up(e)} onPointerCancel={(e) => up(e, true)} onPointerLeave={() => setHover(null)}>
            {vs && (
              <ScaleCtx.Provider value={z}>
                <div className="stage pstage" data-ref="board:town" data-scale={z} style={{ left: vs.v.px, top: vs.v.py, width: NATIVE_W * z, height: NATIVE_H * z, ['--s' as string]: z }}>
                  <TownLayers p={p} hover={hover} pos={pos} />
                </div>
              </ScaleCtx.Provider>
            )}
            <BuildingList onStop={p.onStop} />
          </div>
        </div>
        <div className="pbar" data-ref="panel:zoom">
          <RotateHint />
          <span className="pbar-fill" />
          <button type="button" className="zbtn fit" data-ref="button:zoom-me" aria-label="Centre on my pawn" onClick={findMe}>ME</button>
          <button type="button" className="zbtn" data-ref="button:zoom-out" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.5)}>−</button>
          <button type="button" className="zbtn" data-ref="button:zoom-in" aria-label="Zoom in" onClick={() => zoomBy(1.5)}>+</button>
        </div>
        <ScaleCtx.Provider value={d}>
          <div className="pdock" data-ref="board:dock" style={{ height: dockH, ['--s' as string]: d }}>
            <div className="pdock-layer" style={p.dock ? { left: -p.dock.x * d, top: -p.dock.y * d, width: NATIVE_W * d, height: NATIVE_H * d } : { width: 0, height: 0 }}>
              {p.dock && <img className="art" alt="" draggable={false} src={boardImage(BOARD, mild)} />}
              {p.children}
            </div>
          </div>
        </ScaleCtx.Provider>
        {menu && <MenuPop onClose={() => setMenu(false)} items={p.menuItems ?? []} />}
      </div>
    </PortraitCtx.Provider>
  );
}

export function Hud({ hud, onMenu, w }: { hud: HudItem[]; onMenu: () => void; w?: number }) {
  const s = useScale();
  const r = { ...BOARD.hud, w: w ?? BOARD.hud.w };
  const mw = 27, rightEdge = r.w - mw - 6;
  // first item at the left, the rest right-aligned before the MENU button
  const [first, ...rest] = hud;
  let x = rightEdge;
  const placed = [...rest].reverse().map((h) => { x -= textWidth(h.text); const at = x; x -= 8; return { h, at }; }).reverse();
  return (
    <div className="hud" data-ref="hud" style={{ ...rectStyle(r, s), overflow: 'hidden' }}>
      {first && <div style={{ position: 'absolute', left: 3 * s, top: 2 * s }}><PixelText text={first.text} color={first.color ?? COL.neon4} dataRef="hud:player" /></div>}
      {placed.map(({ h, at }, i) => <div key={i} style={{ position: 'absolute', left: at * s, top: 2 * s }}><PixelText text={h.text} color={h.color ?? COL.stone3} dataRef={`hud:${h.text.split(/[ :$]/)[0]?.toLowerCase() || i}`} /></div>)}
      <button type="button" data-hit="ui" data-ref="button:menu" className="pbtn" aria-label="Menu" onClick={(e) => { e.stopPropagation(); onMenu(); }}
        style={{ position: 'absolute', left: (r.w - mw - 2) * s, top: 1 * s, width: mw * s, height: (r.h - 3) * s }}>
        <PixelText text="MENU" font="F5" color={COL.gold6} />
      </button>
    </div>
  );
}

export function MenuPop({ onClose, items }: { onClose: () => void; items: MenuItem[] }) {
  const view = useView();
  const mode = useMode();
  const api = useContext(MenuCtx);
  return (
    <div className="menupop" data-ref="panel:menu" role="dialog" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
      {api.setMode && (
        <div className="seg" role="group" data-ref="toggle:text-mode-board">
          {(['spicy', 'mild'] as const).map((m) => <button key={m} type="button" data-ref={`option:${m}`} aria-pressed={mode === m} className={mode === m ? 'on' : ''} onClick={() => api.setMode!(m)}>{m === 'spicy' ? 'Spicy' : 'Mild'}</button>)}
        </div>
      )}
      <SoundControls />
      <button type="button" className="btn ghost" data-ref="button:text-mode" aria-pressed={view.text} onClick={() => { setView({ text: !view.text }); onClose(); }}>Text mode (plain screens)</button>
      <button type="button" className="btn ghost" data-ref="button:fill-screen" aria-pressed={view.fill} onClick={() => setView({ fill: !view.fill })}>Fill screen: {view.fill ? 'on' : 'off'}</button>
      {items.map((a) => <button key={a.ref} type="button" className="btn ghost" data-ref={a.ref} onClick={() => { onClose(); a.run(); }}>{a.label}</button>)}
      {api.actions.map((a) => <button key={a.ref} type="button" className="btn ghost" data-ref={a.ref} onClick={() => { onClose(); a.run(); }}>{a.label}</button>)}
      <button type="button" className="btn ghost" data-ref="button:close-menu" onClick={onClose}>Close</button>
    </div>
  );
}

/** A pixel-styled button: gold bevel, short pixel text. */
export function PButton({ label, dataRef, onClick, rect, disabled, on, kind, font = 'F7' }: { label: string; dataRef: string; onClick: () => void; rect: Rect; disabled?: boolean; on?: boolean; kind?: 'go'; font?: FontId }) {
  const s = useScale();
  return (
    <button type="button" data-hit="ui" data-ref={dataRef} className={`pbtn${on ? ' on' : ''}${kind ? ' ' + kind : ''}`} disabled={disabled} aria-label={label}
      onClick={(e) => { e.stopPropagation(); onClick(); }} style={rectStyle(rect, s)}>
      <PixelText text={label} font={font} color={kind === 'go' ? COL.neon5 : COL.gold7} />
    </button>
  );
}
