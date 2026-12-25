import { content as C } from '@hustle/content';
import { ixOf, jobCap, jobNeeds, scores } from '@hustle/engine';
import type { GameState, PlayerState } from '@hustle/engine';
import { Bar, GoalPips, Panel, useMode } from './ui';
import { BigPawn, Ico } from './board/art';
import { goalPoints, holdsGoal, levelOf } from './planning';
import {
  CORE, EDU_PER_COURSE, IX, assetName, cfg, courseName, describeConds, describeMods, housingName, itemName, jobTitle, locName, money, shiftPay, t, tx,
} from './text';

export function StatGrid({ p, netWorth }: { p: PlayerState; netWorth?: number }) {
  return (
    <dl className="stats" data-ref={`stats:${p.id}`}>
      <div><dt>Cash</dt><dd data-ref="stat:cash">{money(p.stats.cash)}</dd></div>
      <div><dt>Savings</dt><dd data-ref="stat:savings">{money(p.stats.savings)}</dd></div>
      <div><dt>Happiness</dt><dd data-ref="stat:vibes">{p.stats.vibes}</dd></div>
      {CORE ? <div><dt>Reliability</dt><dd data-ref="stat:reliability">{p.stats.reliability}</dd></div> : <div><dt>Clout</dt><dd data-ref="stat:clout">{p.stats.clout}</dd></div>}
      {!!p.owed && <div><dt>Rent owed</dt><dd data-ref="stat:owed" className="why">{money(p.owed)}</dd></div>}
      <div><dt>XP</dt><dd data-ref="stat:experience">{p.stats.experience}</dd></div>
      {(p.freeClasses ?? 0) > 0 && <div><dt>Free modules</dt><dd data-ref="stat:freeClasses">{p.freeClasses}</dd></div>}
      {netWorth !== undefined && <div><dt>Net worth</dt><dd data-ref="stat:netWorth">{money(netWorth)}</dd></div>}
    </dl>
  );
}

/** What counts toward each of the core game's goals. */
const LEVEL_HELP = {
  money: 'Cash, savings and coins, less any rent you owe.', vibes: `How you feel. Shifts wear it down; rest, fun and good news lift it.${CORE?.rut ? ' So does getting out of a rut: weeks on end at Mum\'s, in the same basic job or on takeaway cost extra.' : ''}`,
  education: `Every course you pass adds ${EDU_PER_COURSE}. It doesn't matter which ones.`, career: `Your reliability, as long as you have a job. Goes up with every shift, down ${CORE?.reliabilityFade ?? 0} every week.`,
} as const;

export function GoalList({ state, p, reveal }: { state: GameState; p: PlayerState; reveal?: boolean }) {
  const mode = useMode();
  return (
    <ul className="goals" data-ref={`list:goals player:${p.id}`}>
      {p.goals.map((g) => {
        const def = IX.goal.get(g)!;
        const pts = goalPoints(state, p.id, g);
        const met = holdsGoal(state, p, g), lv = levelOf(state, p, g);
        return (
          <li key={g} data-ref={`goal:${g}`}>
            <div className="split"><Ico n={`fam-${def.family ?? 'mixed'}`} /><b>{tx(def.name, mode)}</b><span className={met ? 'ok' : 'muted'}>{lv ? lv.text : met ? 'Met' : `${Math.floor(pts / 100)}%`}</span></div>
            <Bar value={pts} max={10000} />
            <span className="muted small">{lv ? LEVEL_HELP[lv.level] : describeConds(def.target, mode)}{!reveal && !lv && met ? t(mode, ' · yours for good', ' · done for good') : ''}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function MeTab({ state, me }: { state: GameState; me: PlayerState }) {
  const mode = useMode();
  const nw = scores(state).find((s) => s.p === me.id)?.netWorth ?? 0;
  const job = me.job ? IX.job.get(me.job) : undefined;
  const home = IX.housing.get(me.housing);
  return (
    <div className="stack" data-ref="tab:me">
      <Panel dataRef="panel:my-stats" title={<><BigPawn seat={state.players.findIndex((p) => p.id === me.id)} />You</>}>
        <StatGrid p={me} netWorth={nw} />
        <p className="muted small">At {locName(me.location, mode)}. {me.hours} hours this week{me.burnout ? ' (burnout: actions take twice as long)' : ''}{me.owedHours ? `, after ${me.owedHours} owed to deals` : ''}.</p>
      </Panel>
      <Panel dataRef="panel:my-goals" title={CORE ? 'Hold all four at once to win' : 'Your life goals (secret)'}>
        <GoalList state={state} p={me} />
      </Panel>
      <Panel dataRef="panel:my-stuff" title="Your stuff">
        <ul className="plain">
          <li data-ref="row:job">{job ? <>Job: <b>{tx(job.title, mode)}</b> ({CORE ? <>{money(shiftPay(job))} for a {job.shiftHours}h shift</> : <>{money(job.wage)}/h, {job.shiftHours}h shifts</>}){me.idleWeeks > 0 ? ` · ${me.idleWeeks} week idle. Skip another shift and you're out` : ''}</> : 'No job yet. GIGI has the full list.'}</li>
          {CORE && job && <li data-ref="row:room">This job can take you to <b>{jobCap(ixOf(C), state, me, job, 'experience')} experience</b> and <b>{jobCap(ixOf(C), state, me, job, 'reliability')} reliability</b>. A better job or another course raises both.</li>}
          <li data-ref="row:housing">Home: <b>{tx(home?.name, mode)}</b> · rent {money(home?.rent ?? 0)}/wk · happiness {home && home.vibesPerWeek >= 0 ? '+' : ''}{home?.vibesPerWeek}/wk{me.owed ? <> · <span className="why">you owe {money(me.owed)}, taken from half of each shift</span></> : null}</li>
          <li data-ref="row:food">Food: {me.items.some((i) => IX.item.get(i.id)?.keepsFood) ? <><b>{me.groceries} week{me.groceries === 1 ? '' : 's'}</b> of groceries in the fridge</> : me.groceries ? <><b>groceries with no fridge</b>, they spoil on Sunday</> : 'no fridge, so buy a meal every week'}{me.hungry ? '. You went hungry last week' : ''}{me.sick ? '. You saw the doctor' : ''}</li>
          {me.items.map((i) => (
            <li key={i.id} data-ref={`item:${i.id}`} className={i.weeksLeft !== undefined && i.weeksLeft <= state.config.wearWarnWeeks && IX.item.get(i.id)?.category === 'outfit' ? 'warn' : undefined}>{itemName(i.id, mode)}{i.weeksLeft !== undefined ? ` · ${i.weeksLeft} wk left` : ''} · pawn {money(IX.item.get(i.id)?.resale ?? 0)}</li>
          ))}
          {Object.entries(me.courses).map(([id, n]) => (
            <li key={id} data-ref={`course:${id}`}>{courseName(id, mode)}: {n >= (IX.course.get(id)?.classesNeeded ?? 1) ? 'certified' : `${n}/${IX.course.get(id)?.classesNeeded} modules`}</li>
          ))}
          {Object.entries(me.holdings).map(([id, n]) => (
            <li key={id} data-ref={`holding:${id}`}>{n} × {assetName(id, mode)} @ {money(state.assets[id]?.price ?? 0)}</li>
          ))}
          {me.items.length === 0 && Object.keys(me.holdings).length === 0 && <li className="muted">Nothing yet. The shops are open.</li>}
        </ul>
      </Panel>
    </div>
  );
}

export function TownTab({ state, me }: { state: GameState; me: PlayerState }) {
  const mode = useMode();
  const mods = state.world.active.map((a) => ({ ev: IX.event.get(a.event)!, until: a.until })).filter((x) => x.ev);
  return (
    <div className="stack" data-ref="tab:town">
      <Panel dataRef="panel:rivals" title="The competition">
        <ul className="plain">
          {state.players.filter((p) => p.id !== me.id).map((p) => (
            <li key={p.id} data-ref={`player:${p.id}`}><BigPawn seat={state.players.indexOf(p)} /><b>{p.name}</b>{p.bot ? ' (bot)' : ''} <GoalPips met={p.met.length} of={p.goals.length} /> · {locName(p.location, mode)} · {CORE ? p.goals.map((g) => { const l = levelOf(state, p, g); return l ? `${l.level} ${l.level === 'money' ? money(l.now) : l.now}` : ''; }).join(', ') : `${money(p.stats.cash)} cash`} · {p.job ? jobTitle(p.job, mode) : 'jobless'}</li>
          ))}
        </ul>
      </Panel>
      {mods.length > 0 && (
        <Panel dataRef="panel:world" title="In the news">
          <ul className="plain">
            {mods.map(({ ev, until }) => (
              <li key={ev.id} data-ref={`event:${ev.id}`}><b>{tx(ev.headline, mode)}</b> (until week {until})<br /><span className="muted small">{ev.modifiers ? describeMods(ev.modifiers, mode) : ''}</span></li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel dataRef="panel:places" title="Places">
        {[...C.locations].sort((a, b) => a.ring - b.ring).map((l) => (
          <details key={l.id} data-ref={`location:${l.id}`}>
            <summary>{tx(l.name, mode)}{me.location === l.id ? ' · you are here' : ''}</summary>
            <p className="muted small">{tx(l.blurb, mode)}</p>
            <p className="small"><b>{tx(l.keeper.name, mode)}:</b> “{tx(l.keeper.greeting[0], mode)}”</p>
            <ul className="plain small">
              {(l.jobs ?? []).map((id) => {
                const j = IX.job.get(id)!;
                const free = j.openings - (state.jobs[id]?.filled.length ?? 0);
                return <li key={id} data-ref={`job:${id}`}>Job: {tx(j.title, mode)} · tier {j.tier} · {money(shiftPay(j))}/shift ({j.shiftHours}h) · {free}/{j.openings} open{jobNeeds(state, j).length ? ` · needs ${describeConds(jobNeeds(state, j), mode)}` : ''}</li>;
              })}
              {l.enrolFee !== undefined && <li data-ref={`enrol:${l.id}`}>Enrolment: {money(l.enrolFee)} for each course</li>}
              {(l.courses ?? []).map((id) => {
                const c = IX.course.get(id)!;
                return <li key={id} data-ref={`course:${id}`}>Course: {tx(c.name, mode)} · {c.classesNeeded} modules, {c.cost ? `${money(c.cost)} and ` : ''}{c.classHours}h each{c.requires?.length ? ` · needs ${describeConds(c.requires, mode)}` : ''}</li>;
              })}
              {(l.shop ?? []).map((id) => {
                const i = IX.item.get(id)!;
                return <li key={id} data-ref={`item:${id}`}>Item: {tx(i.name, mode)} · {money(i.price)} (pawn {money(i.resale)}){i.limitPerWeek ? ` · max ${i.limitPerWeek}/wk` : ''}{i.passive ? ` · ${passiveText(i.passive)}` : ''}</li>;
              })}
              {l.actions.map((a) => (
                <li key={a.id} data-ref={`action:${a.id}`}>{tx(a.label, mode)} · {a.hours}h{a.cost ? ` · ${money(a.cost)}` : ''}{a.limitPerWeek ? ` · max ${a.limitPerWeek}/wk` : ''}{a.requires?.length ? ` · needs ${describeConds(a.requires, mode)}` : ''}</li>
              ))}
              {(l.services ?? []).map((s) => <li key={s} data-ref={`service:${s}`}>Service: {s}</li>)}
            </ul>
          </details>
        ))}
      </Panel>
      <Panel dataRef="panel:market" title="Homes and markets">
        <ul className="plain small">
          {[...C.housing].sort((a, b) => a.tier - b.tier).map((h) => (
            <li key={h.id} data-ref={`housing:${h.id}`}>{tx(h.name, mode)} · rent {money(h.rent)}/wk · deposit {money(h.deposit)} · happiness {h.vibesPerWeek >= 0 ? '+' : ''}{h.vibesPerWeek}/wk{h.equity ? ` · equity ${money(h.equity)}` : ''}</li>
          ))}
          {C.assets.map((a) => (
            <li key={a.id} data-ref={`asset:${a.id}`}>{tx(a.name, mode)} · {money(state.assets[a.id]?.price ?? a.startPrice)} · fee {cfg.assetFeePct}%</li>
          ))}
        </ul>
        <p className="muted small">Home: {housingName(me.housing, mode)}.</p>
      </Panel>
    </div>
  );
}

function passiveText(p: { travelDiscount?: number; vibesPerWeek?: number; cloutPerWeek?: number }): string {
  const o: string[] = [];
  if (p.travelDiscount) o.push(`${p.travelDiscount}% off travel`);
  if (p.vibesPerWeek) o.push(`${p.vibesPerWeek > 0 ? '+' : ''}${p.vibesPerWeek} happiness/wk`);
  if (p.cloutPerWeek) o.push(`${p.cloutPerWeek > 0 ? '+' : ''}${p.cloutPerWeek} clout/wk`);
  return o.join(', ');
}
