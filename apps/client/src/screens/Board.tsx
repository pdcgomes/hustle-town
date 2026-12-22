import { shortName } from '../board/pixfont';
import { scores } from '@hustle/engine';
import type { GameState } from '@hustle/engine';
import { useState, type ReactNode } from 'react';
import { Btn, Panel, Seg, useMode } from '../ui';
import { isBotSeat, type BotLevel, type BotLevels } from '../session';
import { Art, BigPawn, Ico } from '../board/art';
import { housingName, jobTitle, locName, money } from '../text';

export function Board({ state, nextName, onNext, reveal, bots = {}, onHand, onTake, extra }: {
  state: GameState; nextName?: string; onNext?: () => void; reveal?: boolean; bots?: BotLevels; extra?: ReactNode;
  onHand?: (id: string, level: BotLevel) => void; onTake?: (id: string) => void;
}) {
  const [lvl, setLvl] = useState<BotLevel>('sharp');
  const [asking, setAsking] = useState<string | null>(null);
  const mode = useMode();
  const sc = scores(state);
  const won = (id: string) => (state.winners?.includes(id) ? 1 : 0); // the final table agrees with the podium
  const rows = state.players.map((p) => ({ p, s: sc.find((x) => x.p === p.id)! }))
    .sort((a, b) => (reveal ? won(b.p.id) - won(a.p.id) : 0) || b.s.netWorth - a.s.netWorth);
  return (
    <Panel dataRef="panel:scoreboard" title={reveal ? 'Final standings' : `Scoreboard · after week ${state.week}`}>
      {!reveal && <Art name="scores" />}
      <div className="scroll">
        <table className="board" data-ref="table:scoreboard">
          <thead><tr><th>#</th><th>Player</th><th>Net worth</th><th>Cash</th><th>Savings</th><th>Vibes</th><th>Clout</th><th>XP</th>{reveal && <th>Goals met</th>}</tr></thead>
          <tbody>
            {rows.map(({ p, s }, i) => (
              <tr key={p.id} data-ref={`row:player:${p.id}`} className={state.winners?.includes(p.id) ? 'win' : ''}>
                <td className="rank">{i < 3 ? <Ico n={`medal-${i + 1}`} /> : null}<span>{i + 1}</span></td>
                <td className="who"><BigPawn seat={state.players.indexOf(p)} /><b>{p.name}</b>{isBotSeat(state, p.id, bots) ? ` (${bots[p.id] ?? 'bot'} bot)` : ''}<div className="small muted">{locName(p.location, mode)} · {p.job ? jobTitle(p.job, mode) : 'no job'} · {housingName(p.housing, mode)}</div></td>
                <td className="worth" data-label="Worth">{money(s.netWorth)}</td><td data-label="Cash">{money(p.stats.cash)}</td><td data-label="Savings">{money(p.stats.savings)}</td>
                <td data-label="Vibes">{p.stats.vibes}</td><td data-label="Clout">{p.stats.clout}</td><td data-label="XP">{p.stats.experience}</td>
                {reveal && <td className="goalsmet" data-label="Goals met">{s.met}/{state.config.goalKeep}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!reveal && <p className="muted small">Life goals stay secret until the end. Your own progress is on your planning screen.</p>}
      {!reveal && onHand && onTake && (
        <div className="seatctl" data-ref="panel:seat-control">
          {state.players.map((p) => isBotSeat(state, p.id, bots)
            ? <Btn key={p.id} dataRef={`button:take-back seat:${p.id}`} onClick={() => onTake(p.id)}>Take {p.name} back from the bot</Btn>
            : asking === p.id
              ? (
                <span key={p.id} className="row" data-ref={`confirm:hand-over seat:${p.id}`}>
                  <span>Let a bot play {p.name}?</span>
                  <Seg dataRef="toggle:bot-level" value={lvl} options={[{ v: 'easy', label: 'Easy' }, { v: 'sharp', label: 'Sharp' }]} onChange={setLvl} />
                  <Btn dataRef="button:confirm-hand-over" kind="danger" onClick={() => { setAsking(null); onHand(p.id, lvl); }}>Yes, hand over</Btn>
                  <Btn dataRef="button:cancel" onClick={() => setAsking(null)}>Cancel</Btn>
                </span>
              )
              : <Btn key={p.id} dataRef={`button:hand-over seat:${p.id}`} onClick={() => setAsking(p.id)}>Let a bot play {p.name}</Btn>)}
        </div>
      )}
      {onNext && <div className="bfoot">{extra}<Btn dataRef="button:next-week" kind="primary" wide onClick={onNext}>{nextName ? `Next week: pass to ${shortName(nextName, 14)}` : 'Next week'}</Btn></div>}
    </Panel>
  );
}
