import { useEffect } from 'react';
import { Btn, Panel, useMode } from '../ui';
import { once } from '../audio/cues';
import { sfx } from '../audio/player';
import type { GameEvent, GameState } from '@hustle/engine';
import { Board } from './Board';
import { GoalList } from '../Info';
import { bark } from '../story';
import { CORE, t } from '../text';
import { scores } from '@hustle/engine';
import { BigPawn, WinnerArt } from '../board/art';
import { ChipSays } from '../board/Chip';

export function Over({ state, events, onStory, onNew, cheer = true }: { state: GameState; events: GameEvent[]; onStory: () => void; onNew: () => void; /** Someone at this device won. */ cheer?: boolean }) {
  const mode = useMode();
  void events;
  useEffect(() => { once('over', `${state.seed}:${state.week}`, () => sfx(cheer ? 'won' : 'lost')); }, [state.seed, state.week, cheer]);
  const winners = (state.winners ?? []).map((id) => state.players.find((p) => p.id === id)!.name);
  // podium order: winners first, then goals met, then net worth
  const worth = scores(state);
  const won = (i: number) => (state.winners?.includes(state.players[i]!.id) ? 1 : 0);
  const order = state.players.map((_, i) => i).sort((a, b) => won(b) - won(a) || state.players[b]!.met.length - state.players[a]!.met.length || worth.find((x) => x.p === state.players[b]!.id)!.netWorth - worth.find((x) => x.p === state.players[a]!.id)!.netWorth);
  const line = bark('game-won', state, 'over', mode);
  return (
    <main data-ref="screen:game-over" className="screen over">
      <div className="hero" data-ref="panel:winner">
        <WinnerArt seats={order} winners={order.filter((i) => won(i))} />
        <p className="eyebrow">{t(mode, 'And the hustle goes to…')}</p>
        <h1>{winners.length ? winners.join(' & ') : 'Nobody'}</h1>
        <p>{state.week >= state.config.maxWeeks ? `After ${state.config.maxWeeks} weeks of questionable decisions.` : `Finished in week ${state.week}.`}</p>
        {line && <ChipSays dataRef="bark:game-won">{line}</ChipSays>}
      </div>
      <Board state={state} reveal />
      <Panel dataRef="panel:reveal" title={CORE ? 'How close everyone got' : 'The secret goals, revealed'}>
        {state.players.map((p, i) => (
          <div key={p.id} data-ref={`reveal:${p.id}`} className="reveal">
            <h3><BigPawn seat={i} />{p.name}</h3>
            <GoalList state={state} p={p} reveal />
          </div>
        ))}
      </Panel>
      <div className="row bfoot">
        <Btn dataRef="button:last-week" onClick={onStory}>Re-read last week</Btn>
        <Btn dataRef="button:new-game" kind="primary" onClick={onNew}>New game</Btn>
      </div>
    </main>
  );
}
