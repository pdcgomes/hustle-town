import { RotateHint } from './RotateHint';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { GameState } from '@hustle/engine';
import { useMode, MenuCtx } from '../ui';
import { setView, useView } from '../view';
import { BOARD, boardImage, clockImage, type Rect, type Stop } from './data';
import { hitStop } from './hit';
import { COL, PixelText, ScaleCtx, useScale } from './Pix';
import { textWidth, type FontId } from './pixfont';
import { Token } from './Token';
import { useStageScale, useWalkers } from './hooks';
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
  /** Extra entries for the MENU popover (e.g. the room's chat and host tools online). */
  menuItems?: MenuItem[];
}

/** The scaled stage: backdrop, board art, tokens, HUD, and whatever overlays the screen puts on top. */
export function Scene(p: SceneProps) {
  const view = useView();
  const mode = useMode();
  const s = useStageScale(view.fill);
  const mild = mode === 'mild';
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const { pos } = useWalkers(p.journeys, p.runKey, p.animate);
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
  useEffect(() => { /* keep hover honest when the overlay changes */ }, [p.selected]);

  const outline = (id: string | null | undefined, cls: string) => {
    const st = stops.find((x) => x.id === id);
    return st ? <div key={cls} className={`hitbox ${cls}`} style={rectStyle(st.hit, s)} /> : null;
  };
  // pawns sharing a stop fan out a little
  const slot = useMemo(() => {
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

  return (
    <ScaleCtx.Provider value={s}>
      <div className="backdrop" data-ref="board:backdrop" style={{ ['--s' as string]: s }}>
        <div ref={ref} className="stage" data-ref="board:town" data-scale={s} style={{ width: NATIVE_W * s, height: NATIVE_H * s }} onClick={click} onPointerMove={move} onPointerLeave={() => setHover(null)}>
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
            return st ? <div key={`${b.stop}${b.n}`} className="badge" data-ref={`badge:${b.stop} step:${b.n}`} style={{ left: (st.x + 3 + (b.n - 1) * 0) * s, top: (st.y - 9) * s }}><PixelText text={String(b.n)} color="#14081c" shadow="#ffe27a" /></div> : null;
          })}
          {p.state.players.map((pl, i) => {
            const at = pos[pl.id] ?? [stops.find((x) => x.id === pl.location)?.x ?? 0, stops.find((x) => x.id === pl.location)?.y ?? 0];
            const off = slot[pl.id] ?? [0, 0];
            return <Token key={pl.id} index={i} x={at[0] + off[0]} y={at[1] + off[1]} active={pl.id === p.activePlayer} dataRef={`token:${pl.id}`} label={pl.name} />;
          })}
          <Hud hud={p.hud} onMenu={() => setMenu((m) => !m)} />
          {p.children}
          {/* keyboard / screen-reader access to the buildings: the pointer path above does the real hit-testing */}
          <ul className="sr-only" data-ref="list:buildings">
            {stops.map((st) => <li key={st.id}><button type="button" data-ref={`button:building ${st.id}`} data-hit="ui" onClick={(e) => { e.stopPropagation(); p.onStop(st); }}>{st.id}</button></li>)}
          </ul>
        </div>
        {menu && <MenuPop onClose={() => setMenu(false)} items={p.menuItems ?? []} />}
        <RotateHint />
      </div>
    </ScaleCtx.Provider>
  );
}

export function Hud({ hud, onMenu }: { hud: HudItem[]; onMenu: () => void }) {
  const s = useScale();
  const r = BOARD.hud;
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
