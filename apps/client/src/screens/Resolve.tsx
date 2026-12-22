import { useMemo, useState } from 'react';
import type { GameEvent, GameState } from '@hustle/engine';
import { Btn, GoalPips, Panel, useMode } from '../ui';
import { buildStory, lastPlaceBark } from '../story';
import { buildHeadlines, type Headline } from '../headlines';
import { Art, BigPawn } from '../board/art';
import { ChipSays } from '../board/Chip';
import { t } from '../text';

/** The week as reported by the Town Tattler: a few headlines each, with the whole story one tap away. */
export function Resolve({ state, events, onNext, over, nextLabel }: { state: GameState; events: GameEvent[]; onNext: () => void; over?: boolean; nextLabel?: string }) {
  const [full, setFull] = useState(false);
  const mode = useMode();
  return (
    <main data-ref={`screen:resolve week:${state.week}`} className="screen paper">
      <header className="mast">
        <Art name="masthead" />
        <h1>Week {state.week} of {state.config.maxWeeks}: what happened</h1>
        {full && <p className="price">{t(mode, '$2. No refunds, no fact-checks.', 'Late edition. $2.')}</p>}
      </header>
      {full ? <FullStory state={state} events={events} over={over} /> : <Headlines state={state} events={events} over={over} />}
      <div className="bfoot">
        <Btn dataRef={full ? 'button:headlines' : 'button:full-story'} onClick={() => setFull(!full)}>{full ? 'Headlines' : 'Full story'}</Btn>
        <Btn dataRef="button:to-scoreboard" kind="primary" wide onClick={onNext}>{nextLabel ?? (over ? 'See who won' : 'Scoreboard')}</Btn>
      </div>
    </main>
  );
}

const HeadLine = ({ l }: { l: Headline }) => (
  <li data-ref={l.ref} className={`ln hl ${l.good ? 'k-good' : 'k-bad'}`}><span>{l.text}{l.sub && <span className="muted"> {l.sub}</span>}</span></li>
);

function Headlines({ state, events, over }: { state: GameState; events: GameEvent[]; over?: boolean }) {
  const mode = useMode();
  const news = useMemo(() => buildHeadlines(events, state, state.week, mode, !!over), [events, state, mode, over]);
  return (
    <>
      {news.town.length > 0 && <ul className="story townnews" data-ref="panel:headlines town">{news.town.map((l) => <li key={l.key} data-ref={l.ref} className="ln k-news"><span><b>{l.text}</b>{l.sub && <span className="muted"> {l.sub}</span>}</span></li>)}</ul>}
      <div className="columns">
        {news.players.map((n) => {
          const i = state.players.findIndex((p) => p.id === n.id), p = state.players[i]!;
          return (
            <Panel key={n.id} dataRef={`panel:headlines player:${n.id}`} className="story-player" title={<><BigPawn seat={i} />{p.name} <span className="weekchips" data-ref="line:week-totals">{n.chips.map((c, k) => <span key={k} className={`pill ${c.good ? 'good' : 'bad'}`}>{c.text}</span>)}</span></>} aside={<GoalPips met={p.met.length} of={p.goals.length} />}>
              <ul className="story">{n.lines.map((l) => <HeadLine key={l.key} l={l} />)}</ul>
            </Panel>
          );
        })}
      </div>
      {news.bark && <ChipSays dataRef="bark:headline">{news.bark}</ChipSays>}
    </>
  );
}

function FullStory({ state, events, over }: { state: GameState; events: GameEvent[]; over?: boolean }) {
  const mode = useMode();
  const secs = useMemo(() => buildStory(events, state, state.week, mode, !!over), [events, state, mode, over]);
  const last = useMemo(() => lastPlaceBark(state, events, mode), [state, events, mode]);
  return (
    <>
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
    </>
  );
}
