import { useMemo } from 'react';
import type { GameEvent, GameState } from '@hustle/engine';
import { Btn, Panel, useMode } from '../ui';
import { buildStory, lastPlaceBark } from '../story';
import { Art, BigPawn } from '../board/art';
import { ChipSays } from '../board/Chip';
import { t } from '../text';

export function Resolve({ state, events, onNext, over }: { state: GameState; events: GameEvent[]; onNext: () => void; over?: boolean }) {
  const mode = useMode();
  const secs = useMemo(() => buildStory(events, state, state.week, mode, !!over), [events, state, mode, over]);
  const last = useMemo(() => lastPlaceBark(state, events, mode), [state, events, mode]);
  return (
    <main data-ref={`screen:resolve week:${state.week}`} className="screen paper">
      <header className="mast">
        <Art name="masthead" />
        <h1>Week {state.week} of {state.config.maxWeeks}: what happened</h1>
        <p className="price">{t(mode, '$2. No refunds, no fact-checks.', 'Late edition. $2.')}</p>
      </header>
      <div className="columns">
      {secs.map((s) => (
        <Panel key={s.id} dataRef={`panel:story ${s.id}`} className={`story-${s.kind}`} title={<>{s.kind === 'player' && <BigPawn seat={state.players.findIndex((p) => `player:${p.id}` === s.id)} />}{s.title}</>}>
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
      </div>
      {last && <ChipSays dataRef="bark:player-last" to={state.players.find((p) => p.id === last.who)?.name}>{last.text}</ChipSays>}
      <div className="bfoot"><Btn dataRef="button:to-scoreboard" kind="primary" wide onClick={onNext}>{over ? 'See who won' : 'Scoreboard'}</Btn></div>
    </main>
  );
}
