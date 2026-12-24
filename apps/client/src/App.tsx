import { useEffect, useMemo, useRef, useState } from 'react';
import { priority } from '@hustle/engine';
import { Btn, Dialog, MenuCtx, ModeCtx, Seg } from './ui';
import { Title, type ResumeInfo } from './screens/Title';
import { Options } from './screens/Options';
import { HowToOverlay } from './screens/HowTo';
import { Setup } from './screens/Setup';
import { useMenuVars } from './board/hooks';
import { Pass } from './screens/Pass';
import { Draft } from './screens/Draft';
import { TurnScreen as Turn, ResolveScreen as Resolve } from './screens/TurnScreen';
import { Board } from './screens/Board';
import { Framed } from './board/Framed';
import { Over } from './screens/Over';
import { Online } from './screens/Online';
import { lastRoom, lastSurface, rememberSurface } from './online/device';
import { codeFromLocation } from '@hustle/net';
import { Rejected, fromJson, handOver, isBotSeat, newSession, play, playerOf, run, routeOf, takeBack, toJson, type BotLevel, type Session, type Setup as SetupT } from './session';
import { bark } from './story';
import { shortName } from './board/pixfont';
import { loadPrefs, loadSave, storePrefs, storeSave, type Bundle } from './persist';
import { BUILD_ID, hitTest } from './refs';
import { CORE, t, type Mode } from './text';
import { goalsNote } from './length';

type Stage = 'story' | 'board';
type Page = 'title' | 'setup' | 'options';

export function App({ initial }: { initial: Bundle }) {
  const boot = useMemo(() => {
    const json = initial.save ?? loadSave();
    const s = json ? fromJson(json) : null;
    return { saved: s, fromHot: !!initial.save && !!s && s.state.phase !== 'game-over' };
  }, [initial]);
  const [saved, setSaved] = useState<Session | null>(boot.saved);
  const [sess, setSess] = useState<Session | null>(boot.saved);
  const [mode, setModeState] = useState<Mode>(initial.prefs?.mode ?? loadPrefs().mode);
  const [unlocked, setUnlocked] = useState<string>('');
  const [page, setPage] = useState<Page>('title'); // shown while no game is open
  const vars = useMenuVars();
  const [stage, setStage] = useState<Stage>(boot.saved?.state.phase === 'game-over' ? 'board' : 'story');
  const [error, setError] = useState<string | null>(null);
  const [replace, setReplace] = useState<SetupT | null>(null);
  const [help, setHelp] = useState(false);   // on top of whatever is going on, so nothing underneath (a room, an open shop) is lost
  // online play: a join link (`#/r/CODE`) opens it straight away
  const [online, setOnline] = useState<{ code: string | null } | null>(() => { const c = codeFromLocation(location.hash, location.pathname, location.search); if (c) return { code: c }; const last = lastRoom(); return lastSurface() === 'online' && last ? { code: last } : null; });
  useEffect(() => { rememberSurface(online ? 'online' : 'hotseat'); }, [online]);

  // hot-republish snapshot always reads the latest values
  const latest = useRef<Bundle>({});
  latest.current = { save: sess ? toJson(sess) : saved ? toJson(saved) : null, prefs: { mode } };
  useEffect(() => { window.claude?.hot?.snapshot?.(() => latest.current); }, []);
  useEffect(() => {
    window.__hustle = { hitTest, build: BUILD_ID, state: () => sess?.state, log: () => sess?.log };
  }, [sess]);

  const setMode = (m: Mode) => { setModeState(m); storePrefs({ mode: m }); };
  const commit = (s: Session) => { setSess(s); setSaved(s); storeSave(toJson(s)); };

  const startGame = (setup: SetupT) => {
    const s = newSession(setup);
    setReplace(null); setError(null); setUnlocked(''); setStage('story');
    commit(s);
  };
  const tryStart = (setup: SetupT) => (saved && saved.state.phase !== 'game-over' ? setReplace(setup) : startGame(setup));

  const route = sess ? routeOf(sess.state, sess.botLevels) : null;
  const state = sess?.state;
  const key = route ? `${route.kind}:${'who' in route ? route.who : ''}:${state!.week}` : '';
  const isUnlocked = unlocked === key;

  const resumeInfo: ResumeInfo | null = saved
    ? { week: saved.state.week, phase: saved.state.phase, names: saved.state.players.map((p) => p.name), over: saved.state.phase === 'game-over' }
    : null;

  const people = sess ? sess.state.players.filter((p) => !isBotSeat(sess.state, p.id, sess.botLevels)) : [];
  const alone = people.length === 1 ? people[0]!.id : undefined;   // they have just watched their own week
  const hears = (id: string) => !!sess && !isBotSeat(sess.state, id, sess.botLevels);
  const act = (fn: () => Session) => {
    try { commit(fn()); setError(null); } catch (e) { setError(e instanceof Rejected ? e.message : String(e)); }
  };

  const leave = (to: Page) => { setSess(null); setOnline(null); setHelp(false); setPage(to); };

  let body;
  if (online) {
    body = <Framed title="Online"><Online initialCode={online.code} onExit={() => setOnline(null)} /></Framed>;
  } else if (!sess || !state || !route) {
    const home = () => setPage('title');
    body = page === 'setup' ? <Framed title="New game" onBack={home}><Setup onStart={tryStart} onOnline={() => setOnline({ code: null })} /></Framed>
      : page === 'options' ? <Framed title="Options" size="s" onBack={home}><Options /></Framed>
      : <Title resume={resumeInfo} onNew={() => setPage('setup')} onOnline={() => setOnline({ code: null })} onOptions={() => setPage('options')} onHelp={() => setHelp(true)}
          onResume={() => { if (saved) { setSess(saved); setStage(saved.state.phase === 'game-over' ? 'board' : 'story'); } }} />;
  } else if (route.kind === 'draft') {
    const me = playerOf(state, route.who);
    body = isUnlocked
      ? <Framed title={`${shortName(me.name)}: pick your goals`}><Draft state={state} me={me} onPick={(goals) => act(() => play(sess, { t: 'pick-goals', p: me.id, goals }))} /></Framed>
      : <Framed title="Pass the device" size="m"><Pass who={me.name} seat={state.players.indexOf(me)} why={`Pick your ${state.config.goalKeep} life goals. They stay secret until the end.`}
          bark={me.id === state.players.find((p) => !isBotSeat(state, p.id, sess.botLevels))?.id ? bark('game-start', state, 'draft', mode) : null} onReady={() => setUnlocked(key)} /></Framed>;
  } else if (route.kind === 'plan') {
    const me = playerOf(state, route.who);
    body = isUnlocked
      ? <Turn key={key} last={sess.lastWeek && { state: sess.lastWeek, events: sess.events }} state={state} me={me} events={sess.events} bots={sess.botLevels} onDeal={(cmd) => act(() => play(sess, cmd))} onHandOver={(lvl) => act(() => { const s = handOver(sess, me.id, lvl); setStage('story'); return s; })} error={error}
          onAct={(steps) => act(() => steps.reduce((s, step) => run(s, { t: 'act', p: me.id, step }), sess))}
          onEnd={() => act(() => { const s = play(sess, { t: 'submit-plan', p: me.id, plan: [] }); setStage('story'); return s; })} />
      : <Framed title="Pass the device" size="m"><Pass who={me.name} seat={state.players.indexOf(me)} why={CORE && state.week === 1 ? `First to have ${goalsNote(state.config.core!.goals)} in the same week wins.` : `Week ${state.week} is yours. Everything you do counts, so choose well.`} onReady={() => setUnlocked(key)} /></Framed>;
  } else if (route.kind === 'weekEnd') {
    const nextHuman = priority(state, state.week + 1).find((p) => !isBotSeat(state, p.id, sess.botLevels));
    body = stage === 'story'
      ? <Resolve state={state} events={sess.events} hears={hears} self={alone} onNext={() => setStage('board')} />
      : <Framed title={`Scoreboard, week ${state.week}`}><main className="screen" data-ref={`screen:scoreboard week:${state.week}`}>
          <Board state={state} bots={sess.botLevels} onHand={(id, l) => act(() => handOver(sess, id, l))} onTake={(id) => act(() => takeBack(sess, id))} nextName={nextHuman?.name} onNext={() => act(() => { const s = play(sess, { t: 'next-week' }); setStage('story'); return s; })}
            extra={<Btn dataRef="button:re-read" onClick={() => setStage('story')}>Re-read</Btn>} />
        </main></Framed>;
  } else {
    body = stage === 'story'
      ? <Resolve state={state} events={sess.events} hears={hears} self={alone} over onNext={() => setStage('board')} />
      : <Framed title="Game over"><Over state={state} events={sess.events} cheer={(state.winners ?? []).some(hears)} onStory={() => setStage('story')} onNew={() => leave('setup')} /></Framed>;
  }

  const menuApi = useMemo(() => ({
    setMode,
    actions: [
      ...(sess && !online ? [{ ref: 'button:menu-new-game', icon: 'dice', label: 'New game', run: () => leave('setup') }] : []),
      { ref: 'button:menu-online', icon: online ? 'back' : 'globe', label: online ? 'Back to hot-seat' : 'Play online', run: () => { setHelp(false); setOnline(online ? null : { code: null }); } },
      { ref: 'button:menu-help', icon: 'help', label: 'How to play', run: () => setHelp(true) },
      { ref: 'button:menu-title', icon: 'house', label: 'Main menu', run: () => leave('title') },
    ],
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [online, sess]);

  return (
    <ModeCtx.Provider value={mode}>
      <MenuCtx.Provider value={menuApi}>
      <div className="app" data-ref="app" data-variant={mode} data-build={BUILD_ID} style={vars}>
        <header className="bar-top" data-ref="header">
          <b className="logo" data-ref="logo">Hustle Town</b>
          <div className="spacer" />
          <Seg dataRef="toggle:text-mode-header" value={mode} options={[{ v: 'spicy', label: 'Spicy' }, { v: 'mild', label: 'Mild' }]} onChange={setMode} />
          <Btn dataRef="button:menu-online" onClick={() => setOnline(online ? null : { code: null })}>{online ? 'Hot-seat' : 'Online'}</Btn>
          {sess && !online && <Btn dataRef="button:menu-new-game" onClick={() => leave('setup')}>New game</Btn>}
          {(sess || online) && <Btn dataRef="button:menu-help" onClick={() => setHelp(true)}>How to play</Btn>}
          {(sess || online || page !== 'title') && <Btn dataRef="button:menu-title" onClick={() => leave('title')}>Main menu</Btn>}
        </header>
        {body}
        {help && <HowToOverlay onClose={() => setHelp(false)} />}
        <footer className="foot" data-ref="footer">build {BUILD_ID}</footer>
        {replace && (
          <Dialog dataRef="replace-game" title="Replace the game in progress?">
            <p>{t(mode, 'Starting a new game bins the saved one, and you can\'t get it back.', 'Starting a new game overwrites the saved one. The old one is gone for good.')}</p>
            <div className="row">
              <Btn dataRef="button:cancel" onClick={() => setReplace(null)}>Keep old game</Btn>
              <Btn dataRef="button:replace" kind="danger" onClick={() => startGame(replace)}>Start new game</Btn>
            </div>
          </Dialog>
        )}
      </div>
      </MenuCtx.Provider>
    </ModeCtx.Provider>
  );
}
