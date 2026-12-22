import { Plan } from './Plan';
import { Resolve } from './Resolve';
import { TownPlan, type TownPlanProps } from '../board/TownPlan';
import { TownResolve } from '../board/TownResolve';
import { useView } from '../view';
import type { GameEvent, GameState } from '@hustle/engine';
import { usePlanSounds, useWeekSounds } from '../audio/hooks';

/** Planning: the town board by default, the plain text screen in Text mode. */
export function PlanScreen(p: TownPlanProps) {
  const { text } = useView();
  usePlanSounds(p.state, p.me.id, p.error);
  return text ? <Plan {...p} /> : <TownPlan {...p} />;
}

/** Week report: the board with walking pawns by default, the plain text report in Text mode. */
export function ResolveScreen(p: { state: GameState; events: GameEvent[]; onNext: () => void; over?: boolean; room?: React.ReactNode; hears?: (playerId: string) => boolean; /** Online: how long the report stays up. */ note?: string }) {
  const { text } = useView();
  const { room, hears, note, ...plain } = p;
  useWeekSounds(p.state, p.events, hears);
  return text ? <Resolve {...plain} /> : <TownResolve {...plain} room={room} note={note} />;
}
