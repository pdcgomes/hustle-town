// Online table extras (M3 P3): chat, the Host's tools, and the spectator's view.
import { useState } from 'react';
import type { GameState } from '@hustle/engine';
import { CHAT_MAX, type RoomClient } from '@hustle/net';
import { Btn, Panel, Seg, useMode } from '../ui';
import { Board } from './Board';
import { t } from '../text';

const CHAT_ERR: Record<string, [string, string]> = {
  'chat-slow': ['Easy, chatterbox. Give the room a few seconds.', 'You are sending messages too fast. Wait a few seconds.'],
  'chat-long': ['That is a speech, not a message. Keep it under 200 characters.', 'Messages can be at most 200 characters.'],
};

/** Table chat: the room keeps the last few lines for as long as the room lives (30 days after the last activity), never more. */
export function Chat({ c }: { c: RoomClient }) {
  const mode = useMode();
  const [text, setText] = useState('');
  const send = () => { if (text.trim()) { c.say(text); setText(''); } };
  const err = c.lastError && CHAT_ERR[c.lastError] ? t(mode, ...CHAT_ERR[c.lastError]!) : null;
  return (
    <Panel dataRef="panel:chat" title="Table chat">
      <ul className="plain chat" data-ref="list:chat" aria-live="polite">
        {c.chat.length === 0 && <li className="muted small" data-ref="chat:empty">{t(mode, 'Quiet table. Say something suspicious.', 'No messages yet.')}</li>}
        {c.chat.slice(-30).map((l) => (
          <li key={l.n} data-ref={`chat:line n:${l.n}${l.spectator ? ' spectator' : ''}`}>
            <b>{l.name}{l.spectator ? ' (watching)' : ''}:</b> {l.text}
          </li>
        ))}
      </ul>
      <div className="row" data-ref="field:chat">
        <input aria-label="Chat message" maxLength={CHAT_MAX} value={text} placeholder={t(mode, 'Trash talk goes here', 'Type a message')}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(); }} />
        <Btn dataRef="button:send-chat" disabled={!text.trim()} onClick={send}>Send</Btn>
      </div>
      {err && <p className="why small" role="alert" data-ref="error:chat">{err}</p>}
    </Panel>
  );
}

/** Everything only the Host may do once a game is on: clock, ending, bots for absent players, removing people, passing the role. */
export function HostTools({ c, phase }: { c: RoomClient; phase: GameState['phase'] }) {
  const mode = useMode();
  const v = c.view!;
  const [kicking, setKicking] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const clockOn = phase === 'planning' || phase === 'goal-draft';
  const others = v.members.filter((m) => m.pid !== c.pid);
  return (
    <Panel dataRef="panel:host-tools" title="Host tools">
      {clockOn && (
        <div className="row">
          <Seg dataRef="toggle:timed" value={v.timed ? 'timed' : 'untimed'} options={[{ v: 'timed', label: 'Timed' }, { v: 'untimed', label: 'Untimed' }]} onChange={(x) => c.setTimed(x === 'timed')} />
          <Btn dataRef={v.paused ? 'button:resume' : 'button:pause'} onClick={() => c.pause(!v.paused)}>{v.paused ? t(mode, 'Start the clock again', 'Resume the timer') : t(mode, 'Freeze the clock', 'Pause the timer')}</Btn>
          <Btn dataRef="button:close-now" onClick={() => (phase === 'planning' ? c.closeWeek() : c.closeDraft())}>{phase === 'planning' ? 'Close the week now' : 'Close the draft now'}</Btn>
        </div>
      )}
      {v.seats.map((seat, i) => seat.kind === 'human' && seat.pid !== c.pid && (
        <Btn key={i} dataRef={`button:bot-takes seat:${i + 1}`} onClick={() => c.setBot(i, 'easy')}>
          {seat.online ? t(mode, `Swap ${seat.name} for a bot`, `Replace ${seat.name} with a bot`) : t(mode, `Let a bot cover for ${seat.name}`, `Let a bot play ${seat.name}'s seat`)}
        </Btn>
      ))}
      {others.length > 0 && (
        <ul className="plain" data-ref="list:members">
          {others.map((m) => (
            <li key={m.pid} className="row" data-ref={`member:${m.pid}`}>
              <span>{m.name}{m.spectator ? ' (watching)' : ''}{!m.online ? ' · offline' : ''}</span>
              {m.online && !m.spectator && <Btn dataRef={`button:make-host member:${m.pid}`} onClick={() => c.transferHost(m.pid)}>Make host</Btn>}
              {kicking === m.pid
                ? <>
                    <Btn dataRef={`button:confirm-kick member:${m.pid}`} kind="danger" onClick={() => { c.kick(m.pid); setKicking(null); }}>{t(mode, 'Yes, show them the door', 'Yes, remove them')}</Btn>
                    <Btn dataRef="button:cancel-kick" onClick={() => setKicking(null)}>Keep them</Btn>
                  </>
                : <Btn dataRef={`button:kick member:${m.pid}`} onClick={() => setKicking(m.pid)}>Kick</Btn>}
            </li>
          ))}
        </ul>
      )}
      {!v.ending && (ending
        ? <div className="row">
            <Btn dataRef="button:confirm-end-game" kind="danger" onClick={() => { c.endGame(); setEnding(false); }}>{t(mode, 'Yes, call it. Count the money.', 'Yes, end the game after this week')}</Btn>
            <Btn dataRef="button:cancel-end-game" onClick={() => setEnding(false)}>Play on</Btn>
          </div>
        : <Btn dataRef="button:end-game" onClick={() => setEnding(true)}>{t(mode, 'End the game after this week', 'End the game after this week')}</Btn>)}
      {v.ending && <p className="muted small" data-ref="line:ending">{t(mode, 'The game ends when this week closes.', 'The game will end when this week closes.')}</p>}
    </Panel>
  );
}

/** A spectator sees the town and the scores, never anyone's plans or goals (the room holds those until they are public). */
export function Watching({ c, state }: { c: RoomClient; state: GameState }) {
  const mode = useMode();
  const left = c.secondsLeft;
  return (
    <main className="screen" data-ref={`screen:watching week:${state.week}`}>
      <Panel dataRef="panel:spectating" title={`Watching · Week ${state.week || 1}${c.view?.paused ? ' · paused' : left !== null ? ` · ${left}s left` : ''}`} aside={<span className="muted">{c.link === 'live' ? '● live' : '○ reconnecting'}</span>}>
        <p>{t(mode, 'You are in the cheap seats. Plans and life goals stay secret until the week closes.', 'You are watching. Plans and goals stay hidden until the week closes.')}</p>
      </Panel>
      <Board state={state} />
    </main>
  );
}
