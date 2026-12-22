import { Ambient } from './Ambient';
import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { GameState } from '@hustle/engine';
import { Btn, useMode, MenuCtx } from '../ui';
import { useView } from '../view';
import { BOARD, TALL, boardImage, clockImage, type Rect, type Stop } from './data';
import { hitStop } from './hit';
import { COL, PixelText, ScaleCtx, useScale } from './Pix';
import { textWidth, type FontId } from './pixfont';
import { Token } from './Token';
import { POP_MS, type Pop } from './pops';
import { OptionsList } from '../screens/Options';
import { Ico } from './art';
import { useWalkSound } from '../audio/hooks';
import { usePortraitPhone, useStageScale, useTown, useViewport, useWalkers } from './hooks';
import { FLING_HOLD_MS, FLING_MAX, FLING_MIN, clampView, fitView, flingStep, isTap, minZoom, screenToNative, split, zoomAt, type View } from './panzoom';
import { NATIVE_H, NATIVE_W, toNative } from './scale';
import { useContext } from 'react';
import type { Pt } from './path';

export const rectStyle = (r: Rect, s: number): CSSProperties => ({ position: 'absolute', left: r.x * s, top: r.y * s, width: r.w * s, height: r.h * s });

export interface HudItem { text: string; color?: string }
export interface MenuItem { ref: string; icon?: string; label: string; run: () => void }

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
  /** The longest the walk may take: a busy week is walked faster. */
  walkMs?: number;
  /** What pops up over each pawn on its way (the week report). */
  pops?: Record<string, Pop[]>;
  /** Footsteps while the pawns walk (off while something covers the board). */
  steps?: boolean;
  /** Extra entries for the MENU popover (e.g. the room's chat and host tools online). */
  menuItems?: MenuItem[];
}

/** The scaled stage: backdrop, board art, tokens, HUD, and whatever overlays the screen puts on top. A phone held upright gets the tall town instead, with the panels under it. */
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

/** What each stop brought, rising off the pawn that got there; pops at the same spot stack instead of covering each other. */
function Pops({ p, pos, slot, sinceMs, width }: { p: SceneProps; pos: Record<string, Pt>; slot: Record<string, [number, number]>; sinceMs: (d: number) => number; width: number }) {
  const s = useScale();
  if (!p.pops) return null;
  const up: { x: number; y: number; w: number }[] = [];
  return p.state.players.flatMap((pl) => (p.pops![pl.id] ?? []).map((pop, k) => {
    const ms = sinceMs(pop.d), at = pos[pl.id];
    if (!at || ms < 0 || ms > POP_MS) return null;
    const w = textWidth(pop.text) + 4;
    const x = Math.round(Math.max(1, Math.min(width - w - 1, at[0] + (slot[pl.id]?.[0] ?? 0) - w / 2)));
    let y = Math.round(at[1] - 24 - ms / 110);
    while (up.some((q) => Math.abs(q.y - y) < 11 && x < q.x + q.w + 2 && q.x < x + w + 2)) y -= 1;
    y = Math.max(1, y);
    up.push({ x, y, w });
    return <div key={`${pl.id}${k}`} className="pop" data-ref={`pop:${pl.id}`} style={{ left: x * s, top: y * s, padding: `${s}px ${2 * s}px` }}><PixelText text={pop.text} color={pop.good ? COL.green2 : COL.coral3} /></div>;
  }));
}

/** Everything drawn on the town in native coordinates (art, clock, route, outlines, badges, pawns), at the current ScaleCtx. */
function TownLayers({ p, hover, pos, sinceMs }: { p: SceneProps; hover: string | null; pos: Record<string, Pt>; sinceMs: (d: number) => number }) {
  const s = useScale();
  const mild = useMode() === 'mild';
  const town = useTown();
  const stops = town.stops;
  const slot = useSlots(p);
  const outline = (id: string | null | undefined, cls: string) => {
    const st = stops.find((x) => x.id === id);
    return st ? <div key={cls} className={`hitbox ${cls}`} style={rectStyle(st.hit, s)} /> : null;
  };
  return (
    <>
      <img className="art" data-ref="board:art" alt="" draggable={false} src={boardImage(town, mild)} />
      <Ambient town={town} />
      {town.clock && clockImage(p.state.week) && <img className="art clockart" data-ref="board:clock" alt={`Week ${p.state.week}`} draggable={false} src={clockImage(p.state.week)} style={rectStyle(town.clock, s)} />}
      {p.route && p.route.length > 1 && (
        <svg className="route" data-ref="board:route" viewBox={`0 0 ${town.size[0]} ${town.size[1]}`} shapeRendering="crispEdges">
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
      <Pops p={p} pos={pos} slot={slot} sinceMs={sinceMs} width={town.size[0]} />
    </>
  );
}

/** Keyboard / screen-reader access to the buildings: the pointer path does the real hit-testing. */
function BuildingList({ onStop }: { onStop: (s: Stop) => void }) {
  return (
    <ul className="sr-only" data-ref="list:buildings">
      {useTown().stops.map((st) => <li key={st.id}><button type="button" data-ref={`button:building ${st.id}`} data-hit="ui" onClick={(e) => { e.stopPropagation(); onStop(st); }}>{st.id}</button></li>)}
    </ul>
  );
}

function LandscapeScene(p: SceneProps) {
  const view = useView();
  const s = useStageScale(view.fill);
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const { pos, walking, sinceMs } = useWalkers(p.journeys, p.runKey, p.animate, p.walkMs, p.pops ? POP_MS : 0);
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
          <TownLayers p={p} hover={hover} pos={pos} sinceMs={sinceMs} />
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
/** Phone held upright: where a location's room is drawn (over the park) and its scale. */
export const RoomCtx = createContext<{ el: HTMLElement | null; s: number }>({ el: null, s: 1 });
/** The idle panel's own rect with a hair of margin: at full screen width it sets the scale of the panel under the tall town. */
export const IDLE_FRAME: Rect = { x: BOARD.idle.x - 2, y: BOARD.idle.y - 2, w: BOARD.idle.w + 4, h: BOARD.idle.h + 3 };

/**
 * Phone held upright: the HUD strip, the whole town (pinch for a closer look), and a panel underneath.
 * A location's room opens over the park in the middle; its menu, or the idle panel, fills the panel.
 */
function PortraitScene(p: SceneProps) {
  const vp = useViewport();
  const [menu, setMenu] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const { pos, walking, sinceMs } = useWalkers(p.journeys, p.runKey, p.animate, p.walkMs, p.pops ? POP_MS : 0);
  useWalkSound(!!p.steps && p.animate, walking);
  const F = TALL.safe;
  const hudH = BOARD.hud.h * hudScale(p.hud, vp.w);
  const { map: vh, dock: dockH } = split(vp.w, vp.h - hudH, F, IDLE_FRAME);
  const w = vp.w;
  const fit = minZoom(w, vh, F);
  const box = useRef<HTMLDivElement>(null);
  /** null: the whole town. Anything else is a closer look the player pinched into. */
  const [look, setLook] = useState<View | null>(null);
  const inRoom = !!p.selected;
  useEffect(() => { if (inRoom) setLook(null); }, [inRoom]);
  const v = look && !inRoom ? clampView(look, w, vh, F) : fitView(w, vh, F);
  const cur = useRef({ v, w, vh, inRoom });
  cur.current = { v, w, vh, inRoom };
  const set = (n: View) => { cur.current.v = n; setLook(n.z > minZoom(cur.current.w, cur.current.vh, F) * 1.01 ? n : null); };

  // gestures: a press that barely moves is a tap on a building; two fingers pinch; one drags once zoomed in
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
      const r = st.inRoom ? null : flingStep(st.v, vx, vy, Math.min(48, now - last), st.w, st.vh, F);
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
    if ((e.target as HTMLElement).closest('[data-hit="ui"]')) return;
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
    const q = local(e);
    const pt = ptrs.current.get(e.pointerId);
    if (!pt) {
      if (e.pointerType !== 'touch') { const n = screenToNative(q.x, q.y, st.v); setHover(hitStop(TALL.stops, n.x, n.y)?.id ?? null); }
      return;
    }
    if (ptrs.current.size >= 2) {
      const before = two();
      pt.x = q.x; pt.y = q.y;
      const after = two();
      if (before.d > 0 && !st.inRoom) {
        const z = zoomAt(st.v, st.v.z * (after.d / before.d), before.mx, before.my, st.w, st.vh, F);
        set(clampView({ z: z.z, px: z.px + after.mx - before.mx, py: z.py + after.my - before.my }, st.w, st.vh, F));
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
    if (!st.inRoom && (gest.current.moved || gest.current.multi)) set(clampView({ ...st.v, px: st.v.px + dx, py: st.v.py + dy }, st.w, st.vh, F));
  };
  const up = (e: React.PointerEvent, cancel = false) => {
    const pt = ptrs.current.get(e.pointerId);
    ptrs.current.delete(e.pointerId);
    const st = cur.current;
    if (!pt || cancel || ptrs.current.size > 0) return;
    if (gest.current.moved && !gest.current.multi) {
      const held = performance.now() - vel.current.t > FLING_HOLD_MS;
      const sp = Math.hypot(vel.current.vx, vel.current.vy);
      if (!held && sp > FLING_MIN) { const f = Math.min(1, FLING_MAX / sp); startGlide(vel.current.vx * f, vel.current.vy * f); }
      return;
    }
    if (gest.current.moved || gest.current.multi) return;
    const q = local(e);
    const n = screenToNative(q.x, q.y, st.v);
    const hit = hitStop(TALL.stops, n.x, n.y);
    if (hit) p.onStop(hit); else p.onBackground?.();
  };
  // mouse wheel / trackpad pinch zooms about the pointer
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      const st = cur.current;
      e.preventDefault();
      if (st.inRoom) return;
      stopGlide();
      const q = local(e);
      set(zoomAt(st.v, st.v.z * Math.exp(-e.deltaY * 0.002), q.x, q.y, st.w, st.vh, F));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const R = TALL.room, home = fitView(w, vh, F);
  const room = useMemo(() => ({ el: slot, s: fit }), [slot, fit]);
  return (
    <PortraitCtx.Provider value>
      <RoomCtx.Provider value={room}>
        <div className="backdrop pmode" data-ref="board:backdrop" style={{ ['--s' as string]: v.z, ['--phud-h' as string]: `${hudH}px` }}>
          <PortraitHud hud={p.hud} width={vp.w} onMenu={() => setMenu((m) => !m)} />
          <div className="pview-wrap">
            <div ref={box} className={`pview${look && !inRoom ? ' close' : ''}`} data-ref="board:viewport" data-zoom={v.z.toFixed(3)}
              onPointerDown={down} onPointerMove={move} onPointerUp={(e) => up(e)} onPointerCancel={(e) => up(e, true)} onPointerLeave={() => setHover(null)}>
              <ScaleCtx.Provider value={v.z}>
                <div className="stage pstage" data-ref="board:town" data-scale={v.z} style={{ left: v.px, top: v.py, width: TALL.size[0] * v.z, height: TALL.size[1] * v.z, ['--s' as string]: v.z }}>
                  <TownLayers p={p} hover={hover} pos={pos} sinceMs={sinceMs} />
                </div>
              </ScaleCtx.Provider>
              <div ref={setSlot} className="proom-slot" data-hit="ui" style={{ left: home.px + R.x * fit, top: home.py + R.y * fit, width: R.w * fit, height: R.h * fit, ['--s' as string]: fit, ['--a' as string]: fit }} />
              {look && !inRoom && <button type="button" className="zbtn fit" data-hit="ui" data-ref="button:whole-town" onClick={() => { stopGlide(); setLook(null); }}>Whole town</button>}
              <BuildingList onStop={p.onStop} />
            </div>
          </div>
          <ScaleCtx.Provider value={vp.w / IDLE_FRAME.w}>
            <div className="pdock" data-ref="board:dock" style={{ height: dockH, ['--s' as string]: vp.w / IDLE_FRAME.w }}>{p.children}</div>
          </ScaleCtx.Provider>
          {menu && <MenuPop onClose={() => setMenu(false)} items={p.menuItems ?? []} />}
        </div>
      </RoomCtx.Provider>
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
    <div className="hud" data-ref="hud" style={rectStyle(r, s)}>
      {first && <div style={{ position: 'absolute', left: 3 * s, top: 2 * s }}><PixelText text={first.text} color={first.color ?? COL.neon4} dataRef="hud:player" /></div>}
      {placed.map(({ h, at }, i) => <div key={i} style={{ position: 'absolute', left: at * s, top: 2 * s }}><PixelText text={h.text} color={h.color ?? COL.stone3} dataRef={`hud:${h.text.split(/[ :$]/)[0]?.toLowerCase() || i}`} /></div>)}
      <button type="button" data-hit="ui" data-ref="button:menu" className="pbtn menubtn" aria-label="Menu" onClick={(e) => { e.stopPropagation(); onMenu(); }}
        style={{ position: 'absolute', left: (r.w - mw - 2) * s, top: 1 * s, width: mw * s, height: 9 * s, padding: 0, paddingTop: 2 * s, alignItems: 'flex-start' }}>{/* 1 px border, 1 px air, 5 px caps, 1 px air, 1 px border */}
        <PixelText text="MENU" font="F5" color={COL.gold6} />
      </button>
    </div>
  );
}

/** The MENU popover: this device's options on one side, where to go on the other. */
export function MenuPop({ onClose, items }: { onClose: () => void; items: MenuItem[] }) {
  const api = useContext(MenuCtx);
  return (
    <div className="menupop" data-ref="panel:menu" role="dialog" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
      <div className="menubar"><h2>Menu</h2><Btn dataRef="button:close-menu" onClick={onClose}>Close</Btn></div>
      <OptionsList onPlain={onClose} />
      <div className="menuacts" data-ref="panel:menu-actions">
        {[...items, ...api.actions].map((a) => <Btn key={a.ref} dataRef={a.ref} onClick={() => { onClose(); a.run(); }}>{a.icon && <Ico n={a.icon} />}{a.label}</Btn>)}
      </div>
    </div>
  );
}

/** A pixel-styled button: gold bevel, short pixel text. */
export function PButton({ label, dataRef, onClick, rect, disabled, on, kind, lit, font = 'F7' }: { lit?: boolean; label: string; dataRef: string; onClick: () => void; rect: Rect; disabled?: boolean; on?: boolean; kind?: 'go'; font?: FontId }) {
  const s = useScale();
  return (
    <button type="button" data-hit="ui" data-ref={dataRef} className={`pbtn${on ? ' on' : ''}${kind ? ' ' + kind : ''}${lit ? ' lit' : ''}`} disabled={disabled} aria-label={label}
      onClick={(e) => { e.stopPropagation(); onClick(); }} style={{ ...rectStyle(rect, s), paddingTop: font === 'F7' ? s : 0 }}>
      <PixelText text={label} font={font} color={lit ? '#ffffff' : kind === 'go' ? COL.neon5 : COL.gold7} />
    </button>
  );
}

export interface RowBtn { label: string; dataRef: string; onClick: () => void; disabled?: boolean; on?: boolean; kind?: 'go'; lit?: boolean }
/** Phone held upright: a row of thumb-sized buttons across the panel, each as wide as its word needs. */
export function PRow({ btns }: { btns: RowBtn[] }) {
  const s = useScale();
  return (
    <div className="prow">
      {btns.map((b) => (
        <button key={b.dataRef} type="button" data-hit="ui" data-ref={b.dataRef} className={`pbtn${b.on ? ' on' : ''}${b.kind ? ' ' + b.kind : ''}${b.lit ? ' lit' : ''}`} disabled={b.disabled} aria-label={b.label}
          onClick={(e) => { e.stopPropagation(); b.onClick(); }} style={{ flex: `${textWidth(b.label, 'F5') + 9} 1 0` }}>
          <PixelText text={b.label} font="F5" color={b.lit ? '#ffffff' : b.kind === 'go' ? COL.neon5 : COL.gold7} />
        </button>
      ))}
    </div>
  );
}
