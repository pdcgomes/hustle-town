import { useState } from 'react';
import { Btn, useMode } from '../ui';
import type { GameState, PlayerState } from '@hustle/engine';
import { BigPawn, Ico } from '../board/art';
import { describeConds, describeGrant, headStartOf, IX, tx } from '../text';

const FAMILY: Record<string, string> = { wealth: 'Wealth', education: 'Education', career: 'Career', clout: 'Clout' };

export function Draft({ state, me, onPick }: { state: GameState; me: PlayerState; onPick: (goals: string[]) => void }) {
  const mode = useMode();
  const keep = state.config.goalKeep;
  const [sel, setSel] = useState<string[]>([]);
  const fam = (id: string) => IX.goal.get(id)?.family;
  const blockedBy = (id: string): string | null => {
    const f = fam(id);
    if (!f || sel.includes(id)) return null;
    const other = sel.find((s) => fam(s) === f);
    return other ? tx(IX.goal.get(other)?.name, mode) : null;
  };
  const toggle = (id: string) => setSel((a) => (a.includes(id) ? a.filter((x) => x !== id) : a.length < keep && !blockedBy(id) ? [...a, id] : a));
  const ready = sel.length === keep;
  const seat = state.players.findIndex((p) => p.id === me.id);
  return (
    <main data-ref={`screen:draft who:${me.id}`} className="screen draft">
      <h1>{me.name}: pick {keep} life goals</h1>
      <p className="muted draft-rules">Hit all {keep} first and you win. Otherwise most goals met by week {state.config.maxWeeks} wins. One per family, and nobody else sees your picks until the end.</p>
      <ul className="cards goalgrid" data-ref="panel:offer">
        {me.offered.map((id) => {
          const g = IX.goal.get(id)!;
          const on = sel.includes(id);
          const blocker = blockedBy(id);
          const head = describeGrant(headStartOf(state, id), mode);
          return (
            <li key={id}>
              <button type="button" data-ref={`goal:${id}${g.family ? ` family:${g.family}` : ''}`} aria-pressed={on} disabled={!!blocker} className={`card goal fam-${g.family ?? 'mixed'}${on ? ' on' : ''}`} onClick={() => toggle(id)}>
                <span className="card-h"><Ico n={`fam-${g.family ?? 'mixed'}`} /><b>{tx(g.name, mode)}</b><span className="dots" title={`Difficulty ${g.difficulty}`}>{'●'.repeat(g.difficulty)}{'○'.repeat(3 - g.difficulty)}</span></span>
                <span className="tags">{g.family ? <span className="tag">{FAMILY[g.family]}</span> : <span className="tag alt">Mixed</span>}{on && <span className="picked">✓ Picked</span>}{head && <span className="small good" data-ref="head-start">Head start: {head}</span>}</span>
                <span className="req">{describeConds(g.target, mode)}</span>
                <span className="flavor">{tx(g.flavor, mode)}</span>
                {blocker && <span className="why">One {FAMILY[fam(id)!]} goal only: untick “{blocker}” to swap.</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="bfoot" data-ref="panel:confirm">
        <p className="bfoot-note"><BigPawn seat={seat} /><span className="pips" aria-hidden="true">{'●'.repeat(sel.length)}{'○'.repeat(Math.max(0, keep - sel.length))}</span> <b>{sel.length}/{keep}</b> picked<span className="bfoot-rule"> · one per family · first to hit all {keep} wins</span></p>
        <Btn dataRef="button:confirm-goals" kind="primary" disabled={!ready} onClick={() => onPick(sel)}>Lock in my goals</Btn>
      </div>
    </main>
  );
}
