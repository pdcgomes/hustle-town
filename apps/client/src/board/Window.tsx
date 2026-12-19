import { useEffect, useMemo, useRef, useState } from 'react';
import { priority } from '@hustle/engine';
import type { GameState, PlanPreview, PlanStep, PlayerState } from '@hustle/engine';
import { content as C } from '@hustle/content';
import { Option } from '../screens/Plan';
import { placeMenu, GROUPS, type Cand } from '../planning';
import { IX, cfg, locName, money, playerName, stepLabel, tx, whyText, t } from '../text';
import { bark } from '../story';
import { useMode } from '../ui';
import { BOARD, boardImage, keeperFrame, vignetteOf, type Rect, type Stop } from './data';
import { PixelText, useScale } from './Pix';
import { PButton, rectStyle } from './Scene';
import { PLAYER_COLOURS, Token } from './Token';
import { prefersReducedMotion } from './hooks';

const sub = (parent: Rect, r: Rect): Rect => ({ x: r.x - parent.x, y: r.y - parent.y, w: r.w, h: r.h });

/** Keeper portrait: still, talking (mouth1/mouth2) for a moment after it opens, and blinking now and then. Missing frames fall back to the still, or to an initial. */
function Portrait({ loc, name, talkKey, rect }: { loc: string; name: string; talkKey: string; rect: Rect }) {
  const s = useScale();
  const [frame, setFrame] = useState<'portrait' | 'mouth1' | 'mouth2' | 'blink'>('portrait');
  useEffect(() => {
    if (prefersReducedMotion() || !keeperFrame(loc, 'mouth1')) { setFrame('portrait'); return; }
    let n = 0;
    const talk = setInterval(() => { n++; setFrame(n > 14 ? 'portrait' : n % 2 ? 'mouth1' : 'mouth2'); if (n > 14) clearInterval(talk); }, 150);
    return () => clearInterval(talk);
  }, [loc, talkKey]);
  useEffect(() => {
    if (prefersReducedMotion() || !keeperFrame(loc, 'blink')) return;
    const b = setInterval(() => { setFrame((f) => (f === 'portrait' ? 'blink' : f)); setTimeout(() => setFrame((f) => (f === 'blink' ? 'portrait' : f)), 140); }, 3200);
    return () => clearInterval(b);
  }, [loc]);
  const src = keeperFrame(loc, frame) ?? keeperFrame(loc, 'portrait');
  return (
    <div className="portrait" data-ref={`portrait:${loc}`} style={rectStyle(rect, s)}>
      {src ? <img src={src} alt={name} draggable={false} /> : <div className="noportrait" data-ref="portrait:placeholder"><Token index={2} x={4.5} y={10} dataRef="token:keeper" label={name} /></div>}
    </div>
  );
}

function Vignette({ stop, rect }: { stop: Stop; rect: Rect }) {
  const s = useScale();
  const mild = useMode() === 'mild';
  const src = vignetteOf(stop.id);
  const h = stop.hit;
  // no vignette yet: a crop of the building from the board itself
  const cx = h.x + h.w / 2 - rect.w / 2, cy = h.y + h.h / 2 - rect.h / 2;
  return (
    <div className="vignette" data-ref={`vignette:${stop.id}`} style={{ ...rectStyle(rect, s), ...(src ? {} : { backgroundImage: `url(${boardImage(BOARD, mild)})`, backgroundSize: `${BOARD.size[0] * s}px ${BOARD.size[1] * s}px`, backgroundPosition: `${-cx * s}px ${-cy * s}px` }) }}>
      {src && <img src={src} alt="" draggable={false} />}
    </div>
  );
}

export interface PlaceProps {
  state: GameState; me: PlayerState; plan: PlanStep[]; pv: PlanPreview; stop: Stop;
  setPlan: (p: PlanStep[]) => void; onClose: () => void; onSheet: (tab: 'mischief') => void;
}

/** The location window in the centre of the board: title, vignette, keeper, speech bubble and the actions here. */
export function LocationWindow({ state, me, plan, pv, stop, setPlan, onClose, onSheet }: PlaceProps) {
  const s = useScale();
  const mode = useMode();
  const W = BOARD.window;
  const loc = IX.loc.get(stop.id);
  const menu = useMemo(() => placeMenu(state, me.id, plan, pv, stop.id), [state, me.id, plan, pv, stop.id]);
  const names = (id: string) => playerName(state, id);
  const [line, setLine] = useState(0);
  useEffect(() => { setLine(0); }, [stop.id]);
  const greetings = loc?.keeper.greeting ?? [];
  const greet = greetings.length ? tx(greetings[(state.week + line) % greetings.length], mode) : '';
  const name = locName(stop.id, mode);
  const keeper = loc ? tx(loc.keeper.name, mode) : '';
  const add = (c: Cand) => (st: PlanStep) => setPlan(menu.here ? [...plan, st] : [...plan, { do: 'go', to: stop.id }, st]);
  const groups = GROUPS.filter(([g]) => g !== 'go' && g !== 'mischief');
  const closed = !!menu.go?.fail;

  return (
    <div className="bwin" data-ref={`window:location ${stop.id}`} role="dialog" aria-label={name} style={rectStyle(W, s)} onClick={(e) => e.stopPropagation()}>
      <div className="bwin-title" data-ref="panel:title" style={rectStyle(sub(W, W.title), s)}>
        <PixelText text={name} color="#ffe27a" />
        {loc?.tagline && <span className="tag-line">{tx(loc.tagline, mode)}</span>}
      </div>
      <div style={{ position: 'absolute', left: -W.x * s, top: -W.y * s }}>
        <Vignette stop={stop} rect={W.vignette} />
        <Portrait loc={stop.id} name={keeper || name} talkKey={`${stop.id}:${line}`} rect={W.portrait} />
      </div>
      <div className="bubble" data-ref={`bubble:${stop.id}`} style={rectStyle(sub(W, W.bubble), s)} onClick={() => setLine((l) => l + 1)}>
        {keeper && <b>{keeper}: </b>}{greet || (loc ? tx(loc.blurb, mode) : '')}
      </div>
      <div className="bmenu" data-ref="panel:actions" style={rectStyle(sub(W, W.menu), s)}>
        {menu.go && (
          <div className={`opt${menu.go.fail ? ' warnrow' : ''}`} data-ref={`option:go to:${stop.id}`}>
            <button type="button" className="btn ghost opt-btn" data-ref={`button:add go to:${stop.id}`} onClick={() => setPlan([...plan, menu.go!.step])}>
              <span>{stepLabel(menu.go.step, mode, names)}</span>
              <span className="small muted">{menu.go.hours}h{menu.go.fail ? ` · ${whyText(menu.go.fail).toLowerCase()}` : ''}</span>
            </button>
          </div>
        )}
        {menu.here && <p className="small muted" data-ref="line:you-are-here">{t(mode, 'You end the plan here.', 'Your plan ends here.')}</p>}
        {!closed && groups.map(([g, title]) => {
          const list = menu.cands.filter((c) => c.group === g);
          if (!list.length) return null;
          return (
            <div key={g} className="group" data-ref={`group:${g}`}>
              <h3>{title}</h3>
              <ul className="opts">{list.map((c) => <Option key={c.key} c={c} names={names} onAdd={add(c)} />)}</ul>
            </div>
          );
        })}
        {!menu.cands.length && !menu.go && <p className="small muted" data-ref="line:nothing-here">{t(mode, 'Nothing to do here this week.', 'Nothing available here this week.')}</p>}
        <button type="button" className="btn ghost" data-ref="button:mischief" onClick={() => onSheet('mischief')}>{t(mode, 'Mischief…', 'Pranks…')}</button>
      </div>
      <PButton label="DONE" dataRef="button:done" rect={sub(W, W.done)} onClick={onClose} />
    </div>
  );
}

/** The centre of the board when no building is open: week, hours, turn order, headline, Chip's line, and the plan buttons. */
export function IdleWindow({ state, me, pv, plan, offers, onTab, onSubmit, onPreview, previewing, submitLabel }: {
  state: GameState; me: PlayerState; pv: PlanPreview; plan: PlanStep[]; offers: number;
  onTab: (t: 'plan' | 'deals' | 'me' | 'town') => void; onSubmit: () => void; onPreview: () => void; previewing: boolean; submitLabel?: string;
}) {
  const s = useScale();
  const mode = useMode();
  const W = BOARD.window;
  const I = BOARD.idle;
  const order = priority(state, state.week);
  const ev = state.world.active.map((a) => IX.event.get(a.event)).find(Boolean);
  const headline = ev ? tx(ev.headline, mode) : t(mode, 'Nothing is on fire. Yet.', 'A calm week in town. So far.');
  const chip = bark('moved', state, `idle:${me.id}`, mode) ?? bark('game-start', state, 'idle', mode) ?? '';
  const used = pv.hoursUsed, total = me.hours;
  const R = (r: Rect | undefined, d: Rect): Rect => r ?? d;
  const bw = 34, bh = 9, gap = 2;
  const row = W.y + W.h - bh - 2;
  const btn = (i: number): Rect => ({ x: W.x + 3 + i * (bw + gap), y: row, w: bw, h: bh });
  return (
    <div className="bwin idle" data-ref="window:idle" style={rectStyle(W, s)} onClick={(e) => e.stopPropagation()}>
      <div style={{ position: 'absolute', left: -W.x * s, top: -W.y * s }}>
        <div className="idle-row" style={rectStyle(R(I.week, { x: W.x + 3, y: W.y + 3, w: 100, h: 8 }), s)}>
          <PixelText text={`WEEK ${state.week} OF ${cfg.maxWeeks}`} color="#ffe27a" />
          <PixelText text={`${me.name} PLANS`.slice(0, 22)} color={PLAYER_COLOURS[state.players.findIndex((p) => p.id === me.id) % 6]} style={{ marginLeft: 8 * s }} />
        </div>
        <div className="idle-row" data-ref="meter:hours" style={rectStyle(R(I.hours, { x: W.x + 3, y: W.y + 14, w: 200, h: 8 }), s)}>
          <PixelText text="HOURS" />
          <div className="hbar" style={{ width: 120 * s, height: 5 * s, margin: `0 ${3 * s}px` }}><i className={pv.hoursLeft <= 0 ? 'full' : ''} style={{ width: `${Math.min(100, (used * 100) / Math.max(1, total))}%` }} /></div>
          <PixelText text={`${used}/${total}`} color="#7ae8f0" />
          <PixelText text={`CASH ${money(pv.cashAfter)}`.replace('-', '-')} color={pv.cashAfter < 0 ? '#ff8a80' : '#7ae8f0'} style={{ marginLeft: 8 * s }} />
        </div>
        <div className="idle-row" data-ref="list:turn-order" style={rectStyle(R(I.turn, { x: W.x + 3, y: W.y + 24, w: 200, h: 12 }), s)}>
          <PixelText text="TURN" />
          {order.map((p) => {
            const i = state.players.findIndex((q) => q.id === p.id);
            return (
              <span key={p.id} className={`turn${p.id === me.id ? ' me' : ''}`} data-ref={`turn:${p.id}`} style={{ width: 11 * s, height: 12 * s, marginLeft: 3 * s, position: 'relative' }}>
                <Token index={i} x={5.5} y={11} dataRef={`turn-token:${p.id}`} label={p.name} />
              </span>
            );
          })}
        </div>
        <div className="idle-text" data-ref="line:headline" style={rectStyle(R(I.headline, { x: W.x + 3, y: W.y + 36, w: 200, h: 10 }), s)}><b>{t(mode, 'HEADLINE', 'NEWS')}</b> {headline}</div>
        <div className="idle-text" data-ref="bark:chip" style={rectStyle(R(I.chip, { x: W.x + 3, y: W.y + 46, w: 200, h: 10 }), s)}><b>CHIP</b> {chip}</div>
        <PButton label={`PLAN ${plan.length}`} dataRef="button:plan" rect={btn(0)} onClick={() => onTab('plan')} />
        <PButton label={offers ? `DEALS ${offers}` : 'DEALS'} dataRef="button:deals" rect={btn(1)} onClick={() => onTab('deals')} />
        <PButton label="ME" dataRef="button:me" rect={btn(2)} onClick={() => onTab('me')} />
        <PButton label="TOWN" dataRef="button:town" rect={btn(3)} onClick={() => onTab('town')} />
        <PButton label="WALK" dataRef="button:preview-walk" rect={btn(4)} on={previewing} disabled={plan.length === 0} onClick={onPreview} />
        <PButton label={submitLabel ?? (plan.length ? 'LOCK IN' : 'SKIP')} dataRef="button:lock-in" kind="go" rect={{ ...btn(5), w: bw }} onClick={onSubmit} />
      </div>
    </div>
  );
}
