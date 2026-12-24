import { useState } from 'react';
import type { Command, GameState, PlayerState } from '@hustle/engine';
import { Btn, Panel, useMode } from '../ui';
import type { BotLevels } from '../session';
import { canAccept, canPropose, dealDefs, mine, partners, proposeCmd, statusText, terms } from '../deals';
import { IX, describeConds, effectBits, locName, money, playerName, t, tx } from '../text';

/** Hot-seat deals: offers made to you, the offer you can make, and how this week's deals stand. Only your own deals show. */
export function Deals({ state, me, bots, onDeal, error }: { state: GameState; me: PlayerState; bots: BotLevels; onDeal: (c: Command) => void; error: string | null }) {
  const mode = useMode();
  const who = partners(state, me, bots);
  const [to, setTo] = useState<string>(who[0]?.id ?? '');
  const [pick, setPick] = useState<string>('');
  const { incoming, others } = mine(state, me.id);
  const name = (id: string) => playerName(state, id);
  const target = who.find((p) => p.id === to) ?? who[0];
  const defs = dealDefs();
  const chosen = defs.find((d) => d.id === pick);
  const accepted = state.pending.deals.filter((d) => d.status === 'accepted' && (d.from === me.id || d.to === me.id)).length;

  return (
    <div className="stack" data-ref="tab:deals">
      <Panel dataRef="panel:deal-offers" title={`Offers for you${incoming.length ? ` (${incoming.length})` : ''}`}>
        <p className="small muted">{t(mode, 'Both sides pay the hours out of next week. Money and clout arrive at the end of the week. You can take two deals a week.')}</p>
        {incoming.length === 0 && <p className="muted" data-ref="deal:none">{t(mode, 'Nobody\'s asked you for anything this week.', 'No offers this week.')}</p>}
        <ul className="plain">
          {incoming.map((d) => {
            const it = IX.inter.get(d.interaction)!;
            const tm = terms(it, 'target');
            const block = canAccept(state, me.id, d);
            return (
              <li key={d.id} data-ref={`deal:${d.id} status:${d.status}`} className="deal">
                <b>{name(d.from)}: {tx(it.label, mode)}</b>
                <span className="small muted">You get {effectBits(tm.get)}. They get {effectBits(tm.give)}.{it.cost ? ` They pay ${money(it.cost)}.` : ''} It costs you {it.hours}h next week.</span>
                {block && <span className="why small">{block}.</span>}
                <div className="row">
                  <Btn dataRef="button:accept-deal" kind="primary" disabled={!!block} onClick={() => onDeal({ t: 'answer-deal', p: me.id, deal: d.id, accept: true })}>Accept</Btn>
                  <Btn dataRef="button:decline-deal" onClick={() => onDeal({ t: 'answer-deal', p: me.id, deal: d.id, accept: false })}>Decline</Btn>
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel dataRef="panel:deal-offer" title="Make an offer" aside={<span className="muted small">{accepted}/2 deals agreed</span>}>
        {who.length === 0 && <p className="muted" data-ref="deal:no-partners">{t(mode, 'Everyone else has already clocked out. Nobody to schmooze.', 'Everyone else has already played. Nobody to ask.')}</p>}
        {who.length > 0 && (
          <>
            <p className="small muted">Who?</p>
            <div className="row" data-ref="list:partners">
              {who.map((p) => <Btn key={p.id} dataRef={`button:partner player:${p.id}`} kind={target?.id === p.id ? 'primary' : 'ghost'} aria-pressed={target?.id === p.id} onClick={() => setTo(p.id)}>{p.name}</Btn>)}
            </div>
            <p className="small muted">What?</p>
            <ul className="opts" data-ref="list:deal-types">
              {defs.map((it) => {
                const why = target ? canPropose(state, me.id, target.id, it.id) : 'Pick someone';
                return (
                  <li key={it.id} data-ref={`option:deal:${it.id}`} className={`opt${why ? ' warnrow' : ''}`}>
                    <button type="button" className={`btn ghost opt-btn${pick === it.id ? ' on' : ''}`} data-ref={`button:pick-deal ${it.id}`} aria-pressed={pick === it.id} disabled={!!why} onClick={() => setPick(it.id)}>
                      <span>{tx(it.label, mode)}</span>
                      <span className="small muted">{why ?? `${it.hours}h each${it.cost ? ` · ${money(it.cost)}` : ''}`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {chosen && target && !canPropose(state, me.id, target.id, chosen.id) && (
              <div className="deal" data-ref="card:deal-terms">
                <b>{tx(chosen.label, mode)} → {target.name}</b>
                <span className="small muted">You get {effectBits(chosen.selfEffects)}. {target.name} gets {effectBits(chosen.targetEffects)}.{chosen.cost ? ` You pay ${money(chosen.cost)}${me.stats.cash < chosen.cost ? ' (you are short, it falls through)' : ''}.` : ''} Both of you lose {chosen.hours}h next week. Pretend it happened at {locName(chosen.location, mode)}.{chosen.requires ? ` Needs: ${describeConds(chosen.requires, mode)}.` : ''}</span>
                <Btn dataRef="button:offer-deal" kind="primary" onClick={() => { onDeal(proposeCmd(me.id, target.id, chosen.id)); setPick(''); }}>Offer it</Btn>
              </div>
            )}
          </>
        )}
        {error && <p className="why" role="alert">{error}</p>}
      </Panel>

      <Panel dataRef="panel:deal-list" title="Your deals this week">
        {others.length === 0 && <p className="muted" data-ref="deal:empty">Nothing yet.</p>}
        <ul className="plain">
          {others.map((d) => {
            const it = IX.inter.get(d.interaction)!;
            const mineOut = d.from === me.id;
            return (
              <li key={d.id} data-ref={`deal:${d.id} status:${d.status}`} className="deal">
                <b>{tx(it.label, mode)} · {mineOut ? `you → ${name(d.to)}` : `${name(d.from)} → you`}</b>
                <span className="small muted">{d.status === 'open' ? `Waiting on ${name(d.to)}` : statusText(d.status, mode)}</span>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
