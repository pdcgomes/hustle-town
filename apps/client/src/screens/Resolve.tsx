import { useMemo } from 'react';
import type { GameEvent, GameState } from '@hustle/engine';
import { Btn, Panel, useMode } from '../ui';
import { buildStory, lastPlaceBark } from '../story';
import { cfg } from '../text';

export function Resolve({ state, events, onNext, over }: { state: GameState; events: GameEvent[]; onNext: () => void; over?: boolean }) {
  const mode = useMode();
  const secs = useMemo(() => buildStory(events, state, state.week, mode, !!over), [events, state, mode, over]);
  const last = useMemo(() => lastPlaceBark(state, events, mode), [state, events, mode]);
  return (
    <main data-ref={`screen:resolve week:${state.week}`} className="screen">
      <h1>Week {state.week} of {cfg.maxWeeks}: what happened</h1>
      {secs.map((s) => (
        <Panel key={s.id} dataRef={`panel:story ${s.id}`} title={s.title}>
          <ul className="story">
            {s.lines.map((l) => (
              <li key={l.key} data-ref={l.ref} className={`ln k-${l.kind}`}>
                {l.kind === 'bark' && <b className="chip">Chip</b>}
                {l.hour !== undefined && l.kind !== 'bark' && <span className="hr">h{l.hour}</span>}
                <span>{l.kind === 'news' ? <b>{l.text}</b> : l.text}{l.chips?.map((c, i) => <span key={i} className={`pill ${c.good ? 'good' : 'bad'}`}>{c.text}</span>)}{l.sub && <><br /><span className="muted small">{l.sub}</span></>}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ))}
      {last && <p className="bark" data-ref="bark:player-last"><b>Chip, to {state.players.find((p) => p.id === last.who)?.name}:</b> {last.text}</p>}
      <div className="bfoot"><Btn dataRef="button:to-scoreboard" kind="primary" wide onClick={onNext}>{over ? 'See who won' : 'Scoreboard'}</Btn></div>
    </main>
  );
}
