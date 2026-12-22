import { Turn } from './Turn';
import { Resolve } from './Resolve';
import { TownTurn, type TurnProps } from '../board/TownTurn';
import { TownResolve } from '../board/TownResolve';
import { useView } from '../view';
import type { GameEvent, GameState } from '@hustle/engine';
import { useTurnSounds, useWeekSounds } from '../audio/hooks';

/** Your turn: the town board by default, the plain text screen in Text mode. */
export function TurnScreen(p: TurnProps) {
  const { text } = useView();
  useTurnSounds(p.state, p.me.id, p.error);
  return text ? <Turn {...p} /> : <TownTurn {...p} />;
}

/** Week report: the board with walking pawns by default, the plain text report in Text mode. */
export function ResolveScreen(p: { state: GameState; events: GameEvent[]; onNext: () => void; over?: boolean; room?: React.ReactNode; hears?: (playerId: string) => boolean; /** Online: how long the report stays up. */ note?: string; /** The one person who played on this device: their own week isn't walked again. */ self?: string }) {
  const { text } = useView();
  const { room, hears, note, self, ...plain } = p;
  useWeekSounds(p.state, p.events, hears);
  return text ? <Resolve {...plain} /> : <TownResolve {...plain} room={room} note={note} self={self} />;
}
