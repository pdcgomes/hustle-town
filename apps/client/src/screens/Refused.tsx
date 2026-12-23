// "Not this time": the keeper turns you down, then everything you'd need. Costs nothing.
import { useMemo } from 'react';
import type { GameState, PlanStep, PlayerState } from '@hustle/engine';
import { Btn, Dialog, useMode } from '../ui';
import { IX, jobTitle, locName, money, t, tx } from '../text';
import { missingFor, refusalLine } from '../refusals';
import { keeperFrame } from '../board/data';

export interface Refusal { job: string; at: string }
/** The job this step applies for, when the answer would be no. */
export function refusedJob(state: GameState, me: PlayerState, step: PlanStep | undefined): Refusal | null {
  if (step?.do !== 'action' || step.action !== 'apply-job' || !step.arg || step.arg === me.job) return null;
  return missingFor(state, me.id, step.arg, 'mild').length ? { job: step.arg, at: me.location } : null;
}

export function Refused({ r, state, me, onClose }: { r: Refusal; state: GameState; me: PlayerState; onClose: () => void }) {
  const mode = useMode();
  const miss = missingFor(state, me.id, r.job, mode), job = IX.job.get(r.job)!, loc = IX.loc.get(r.at);
  const line = useMemo(() => refusalLine(r.at, miss[0]?.kind ?? 'opening', mode), [r, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const face = keeperFrame(r.at, 'portrait');
  return (
    <Dialog dataRef={`refused job:${r.job}`} title="Not this time">
      <p><b>{jobTitle(r.job, mode)}</b> <span className="muted">at {locName(job.location, mode).replace(/ of .*$/, '')}, {money(job.wage)}/h</span></p>
      <div className="refusal">
        {face && <img src={face} alt="" draggable={false} />}
        <p data-ref="text:refusal"><b>{loc ? tx(loc.keeper.name, mode).replace(/(,| from | the ).*$/i, '') : ''}:</b> “{line}”</p>
      </div>
      <h3>What you'd need</h3>
      <ul className="plain" data-ref="list:missing">{miss.map((x, i) => { const n = x.text.indexOf(':'); return <li key={i} data-ref={`missing:${x.kind}`}><b>{n < 0 ? x.text : x.text.slice(0, n)}</b>{n < 0 ? '' : x.text.slice(n)}</li>; })}</ul>
      <div className="row dlgfoot"><Btn dataRef="button:refused-ok" kind="primary" onClick={onClose}>{t(mode, 'Fair enough', 'OK')}</Btn></div>
    </Dialog>
  );
}
