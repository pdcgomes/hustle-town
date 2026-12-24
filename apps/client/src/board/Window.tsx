import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { priority } from '@hustle/engine';
import type { GameState, PlanPreview, PlanStep, PlayerState } from '@hustle/engine';
import { candidates, goalPoints, holdsGoal, levelOf, nearlyDone, times, wearingOut, weekEnd, type Cand } from '../planning';
import { ShiftTimes } from '../ui';
import type { CoreRules } from '@hustle/content';
import { CORE, LEVEL_NAME, SOCIAL, IX, buyNote, cfg, failText, goalName, itemName, locName, money, playerName, stepLabel, stepRef as stepRefSafe, tx, t } from '../text';
import { bark } from '../story';
import { missingFor } from '../refusals';
import type { Outcome } from './live';
import { useMode } from '../ui';
import { BOARD, boardImage, keeperFrame, vignetteOf, winArt, type Rect, type Stop } from './data';
import { COL, PixelText, ScaleCtx, canvasOk, useScale } from './Pix';
import { IDLE_FRAME, PButton, PRow, PortraitCtx, RoomCtx, rectStyle } from './Scene';
import { Token } from './Token';
import { JobBoard } from './JobBoard';
import { prefersReducedMotion } from './hooks';
import { pagesFor } from './bubble';
import { firstFit, shortName, textWidth } from './pixfont';

/** Phone held upright: the room over the park, inside TALL.room (120 x 113 native). */
const ROOM = { vignette: { x: 4, y: 22, w: 112, h: 51 }, portrait: { x: 68, y: 22, w: 48, h: 51 }, bubble: { x: 4, y: 71, w: 112, h: 37 } };

const abs = (r: Rect, s: number) => rectStyle(r, s);

/** Keeper portrait: still, talking (mouth1/mouth2) for a moment after it opens or turns a page, and blinking now and then. Missing art falls back to a silhouette. */
function Portrait({ loc, name, talkKey, rect }: { loc: string; name: string; talkKey: string; rect: Rect }) {
  const s = useScale();
  const [frame, setFrame] = useState<'portrait' | 'mouth1' | 'mouth2' | 'blink'>('portrait');
  useEffect(() => {
    if (prefersReducedMotion() || !keeperFrame(loc, 'mouth1')) { setFrame('portrait'); return; }
    let n = 0;
    const talk = setInterval(() => { n++; setFrame(n > 10 ? 'portrait' : n % 2 ? 'mouth1' : 'mouth2'); if (n > 10) clearInterval(talk); }, 160);
    return () => clearInterval(talk);
  }, [loc, talkKey]);
  useEffect(() => {
    if (prefersReducedMotion() || !keeperFrame(loc, 'blink')) return;
    let off: ReturnType<typeof setTimeout>;
    const b = setInterval(() => { setFrame((f) => (f === 'portrait' ? 'blink' : f)); off = setTimeout(() => setFrame((f) => (f === 'blink' ? 'portrait' : f)), 120); }, 3400);
    return () => { clearInterval(b); clearTimeout(off); };
  }, [loc]);
  const src = keeperFrame(loc, frame) ?? keeperFrame(loc, 'portrait');
  return (
    <div className="portrait" data-ref={`portrait:${loc}`} style={abs(rect, s)}>
      {src ? <img src={src} alt={name} draggable={false} /> : <div className="noportrait" data-ref="portrait:placeholder"><Token index={2} x={4.5} y={10} dataRef="token:keeper" label={name} /></div>}
    </div>
  );
}

function Vignette({ stop, rect }: { stop: Stop; rect: Rect }) {
  const s = useScale();
  const mild = useMode() === 'mild';
  const src = vignetteOf(stop.id, mild);
  const h = stop.hit;
  // no vignette yet: a crop of the building from the board itself
  const cx = h.x + h.w / 2 - rect.w / 2, cy = h.y + h.h / 2 - rect.h / 2;
  return (
    <div className="vignette" data-ref={`vignette:${stop.id}`} style={{ ...abs(rect, s), ...(src ? {} : { backgroundImage: `url(${boardImage(BOARD, mild)})`, backgroundSize: `${BOARD.size[0] * s}px ${BOARD.size[1] * s}px`, backgroundPosition: `${-cx * s}px ${-cy * s}px` }) }}>
      {src && <img src={src} alt="" draggable={false} />}
    </div>
  );
}

const BUBBLE_FONT = 10; // Velvet 7: the em is ten font pixels, so this is native size
let ctx2d: CanvasRenderingContext2D | null | undefined;
/** Width in CSS px of a string in the bubble font. */
function measureFor(px: number): (s: string) => number {
  if (ctx2d === undefined) ctx2d = canvasOk() ? document.createElement('canvas').getContext('2d') : null;
  const c = ctx2d;
  if (!c) return (s) => s.length * px * 0.5;
  c.font = `${px}px "Velvet 7", ui-monospace, monospace`;
  return (s) => c.measureText(s).width;
}

/** The speech bubble: wrapped to the rect, three lines a page; tap for the next page (and the next line of patter after the last). */
function Bubble({ text, rect, stopId, onPage, onEnd }: { text: string; rect: Rect; stopId: string; onPage: (p: number) => void; onEnd: () => void }) {
  const s = useScale();
  const [page, setPage] = useState(0);
  const [fontsTick, setTick] = useState(0);
  useEffect(() => { void document.fonts?.ready?.then(() => setTick((n) => n + 1)); }, []);
  useEffect(() => { setPage(0); }, [text]);
  const px = BUBBLE_FONT * s;
  const pages = useMemo(() => pagesFor(text, 104 * s, measureFor(px)), [text, s, px, fontsTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = pages[Math.min(page, pages.length - 1)] ?? [];
  const more = page < pages.length - 1;
  const advance = () => { if (more) { setPage(page + 1); onPage(page + 1); } else onEnd(); };
  return (
    <div className="bubble" data-ref={`bubble:${stopId}`} data-page={`${page + 1}/${pages.length}`} style={{ ...abs(rect, s), backgroundImage: `url(${winArt('bubble')})` }} onClick={advance}>
      <div className="bubble-text" style={{ left: 4 * s, top: 4 * s, width: 104 * s, fontSize: px, lineHeight: `${10 * s}px` }}>
        {cur.map((l, i) => <div key={i} className="bl">{l}</div>)}
      </div>
      {(more || pages.length > 1) && <i className="more" style={{ right: 4 * s, bottom: 2 * s, width: 3 * s, height: 3 * s }} aria-hidden />}
    </div>
  );
}

/** One menu row: label left, cost / pay / hours right (10 native px tall). */
function MenuRow({ c, me, core, names, onDo }: { c: Cand; me: PlayerState; core?: CoreRules; names: (id: string) => string; onDo: (s: PlanStep, n?: number) => void }) {
  const s = useScale();
  const portrait = useContext(PortraitCtx);
  const mode = useMode();
  const st = c.step;
  const [qty, setQty] = useState(st.do === 'action' ? String(st.qty ?? 1) : '1');
  // money rows: the amount is in the box, so the label is just the verb
  const cash = c.qty && st.do === 'action' && (st.action === 'deposit' || st.action === 'withdraw');
  const label = cash ? (st.action === 'deposit' ? 'Deposit' : 'Withdraw') : stepLabel(c.qty && st.do === 'action' ? { ...st, qty: Number(qty) || 0 } : st, mode, names, c.short);
  const go = () => {
    if (c.qty && st.do === 'action') {
      const n = Math.trunc(Number(qty));
      if (!n || (st.action !== 'trade-asset' && n < 0)) return;
      onDo({ ...st, qty: n });
    } else onDo(st);
  };
  const note = c.fail === 'unqualified' && st.do === 'action' && st.action === 'work-shift' ? failText(c.fail, st, me).toLowerCase() : c.fail && st.do === 'action' && st.action === 'apply-job' ? (c.fail === 'job-full' ? 'full' : 'not qualified') : buyNote(st, me, mode, core);
  const ref = `option:${stepRefSafe(st)}`, ref2 = `button:do ${stepRefSafe(st)}`;
  return (
    <div className={`mrow${c.fail ? ' locked' : ''}${c.group === 'study' ? ' course' : ''}`} data-ref={ref} style={{ minHeight: portrait ? 34 : 10 * s }} title={c.fail ? `${failText(c.fail, st, me)} (yet)` : undefined}>
      <button type="button" className="mrow-btn" data-ref={ref2} onClick={go} style={{ paddingLeft: (portrait ? 5 : 7) * s, paddingRight: 2 * s }}>
        <span className="lab">{label}{note && <>{' '}<span className="note" data-ref="text:note">{note}</span></>}</span>
      </button>
      {c.most !== undefined && <ShiftTimes most={c.most} dataRef={ref2} onPick={(n) => onDo(st, n)} what={c.group === 'study' ? 'modules' : 'shifts'} />}
      {c.qty && <input type="number" inputMode="numeric" aria-label="Amount" className="mqty" data-ref="field:qty" value={qty} onChange={(e) => setQty(e.target.value)} onClick={(e) => e.stopPropagation()} style={{ width: 34 * s, height: portrait ? 28 : 10 * s }} />}
      <span className="meta" style={{ paddingRight: 2 * s }}>
        {cash ? null : c.free ? <b className="mc free">FREE</b> : c.spend > 0 ? <b className="mc cost">{money(c.spend)}</b> : c.spend < 0 ? <b className="mc pay">+{money(-c.spend)}</b> : null}
        {c.hours ? <b className="mc hrs">{c.hours}h</b> : null}
      </span>
    </div>
  );
}

export interface PlaceProps {
  state: GameState; me: PlayerState; stop: Stop;
  /** How the last thing went, until the next one. */
  result: Outcome | null; hoursLeft: number;
  onAct: (steps: PlanStep[]) => void; onEnd: () => void; onClose: () => void; onSheet: (tab: 'mischief') => void;
}

/** How the last thing went: a line and its numbers. */
function ResultLine({ r }: { r: Outcome }) {
  return <>{r.text}{r.chips.map((c) => <b key={c.text} className={`rchip ${c.good ? 'good' : 'bad'}`}>{c.text}</b>)}</>;
}

/** The panel's free space, measured, for content that needs its size in pixels. The job board is laid out 232 native px wide. */
function PanelBox({ children }: { children: (w: number, h: number, z: number) => React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [d, setD] = useState({ w: 360, h: 160 });
  useEffect(() => { const el = ref.current; if (el?.clientWidth) setD({ w: el.clientWidth, h: el.clientHeight }); }, []);
  return <div ref={ref} className="pbox">{children(d.w, d.h, d.w / 232)}</div>;
}

/** The location window in the centre of the board: frame, title, vignette, keeper, speech bubble, what you can do here, Done. */
export function LocationWindow({ state, me, stop, result, hoursLeft, onAct, onEnd, onClose, onSheet }: PlaceProps) {
  const s = useScale();
  const mode = useMode();
  const W = BOARD.window;
  const loc = IX.loc.get(stop.id);
  const cands = useMemo(() => candidates(state, me.id).filter((c) => c.group !== 'go'), [state, me.id]);
  const names = (id: string) => playerName(state, id);
  const [line, setLine] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setLine(0); if (menuRef.current) menuRef.current.scrollTop = 0; }, [stop.id]);
  const greetings = loc?.keeper.greeting ?? [];
  const greet = (greetings.length ? tx(greetings[(state.week + line) % greetings.length], mode) : '') || (loc ? tx(loc.blurb, mode) : '');
  const name = locName(stop.id, mode);
  const keeper = loc ? tx(loc.keeper.name, mode) : '';
  const add = (st: PlanStep, n = 1) => onAct(times(st, n));
  // the way out appears where the last action was: a quick second tap must not end the week
  const spentAt = useRef(0);
  useEffect(() => { spentAt.current = performance.now(); }, [hoursLeft]);
  const end = () => { if (performance.now() - spentAt.current > 600) onEnd(); };
  const [talk, setTalk] = useState(0);
  // the place on the left, its keeper on the right; what doesn't fit loses its tail at a natural break ("Gerald Overdraft, Branch Manager" -> "Gerald Overdraft")
  const room = W.title.w - 12;
  const title = firstFit([name, name.replace(/ of .*$/, '')], keeper ? room - 70 : room);
  const kname = keeper && firstFit([keeper, keeper.replace(/(,| from | the ).*$/i, ''), keeper.split(' ').slice(0, 2).join(' ')], room - textWidth(title) - 8);
  // the job centre: a list of every job, opened from a menu row
  const hub = stop.id === cfg.jobCentre;
  const [board, setBoard] = useState(false);
  useEffect(() => { setBoard(false); }, [stop.id]);
  const showBoard = hub && board;
  const recruiter = useMemo(() => (showBoard ? bark('job-board', state, `${me.id}:${stop.id}`, mode) ?? '' : ''), [showBoard, state, me.id, stop.id, mode]);
  const applyAt = (jobId: string) => { add({ do: 'action', action: 'apply-job', at: stop.id, arg: jobId }); if (!missingFor(state, me.id, jobId, mode).length) setBoard(false); };
  const portrait = useContext(PortraitCtx);
  const slot = useContext(RoomCtx);
  const sayMore = () => { setLine((l) => l + 1); setTalk((n) => n + 1); };
  const pad = { paddingLeft: (portrait ? 5 : 7) * s, paddingRight: 2 * s };
  const row = { minHeight: portrait ? 34 : 10 * s };
  const rows = (
    <>
      {/* always there, at one height, so nothing moves under a finger when it changes */}
      <div className={`mrow result${result?.bad ? ' bad' : ''}${result ? '' : ' quiet'}`} role="status" data-ref={result ? 'line:result' : 'line:arrived'} style={{ ...row, ...pad }}>
        <span className="lab">{result ? <ResultLine r={result} /> : t(mode, `You're in. ${hoursLeft} hour${hoursLeft === 1 ? '' : 's'} to burn.`, `You're here. ${hoursLeft} hour${hoursLeft === 1 ? '' : 's'} left this week.`)}</span>
      </div>
      {hoursLeft <= 0 && (
        <div className="mrow endrow" data-ref="option:end-week" style={row}>
          <button type="button" className="mrow-btn" data-ref="button:end-week" onClick={end} style={pad}><span className="lab">No hours left. End your week</span></button>
        </div>
      )}
      {hub && (
        <div className="mrow" data-ref="option:job-board" style={row}>
          <button type="button" className="mrow-btn" data-ref="button:job-board" onClick={() => setBoard(true)} style={pad}><span className="lab">{'Job board'}</span></button>
        </div>
      )}
      {cands.map((c) => <MenuRow key={c.key} c={c} me={me} core={state.config.core} names={names} onDo={add} />)}
      {!cands.length && hoursLeft > 0 && <div className="mrow" style={row}><span className="lab muted" data-ref="line:nothing-here" style={pad}>{t(mode, 'Nothing to do here this week.', 'Nothing available here this week.')}</span></div>}
      {SOCIAL && <div className="mrow" data-ref="option:mischief" style={row}>
        <button type="button" className="mrow-btn" data-ref="button:mischief" onClick={() => onSheet('mischief')} style={pad}><span className="lab">{t(mode, 'Mischief…', 'Pranks…')}</span></button>
      </div>}
    </>
  );
  const done = showBoard ? () => setBoard(false) : onClose;
  const doneArt = { ['--up' as string]: `url(${winArt('done')})`, ['--down' as string]: `url(${winArt('done-down')})` };

  if (portrait) {
    // the room over the park, the menu in the panel under the town
    const place = firstFit([name, name.replace(/ of .*$/, '')], 108);
    const who = keeper.toUpperCase();
    const small = keeper && firstFit([who, who.replace(/(,| FROM | THE ).*$/, ''), who.split(' ').slice(0, 2).join(' ')], 108, 'F5');
    const room = (
      <ScaleCtx.Provider value={slot.s}>
        <div className="proom" data-ref={`room:${stop.id}`}>
          <div data-ref="panel:title" style={{ position: 'absolute', left: 6 * slot.s, top: 5 * slot.s }}><PixelText text={place} color={COL.gold6} /></div>
          {small && <div style={{ position: 'absolute', left: 6 * slot.s, top: 14 * slot.s }}><PixelText text={small} font="F5" color={COL.stone2} /></div>}
          <Vignette stop={stop} rect={ROOM.vignette} />
          <Portrait loc={stop.id} name={keeper || name} talkKey={`${stop.id}:${line}:${talk}`} rect={ROOM.portrait} />
          <Bubble text={showBoard ? recruiter : greet} rect={ROOM.bubble} stopId={stop.id} onPage={() => setTalk((n) => n + 1)} onEnd={sayMore} />
        </div>
      </ScaleCtx.Provider>
    );
    return (
      <>
        {slot.el && createPortal(room, slot.el)}
        <div className="bwin pmenu" data-ref={`window:location ${stop.id}`} role="dialog" aria-label={name}>
          {showBoard
            ? <PanelBox>{(w, h, z) => <ScaleCtx.Provider value={z}><JobBoard state={state} me={me} hub={stop.id} rect={{ x: 0, y: 0, w: w / z, h: h / z }} onApply={applyAt} /></ScaleCtx.Provider>}</PanelBox>
            : <div className="bmenu" data-ref="panel:actions" ref={menuRef} style={{ ['--rh' as string]: `url(${winArt('row-hover')})` }}>{rows}</div>}
          <button type="button" className="donebtn" data-ref="button:done" data-hit="ui" aria-label="Done" onClick={done} style={doneArt}>
            <PixelText text={showBoard ? 'BACK' : 'DONE'} color={COL.gold8} style={{ marginTop: -1 * s }} />
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="bwin" data-ref={`window:location ${stop.id}`} role="dialog" aria-label={name} style={abs(W, s)} onClick={(e) => e.stopPropagation()}>
      <div style={{ position: 'absolute', left: -W.x * s, top: -W.y * s }}>
        <img className="frame" alt="" draggable={false} src={winArt('frame')} style={abs(W, s)} />
        <div data-ref="panel:title" style={{ ...abs(W.title, s), pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', left: 4 * s, top: 1 * s }}><PixelText text={title} color={COL.gold6} /></div>
          {keeper && <div style={{ position: 'absolute', right: 6 * s, top: 1 * s }}><PixelText text={kname} color={COL.stone2} /></div>}
        </div>
        <Vignette stop={stop} rect={W.vignette} />
        <Portrait loc={stop.id} name={keeper || name} talkKey={`${stop.id}:${line}:${talk}`} rect={W.portrait} />
        {!showBoard && <Bubble text={greet} rect={W.bubble} stopId={stop.id} onPage={() => setTalk((n) => n + 1)} onEnd={sayMore} />}
        {showBoard && <>
          <div style={{ position: 'absolute', left: (W.menu.x - 3) * s, top: 131 * s, width: (W.menu.w + 6) * s, height: 11 * s, background: COL.ink1 }} />
          <JobBoard state={state} me={me} hub={stop.id} rect={{ x: W.x + 4, y: W.vignette.y, w: W.w - 8, h: 56 }} onApply={applyAt} />
          <div className="jb-bark" data-ref={`bark:job-board`} style={{ position: 'absolute', left: (W.x + 7) * s, top: 135 * s, width: 109 * s, height: 30 * s, fontSize: 10 * s, lineHeight: `${10 * s}px` }}>{recruiter}</div>
        </>}
        {!showBoard && <div className="bmenu" data-ref="panel:actions" ref={menuRef} style={{ ...abs(W.menu, s), ['--rh' as string]: `url(${winArt('row-hover')})` }}>
          {rows}
        </div>}
        <button type="button" className="donebtn" data-ref="button:done" data-hit="ui" aria-label="Done" onClick={done} style={{ ...abs(W.done, s), ...doneArt }}>
          <PixelText text={showBoard ? 'BACK' : 'DONE'} color={COL.gold8} style={{ marginTop: -1 * s }} />
        </button>
      </div>
    </div>
  );
}

/** One line that scrolls past, like a news ticker, when it is longer than its slot (with reduced motion: cut with an ellipsis; the full text is in the title). */
function Ticker({ text }: { text: string }) {
  const s = useScale();
  const ref = useRef<HTMLSpanElement>(null);
  const [run, setRun] = useState(0);
  useEffect(() => {
    const fit = () => { const el = ref.current, box = el?.parentElement; setRun(el && box && el.offsetWidth > box.clientWidth + 1 ? el.offsetWidth - box.clientWidth : 0); };
    setRun(0);
    const id = requestAnimationFrame(fit);
    void document.fonts?.ready?.then(fit);
    return () => cancelAnimationFrame(id);
  }, [text, s]);
  return <span ref={ref} className={run ? 'ticker' : undefined} style={run ? { ['--run' as string]: `${run}px`, animationDuration: `${Math.round(run / s / 14) + 4}s` } : undefined}>{text}</span>;
}

/** "$2.3k/7.5k", "23/40": short enough for a quarter of the panel. */
function shortLevel(l: { level: string; now: number; need: number }): string {
  if (l.level !== 'money') return `${l.now}/${l.need}`;
  const k = (n: number) => (Math.abs(n) < 1000 ? String(n) : `${(Math.floor(n / 100) / 10).toString()}k`);
  return `${l.now < 0 ? '-' : ''}$${k(Math.abs(l.now))}/${k(l.need)}`;
}

/** The centre of the board when no building is open (the art's idle panel), plus the week's buttons just below it. */
export function IdleWindow({ state, me, pv, result, offers, onTab, onEnd, onLast }: {
  state: GameState; me: PlayerState; pv: PlanPreview; result: Outcome | null; offers: number;
  onTab: (t: 'week' | 'deals' | 'me' | 'town') => void; onEnd: () => void;
  /** Opens last week's report (from week 2). */
  onLast?: () => void;
}) {
  const s = useScale();
  const mode = useMode();
  const I = BOARD.idle;
  const order = priority(state, state.week);
  const ev = state.world.active.map((a) => IX.event.get(a.event)).find(Boolean);
  const headline = ev ? tx(ev.headline, mode) : CORE && state.week === 1 ? 'First to hold all four goals at once wins.' : t(mode, 'Nothing is on fire. Yet.', 'A calm week in town. So far.');
  const chip = bark('moved', state, `idle:${me.id}`, mode) ?? bark('game-start', state, 'idle', mode) ?? '';
  const end = weekEnd(state, me, pv, mode), worn = wearingOut(me);
  const care = end.warn ? end.text : worn ? `${itemName(worn.item, mode)}: ${worn.weeks} week${worn.weeks === 1 ? '' : 's'} of wear left. No outfit, no shifts.` : null;
  const news = result ? `${result.text} ${result.chips.map((c) => c.text).join(', ')}` : null;
  // the last few hours: the news line makes way for how to end the week
  const last = nearlyDone(pv), n = pv.hoursLeft;
  const ending = !last ? null : n > 0 ? `${n} hour${n === 1 ? '' : 's'} left. Tap to see what fits, or end your week.` : 'No hours left. End your week!';
  const goals = useMemo(() => me.goals.map((id) => ({ id, name: goalName(id, mode), met: holdsGoal(state, me, id), pct: Math.floor(goalPoints(state, me.id, id) / 100), lv: levelOf(state, me, id) })), [state, me, mode]);
  // room for three: with more (Long), what is still to do comes first
  const shown = goals.length <= 3 ? goals : [...goals.filter((g) => !g.met), ...goals.filter((g) => g.met)].slice(0, 3);
  const rowY = (i: number) => 9 * i + Math.floor((9 * (3 - shown.length)) / 2);
  // who's playing: up to two rows of three at the right, one row sits in the middle
  const slotRect = (i: number): Rect => {
    const n = Math.min(6, order.length), row = Math.floor(i / 3), inRow = Math.min(3, n - row * 3);
    return { x: I.turns.x + I.turns.w + 1 - (inRow - (i % 3)) * 14, y: I.turns.y + (n > 3 ? row * 14 : 7), w: 13, h: 13 };
  };
  const up = me.name.toUpperCase(), sn = shortName(me.name).toUpperCase();
  const who = firstFit([`${up} IS UP`, `${sn} IS UP`, sn], I.player.w - 5);
  const lab = (r: Rect, w: number) => ({ left: (r.x + w) * s, top: r.y * s, width: (r.w - w) * s, height: r.h * s });
  // the week's buttons: two groups in the plaza strip under the panel, either side of the fountain
  const by = I.y + I.h + 1;
  const B = (x: number, w: number): Rect => ({ x, y: by, w, h: 10 });
  const portrait = useContext(PortraitCtx);
  const O = portrait ? IDLE_FRAME : { x: 0, y: 0 };
  const left0 = I.x + 4;
  const right0 = I.x + I.w - 4;
  return (
    <>
      <div className="bwin idle" data-ref="window:idle" style={abs({ ...I, x: I.x - O.x, y: I.y - O.y }, s)} onClick={(e) => e.stopPropagation()}>
        <div style={{ position: 'absolute', left: -I.x * s, top: -I.y * s }}>
          <img className="frame" alt="" draggable={false} src={winArt('idle')} style={abs(I, s)} />
          <div style={{ ...abs(I.week, s) }}><div style={{ position: 'absolute', left: 2 * s, top: 2 * s }}><PixelText text={`GOALS ${CORE ? goals.filter((g) => g.met).length : me.met.length} OF ${me.goals.length}`} color={COL.gold6} dataRef="text:goals" /></div></div>
          <div style={{ ...abs(I.player, s) }}><div style={{ position: 'absolute', right: 4 * s, top: 2 * s }}><PixelText text={who} color={COL.neon4} dataRef="text:whose-turn" /></div></div>
          {CORE ? goals.map((g, i) => { // four goals, two by two: name and standing over a bar
            const right = i % 2, x = I.goals.x + right * 76, y = I.goals.y + Math.floor(i / 2) * 14, w = right ? 71 : 72;
            return (
              <div key={g.id} data-ref={`progress:${g.id}`}>
                <div className={`idle-text goalname level${g.met ? ' met' : ''}`} style={{ left: (x + 2) * s, top: y * s, width: (w - 2) * s, height: 10 * s }}><span>{g.lv ? LEVEL_NAME[g.lv.level] : g.name}</span><span>{g.lv ? shortLevel(g.lv) : ''}</span></div>
                <div className="hbar" style={{ ...abs({ x: x + 2, y: y + 10, w: w - 2, h: 2 }, s), background: COL.ink2 }}><i style={{ width: `${g.pct}%`, background: g.met ? COL.green2 : COL.cyan2 }} /></div>
              </div>
            );
          }) : shown.map((g, i) => (
            <div key={g.id} data-ref={`progress:${g.id}`}>
              <div className={`idle-text goalname${g.met ? ' met' : ''}`} style={{ left: (I.goals.x + 2) * s, top: (I.goals.y + rowY(i)) * s, width: (I.bar.x - I.goals.x - 3) * s, height: 10 * s }}>{g.name}</div>
              <div className="hbar" style={{ ...abs({ ...I.bar, y: I.bar.y + rowY(i) }, s), background: COL.ink2, boxShadow: `0 0 0 ${s}px ${COL.ink0}` }}>
                <i style={{ width: `${g.pct}%`, background: g.met ? COL.green2 : COL.cyan2, boxShadow: g.met ? 'none' : `inset 0 ${s}px 0 ${COL.cyan4}` }} />
              </div>
            </div>
          ))}
          <button type="button" className="newsbtn" data-hit="ui" data-ref="button:goals" aria-label={`Goals: ${goals.map((g) => `${g.name} ${g.met ? 'met' : g.lv ? g.lv.text : `${g.pct}%`}`).join(', ')}`} onClick={(e) => { e.stopPropagation(); onTab('me'); }} style={abs(I.goals, s)} />
          <div data-ref="list:turn-order">
            {order.slice(0, 6).map((p, k) => {
              const i = state.players.findIndex((q) => q.id === p.id);
              const r = slotRect(k);
              const me_ = p.id === me.id;
              return (
                <span key={p.id} className={`turn${me_ ? ' me' : ''}`} data-ref={`turn:${p.id}`} style={{ ...abs(r, s), backgroundImage: `url(${winArt(me_ ? 'turn-slot-active' : 'turn-slot')})` }}>
                  <Token index={i} x={6.5} y={11} dataRef={`turn-token:${p.id}`} label={p.name} />
                </span>
              );
            })}
          </div>
          <div style={{ position: 'absolute', left: (I.headline.x + 2) * s, top: (I.headline.y + 2) * s }}><PixelText text={ending ? 'TIME' : 'NEWS'} font="F5" color={ending ? COL.cyan4 : COL.coral3} /></div>
          <div className="idle-text news" data-ref={ending ? 'line:ending' : 'line:headline'} title={ending ?? headline} style={lab(I.headline, 27)}><Ticker text={ending ?? headline} /></div>
          {ending ? <button type="button" className="newsbtn" data-hit="ui" data-ref="button:what-fits" aria-label={ending} onClick={(e) => { e.stopPropagation(); onTab('week'); }} style={abs(I.headline, s)} />
          : onLast && <button type="button" className="newsbtn" data-hit="ui" data-ref="button:last-week-news" aria-label="Last week's report" onClick={(e) => { e.stopPropagation(); onLast(); }} style={abs(I.headline, s)} />}
          <div style={{ position: 'absolute', left: (I.chip.x + 2) * s, top: (I.chip.y + 2) * s }}><PixelText text={care || news ? 'YOU' : 'CHIP'} font="F5" color={care ? COL.coral3 : COL.neon4} /></div>
          <div className="idle-text idle-chip" data-ref={care ? 'line:care' : news ? 'line:result' : 'bark:chip'} title={care ?? news ?? chip} style={lab(I.chip, 27)}><Ticker text={care ?? news ?? chip} /></div>
        </div>
      </div>
      {portrait ? <PRow btns={[
        { label: 'WEEK', dataRef: 'button:week', onClick: () => onTab('week') },
        ...(SOCIAL ? [{ label: offers ? `DEALS ${offers}` : 'DEALS', dataRef: 'button:deals', onClick: () => onTab('deals') }] : []),
        { label: SOCIAL ? 'ME' : 'GOALS', dataRef: 'button:me', onClick: () => onTab('me') },
        { label: 'TOWN', dataRef: 'button:town', onClick: () => onTab('town') },
        { label: 'END WEEK', dataRef: 'button:end-week', onClick: onEnd, kind: 'go', lit: last },
      ]} /> : <>
      <PButton font="F5" label="WEEK" dataRef="button:week" rect={B(left0, 28)} onClick={() => onTab('week')} />
      {SOCIAL && <PButton font="F5" label={offers ? `DEALS ${offers}` : 'DEALS'} dataRef="button:deals" rect={B(left0 + 29, 32)} onClick={() => onTab('deals')} />}
      <PButton font="F5" label={SOCIAL ? 'ME' : 'GOALS'} dataRef="button:me" rect={SOCIAL ? B(left0 + 62, 20) : B(left0 + 29, 36)} onClick={() => onTab('me')} />
      <PButton font="F5" label="TOWN" dataRef="button:town" rect={B(right0 - 72, 26)} onClick={() => onTab('town')} />
      <PButton font="F5" label="END WEEK" dataRef="button:end-week" kind="go" lit={last} rect={B(right0 - 45, 45)} onClick={onEnd} />
      </>}
    </>
  );
}
