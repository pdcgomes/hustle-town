import { useMemo, useState } from 'react';
import type { GameEvent, GameState } from '@hustle/engine';
import { Resolve } from '../screens/Resolve';
import { BOARD } from './data';
import { PButton, Scene, type HudItem } from './Scene';
import { Sheet, stopPoly } from './TownPlan';
import { useScale } from './Pix';
import type { Pt } from './path';
import { useMenuVars } from './hooks';

/** Each player's walk this week, from the `moved` events: stop ids in order. */
export function weekJourneys(events: GameEvent[], week: number): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const e of events) {
    if (e.week !== week || e.e !== 'moved' || !e.p) continue;
    const j = out[e.p] ?? (out[e.p] = [e.from]);
    if (j[j.length - 1] !== e.from) j.push(e.from);
    j.push(e.to);
  }
  return out;
}

/** Week report on the board: tokens walk their week while the story sits in a sheet you can put away. */
export function TownResolve({ state, events, onNext, over, room }: { state: GameState; events: GameEvent[]; onNext: () => void; over?: boolean; room?: React.ReactNode }) {
  const [panel, setPanel] = useState<'report' | 'room' | null>('report');
  const sheet = panel === 'report';
  const [run, setRun] = useState(1);
  const s = useScale();
  void s;
  const walks = useMemo(() => weekJourneys(events, state.week), [events, state.week]);
  const journeys = useMemo(() => {
    const j: Record<string, Pt[]> = {};
    for (const p of state.players) {
      const w = walks[p.id];
      const last = BOARD.stops.find((x) => x.id === p.location);
      j[p.id] = w && w.length > 1 ? stopPoly(w) : [[last?.x ?? 0, last?.y ?? 0]];
    }
    return j;
  }, [state.players, walks]);
  const hud: HudItem[] = [{ text: `WEEK ${state.week} OF ${state.config.maxWeeks}`, color: '#ffe27a' }, { text: over ? 'GAME OVER' : 'WHAT HAPPENED' }];
  return (
    <div className="boardscreen px" style={useMenuVars()} data-ref={`screen:resolve week:${state.week}`}>
      <Scene state={state} hud={hud} journeys={journeys} runKey={`resolve:${state.week}:${run}`} animate steps={panel === null} onStop={() => {}} dock={panel === null ? { x: 120, y: 92, w: 144, h: 36 } : null}
        menuItems={room ? [{ ref: 'button:open-room', icon: 'chat', label: 'Table: chat & host tools', run: () => setPanel('room') }] : []}>
        {panel === 'room' && <Sheet title="Table" onClose={() => setPanel(null)}>{room}</Sheet>}
        {panel === 'room' ? null : sheet ? (
          <Sheet title="Week report" onClose={() => setPanel(null)}>
            <Resolve state={state} events={events} over={over} onNext={onNext} />
          </Sheet>
        ) : (
          <>
            <PButton label="REPORT" dataRef="button:show-report" rect={{ x: 140, y: 96, w: 50, h: 12 }} onClick={() => setPanel('report')} />
            <PButton label="REPLAY" dataRef="button:replay-walk" rect={{ x: 194, y: 96, w: 50, h: 12 }} onClick={() => setRun((r) => r + 1)} />
            <PButton label={over ? 'WINNER' : 'SCORES'} dataRef="button:next-from-board" kind="go" rect={{ x: 168, y: 112, w: 50, h: 12 }} onClick={onNext} />
          </>
        )}
      </Scene>
    </div>
  );
}
