import { useContext, useEffect, useMemo, useState } from 'react';
import { previewPlan } from '@hustle/engine';
import type { Command, GameEvent, GameState, PlanStep, PlayerState } from '@hustle/engine';
import { Seg, useMode, Btn, Dialog } from '../ui';
import type { BotLevel, BotLevels } from '../session';
import { Deals } from '../screens/Deals';
import { Resolve } from '../screens/Resolve';
import { Pranks, WeekPanel } from '../screens/Turn';
import { MeTab, TownTab } from '../Info';
import { mine } from '../deals';
import { LAST_HOURS, mischief, nowOf, weekEnd } from '../planning';
import { SOCIAL, failText, money, playerName, t } from '../text';
import { sfx } from '../audio/player';
import type { Rect, Stop, TownMap } from './data';
import { IdleWindow, LocationWindow } from './Window';
import { PortraitCtx, Scene, type HudItem } from './Scene';
import { journeyPolyline, type Pt } from './path';
import { rectStyle } from './Scene';
import { useScale } from './Pix';
import { shortName } from './pixfont';
import { PLAYER_COLOURS } from './Token';
import { COL } from './Pix';
import { useOpenSound } from '../audio/hooks';
import { useMenuVars, useTown, walkTime } from './hooks';
import { outcome, useBusy, useCount, useFresh } from './live';
import { Refused, refusedJob, type Refusal } from '../screens/Refused';
import { Certified } from '../screens/Certified';
import { weekPops } from './pops';
import { weekJourneys } from './walks';

export type SheetTab = 'last' | 'week' | 'deals' | 'me' | 'town' | 'mischief' | 'room';

export interface LastWeek { state: GameState; events: GameEvent[] }

export interface TurnProps {
  state: GameState; me: PlayerState;
  /** Everything that has happened so far; what is added while you play is shown as it lands. */
  events: GameEvent[];
  /** Do these now, in order. There is no undo. */
  onAct: (steps: PlanStep[]) => void;
  /** End your week. */
  onEnd: () => void;
  error: string | null;
  onHandOver: (l: BotLevel) => void; onDeal: (c: Command) => void; bots: BotLevels; online?: boolean;
  /** Something you did is still on its way to the table: nothing else can be done yet. */
  busy?: boolean;
  /** Last week's report, to read again during your turn. */
  last?: LastWeek;
  /** A line shown above the HUD's stat row, e.g. the room clock online. */
  note?: string;
  /** Online: the table's chat, host tools and Leave button, shown as a sheet and reachable from MENU. */
  room?: React.ReactNode;
}

const stopOn = (town: TownMap, id: string): Stop | undefined => town.stops.find((s) => s.id === id);
export const stopPoly = (town: TownMap, ids: string[]): Pt[] => journeyPolyline(town.path.points, ids.map((i) => stopOn(town, i)).filter((x): x is Stop => !!x));

/** A big, high-resolution sheet over the board for the long stuff: your week, deals, goals, town info, mischief, the week report. */
export function Sheet({ children, onClose, closeRef = 'button:close-sheet', closeLabel = 'Close', tabs, tab, onTab, title, rect }: { children: React.ReactNode; onClose?: () => void; closeRef?: string; closeLabel?: string; tabs?: { v: string; label: string }[]; tab?: string; onTab?: (v: string) => void; title: string; rect?: Rect }) {
  const s = useScale();
  const portrait = useContext(PortraitCtx);
  const r = rect ?? (s < 2.5 ? { x: 2, y: 12, w: 380, h: 203 } : { x: 8, y: 14, w: 368, h: 198 });
  return (
    <div className={`bsheet${portrait ? ' psheet' : ''}${tabs ? ' tabbed' : ''}`} data-ref="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()} style={portrait ? undefined : rectStyle(r, s)}>
      <div className="bsheet-bar">
        <h2 className="sheet-title" data-ref="text:sheet-title">{title}</h2>
        {tabs && tab && onTab && <Seg dataRef="tabs:sheet" value={tab} options={tabs.map((x) => ({ v: x.v, label: x.v === 'me' && portrait && window.innerWidth < 350 ? 'Me' : x.label }))} onChange={onTab} />}
        <span className="spacer" />
        {onClose && <Btn dataRef={closeRef} onClick={onClose}>{closeLabel}</Btn>}
      </div>
      <div className="bsheet-body">{children}</div>
    </div>
  );
}

/** The longest a walk across town may take. */
const WALK_MS = 2600;
/** How long numbers take to settle after something that involved no walking. */
const COUNT_MS = 450;
/** The clock takes a little longer, so a shift is seen to eat its hours. */
const CLOCK_MS = 900;

/** Why this can't be done right now, in words; null when it can. */
export function refusal(state: GameState, me: PlayerState, step: PlanStep): string | null {
  const p = previewPlan(state, me.id, [step]).steps[0];
  if (!p?.fail) return null;
  if (p.fail === 'no-time') return step.do === 'go' ? 'Too far: not enough hours left to get there' : 'Not enough hours left';
  return failText(p.fail, step, me);
}

/** Asked before throwing away more than the last few hours of a week. */
export function EndDialog({ hours, onEnd, onCancel }: { hours: number; onEnd: () => void; onCancel: () => void }) {
  const mode = useMode();
  return (
    <Dialog dataRef="end-week" title={`End the week with ${hours} hours left?`}>
      <p>{t(mode, "They don't carry over. Nobody has ever got rich by lying down. Well, nobody you know.", "They don't carry over to next week.")}</p>
      <div className="row">
        <Btn dataRef="button:cancel" onClick={onCancel}>Keep going</Btn>
        <Btn dataRef="button:confirm-end" kind="danger" onClick={onEnd}>End my week</Btn>
      </div>
    </Dialog>
  );
}

/** Your turn on the town board: tap a building and you walk there; what you tap inside happens at once. Same props as the text `Turn`. */
export function TownTurn({ state, me, events, onAct, onEnd, error, onHandOver, onDeal, bots, online, busy, note, room, last }: TurnProps) {
  const mode = useMode();
  const vars = useMenuVars();
  const town = useTown();
  const pv = useMemo(() => nowOf(state, me.id), [state, me.id]);
  const [open, setOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetTab | null>(null);
  const [asking, setAsking] = useState(false);
  const [nope, setNope] = useState<Refusal | null>(null);   // the job you were just turned down for
  const [no, setNo] = useState<string | null>(null);   // why the last tap did nothing
  const offers = mine(state, me.id).incoming.length;
  const names = (id: string) => playerName(state, id);

  // what just happened: pawns walk it, sums rise off them, and one line says how it went
  const fresh = useFresh(events, me.id);
  const walks = useMemo(() => weekJourneys(fresh.all, state.week), [fresh, state.week]);
  const pops = useMemo(() => weekPops(fresh.all, state.week, (ids) => stopPoly(town, ids), mode), [fresh, state.week, town, mode]);
  const result = useMemo(() => outcome(fresh.mine, state, me.id, mode), [fresh.mineKey, state.week, me.id, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const journeys = useMemo(() => {
    const j: Record<string, Pt[]> = {};
    for (const p of state.players) { const st = stopOn(town, p.location), w = walks[p.id]; j[p.id] = w && w.length > 1 ? stopPoly(town, w) : [[st?.x ?? 0, st?.y ?? 0]]; }
    return j;
  }, [state.players, walks, town]);
  const trip = (walks[me.id]?.length ?? 0) > 1 ? walkTime({ me: journeys[me.id]! }, WALK_MS).total : 0;
  const walking = useBusy(fresh.mineKey, trip);
  const hours = useCount(pv.hoursLeft, trip || CLOCK_MS), cash = useCount(me.stats.cash, COUNT_MS);
  // out while on the way, in at the door
  useEffect(() => { if (fresh.mineKey > 0 && trip > 0) setOpen(walking ? null : me.location); }, [fresh.mineKey, walking]); // eslint-disable-line react-hooks/exhaustive-deps
  useOpenSound(open);
  useEffect(() => { if (!no) return; const id = setTimeout(() => setNo(null), 3500); return () => clearTimeout(id); }, [no]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (sheet) setSheet(null); else setOpen(null); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [sheet]);

  const locked = busy || walking;
  const act = (steps: PlanStep[]) => {
    if (locked || !steps.length) return;
    const turned = refusedJob(state, me, steps[0]);
    if (turned) { setNo(null); setNope(turned); return; }
    const why = refusal(state, me, steps[0]!);
    if (why) { setNo(why); sfx('blocked'); return; }
    setNo(null); setSheet(null);
    onAct(steps);
  };
  const visit = (id: string) => {
    if (locked) return;
    setSheet(null);
    if (id === me.location) setOpen(id); else act([{ do: 'go', to: id }]);
  };
  const end = () => { if (locked) return; if (pv.hoursLeft > LAST_HOURS) setAsking(true); else onEnd(); };

  const idx = state.players.findIndex((p) => p.id === me.id);
  const wk = weekEnd(state, me, pv, mode); // food and vibes as the week would end from here
  const hud: HudItem[] = [
    { text: shortName(me.name, 14).toUpperCase(), color: PLAYER_COLOURS[idx % 6] },
    { text: `WEEK ${state.week}/${state.config.maxWeeks}`, color: COL.gold6 },
    ...(note ? [{ text: note.toUpperCase(), color: COL.stone2 }] : []),
    { text: money(cash), color: cash < 0 ? COL.coral3 : COL.cyan4 },
    { text: wk.food, color: wk.hungry ? COL.coral3 : COL.green2 },
    { text: `HAPPY ${wk.vibes}`, color: wk.burnout ? COL.coral3 : COL.stone3 },
  ];
  const stop = open ? stopOn(town, open) : undefined;
  const tabs = [
    { v: 'week', label: 'Week' }, ...(SOCIAL ? [{ v: 'deals', label: offers ? `Deals (${offers})` : 'Deals' }] : []),
    { v: 'me', label: 'Me & goals' }, { v: 'town', label: 'Town' }, ...(SOCIAL ? [{ v: 'mischief', label: t(mode, 'Mischief', 'Pranks') }] : []),
    ...(room ? [{ v: 'room', label: 'Table' }] : []),
  ];
  const pranks = useMemo(() => (sheet === 'mischief' ? mischief(state, me.id) : []), [sheet, state, me.id]);
  const said = no ?? error;

  return (
    <div className="boardscreen px" style={vars} data-ref={`screen:turn who:${me.id}`}>
      <Scene state={state} hud={hud} time={{ total: Math.max(state.config.hoursPerWeek, me.hours), lost: Math.max(0, state.config.hoursPerWeek - me.hours), left: hours, low: hours <= LAST_HOURS }} journeys={journeys} runKey={`${me.id}:${fresh.key}`} animate={fresh.key > 0} walkMs={WALK_MS} pops={fresh.key > 0 && !sheet ? pops : undefined} steps={!sheet} activePlayer={me.id} selected={open}
        menuItems={[
          ...(last ? [{ ref: 'button:last-week', icon: 'back', label: "Last week's report", run: () => { setOpen(null); setSheet('last'); } }] : []),
          ...(room ? [{ ref: 'button:open-room', icon: 'chat', label: 'Table: chat & host tools', run: () => { setOpen(null); setSheet('room'); } }] : []),
        ]}
        onStop={(s) => visit(s.id)} onBackground={() => setOpen(null)}>
        {!sheet && (stop
          ? <LocationWindow state={state} me={me} stop={stop} result={result} hoursLeft={pv.hoursLeft} onAct={act} onEnd={end} onClose={() => setOpen(null)} onSheet={(x) => setSheet(x)} />
          : <IdleWindow state={state} me={me} pv={pv} result={result} offers={offers} onTab={(x) => setSheet(x)} onEnd={end} onLast={last ? () => setSheet('last') : undefined} />)}
        {sheet === 'last' && last && (
          <Sheet title="Last week" onClose={() => setSheet(null)}>
            <Resolve state={last.state} events={last.events} nextLabel="Back to your week" onNext={() => setSheet(null)} />
          </Sheet>
        )}
        {sheet && sheet !== 'last' && (
          <Sheet title={`Week ${state.week}`} tabs={tabs} tab={sheet} onTab={(v) => setSheet(v as SheetTab)} onClose={() => setSheet(null)}>
            {sheet === 'week' && <WeekPanel state={state} me={me} events={events} pv={pv} onAct={act} onEnd={end} error={error} online={online} onHandOver={onHandOver} />}
            {sheet === 'deals' && <Deals state={state} me={me} bots={bots} onDeal={onDeal} error={error} />}
            {sheet === 'me' && <MeTab state={state} me={me} />}
            {sheet === 'town' && <TownTab state={state} me={me} />}
            {sheet === 'room' && room}
            {sheet === 'mischief' && <div className="panel"><Pranks list={pranks} names={names} onAct={(s) => act([s])} /></div>}
          </Sheet>
        )}
        {said && (no || !sheet) && <p className="board-error" role="alert" data-ref="text:error">{said}</p>}
      </Scene>
      {!walking && <Certified fresh={fresh.mine} at={fresh.mineKey} state={state} me={me} />}
      {nope && <Refused r={nope} state={state} me={me} onClose={() => setNope(null)} />}
      {asking && <EndDialog hours={pv.hoursLeft} onCancel={() => setAsking(false)} onEnd={() => { setAsking(false); onEnd(); }} />}
    </div>
  );
}
