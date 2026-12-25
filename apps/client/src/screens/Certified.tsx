// The certificate: what you passed and the doors it opens.
import { useState } from 'react';
import { content } from '@hustle/content';
import type { Condition, CourseDef, JobDef } from '@hustle/content';
import { jobNeeds, meets } from '@hustle/engine';
import type { GameEvent, GameState, PlayerState } from '@hustle/engine';
import { Btn, Dialog, useMode } from '../ui';
import { CORE, EDU_PER_COURSE, courseName, itemName, jobTitle, locName, money, payText, statName, describeCond, t, type Mode } from '../text';

const wants = (rs: Condition[] | undefined, course: string): boolean => (rs ?? []).some((c) => 'completedCourse' in c && c.completedCourse === course);
const short = (c: Condition, m: Mode): string =>
  'stat' in c && c.gte !== undefined ? `${c.gte} ${statName(c.stat).toLowerCase()}` : 'hasItem' in c ? itemName(c.hasItem, m) : 'completedCourse' in c ? courseName(c.completedCourse, m) : describeCond(c, m).replace(/^A /, 'a ');

export interface Opened<T> { it: T; /** what is still missing */ still: Condition[] }
/** The courses and jobs that ask for this course, with whatever else they still want from this player. */
export function opens(state: GameState, me: string, course: string): { courses: Opened<CourseDef>[]; jobs: Opened<JobDef>[] } {
  const still = (rs: Condition[] | undefined) => (rs ?? []).filter((c) => !meets(state, me, c));
  const by = <T,>(xs: T[], rs: (x: T) => Condition[] | undefined): Opened<T>[] => xs.filter((x) => wants(rs(x), course)).map((it) => ({ it, still: still(rs(it)) })).sort((a, b) => a.still.length - b.still.length);
  return { courses: by(content.courses, (c) => c.requires), jobs: by(content.jobs, (j) => jobNeeds(state, j)) };
}

/** Shown once for each course the newest move finished. */
export function Certified({ fresh, at, state, me }: { fresh: GameEvent[]; /** changes with every move */ at: number; state: GameState; me: PlayerState }) {
  const mode = useMode();
  const [seen, setSeen] = useState(0);
  const done = fresh.flatMap((e) => (e.e === 'course-done' && e.p === me.id ? [e.course] : []));
  if (!done.length || seen === at) return null;
  const course = done[done.length - 1]!, o = opens(state, me.id, course);
  const need = (still: Condition[]) => (still.length ? <span className="muted"> · still needs {still.map((c) => short(c, mode)).join(', ')}</span> : <b className="good"> · ready</b>);
  return (
    <Dialog dataRef={`certified course:${course}`} title="Certified!">
      <p><b>{courseName(course, mode)}</b>{CORE && <b className="good" data-ref="line:education"> · +{EDU_PER_COURSE} education</b>}</p>
      <p>{t(mode, 'Your mum wants a copy for the fridge.')}</p>
      {o.courses.length > 0 && <><h3>New courses</h3><ul className="plain" data-ref="list:new-courses">{o.courses.map((c) => <li key={c.it.id} data-ref={`course:${c.it.id}`}>{courseName(c.it.id, mode)}{need(c.still)}</li>)}</ul></>}
      {o.jobs.length > 0 && <><h3>Jobs that require it</h3><ul className="plain" data-ref="list:new-jobs">{o.jobs.map((j) => <li key={j.it.id} data-ref={`job:${j.it.id}`}>{jobTitle(j.it.id, mode)} at {locName(j.it.location, mode).replace(/ of .*$/, '')}, {payText(j.it)}{need(j.still)}</li>)}</ul></>}
      {!o.courses.length && !o.jobs.length && <p className="muted">{t(mode, 'It won\'t get you a new job, but it covers the damp patch nicely.', 'It counts towards your education.')}</p>}
      <div className="row dlgfoot"><Btn dataRef="button:certified-ok" kind="primary" onClick={() => setSeen(at)}>{t(mode, 'Frame it', 'Great')}</Btn></div>
    </Dialog>
  );
}
