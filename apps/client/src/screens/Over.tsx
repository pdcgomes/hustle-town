import { useEffect } from 'react';
import { Btn, Panel, useMode } from '../ui';
import { once } from '../audio/cues';
import { sfx } from '../audio/player';
import type { GameEvent, GameState } from '@hustle/engine';
import { Board } from './Board';
import { GoalList } from '../Info';
import { bark } from '../story';
import { t } from '../text';

export function Over({ state, events, onStory, onNew, cheer = true }: { state: GameState; events: GameEvent[]; onStory: () => void; onNew: () => void; /** Someone at this device won. */ cheer?: boolean }) {
  const mode = useMode();
  void events;
  useEffect(() => { once('over', `${state.seed}:${state.week}`, () => sfx(cheer ? 'won' : 'lost')); }, [state.seed, state.week, cheer]);
  const winners = (state.winners ?? []).map((id) => state.players.find((p) => p.id === id)!.name);
  const line = bark('game-won', state, 'over', mode);
  return (
    <main data-ref="screen:game-over" className="screen">
      <div className="hero" data-ref="panel:winner">
        <p className="eyebrow">{t(mode, 'And the hustle goes to…')}</p>
        <h1>{winners.length ? winners.join(' & ') : 'Nobody'}</h1>
        <p>{state.week >= state.config.maxWeeks ? `After ${state.config.maxWeeks} weeks of questionable decisions.` : `Finished in week ${state.week}.`}</p>
        {line && <p className="bark"><b>Chip:</b> {line}</p>}
      </div>
      <Board state={state} reveal />
      <Panel dataRef="panel:reveal" title="The secret goals, revealed">
        {state.players.map((p) => (
          <div key={p.id} data-ref={`reveal:${p.id}`} className="reveal">
            <h3>{p.name}</h3>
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
