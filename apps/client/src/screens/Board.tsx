import { shortName } from '../board/pixfont';
import { scores } from '@hustle/engine';
import type { GameState } from '@hustle/engine';
import { useState, type ReactNode } from 'react';
import { Btn, GoalPips, Panel, Seg, useMode } from '../ui';
import { MAX_HUMANS, isBotSeat, type BotLevel, type BotLevels } from '../session';
import { Art, BigPawn, Ico } from '../board/art';
import { CORE, housingName, jobTitle, locName, money, t } from '../text';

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
    .sort((a, b) => (reveal ? won(b.p.id) - won(a.p.id) : 0) || b.s.met - a.s.met || b.s.netWorth - a.s.netWorth);
  const close = reveal ? [] : rows.filter(({ p, s }) => p.goals.length > 1 && s.met === p.goals.length - 1).map(({ p }) => p.name);
  const humans = state.players.filter((p) => !isBotSeat(state, p.id, bots)).length;
  return (
    <Panel dataRef="panel:scoreboard" title={reveal ? 'Final standings' : `Scoreboard · after week ${state.week}`}>
      {!reveal && <Art name="scores" />}
      <div className="scroll">
        <table className="board" data-ref="table:scoreboard">
          <thead><tr><th>#</th><th>Player</th><th>Goals</th><th>Net worth</th><th>Cash</th><th>Savings</th><th>Happiness</th><th>{CORE ? 'Reliability' : 'Clout'}</th><th>XP</th></tr></thead>
          <tbody>
            {rows.map(({ p, s }, i) => (
              <tr key={p.id} data-ref={`row:player:${p.id}`} className={state.winners?.includes(p.id) ? 'win' : ''}>
                <td className="rank">{i < 3 ? <Ico n={`medal-${i + 1}`} /> : null}<span>{i + 1}</span></td>
                <td className="who"><BigPawn seat={state.players.indexOf(p)} /><b>{p.name}</b>{isBotSeat(state, p.id, bots) ? ` (${bots[p.id] ?? p.bot ?? 'easy'} bot)` : ''}<div className="small muted">{locName(p.location, mode)} · {p.job ? jobTitle(p.job, mode) : 'no job'} · {housingName(p.housing, mode)}</div></td>
                <td className="goalsmet" data-label="Goals"><GoalPips met={s.met} of={p.goals.length} /></td>
                <td className="worth" data-label="Worth">{money(s.netWorth)}</td><td data-label="Cash">{money(p.stats.cash)}</td><td data-label="Savings">{money(p.stats.savings)}</td>
                <td data-label="Happiness">{p.stats.vibes}</td>{CORE ? <td data-label="Reliable">{p.stats.reliability}</td> : <td data-label="Clout">{p.stats.clout}</td>}<td data-label="XP">{p.stats.experience}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {close.length > 0 && <p className="closecall" role="status" data-ref="line:one-away">{t(mode, `${close.join(' and ')}: one goal from glory. Somebody trip them up.`, `${close.join(' and ')}: one goal away from winning.`)}</p>}
      {!reveal && <p className="muted small">{CORE ? t(mode, 'First to hold all four goals at the end of a week wins. Grip matters: they can slip.', 'First to hold all four goals at the end of a week wins. They can be lost again.') : t(mode, 'Most goals met leads. Everyone sees how many you have, nobody sees which. A lady never tells.', 'Most goals met leads. Everyone sees how many you have, but not which ones.')}</p>}
      {!reveal && onHand && onTake && (
        <div className="seatctl" data-ref="panel:seat-control">
          {state.players.map((p) => isBotSeat(state, p.id, bots)
            ? humans < MAX_HUMANS && <Btn key={p.id} dataRef={`button:take-back seat:${p.id}`} onClick={() => onTake(p.id)}>Take {p.name} back from the bot</Btn>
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
