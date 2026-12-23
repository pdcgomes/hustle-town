import { useEffect, useMemo, useState } from 'react';
import type { GameEvent, GameState } from '@hustle/engine';
import { Resolve } from '../screens/Resolve';
import { PButton, PRow, Scene, type HudItem } from './Scene';
import { Sheet, stopPoly } from './TownTurn';
import { weekJourneys } from './walks';
import type { Pt } from './path';
import { PLAYER_COLOURS } from './Token';
import { useMode } from '../ui';
import { locName, t } from '../text';
import { prefersReducedMotion, useMenuVars, usePortraitPhone, useTown, walkTime } from './hooks';
import { POP_MS, weekPops } from './pops';

/** The whole table's week is walked in at most this long (online the report is up for 25 s in all). */
export const WEEK_WALK_MS = 7000;

/** Week report on the board: first everyone walks their week, with what they made popping up on the way; then the headlines slide over it. `self`: whoever has just played theirs on this screen and needn't see it again. */
export function TownResolve({ state, events, onNext, over, room, note, self }: { self?: string; state: GameState; events: GameEvent[]; onNext: () => void; over?: boolean; room?: React.ReactNode; note?: string }) {
  const [panel, setPanel] = useState<'report' | 'room' | null>(null);
  const [seen, setSeen] = useState(false);   // the first walk is over (or was skipped)
  const sheet = panel === 'report';
  const [run, setRun] = useState(1);
  const town = useTown();
  const portrait = usePortraitPhone();
  const mode = useMode();
  const walks = useMemo(() => weekJourneys(events, state.week), [events, state.week]);
  const journeys = useMemo(() => {
    const j: Record<string, Pt[]> = {};
    for (const p of state.players) {
      const w = walks[p.id];
      const last = town.stops.find((x) => x.id === p.location);
      j[p.id] = w && w.length > 1 && p.id !== self ? stopPoly(town, w) : [[last?.x ?? 0, last?.y ?? 0]];
    }
    return j;
  }, [state.players, walks, town, self]);
  const pops = useMemo(() => weekPops(self ? events.filter((e) => e.p !== self) : events, state.week, (ids) => stopPoly(town, ids), mode), [events, state.week, town, mode, self]);
  const report = () => { setSeen(true); setPanel('report'); };
  const { total } = walkTime(journeys, WEEK_WALK_MS);
  const wait = prefersReducedMotion() || total <= 0 ? 0 : total + POP_MS;
  useEffect(() => {
    if (seen) return;
    const id = setTimeout(() => { setSeen(true); setPanel((x) => x ?? 'report'); }, wait);
    return () => clearTimeout(id);
  }, [seen, wait]);
  const hud: HudItem[] = [{ text: `WEEK ${state.week} OF ${state.config.maxWeeks}`, color: '#ffe27a' }, { text: note ? note.toUpperCase() : over ? 'GAME OVER' : 'WHAT HAPPENED' }];
  return (
    <div className="boardscreen px" style={useMenuVars()} data-ref={`screen:resolve week:${state.week}`}>
      <Scene state={state} hud={hud} time="walk" journeys={journeys} runKey={`resolve:${state.week}:${run}`} animate walkMs={WEEK_WALK_MS} pops={panel === null ? pops : undefined} steps={panel === null} onStop={() => {}}
        menuItems={room ? [{ ref: 'button:open-room', icon: 'chat', label: 'Table: chat & host tools', run: () => setPanel('room') }] : []}>
        {panel === 'room' && <Sheet title="Table" onClose={() => setPanel(null)}>{room}</Sheet>}
        {panel === 'room' ? null : sheet ? (
          <Sheet title="Week report" onClose={() => setPanel(null)}>
            <Resolve state={state} events={events} over={over} onNext={onNext} />
          </Sheet>
        ) : portrait ? (
          <>
          <ul className="walks" data-ref="list:walks">
            {state.players.map((p, i) => (
              <li key={p.id}><b style={{ color: PLAYER_COLOURS[i % 6] }}>{p.name}</b> {walks[p.id] ? walks[p.id]!.slice(1).map((id) => locName(id, mode)).join(', ') : t(mode, 'Never left the sofa', 'Stayed put')}</li>
            ))}
          </ul>
          <PRow btns={[
            { label: seen ? 'REPORT' : 'SKIP', dataRef: 'button:show-report', onClick: report },
            { label: 'REPLAY', dataRef: 'button:replay-walk', onClick: () => setRun((r) => r + 1) },
            { label: over ? 'WINNER' : 'SCORES', dataRef: 'button:next-from-board', onClick: onNext, kind: 'go' },
          ]} />
          </>
        ) : (
          <>
            <PButton label={seen ? 'REPORT' : 'SKIP'} dataRef="button:show-report" rect={{ x: 140, y: 96, w: 50, h: 12 }} onClick={report} />
            <PButton label="REPLAY" dataRef="button:replay-walk" rect={{ x: 194, y: 96, w: 50, h: 12 }} onClick={() => setRun((r) => r + 1)} />
            <PButton label={over ? 'WINNER' : 'SCORES'} dataRef="button:next-from-board" kind="go" rect={{ x: 168, y: 112, w: 50, h: 12 }} onClick={onNext} />
          </>
        )}
      </Scene>
    </div>
  );
}
