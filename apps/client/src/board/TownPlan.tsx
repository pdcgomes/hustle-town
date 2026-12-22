import { useContext, useEffect, useMemo, useState } from 'react';
import { previewPlan } from '@hustle/engine';
import type { Command, GameState, PlanStep, PlayerState } from '@hustle/engine';
import { Seg, useMode, Btn } from '../ui';
import type { BotLevel, BotLevels } from '../session';
import { Deals } from '../screens/Deals';
import { Pranks, StepsPanel } from '../screens/Plan';
import { MeTab, TownTab } from '../Info';
import { mine } from '../deals';
import { mischief } from '../planning';
import { money, playerName, t } from '../text';
import { BOARD, type Rect, type Stop } from './data';
import { IdleWindow, LocationWindow } from './Window';
import { PortraitCtx, Scene, type HudItem } from './Scene';
import { journeyPolyline, type Pt } from './path';
import { rectStyle } from './Scene';
import { useScale } from './Pix';
import { shortName } from './pixfont';
import { PLAYER_COLOURS } from './Token';
import { COL } from './Pix';
import { useOpenSound } from '../audio/hooks';
import { useMenuVars } from './hooks';

export type SheetTab = 'plan' | 'deals' | 'me' | 'town' | 'mischief' | 'room';

export interface TownPlanProps {
  state: GameState; me: PlayerState; plan: PlanStep[]; setPlan: (p: PlanStep[]) => void; onSubmit: () => void; error: string | null;
  onHandOver: (l: BotLevel) => void; onDeal: (c: Command) => void; bots: BotLevels; online?: boolean; submitLabel?: string;
  /** A line shown above the HUD's stat row, e.g. the room clock online. */
  note?: string;
  /** Online: the table's chat, host tools and Leave button, shown as a sheet and reachable from MENU. */
  room?: React.ReactNode;
}

/** Phone held upright: the idle panel and the plan buttons under it, docked under the board. */
export const IDLE_DOCK: Rect = { x: BOARD.idle.x - 2, y: BOARD.idle.y - 2, w: BOARD.idle.w + 4, h: BOARD.idle.h + 15 };

const stopById = (id: string): Stop | undefined => BOARD.stops.find((s) => s.id === id);
export const stopPoly = (ids: string[]): Pt[] => journeyPolyline(BOARD.path.points, ids.map((i) => stopById(i)).filter((x): x is Stop => !!x));

/** A big, high-resolution sheet over the board for the long stuff: plan list, deals, goals, town info, mischief, the week report. */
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

/** The planning screen as the town board (spec: the main screen). Same props and behaviour as the text `Plan`. */
export function TownPlan({ state, me, plan, setPlan, onSubmit, error, onHandOver, onDeal, bots, online, submitLabel, note, room }: TownPlanProps) {
  const mode = useMode();
  const vars = useMenuVars();
  const pv = useMemo(() => previewPlan(state, me.id, plan), [state, me.id, plan]);
  const [open, setOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetTab | null>(null);
  const [run, setRun] = useState(0);
  const offers = mine(state, me.id).incoming.length;
  const names = (id: string) => playerName(state, id);
  useOpenSound(open);
  const planKey = JSON.stringify(plan);
  useEffect(() => { setRun(0); }, [planKey, me.id]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (sheet) setSheet(null); else setOpen(null); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [sheet]);

  const visits = useMemo(() => [me.location, ...pv.steps.map((x) => x.at)], [pv, me.location]);
  const full = useMemo(() => stopPoly(visits), [visits]);
  const journeys = useMemo(() => {
    const j: Record<string, Pt[]> = {};
    for (const p of state.players) { const st = stopById(p.location); j[p.id] = [[st?.x ?? 0, st?.y ?? 0]]; }
    if (run > 0 && full.length > 1) j[me.id] = full;
    return j;
  }, [state.players, run, full, me.id]);
  const badges = useMemo(() => {
    const out: { stop: string; n: number }[] = [];
    let n = 0;
    pv.steps.forEach((st, i) => { const s = plan[i]; if (s && s.do === 'go' && !st.fail) out.push({ stop: s.to, n: ++n }); });
    return out;
  }, [pv, plan]);

  const idx = state.players.findIndex((p) => p.id === me.id);
  const hud: HudItem[] = [
    { text: shortName(me.name, 14).toUpperCase(), color: PLAYER_COLOURS[idx % 6] },
    ...(note ? [{ text: note.toUpperCase(), color: COL.stone2 }] : []),
    { text: money(pv.cashAfter), color: pv.cashAfter < 0 ? COL.coral3 : COL.cyan4 },
    { text: `${pv.hoursLeft} HRS`, color: pv.hoursLeft <= 0 ? COL.coral3 : COL.cyan4 },
    { text: `VIBES ${me.stats.vibes}`, color: me.stats.vibes < 0 ? COL.coral3 : COL.stone3 },
  ];
  const stop = open ? stopById(open) : undefined;
  const pvAll = pv;
  const tabs = [
    { v: 'plan', label: `Plan (${plan.length})` }, { v: 'deals', label: offers ? `Deals (${offers})` : 'Deals' },
    { v: 'me', label: 'Me & goals' }, { v: 'town', label: 'Town' }, { v: 'mischief', label: t(mode, 'Mischief', 'Pranks') },
    ...(room ? [{ v: 'room', label: 'Table' }] : []),
  ];
  const pranks = useMemo(() => mischief(state, me.id, plan, pv), [state, me.id, plan, pv]);

  return (
    <div className="boardscreen px" style={vars} data-ref={`screen:plan who:${me.id}`}>
      <Scene state={state} hud={hud} journeys={journeys} runKey={`${me.id}:${run}`} animate={run > 0} steps={!sheet} activePlayer={me.id}
        route={plan.length ? full : undefined} badges={badges} selected={open} dock={sheet ? null : stop ? BOARD.window : IDLE_DOCK}
        menuItems={room ? [{ ref: 'button:open-room', icon: 'chat', label: 'Table: chat & host tools', run: () => { setOpen(null); setSheet('room'); } }] : []}
        onStop={(s) => { setOpen(s.id); setSheet(null); }} onBackground={() => setOpen(null)}>
        {!sheet && (stop
          ? <LocationWindow state={state} me={me} plan={plan} pv={pvAll} stop={stop} setPlan={setPlan} onClose={() => setOpen(null)} onSheet={(x) => setSheet(x)} />
          : <IdleWindow state={state} me={me} pv={pv} plan={plan} offers={offers} onTab={(x) => setSheet(x)} onSubmit={onSubmit} onPreview={() => setRun((r) => r + 1)} previewing={run > 0} {...(submitLabel ? { submitLabel: submitLabel.toUpperCase().slice(0, 8) } : {})} />)}
        {sheet && (
          <Sheet title={`Week ${state.week}`} tabs={tabs} tab={sheet} onTab={(v) => setSheet(v as SheetTab)} onClose={() => setSheet(null)}>
            {sheet === 'plan' && (
              <StepsPanel state={state} me={me} plan={plan} pv={pv} setPlan={setPlan} onSubmit={() => { setSheet(null); onSubmit(); }} error={error} online={online} submitLabel={submitLabel} onHandOver={onHandOver} />
            )}
            {sheet === 'deals' && <Deals state={state} me={me} bots={bots} onDeal={onDeal} error={error} />}
            {sheet === 'me' && <MeTab state={state} me={me} />}
            {sheet === 'town' && <TownTab state={state} me={me} />}
            {sheet === 'room' && room}
            {sheet === 'mischief' && <div className="panel"><Pranks list={pranks} names={names} onAdd={(s) => { setPlan([...plan, s]); setSheet('plan'); }} /></div>}
          </Sheet>
        )}
        {error && !sheet && <p className="board-error" role="alert" data-ref="text:error">{error}</p>}
      </Scene>
    </div>
  );
}
