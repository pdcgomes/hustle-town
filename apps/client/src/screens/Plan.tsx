import { useMemo, useState } from 'react';
import { previewPlan, scores } from '@hustle/engine';
import type { Command, GameEvent, GameState, PlanPreview, PlanStep, PlayerState } from '@hustle/engine';
import { Btn, Panel, Bar, Seg, ShiftTimes, useMode } from '../ui';
import type { BotLevel, BotLevels } from '../session';
import { Deals } from './Deals';
import { Resolve } from './Resolve';
import { mine } from '../deals';
import { MeTab, StatGrid, TownTab } from '../Info';
import { GROUPS, candidates, mischief, nearlyDone, times, wearingOut, weekEnd, whatFits, whereAfter, type Cand, type Mischief } from '../planning';
import { IX, buyNote, cfg, effectBits, failText, itemName, locName, money, stepLabel, stepRef, tx, whyText } from '../text';
import { playerName } from '../text';

type Tab = 'plan' | 'deals' | 'me' | 'town';

export function Plan({ state, me, plan, setPlan, onSubmit, error, onHandOver, onDeal, bots, online, submitLabel, last }: {
  state: GameState; me: PlayerState; plan: PlanStep[]; setPlan: (p: PlanStep[]) => void; onSubmit: () => void; error: string | null; onHandOver: (l: BotLevel) => void;
  onDeal: (c: Command) => void; bots: BotLevels;
  /** Online rooms: deals go through the room (the state passed in already holds this device's own deals); no hand-over button (the Host does that from the room). */
  online?: boolean; submitLabel?: string; last?: { state: GameState; events: GameEvent[] };
}) {
  const mode = useMode();
  const [tab, setTab] = useState<Tab>('plan');
  const [again, setAgain] = useState(false);
  const pv = useMemo(() => previewPlan(state, me.id, plan), [state, me.id, plan]);
  const cands = useMemo(() => candidates(state, me.id, plan, pv), [state, me.id, plan, pv]);
  const pranks = useMemo(() => mischief(state, me.id, plan, pv), [state, me.id, plan, pv]);
  const offers = mine(state, me.id).incoming.length;
  const names = (id: string) => playerName(state, id);
  const at = whereAfter(state, me.id, pv);
  const loc = IX.loc.get(at)!;
  const nw = scores(state).find((s) => s.p === me.id)?.netWorth ?? 0;
  const add = (s: PlanStep, n = 1) => setPlan([...plan, ...times(s, n)]);

  if (again && last) return <Resolve state={last.state} events={last.events} nextLabel="Back to planning" onNext={() => setAgain(false)} />;
  return (
    <main data-ref={`screen:plan who:${me.id}`} className="screen wide">
      <div className="topline" data-ref="panel:status">
        <div>
          <h1>{me.name}'s week {state.week}</h1>
          <p className="muted small">Week {state.week} of {state.config.maxWeeks}. {me.burnout ? 'Burnout: actions take twice the hours. ' : ''}{me.owedHours ? `${me.owedHours}h of deals hang over you. ` : ''}</p>
          {last && <Btn dataRef="button:last-week" onClick={() => setAgain(true)}>Last week's report</Btn>}
        </div>
        <StatGrid p={me} netWorth={nw} />
      </div>

      <Seg dataRef="tabs:plan" value={tab} onChange={setTab}
        options={[{ v: 'plan' as Tab, label: 'Plan' }, { v: 'deals' as Tab, label: offers ? `Deals (${offers})` : 'Deals' }, { v: 'me' as Tab, label: 'Me & goals' }, { v: 'town' as Tab, label: 'Town' }]} />
      {offers > 0 && tab !== 'deals' && <p className="small" data-ref="banner:offers"><b>{offers} deal offer{offers > 1 ? 's' : ''} waiting.</b> <Btn dataRef="button:see-offers" onClick={() => setTab('deals')}>Have a look</Btn></p>}

      {tab === 'deals' && <Deals state={state} me={me} bots={bots} onDeal={onDeal} error={error} />}
      {tab === 'me' && <MeTab state={state} me={me} />}
      {tab === 'town' && <TownTab state={state} me={me} />}
      {tab === 'plan' && (
        <div className="plan-grid">
          <StepsPanel state={state} me={me} plan={plan} pv={pv} setPlan={setPlan} onSubmit={onSubmit} error={error} online={online} submitLabel={submitLabel} onHandOver={onHandOver} />

          <Panel dataRef="panel:add" title={`Add a step · at ${locName(at, mode)}`}>
            <p className="small muted" data-ref="card:here"><b>{tx(loc.keeper.name, mode)}:</b> “{tx(loc.keeper.greeting[state.week % loc.keeper.greeting.length], mode)}”</p>
            {GROUPS.map(([g, title]) => {
              if (g === 'mischief') return <Pranks key={g} list={pranks} names={names} onAdd={add} />;
              const list = cands.filter((c) => c.group === g);
              if (!list.length) return null;
              return (
                <div key={g} className="group" data-ref={`group:${g}`}>
                  <h3>{title}</h3>
                  <ul className="opts">
                    {list.map((c) => <Option key={c.key} c={c} me={me} names={names} onAdd={add} />)}
                  </ul>
                </div>
              );
            })}
          </Panel>
        </div>
      )}
    </main>
  );
}

/** "Your week": the plan list, undo/clear, lock-in and the bot hand-over. Shared by the text screen and the board's plan sheet. */
export function StepsPanel({ state, me, plan, pv, setPlan, onSubmit, error, online, submitLabel, onHandOver }: {
  state: GameState; me: PlayerState; plan: PlanStep[]; pv: PlanPreview; setPlan: (p: PlanStep[]) => void; onSubmit: () => void; error: string | null;
  online?: boolean; submitLabel?: string; onHandOver: (l: BotLevel) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [lvl, setLvl] = useState<BotLevel>('sharp');
  const mode = useMode();
  const names = (id: string) => playerName(state, id);
  const fails = pv.steps.filter((s) => s.fail).length;
  const end = weekEnd(state, me, pv, mode), worn = wearingOut(me);
  return (
<Panel dataRef="panel:steps" title="Your week" aside={<span className={pv.hoursLeft <= 0 ? 'good' : 'muted'}>{pv.hoursUsed}/{me.hours}h used</span>}>
    <Bar value={pv.hoursUsed} max={me.hours} />
    {me.freeClasses > 0 && <p className="small good" data-ref="line:free-classes">Free class credits: <b>{me.freeClasses}</b>. The next course you start costs $0 (hours still count).</p>}
    <p className="small muted" data-ref="line:cash-after">Cash {money(me.stats.cash)} → <b>{money(pv.cashAfter)}</b> (before dice) · {pv.hoursLeft}h left</p>
    <p className={`small ${end.warn ? 'why' : 'good'}`} data-ref={`line:week-end food:${pv.outlook.food}`}>{end.text}</p>
    {worn && <p className="small why" data-ref={`line:wearing-out item:${worn.item}`}>{itemName(worn.item, mode)}: {worn.weeks} week{worn.weeks === 1 ? '' : 's'} of wear left. No outfit, no shifts.</p>}
    {nearlyDone(pv) && <LastHours state={state} me={me} plan={plan} pv={pv} setPlan={setPlan} />}
    <ol className="steps" data-ref="list:steps">
      <li className="start small muted" data-ref="step:start">Start: {locName(me.location, mode)}</li>
      {plan.map((s, i) => {
        const ps = pv.steps[i];
        return (
          <li key={i} data-ref={`step:${i + 1} ${stepRef(s)}`} className={ps?.fail ? 'fail' : ''}>
            <div className="step-main">
              <b>{stepLabel(s, mode, names, ps?.short ? ps.hours - ps.travel : undefined)}</b>
              <span className="small muted">{ps?.fail ? '' : `hr ${ps?.startHour}–${(ps?.startHour ?? 0) + (ps?.hours ?? 0)}${ps && ps.travel ? ` (${ps.travel}h travel)` : ''} · ${money(ps?.cashAfter ?? 0)} after`}</span>
              {ps?.free && <span className="small good" data-ref="tag:free-class">Free class: credit pays the fee ($0)</span>}
              {ps?.fail && <span className="why">Will fail: {failText(ps.fail, s, me).toLowerCase()}. Costs no time.</span>}
              {ps?.rolls?.map((r, k) => (
                <span key={k} className="small muted">Dice: {r.map((o) => `${Math.round((o.weight * 100) / o.of)}%${o.text ? ' ' + tx(o.text, mode) : ''}`).join(' / ')}</span>
              ))}
            </div>
            <Btn dataRef={`button:remove step:${i + 1}`} aria-label={`Remove step ${i + 1}`} onClick={() => setPlan(plan.filter((_, k) => k !== i))}>✕</Btn>
          </li>
        );
      })}
      {plan.length === 0 && <li className="muted" data-ref="step:empty">Nothing planned. Boldly doing nothing is allowed.</li>}
    </ol>
    <div className="row">
      <Btn dataRef="button:undo" disabled={plan.length === 0} onClick={() => setPlan(plan.slice(0, -1))}>Undo</Btn>
      <Btn dataRef="button:clear" disabled={plan.length === 0} onClick={() => setPlan([])}>Clear</Btn>
    </div>
    {fails > 0 && <p className="why">{fails} step{fails > 1 ? 's' : ''} will fail with today's numbers. They cost no time, but they're no use either.</p>}
    {error && <p className="why" role="alert">{error}</p>}
    <div className="bfoot"><Btn dataRef="button:submit-plan" kind="primary" wide onClick={onSubmit}>{submitLabel ?? (plan.length ? 'Lock in plan' : 'Skip the week')}</Btn></div>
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

/** The end of the week: how many hours are left, everything that still fits, and that locking in is fine. */
export function LastHours({ state, me, plan, pv, setPlan }: { state: GameState; me: PlayerState; plan: PlanStep[]; pv: PlanPreview; setPlan: (p: PlanStep[]) => void }) {
  const mode = useMode();
  const [all, setAll] = useState(false);
  const fits = useMemo(() => whatFits(state, me.id, plan, pv), [state, me.id, plan, pv]);
  const n = pv.hoursLeft, shown = all ? fits : fits.slice(0, 5);
  if (n <= 0) return <p className="small good" data-ref="line:week-full">Your week is full. Lock it in when you're ready.</p>;
  return (
    <div className="group lasthours" data-ref="panel:last-hours">
      <h3>{n} hour{n === 1 ? '' : 's'} left</h3>
      <p className="small muted">{fits.length ? 'These still fit. ' : 'Nothing else fits. '}Spare hours don't carry over, so it's fine to lock in now.</p>
      {fits.length > 0 && <ul className="opts">
        {shown.map((f) => (
          <li key={`${f.at}:${f.c.key}`} className="opt" data-ref={`fit:${stepRef(f.c.step)}`}>
            <button type="button" className="btn ghost opt-btn" data-ref={`button:fit ${stepRef(f.c.step)}`} onClick={() => setPlan([...plan, ...(f.here ? [] : [{ do: 'go', to: f.at } as PlanStep]), f.c.step])}>
              <span>{stepLabel(f.c.step, mode, undefined, f.c.short)}</span>
              <span className="small muted">{[f.here ? '' : `at ${locName(f.at, mode)}`, `${f.hours}h`, f.c.free ? 'free class' : f.c.spend > 0 ? `−${money(f.c.spend)}` : f.c.spend < 0 ? `+${money(-f.c.spend)}` : ''].filter(Boolean).join(' · ')}</span>
            </button>
          </li>
        ))}
      </ul>}
      {fits.length > shown.length && <Btn dataRef="button:fits-all" onClick={() => setAll(true)}>Show {fits.length - shown.length} more</Btn>}
    </div>
  );
}

export function Option({ c, me, names, onAdd }: { c: Cand; me: PlayerState; names: (id: string) => string; onAdd: (s: PlanStep, n?: number) => void }) {
  const mode = useMode();
  const [qty, setQty] = useState(c.step.do === 'action' ? String(c.step.qty ?? 1) : '1');
  const s = c.step;
  const label = stepLabel(c.qty && s.do === 'action' ? { ...s, qty: Number(qty) || 0 } : s, mode, names, c.short);
  const meta = [buyNote(s, me), c.hours ? `${c.hours}h` : '', c.free ? 'free class credit · $0' : '', c.spend > 0 ? `−${money(c.spend)}` : c.spend < 0 ? `+${money(-c.spend)}` : ''].filter(Boolean).join(' · ');
  const go = () => {
    if (c.qty && s.do === 'action') {
      const n = Math.trunc(Number(qty));
      if (!n || (s.action !== 'trade-asset' && n < 0)) return;
      onAdd({ ...s, qty: n });
    } else onAdd(s);
  };
  const ref = `option:${stepRef(s)}`;
  return (
    <li data-ref={ref} className={`opt${c.fail ? ' warnrow' : ''}`}>
      {c.qty && (
        <input type="number" inputMode="numeric" aria-label="Amount" className="qty" data-ref="field:qty" value={qty} onChange={(e) => setQty(e.target.value)} />
      )}
      <button type="button" className="btn ghost opt-btn" data-ref={`button:add ${stepRef(s)}`} onClick={go}>
        <span>{label}</span>
        <span className="small muted">{meta}{c.fail ? ` · ${failText(c.fail, s, me).toLowerCase()} (yet)` : ''}</span>
      </button>
      {c.most !== undefined && <ShiftTimes most={c.most} dataRef={`button:add ${stepRef(s)}`} onPick={(n) => onAdd(s, n)} />}
    </li>
  );
}


/** Sabotage: pick the mischief, then the victim. The engine adds the trip; hours, fee and the item that stops it are shown up front. */
export function Pranks({ list, names, onAdd }: { list: Mischief[]; names: (id: string) => string; onAdd: (s: PlanStep) => void }) {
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
                  <button key={m.target} type="button" className={`btn ghost${m.fail ? ' warnrow' : ''}`} data-ref={`button:add ${stepRefOf(m)}`} onClick={() => onAdd(m.step)}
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
