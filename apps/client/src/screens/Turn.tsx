import { useMemo, useState } from 'react';
import { scores } from '@hustle/engine';
import type { GameEvent, GameState, PlanPreview, PlanStep, PlayerState } from '@hustle/engine';
import { Btn, Panel, Bar, Seg, ShiftTimes, useMode } from '../ui';
import type { BotLevel } from '../session';
import { Deals } from './Deals';
import { Resolve } from './Resolve';
import { mine } from '../deals';
import { MeTab, StatGrid, TownTab } from '../Info';
import { GROUPS, LAST_HOURS, candidates, mischief, nearlyDone, nowOf, times, wearingOut, weekEnd, whatFits, type Cand, type Mischief } from '../planning';
import type { CoreRules } from '@hustle/content';
import { SOCIAL, IX, buyNote, effectBits, failText, itemName, locName, money, stepLabel, stepRef, tx, whyText } from '../text';
import { playerName } from '../text';
import { buildStory } from '../story';
import { outcome, useFresh } from '../board/live';
import { Certified } from './Certified';
import { Refused, refusedJob, type Refusal } from './Refused';
import { EndDialog, refusal, type TurnProps } from '../board/TownTurn';

type Tab = 'week' | 'deals' | 'me' | 'town';

/** Your turn as plain text: pick something and it happens. */
export function Turn({ state, me, events, onAct, onEnd, error, onHandOver, onDeal, bots, online, busy, last }: TurnProps) {
  const mode = useMode();
  const [tab, setTab] = useState<Tab>('week');
  const [again, setAgain] = useState(false);
  const [asking, setAsking] = useState(false);
  const [no, setNo] = useState<string | null>(null);
  const [nope, setNope] = useState<Refusal | null>(null);
  const pv = useMemo(() => nowOf(state, me.id), [state, me.id]);
  const cands = useMemo(() => candidates(state, me.id), [state, me.id]);
  const pranks = useMemo(() => mischief(state, me.id), [state, me.id]);
  const offers = mine(state, me.id).incoming.length;
  const names = (id: string) => playerName(state, id);
  const loc = IX.loc.get(me.location)!;
  const nw = scores(state).find((s) => s.p === me.id)?.netWorth ?? 0;
  const fresh = useFresh(events, me.id);
  const result = useMemo(() => outcome(fresh.mine, state, me.id, mode), [fresh.mineKey, state.week, me.id, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = (steps: PlanStep[]) => {
    if (busy || !steps.length) return;
    const turned = refusedJob(state, me, steps[0]);
    if (turned) { setNo(null); setNope(turned); return; }
    const why = refusal(state, me, steps[0]!);
    setNo(why);
    if (!why) onAct(steps);
  };
  const add = (s: PlanStep, n = 1) => act(times(s, n));
  const end = () => { if (busy) return; if (pv.hoursLeft > LAST_HOURS) setAsking(true); else onEnd(); };

  if (again && last) return <Resolve state={last.state} events={last.events} nextLabel="Back to your week" onNext={() => setAgain(false)} />;
  return (
    <main data-ref={`screen:turn who:${me.id}`} className="screen wide">
      <div className="topline" data-ref="panel:status">
        <div>
          <h1>{me.name}'s week {state.week}</h1>
          <p className="muted small">Week {state.week} of {state.config.maxWeeks}. {me.burnout ? 'Burnout: actions take twice the hours. ' : ''}{me.owedHours ? `${me.owedHours}h of deals hang over you. ` : ''}</p>
          {last && <Btn dataRef="button:last-week" onClick={() => setAgain(true)}>Last week's report</Btn>}
        </div>
        <StatGrid p={me} netWorth={nw} />
      </div>

      <Seg dataRef="tabs:turn" value={tab} onChange={setTab}
        options={[{ v: 'week' as Tab, label: 'Your week' }, ...(SOCIAL ? [{ v: 'deals' as Tab, label: offers ? `Deals (${offers})` : 'Deals' }] : []), { v: 'me' as Tab, label: 'Me & goals' }, { v: 'town' as Tab, label: 'Town' }]} />
      {offers > 0 && tab !== 'deals' && <p className="small" data-ref="banner:offers"><b>{offers} deal offer{offers > 1 ? 's' : ''} waiting.</b> <Btn dataRef="button:see-offers" onClick={() => setTab('deals')}>Have a look</Btn></p>}

      {tab === 'deals' && <Deals state={state} me={me} bots={bots} onDeal={onDeal} error={error} />}
      {tab === 'me' && <MeTab state={state} me={me} />}
      {tab === 'town' && <TownTab state={state} me={me} />}
      {tab === 'week' && (
        <div className="turn-grid">
          <Panel dataRef="panel:here" title={`You are at ${locName(me.location, mode)}`} aside={<span className="muted">{pv.hoursLeft}h left</span>}>
            {result && <p className={result.bad ? 'why' : 'good'} role="status" data-ref="line:result">{result.text} {result.chips.map((c) => <span key={c.text} className={`pill ${c.good ? 'good' : 'bad'}`}>{c.text}</span>)}</p>}
            {no && <p className="why" role="alert" data-ref="text:error">{no}</p>}
            <p className="small muted" data-ref="card:here"><b>{tx(loc.keeper.name, mode)}:</b> “{tx(loc.keeper.greeting[state.week % loc.keeper.greeting.length], mode)}”</p>
            {GROUPS.map(([g, title]) => {
              if (g === 'mischief') return <Pranks key={g} list={pranks} names={names} onAct={(s) => act([s])} />;
              const list = cands.filter((c) => c.group === g);
              if (!list.length) return null;
              return (
                <div key={g} className="group" data-ref={`group:${g}`}>
                  <h3>{title}</h3>
                  <ul className="opts">
                    {list.map((c) => <Option key={c.key} c={c} me={me} core={state.config.core} names={names} onAct={add} />)}
                  </ul>
                </div>
              );
            })}
          </Panel>
          <WeekPanel state={state} me={me} events={events} pv={pv} onAct={act} onEnd={end} error={error} online={online} onHandOver={onHandOver} />
        </div>
      )}
      <Certified fresh={fresh.mine} at={fresh.mineKey} state={state} me={me} />
      {nope && <Refused r={nope} state={state} me={me} onClose={() => setNope(null)} />}
      {asking && <EndDialog hours={pv.hoursLeft} onCancel={() => setAsking(false)} onEnd={() => { setAsking(false); onEnd(); }} />}
    </main>
  );
}

/** "Your week": hours, food and vibes, what still fits near the end, everything done so far, and the way out. Shared by the text screen and the board's sheet. */
export function WeekPanel({ state, me, events, pv, onAct, onEnd, error, online, onHandOver }: {
  state: GameState; me: PlayerState; events: GameEvent[]; pv: PlanPreview; onAct: (steps: PlanStep[]) => void; onEnd: () => void; error: string | null;
  online?: boolean; onHandOver: (l: BotLevel) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [lvl, setLvl] = useState<BotLevel>('sharp');
  const mode = useMode();
  const end = weekEnd(state, me, pv, mode), worn = wearingOut(me);
  const done = useMemo(() => buildStory(events.filter((e) => e.hour !== undefined), state, state.week, mode, false).find((s) => s.id === `player:${me.id}`)?.lines.filter((l) => l.kind !== 'bark') ?? [], [events.length, state, me.id, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
<Panel dataRef="panel:week" title="Your week" aside={<span className={pv.hoursLeft <= 0 ? 'good' : 'muted'}>{pv.hoursUsed}/{me.hours}h used</span>}>
    <Bar value={pv.hoursUsed} max={me.hours} />
    {me.freeClasses > 0 && <p className="small good" data-ref="line:free-classes">Free modules: <b>{me.freeClasses}</b>. The next {me.freeClasses === 1 ? 'one costs' : `${me.freeClasses} cost`} $0 (hours still count).</p>}
    <p className={`small ${end.warn ? 'why' : 'good'}`} data-ref={`line:week-end food:${pv.outlook.food}`}>{end.text}</p>
    {worn && <p className="small why" data-ref={`line:wearing-out item:${worn.item}`}>{itemName(worn.item, mode)}: {worn.weeks} week{worn.weeks === 1 ? '' : 's'} of wear left. No outfit, no shifts.</p>}
    {nearlyDone(pv) && <LastHours state={state} me={me} pv={pv} onAct={onAct} />}
    <h3>So far</h3>
    <ul className="story" data-ref="list:done">
      {done.map((l) => (
        <li key={l.key} data-ref={l.ref} className={`ln k-${l.kind}`}>
          {l.hour !== undefined && <span className="hr">h{l.hour}</span>}
          <span>{l.text}{l.chips?.map((c, i) => <span key={i} className={`pill ${c.good ? 'good' : 'bad'}`}>{c.text}</span>)}</span>
        </li>
      ))}
      {done.length === 0 && <li className="muted" data-ref="line:nothing-yet">Nothing yet. Tap a building to walk there.</li>}
    </ul>
    {error && <p className="why" role="alert">{error}</p>}
    <div className="bfoot"><Btn dataRef="button:end-week" kind="primary" wide onClick={onEnd}>End my week</Btn></div>
    {!online && <div className="row" data-ref="panel:extras">
      {asking ? (
        <span className="row" data-ref="confirm:hand-over">
          <span>Let a bot play the rest of the game for {me.name}?</span>
          <Seg dataRef="toggle:bot-level" value={lvl} options={[{ v: 'easy', label: 'Easy' }, { v: 'sharp', label: 'Sharp' }]} onChange={setLvl} />
          <Btn dataRef="button:confirm-hand-over" kind="danger" onClick={() => onHandOver(lvl)}>Yes, hand over</Btn>
          <Btn dataRef="button:cancel" onClick={() => setAsking(false)}>Cancel</Btn>
        </span>
      ) : <Btn dataRef="button:hand-over" onClick={() => setAsking(true)}>Let a bot finish for me</Btn>}
    </div>}
  </Panel>
  );
}

/** The end of the week: how many hours are left, everything that still fits, and that stopping here is fine. */
export function LastHours({ state, me, pv, onAct }: { state: GameState; me: PlayerState; pv: PlanPreview; onAct: (steps: PlanStep[]) => void }) {
  const mode = useMode();
  const [all, setAll] = useState(false);
  const fits = useMemo(() => whatFits(state, me.id), [state, me.id]);
  const n = pv.hoursLeft, shown = all ? fits : fits.slice(0, 5);
  if (n <= 0) return <p className="small good" data-ref="line:week-full">No hours left. End your week when you're ready.</p>;
  return (
    <div className="group lasthours" data-ref="panel:last-hours">
      <h3>{n} hour{n === 1 ? '' : 's'} left</h3>
      <p className="small muted">{fits.length ? 'These still fit. ' : 'Nothing else fits. '}Spare hours don't carry over, so it's fine to stop here.</p>
      {fits.length > 0 && <ul className="opts">
        {shown.map((f) => (
          <li key={`${f.at}:${f.c.key}`} className="opt" data-ref={`fit:${stepRef(f.c.step)}`}>
            <button type="button" className="btn ghost opt-btn" data-ref={`button:fit ${stepRef(f.c.step)}`} onClick={() => onAct([...(f.here ? [] : [{ do: 'go', to: f.at } as PlanStep]), f.c.step])}>
              <span>{stepLabel(f.c.step, mode, undefined, f.c.short)}</span>
              <span className="small muted">{[f.here ? '' : `at ${locName(f.at, mode)}`, `${f.hours}h`, f.c.free ? 'on the house' : f.c.spend > 0 ? `−${money(f.c.spend)}` : f.c.spend < 0 ? `+${money(-f.c.spend)}` : ''].filter(Boolean).join(' · ')}</span>
            </button>
          </li>
        ))}
      </ul>}
      {fits.length > shown.length && <Btn dataRef="button:fits-all" onClick={() => setAll(true)}>Show {fits.length - shown.length} more</Btn>}
    </div>
  );
}

export function Option({ c, me, core, names, onAct }: { c: Cand; me: PlayerState; core?: CoreRules; names: (id: string) => string; onAct: (s: PlanStep, n?: number) => void }) {
  const mode = useMode();
  const [qty, setQty] = useState(c.step.do === 'action' ? String(c.step.qty ?? 1) : '1');
  const s = c.step;
  const label = stepLabel(c.qty && s.do === 'action' ? { ...s, qty: Number(qty) || 0 } : s, mode, names, c.short);
  const meta = [buyNote(s, me, mode, core), c.hours ? `${c.hours}h` : '', c.free ? 'on the house' : '', c.spend > 0 ? `−${money(c.spend)}` : c.spend < 0 ? `+${money(-c.spend)}` : ''].filter(Boolean).join(' · ');
  const go = () => {
    if (c.qty && s.do === 'action') {
      const n = Math.trunc(Number(qty));
      if (!n || (s.action !== 'trade-asset' && n < 0)) return;
      onAct({ ...s, qty: n });
    } else onAct(s);
  };
  const ref = `option:${stepRef(s)}`;
  return (
    <li data-ref={ref} className={`opt${c.fail ? ' warnrow' : ''}`}>
      {c.qty && (
        <input type="number" inputMode="numeric" aria-label="Amount" className="qty" data-ref="field:qty" value={qty} onChange={(e) => setQty(e.target.value)} />
      )}
      <button type="button" className="btn ghost opt-btn" data-ref={`button:do ${stepRef(s)}`} onClick={go}>
        <span>{label}</span>
        <span className="small muted">{meta}{c.fail && !(c.group === 'study' && c.fail !== 'broke') ? ` · ${failText(c.fail, s, me).toLowerCase()} (yet)` : ''}</span>
      </button>
      {c.most !== undefined && <ShiftTimes most={c.most} dataRef={`button:do ${stepRef(s)}`} onPick={(n) => onAct(s, n)} what={c.group === 'study' ? 'modules' : 'shifts'} />}
    </li>
  );
}


/** Sabotage: pick the mischief, then the victim. The engine adds the trip; hours, fee and the item that stops it are shown up front. */
export function Pranks({ list, names, onAct }: { list: Mischief[]; names: (id: string) => string; onAct: (s: PlanStep) => void }) {
  const mode = useMode();
  if (!list.length) return null;
  const its = [...new Set(list.map((m) => m.it.id))];
  return (
    <div className="group" data-ref="group:mischief">
      <h3>Mischief</h3>
      <ul className="opts">
        {its.map((id) => {
          const rows = list.filter((m) => m.it.id === id);
          const it = rows[0]!.it;
          return (
            <li key={id} data-ref={`option:interaction:${id}`} className="prank">
              <b>{tx(it.label, mode)}</b>
              <span className="small muted">At {locName(it.location, mode)}. Them: {effectBits(it.targetEffects)}.{it.selfEffects.length ? ` You: ${effectBits(it.selfEffects)}.` : ''}{it.cost ? ` Fee ${money(it.cost)}.` : ''} Stopped by {it.counteredBy ? itemName(it.counteredBy, mode) : 'nothing'}.</span>
              <div className="row marks">
                {rows.map((m) => (
                  <button key={m.target} type="button" className={`btn ghost${m.fail ? ' warnrow' : ''}`} data-ref={`button:do ${stepRefOf(m)}`} onClick={() => onAct(m.step)}
                    title={m.blockedBy ? `${names(m.target)} owns ${itemName(m.blockedBy, mode)}: it will be blocked` : undefined}>
                    {names(m.target)} <span className="small muted">{m.hours + m.travel}h{m.travel ? ` (${m.travel} travel)` : ''}{m.spend > 0 ? ` · −${money(m.spend)}` : ''}{m.blockedBy ? ' · will be blocked' : ' · lands'}{m.already ? ' · one prank per player a week' : m.fail ? ` · ${whyText(m.fail).toLowerCase()} (yet)` : ''}</span>
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
const stepRefOf = (m: Mischief): string => stepRef(m.step);
