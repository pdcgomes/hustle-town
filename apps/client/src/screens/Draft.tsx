import { useState } from 'react';
import { Btn, Panel, useMode } from '../ui';
import type { GameState, PlayerState } from '@hustle/engine';
import { cfg, describeConds, describeGrant, headStartOf, IX, tx } from '../text';

const FAMILY: Record<string, string> = { wealth: 'Wealth', education: 'Education', career: 'Career', clout: 'Clout' };

export function Draft({ state, me, onPick }: { state: GameState; me: PlayerState; onPick: (goals: string[]) => void }) {
  const mode = useMode();
  const [sel, setSel] = useState<string[]>([]);
  const fam = (id: string) => IX.goal.get(id)?.family;
  const blockedBy = (id: string): string | null => {
    const f = fam(id);
    if (!f || sel.includes(id)) return null;
    const other = sel.find((s) => fam(s) === f);
    return other ? tx(IX.goal.get(other)?.name, mode) : null;
  };
  const toggle = (id: string) => setSel((a) => (a.includes(id) ? a.filter((x) => x !== id) : a.length < cfg.goalKeep && !blockedBy(id) ? [...a, id] : a));
  const ready = sel.length === cfg.goalKeep;
  void state;
  return (
    <main data-ref={`screen:draft who:${me.id}`} className="screen">
      <h1>{me.name}: pick {cfg.goalKeep} life goals</h1>
      <p className="muted">Hit all {cfg.goalKeep} first and you win. Otherwise most goals met by week {cfg.maxWeeks} wins. One per family, and nobody else sees your picks until the end.</p>
      <ul className="cards" data-ref="panel:offer">
        {me.offered.map((id) => {
          const g = IX.goal.get(id)!;
          const on = sel.includes(id);
          const blocker = blockedBy(id);
          return (
            <li key={id}>
              <button type="button" data-ref={`goal:${id}${g.family ? ` family:${g.family}` : ''}`} aria-pressed={on} disabled={!!blocker} className={`card goal${on ? ' on' : ''}`} onClick={() => toggle(id)}>
                <span className="card-h"><b>{tx(g.name, mode)}</b><span className="dots" title={`Difficulty ${g.difficulty}`}>{'●'.repeat(g.difficulty)}{'○'.repeat(3 - g.difficulty)}</span></span>
                <span className="flavor">{tx(g.flavor, mode)}</span>
                <span className="req">{describeConds(g.target, mode)}</span>
                {describeGrant(headStartOf(id)) && <span className="small good" data-ref="head-start">Head start: {describeGrant(headStartOf(id))}</span>}
                <span className="tags">{g.family ? <span className="tag">{FAMILY[g.family]}</span> : <span className="tag alt">Mixed</span>}</span>
                {blocker && <span className="why">Can't combine: {FAMILY[fam(id)!]} goals are one per family, and you've taken “{blocker}”. Untick it to swap.</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <Panel dataRef="panel:confirm">
        <p>{sel.length}/{cfg.goalKeep} picked</p>
        <Btn dataRef="button:confirm-goals" kind="primary" wide disabled={!ready} onClick={() => onPick(sel)}>Lock in my goals</Btn>
      </Panel>
    </main>
  );
}
