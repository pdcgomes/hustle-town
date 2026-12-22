import { scores } from '@hustle/engine';
import type { GameState } from '@hustle/engine';
import { useState, type ReactNode } from 'react';
import { Btn, Panel, Seg, useMode } from '../ui';
import { isBotSeat, type BotLevel, type BotLevels } from '../session';
import { housingName, jobTitle, locName, money } from '../text';

export function Board({ state, nextName, onNext, reveal, bots = {}, onHand, onTake, extra }: {
  state: GameState; nextName?: string; onNext?: () => void; reveal?: boolean; bots?: BotLevels; extra?: ReactNode;
  onHand?: (id: string, level: BotLevel) => void; onTake?: (id: string) => void;
}) {
  const [lvl, setLvl] = useState<BotLevel>('sharp');
  const [asking, setAsking] = useState<string | null>(null);
  const mode = useMode();
  const sc = scores(state);
  const rows = state.players.map((p) => ({ p, s: sc.find((x) => x.p === p.id)! })).sort((a, b) => b.s.netWorth - a.s.netWorth);
  return (
    <Panel dataRef="panel:scoreboard" title={reveal ? 'Final standings' : `Scoreboard · after week ${state.week}`}>
      <div className="scroll">
        <table className="board" data-ref="table:scoreboard">
          <thead><tr><th>#</th><th>Player</th><th>Net worth</th><th>Cash</th><th>Savings</th><th>Vibes</th><th>Clout</th><th>XP</th>{reveal && <th>Goals met</th>}</tr></thead>
          <tbody>
            {rows.map(({ p, s }, i) => (
              <tr key={p.id} data-ref={`row:player:${p.id}`} className={state.winners?.includes(p.id) ? 'win' : ''}>
                <td>{i + 1}</td>
                <td className="who"><b>{p.name}</b>{isBotSeat(state, p.id, bots) ? ` (${bots[p.id] ?? 'bot'} bot)` : ''}<div className="small muted">{locName(p.location, mode)} · {p.job ? jobTitle(p.job, mode) : 'no job'} · {housingName(p.housing, mode)}</div></td>
                <td>{money(s.netWorth)}</td><td>{money(p.stats.cash)}</td><td>{money(p.stats.savings)}</td>
                <td>{p.stats.vibes}</td><td>{p.stats.clout}</td><td>{p.stats.experience}</td>
                                {reveal && <td>{s.met}/{state.config.goalKeep}</td>}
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
      {onNext && <div className="bfoot">{extra}<Btn dataRef="button:next-week" kind="primary" wide onClick={onNext}>{nextName ? `Next week: pass to ${nextName}` : 'Next week'}</Btn></div>}
    </Panel>
  );
}
