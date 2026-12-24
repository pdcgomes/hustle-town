// Online play (M3 P2): landing (create / join), lobby, the game on a RoomClient, and the reconnect state.
// The game screens are the hot-seat ones; only the plumbing differs. Plans and goals leave the device only as
// messages to the room, which holds them until the week closes (docs/network-architecture.md §5).
import { useEffect, useMemo, useRef, useState } from 'react';
import { content } from '@hustle/content';
import { deserialize, rulesetHash } from '@hustle/engine';
import type { Command } from '@hustle/engine';
import { RoomClient, WsTransport, driveBots, realTimers, type DealCmd, cleanCode, defaultBuild, isCode, joinLink, wsUrl, type Transport } from '@hustle/net';
import { Btn, Panel, Seg, useMode } from '../ui';
import { Draft } from './Draft';
import { LENGTH_OPTIONS, lengthNote } from '../length';
import { useChatPing } from '../audio/hooks';
import { TurnScreen as Turn, ResolveScreen } from './TurnScreen';
import { useView } from '../view';
import { Board } from './Board';
import { Over } from './Over';
import { Deals } from './Deals';
import { Chat, HostTools, Watching } from './OnlineSocial';
import { createRoomOnServer, loadCopy, loadDevice, lastRoom, probeRoom, rememberRoom, saveCopy, saveName, serverBase, ServerSaid } from '../online/device';
import { CORE, SOCIAL, cfg, t } from '../text';
import { Art, BigPawn, NameButton } from '../board/art';
import { randomName } from '../names';

const RULESET = rulesetHash(content);

export interface OnlineProps {
  initialCode?: string | null;
  onExit: () => void;
  /** tests and dev tools can supply their own channel */
  transportFor?: (code: string) => Transport;
  createRoom?: () => Promise<{ code: string }>;
}

export function Online({ initialCode, onExit, transportFor, createRoom }: OnlineProps) {
  const mode = useMode();
  const [code, setCode] = useState<string | null>(null);
  const [name, setName] = useState(() => loadDevice().name || randomName());
  const known = useRef(!!loadDevice().name.trim());   // a made-up name never joins a room by itself
  const [typed, setTyped] = useState(initialCode ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [watch, setWatch] = useState(false);
  const [gone, setGone] = useState<string | null>(null);   // a room that is gone, which this device has a copy of
  const base = useMemo(() => serverBase(), []);

  const need = (): string | null => (name.trim() ? null : t(mode, 'You\'ll need a name first.', 'Please enter a name first.'));
  const create = async () => {
    const e = need(); if (e) { setErr(e); return; }
    saveName(name.trim()); setBusy(true); setErr(null);
    try {
      const r = await (createRoom ?? (() => createRoomOnServer(base)))();
      rememberRoom(r.code); setWatch(false); setCode(r.code);
    } catch (e) { setErr(e instanceof ServerSaid && e.status === 429 ? t(mode, 'You are making rooms faster than the town can build them. Try again in a while.', 'Too many rooms from this connection. Please try again later.') : t(mode, "Couldn't reach the room server. Is it awake?", "Couldn't reach the room server. Please try again.")); }
    setBusy(false);
  };
  /** "Re-host this game": the room is gone but this device kept the last verified week. Make a new room from it. */
  const rehost = async (c: string) => {
    const copy = loadCopy(c);
    if (!copy) return;
    setBusy(true); setErr(null);
    try {
      const r = await createRoomOnServer(base, undefined, { rehost: copy, code: c });
      saveCopy(r.code, copy); rememberRoom(r.code); setGone(null); setWatch(false); setCode(r.code);
    } catch (e) { setErr(e instanceof ServerSaid && e.status === 429 ? t(mode, 'You are making rooms faster than the town can build them. Try again in a while.', 'Too many rooms from this connection. Please try again later.') : t(mode, "Couldn't re-host. The copy on this device may be damaged, or the server is asleep.", "Couldn't re-host the game from this device's copy.")); }
    setBusy(false);
  };
  const join = async (c: string, spectate = false) => {
    const e = need(); if (e) { setErr(e); return; }
    if (!isCode(c)) { setErr(t(mode, 'Room codes are five letters or numbers. Check the group chat.', 'A room code has five letters or numbers.')); return; }
    saveName(name.trim()); setBusy(true); setErr(null);
    try {
      if (!transportFor && !(await probeRoom(base, c))) {
        setErr(t(mode, "No such room. Check the code, or ask for a new one.", 'No room with that code. It may have expired.'));
        setGone(loadCopy(c) ? c : null);
        setBusy(false); return;
      }
      setGone(null); rememberRoom(c); setWatch(spectate); setCode(c);
    } catch { setErr(t(mode, "Couldn't reach the room server. Is it awake?", "Couldn't reach the room server. Please try again.")); }
    setBusy(false);
  };
  // a join link opened the page: go straight in once there is a name
  const auto = useRef(false);
  useEffect(() => { if (initialCode && !auto.current && known.current) { auto.current = true; void join(initialCode); } /* eslint-disable-next-line */ }, []);

  if (code) {
    return <RoomScreen code={code} name={name.trim() || 'Player'} base={base} transportFor={transportFor} spectate={watch}
      onLeave={() => { rememberRoom(null); setCode(null); history.replaceState(null, '', location.pathname + location.search); }} />;
  }
  const rejoin = lastRoom();
  return (
    <main className="screen" data-ref="screen:online">
      <div className="hero" data-ref="panel:hero">
        <Art name="online" />
        <h1>{t(mode, 'Hustle together', 'Play together')}</h1>
        <p>{t(mode, 'Everyone plays at once, in the same town. If you want the good job, get there first.', 'Everyone plays at the same time, live, in the same town. First come, first served.')}</p>
      </div>
      <Panel dataRef="panel:online-start" title="Play online">
        <div className="row" data-ref="field:your-name">
          <label className="label" htmlFor="online-name">Your name</label>
          <span className="nameline">
            <NameButton seat={0} dataRef="button:new-name" onClick={() => setName(randomName([name]))} />
            <input id="online-name" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
          </span>
        </div>
        <Btn dataRef="button:create-room" kind="primary" wide disabled={busy} onClick={() => void create()}>Create a room</Btn>
        <div className="row" data-ref="field:room-code">
          <label className="label" htmlFor="room-code">Room code</label>
          <input id="room-code" className="mono" value={typed} maxLength={9} autoCapitalize="characters" autoCorrect="off" spellCheck={false}
            onChange={(e) => setTyped(cleanCode(e.target.value))} placeholder="K7Q2M" />
          <Btn dataRef="button:join-room" disabled={busy || typed.length !== 5} onClick={() => void join(typed)}>Join</Btn>
          <Btn dataRef="button:watch-room" disabled={busy || typed.length !== 5} onClick={() => void join(typed, true)}>{t(mode, 'Just watch', 'Watch only')}</Btn>
        </div>
        {rejoin && <Btn dataRef="button:rejoin" onClick={() => void join(rejoin)}>Rejoin room {rejoin}</Btn>}
        {err && <p className="why" role="alert" data-ref="error:online">{err}</p>}
        {gone && (
          <div className="stack" data-ref="panel:rehost">
            <p className="small">{t(mode, 'The room is gone, but this device kept the game as it stood after its last finished week. Start a fresh room from it: same seats, same town, and everyone else checks their own copy against yours.', 'The room is gone, but this device has a saved copy of the game from its last finished week. You can start a new room from it.')}</p>
            <Btn dataRef="button:rehost-game" kind="primary" disabled={busy} onClick={() => void rehost(gone)}>Re-host this game</Btn>
          </div>
        )}
        <p className="muted small">Up to 6 players. Bots can fill empty seats. Your name and a private key stay on this device: no accounts.</p>
        <Btn dataRef="button:online-back" onClick={onExit}>Back to hot-seat</Btn>
      </Panel>
    </main>
  );
}

// ------------------------------------------------------------------ one room
function useClient(code: string, name: string, base: string, spectate: boolean, transportFor?: (c: string) => Transport) {
  const [client, setClient] = useState<RoomClient | null>(null);
  const [, bump] = useState(0);
  useEffect(() => {
    const d = loadDevice();
    const transport = transportFor ? transportFor(code) : new WsTransport({ url: wsUrl(base, code) });
    const kept = loadCopy(code);
    const c = new RoomClient({
      transport, identity: { pid: d.pid, token: d.token, name }, build: defaultBuild(RULESET), spectate,
      known: kept ? { week: kept.week, hash: kept.hash } : null, onCopy: (snap) => saveCopy(code, snap),
    });
    // the Host plays the bots' side of every deal
    const stopBots = driveBots(c, { timers: realTimers });
    const off = c.onChange(() => bump((n) => n + 1));
    setClient(c);
    return () => { off(); stopBots(); c.close(); };
  }, [code, name, base, spectate, transportFor]);
  // a second a tick, for the countdown
  useEffect(() => { const i = setInterval(() => bump((n) => n + 1), 1000); return () => clearInterval(i); }, []);
  return client;
}

function RoomScreen({ code, name, base, transportFor, spectate, onLeave }: { code: string; name: string; base: string; transportFor?: (c: string) => Transport; spectate: boolean; onLeave: () => void }) {
  const mode = useMode();
  const c = useClient(code, name, base, spectate, transportFor);
  const down = c && c.link !== 'live';
  let body;
  if (!c) body = <p className="muted">…</p>;
  else if (c.link === 'denied' || (c.link === 'closed' && c.finalCode !== null)) body = <Refused c={c} onLeave={onLeave} />;
  else if (!c.view) body = <Panel dataRef="panel:connecting" title="Connecting"><p className="muted">{t(mode, 'Knocking on the room’s door…', 'Connecting to the room…')}</p></Panel>;
  else if (c.view.stage === 'lobby') body = <Lobby c={c} onLeave={onLeave} />;
  else body = <Game c={c} onLeave={onLeave} />;
  return (
    <div data-ref={`screen:room code:${code}`} className="stack">
      {down && c && c.link !== 'denied' && c.finalCode === null && (
        <p className="banner" role="status" data-ref="banner:link">
          <b>{c.link === 'connecting' ? t(mode, 'Dialling in…', 'Connecting…') : t(mode, 'Lost the signal. Redialling…', 'Connection lost. Trying again…')}</b>{' '}
          {c.replica.state ? t(mode, 'Your seat and your week so far are safe in the room.', 'Your seat and your week so far are saved in the room.') : ''}
        </p>
      )}
      {c?.mismatch && <p className="banner warn" role="alert" data-ref="banner:rehost-mismatch">{t(mode, "This re-hosted game doesn't match the copy on your device. Somebody's copy is off. Check with the host before you play on.", "This re-hosted game does not match your device's copy. Check with the host before you play on.")}</p>}
      {body}
    </div>
  );
}

function Refused({ c, onLeave }: { c: RoomClient; onLeave: () => void }) {
  const mode = useMode();
  const why: Record<string, [string, string]> = {
    version: ['This room runs a different version of the game. Refresh the page and try again.', 'This room runs a different version of the game. Please refresh the page.'],
    token: ["That device name is already taken by someone else's key. Clear this site's data to start fresh.", 'This device id is bound to another key. Clear this site\'s data and try again.'],
    full: ['The room is full, and so is the lobby.', 'The room is full.'],
    expired: ['That room has expired. Make a new one.', 'That room has expired. Please make a new one.'],
    'no-room': ['No such room.', 'No such room.'],
    kicked: ['The host showed you the door. It stays shut.', 'The host removed you from this room.'],
  };
  const key = c.denied ?? (c.finalCode === 4004 ? 'no-room' : c.finalCode === 4005 ? 'kicked' : c.finalCode === 4002 ? 'replaced' : 'other');
  const [s, m] = why[key] ?? (key === 'replaced'
    ? ['You opened this room somewhere else, so this window stepped aside.', 'You opened this room in another window, so this one stopped.']
    : ["The room closed the door on you. Try again in a moment.", 'The room closed the connection. Please try again.']);
  return (
    <Panel dataRef="panel:refused" title="Can't join">
      <p>{t(mode, s, m)}</p>
      <Btn dataRef="button:leave-room" kind="primary" onClick={onLeave}>Back</Btn>
    </Panel>
  );
}

// ------------------------------------------------------------------ lobby
function Lobby({ c, onLeave }: { c: RoomClient; onLeave: () => void }) {
  const mode = useMode();
  const v = c.view!;
  const link = joinLink(typeof location !== 'undefined' ? location.origin + location.pathname.replace(/\/[^/]*$/, '') : '', v.code);
  const [copied, setCopied] = useState(false);
  const mine = v.seats.findIndex((s) => s.kind === 'human' && s.pid === c.pid);
  const seated = v.seats.filter((s) => s.kind !== 'empty');
  const hostName = v.members.find((m) => m.pid === v.host)?.name ?? '…';
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked: the link is shown anyway */ } };
  return (
    <main className="screen" data-ref="screen:lobby">
      <Panel dataRef="panel:room-code" title="Room">
        <p className="roomcode mono" data-ref="text:room-code" aria-label={`Room code ${v.code}`}>{v.code}</p>
        <div className="row"><input readOnly className="mono" aria-label="Join link" data-ref="field:join-link" value={link} onFocus={(e) => e.currentTarget.select()} />
          <Btn dataRef="button:copy-link" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy link'}</Btn></div>
        <p className="muted small">{t(mode, 'Send it to your people. Whoever opens it lands right here.', 'Share the link. Anyone who opens it joins this lobby.')}</p>
      </Panel>
      <Panel dataRef="panel:seats" title={`Seats · ${seated.length}/6`}>
        <ul className="seats" data-ref="list:seats">
          {v.seats.map((s, i) => (
            <li key={i} className="seat" data-ref={`seat:${i + 1} kind:${s.kind}`}>
              <span className={`dot ${s.kind === 'human' ? (s.online ? 'on' : 'off') : ''}`} aria-hidden="true" />
              {s.kind === 'empty' && <>
                <span className="muted">Open seat</span>
                {mine < 0 && !c.isSpectator && <Btn dataRef={`button:take-seat seat:${i + 1}`} onClick={() => c.claimSeat(i)}>Take this seat</Btn>}
                {c.isHost && <>
                  <Btn dataRef={`button:add-bot easy seat:${i + 1}`} onClick={() => c.setBot(i, 'easy')}>+ Easy bot</Btn>
                  <Btn dataRef={`button:add-bot sharp seat:${i + 1}`} onClick={() => c.setBot(i, 'sharp')}>+ Sharp bot</Btn>
                </>}
              </>}
              {s.kind !== 'empty' && <BigPawn seat={seated.indexOf(s)} />}
              {s.kind === 'human' && <>
                <b>{s.name}</b>{s.pid === c.pid && <span className="tag">you</span>}{s.pid === v.host && <span className="tag">host</span>}
                {!s.online && <span className="muted small">offline</span>}
                {s.pid === c.pid && <Btn dataRef="button:leave-seat" onClick={() => c.leaveSeat()}>Stand up</Btn>}
              </>}
              {s.kind === 'bot' && <>
                <b>{s.name}</b><span className="tag">{s.bot} bot</span>
                {c.isHost && <Btn dataRef={`button:remove-bot seat:${i + 1}`} onClick={() => c.setBot(i, null)}>Remove</Btn>}
              </>}
            </li>
          ))}
        </ul>
        {v.members.some((m) => !m.seated) && (
          <p className="muted small" data-ref="line:watching">In the lobby, no seat yet: {v.members.filter((m) => !m.seated).map((m) => m.name).join(', ')}</p>
        )}
      </Panel>
      <Panel dataRef="panel:room-length" title="Game length">
        {c.isHost
          ? <Seg dataRef="toggle:length" value={v.length} options={LENGTH_OPTIONS} onChange={(x) => c.setLength(x)} />
          : <p data-ref="line:length-rule"><b>{LENGTH_OPTIONS.find((o) => o.v === v.length)?.label}</b></p>}
        <p className="muted small" data-ref="line:length">{lengthNote(v.length)}</p>
      </Panel>
      <Panel dataRef="panel:room-rules" title="Week timer">
        {c.isHost
          ? <Seg dataRef="toggle:timed" value={v.timed ? 'timed' : 'untimed'} options={[{ v: 'timed', label: 'Timed (180 s, then 150 s)' }, { v: 'untimed', label: 'Untimed' }]} onChange={(x) => c.setTimed(x === 'timed')} />
          : <p data-ref="line:timer-rule">{v.timed ? 'Timed: 180 seconds a week for the first three, then 150.' : 'Untimed: the week closes when everyone has played, or the host says so.'}</p>}
        <p className="muted small">{t(mode, "Dawdle past the buzzer and your week ends where it stands. Do nothing at all and the autopilot plays it for you.", 'When time runs out your week ends as it stands. If you did nothing, the autopilot plays it.')}</p>
      </Panel>
      {c.isHost
        ? <Btn dataRef="button:start-online" kind="primary" wide disabled={seated.length < 2 || !seated.some((s) => s.kind === 'human')} onClick={() => c.start()}>
            {seated.length < 2 ? 'Need at least two seats' : 'Start the game'}
          </Btn>
        : <p className="muted" data-ref="line:waiting-host">{t(mode, `Waiting for ${hostName} to press the big button.`, `Waiting for ${hostName} to start.`)}</p>}
      {c.lastError && !c.lastError.startsWith('chat-') && <p className="why small" role="alert" data-ref="error:room">{c.lastError}</p>}
      <Chat c={c} />
      {c.isHost && v.members.some((m) => m.pid !== c.pid) && (
        <Panel dataRef="panel:lobby-people" title="People in the room">
          <ul className="plain" data-ref="list:members">
            {v.members.filter((m) => m.pid !== c.pid).map((m) => (
              <li key={m.pid} className="row" data-ref={`member:${m.pid}`}>
                <span>{m.name}{m.spectator ? ' (watching)' : ''}{!m.online ? ' · offline' : ''}</span>
                <Btn dataRef={`button:kick member:${m.pid}`} onClick={() => c.kick(m.pid)}>Kick</Btn>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Btn dataRef="button:leave-room" onClick={onLeave}>Leave room</Btn>
    </main>
  );
}

// ------------------------------------------------------------------ the game
function Game({ c, onLeave }: { c: RoomClient; onLeave: () => void }) {
  const mode = useMode();
  const s = c.planningState();   // the room's game, plus this device's own deals for the open week
  const v = c.view!;
  const seatId = c.seatId;
  const me = s?.players.find((p) => p.id === seatId);
  const [story, setStory] = useState<{ week: number; shown: boolean }>({ week: 0, shown: false });
  // last week's report, to read again during your turn (nothing to show if this device joined after it)
  const closed = c.replica.lastClose;
  const last = useMemo(() => {
    if (!closed || !c.replica.events.some((e) => e.week === closed.week && e.e === 'week-summary')) return undefined;
    return { state: deserialize(closed.state), events: c.replica.events };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closed?.seq]);
  const textView = useView().text;
  useChatPing(c.chat, v.members.find((m) => m.pid === c.pid)?.name);
  if (!s) return <Panel dataRef="panel:starting" title="Starting"><p className="muted">{t(mode, 'Shuffling the town…', 'Setting up the game…')}</p></Panel>;
  const names = (ids: string[]) => ids.map((id) => s.players.find((p) => p.id === id)?.name ?? id).join(', ');
  const hears = (id: string) => !me || id === me.id;
  const left = c.secondsLeft;
  const clock = v.paused ? 'Paused' : left === null ? 'No timer' : `${left}s left`;
  const sendDeal = (cmd: Command) => { if (cmd.t === 'propose-deal' || cmd.t === 'answer-deal') c.sendDeal(cmd as DealCmd); };
  const opens = c.secondsToNext;   // the report stays up until everyone is ready, or this many seconds
  const reading = v.seats.filter((x) => x.kind === 'human' && x.online && !x.ready).map((x) => x.id);
  const waitingOn = (done: string[]) => s.players.filter((p) => !p.bot && !done.includes(p.id)).map((p) => p.id);

  const hostBar = c.isHost && <HostTools c={c} phase={s.phase} />;
  const requests = Object.entries(v.takeRequests);
  const asks = c.isHost && requests.length > 0 && (
    <Panel dataRef="panel:take-requests" title="Seat requests">
      {requests.map(([pid, seat]) => (
        <div key={pid} className="row" data-ref={`request:${pid}`}>
          <span>{v.members.find((m) => m.pid === pid)?.name ?? 'Someone'} wants {v.seats[seat]?.name}'s seat</span>
          <Btn dataRef="button:approve-take" kind="primary" onClick={() => c.answerTake(pid, true)}>Yes</Btn>
          <Btn dataRef="button:deny-take" onClick={() => c.answerTake(pid, false)}>No</Btn>
        </div>
      ))}
    </Panel>
  );
  const spectator = !me && !c.isSpectator && (
    <Panel dataRef="panel:spectating" title="Watching">
      <p>{t(mode, 'No seat for you yet. Grab a bot’s chair if the host allows it.', 'You are watching. You can ask to take over a bot seat.')}</p>
      {v.seats.map((seat, i) => seat.kind === 'bot' && <Btn key={i} dataRef={`button:take-over seat:${i + 1}`} onClick={() => c.takeOver(i)}>Take over {seat.name}</Btn>)}
      {v.takeRequests[c.pid] !== undefined && <p className="muted small">Asked. Waiting for the host.</p>}
    </Panel>
  );
  const wait = (what: string, done: string[]) => (
    <main className="screen" data-ref={`screen:waiting what:${what}`}>
      <Panel dataRef="panel:waiting" title={`Week ${s.week || 1} · ${clock}`} aside={<span className="muted">{c.link === 'live' ? '● live' : '○ reconnecting'}</span>}>
        <p>{t(mode, `${what === 'plans' ? 'That was your week.' : 'Locked in.'} Now we wait on ${names(waitingOn(done)) || 'the clock'}.`, `Done. Waiting for ${names(waitingOn(done)) || 'the timer'}.`)}</p>
        {v.paused && <p className="banner warn" role="status" data-ref="banner:paused">{t(mode, 'The host froze the clock. Take your time.', 'The host paused the timer.')}</p>}
        <p className="muted small">{CORE ? 'Everyone is after the same four goals. First to hold them all at once wins.' : t(mode, "Life goals stay secret until the end. Not even the host can peek.", "Goals stay hidden until the end. That includes the host.")}</p>
      </Panel>
      {SOCIAL && what === 'plans' && me && s.phase === 'planning' && <Deals state={s} me={me} bots={{}} onDeal={sendDeal} error={c.lastError?.startsWith('deal') || c.lastError === 'no-deal' ? c.lastError : null} />}
    </main>
  );

  const room = <>{asks}{hostBar}<Chat c={c} /><Btn dataRef="button:leave-room" onClick={onLeave}>Leave room</Btn></>;
  let main;
  let boardUp = false; // the board overlay is showing: chat and host tools move into its Table sheet
  if (c.isSpectator && (s.phase === 'goal-draft' || s.phase === 'planning')) {
    main = <Watching c={c} state={s} />;
  } else if (c.replica.ended && s.phase !== 'game-over') {
    main = (
      <main className="screen" data-ref="screen:ended-early">
        <Panel dataRef="panel:ended-early" title="Game over, early">
          <p>{t(mode, `The host called it after week ${s.week}. Here's how the money came out.`, `The host ended the game after week ${s.week}. Here are the final scores.`)}</p>
        </Panel>
        <Board state={s} />
      </main>
    );
  } else if (s.phase === 'goal-draft') {
    main = me && !c.goalsSent ? <Draft state={s} me={me} onPick={(g) => c.pickGoals(g)} /> : wait('picks', v.picked);
  } else if (s.phase === 'planning') {
    if (me && !c.planSent) {
      main = (
        <>
          {textView && <p className="muted small" data-ref="line:clock">{clock}{left !== null && left <= 15 ? t(mode, ' · hurry, the buzzer is warming up', ' · almost out of time') : ''}</p>}
          <Turn key={`${me.id}:${s.week}`} last={last?.state.week === s.week - 1 ? last : undefined} state={s} me={me} events={c.replica.events} busy={c.acting || v.paused || c.link !== 'live'} onAct={(steps) => c.act(steps)} error={c.lastError === 'no-deal' || c.lastError?.startsWith('deal') ? c.lastError : null} online note={clock} room={room} bots={{}} onDeal={sendDeal} onHandOver={() => {}}
            onEnd={() => c.submitPlan([])} />
        </>
      );
      boardUp = !textView;
    } else main = wait('plans', v.planned);
  } else if (s.phase === 'week-end') {
    main = story.week === s.week && story.shown
      ? (
        <main className="screen" data-ref={`screen:scoreboard week:${s.week}`}>
          <Board state={s} />
          <div className="bfoot">
          <Btn dataRef="button:re-read" onClick={() => setStory({ week: s.week, shown: false })}>Re-read</Btn>
          {me && (c.readySent
            ? <p data-ref="line:next-week" role="status">{t(mode, `Ready and willing. Waiting on ${names(reading) || 'the room'}.`, `Ready. Waiting for ${names(reading) || 'the room'}.`)}{opens !== null ? ` ${opens}s` : ''}</p>
            : <Btn dataRef="button:ready-next" kind="primary" wide onClick={() => c.readyNext()}>{`Ready for week ${s.week + 1}${opens !== null ? ` (${opens}s)` : ''}`}</Btn>)}
          {c.isHost && opens === null && reading.length > 0 && v.stage === 'between' && <Btn dataRef="button:open-next" onClick={() => c.closeWeek()}>Open week {s.week + 1} now</Btn>}
          </div>
        </main>
      )
      : <ResolveScreen state={s} events={c.replica.events} hears={hears} self={me?.id} room={room} note={opens !== null ? `NEXT WEEK IN ${opens}S` : undefined} onNext={() => setStory({ week: s.week, shown: true })} />;
    boardUp = !textView && !(story.week === s.week && story.shown);
  } else {
    main = story.week === -1 || story.shown
      ? <Over state={s} events={c.replica.events} cheer={!me || (s.winners ?? []).includes(me.id)} onStory={() => setStory({ week: -1, shown: false })} onNew={onLeave} />
      : <ResolveScreen state={s} events={c.replica.events} hears={hears} self={me?.id} over room={room} onNext={() => setStory({ week: s.week, shown: true })} />;
    boardUp = !textView && !(story.week === -1 || story.shown);
  }
  if (boardUp) return <div data-ref="screen:online-game">{main}</div>;
  return (
    <div className="stack" data-ref="screen:online-game">
      {c.desynced && <p className="banner warn" role="alert" data-ref="banner:desync">{t(mode, "Your game disagrees with the room's. Reload the page to rejoin from the log.", 'Your game is out of step with the room. Please reload to resync.')}</p>}
      {v.paused && !(me && c.planSent) && <p className="banner warn" role="status" data-ref="banner:paused-game">{t(mode, 'The host froze the clock.', 'The host paused the timer.')}</p>}
      {spectator}{asks}{main}{hostBar}
      <Chat c={c} />
      <Btn dataRef="button:leave-room" onClick={onLeave}>Leave room</Btn>
    </div>
  );
}
