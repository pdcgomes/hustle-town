import { Plan } from './Plan';
import { Resolve } from './Resolve';
import { TownPlan, type TownPlanProps } from '../board/TownPlan';
import { TownResolve } from '../board/TownResolve';
import { useView } from '../view';
import type { GameEvent, GameState } from '@hustle/engine';

/** Planning: the town board by default, the plain text screen in Text mode. */
export function PlanScreen(p: TownPlanProps) {
  const { text } = useView();
  return text ? <Plan {...p} /> : <TownPlan {...p} />;
}

/** Week report: the board with walking pawns by default, the plain text report in Text mode. */
export function ResolveScreen(p: { state: GameState; events: GameEvent[]; onNext: () => void; over?: boolean; room?: React.ReactNode }) {
  const { text } = useView();
  const { room, ...plain } = p;
  return text ? <Resolve {...plain} /> : <TownResolve {...p} room={room} />;
}
