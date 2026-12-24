import type { ReactNode } from 'react';
import { content } from '@hustle/content';
import { Btn, Dialog, Panel, useMode } from '../ui';
import { useView } from '../view';
import { CORE, IX, cfg, locName, money, t } from '../text';
import { Framed } from '../board/Framed';
import { Ico } from '../board/art';

const Item = ({ n, name, children }: { n?: string; name: string; children: ReactNode }) => <li>{n && <Ico n={n} />}<span><b>{name}</b> {children}</span></li>;

/** The rules for somebody who has never seen a game like this. Every number comes from the rules the game runs on. */
export function HowTo() {
  const mode = useMode();
  const jobs = locName(cfg.jobCentre, mode), poly = locName('polytechnic', mode).replace(/ of .*$/, '');
  const mum = [...IX.housing.values()].sort((a, b) => a.tier - b.tier)[0]!;
  const starter = content.jobs.find((j) => j.tier === 1)!, course = content.courses[0]!;
  const fee = IX.loc.get('polytechnic')?.enrolFee ?? 0;
  return (
    <main className="screen howto" data-ref="screen:how-to-play">
      <Panel dataRef="panel:how-win" title="How to win">
        {CORE ? <>
          <p>There are four goals, the same for everyone. Be the first to have <b>all four at the end of the same week</b>. You can lose one again, so keep an eye on them.</p>
          <ul className="howlist">
            <Item n="fam-wealth" name="Money.">Your cash, savings and coins, less any rent you owe.</Item>
            <Item n="fam-mixed" name="Happiness.">{t(mode, 'Work wears you out. Rest, dancing and a decent flat pick you up.')}</Item>
            <Item n="fam-education" name="Courses.">Enrol on one, then finish its {course.classesNeeded} modules.</Item>
            <Item n="fam-career" name="Career.">This is your reliability. It goes up with every shift and down {CORE.reliabilityFade} a week, and it only counts while you have a job.</Item>
          </ul>
          <p className="muted small">The length you pick for the game sets how high the goals are.</p>
        </> : <p>Pick your life goals at the start. Whoever meets theirs first wins.</p>}
      </Panel>
      <Panel dataRef="panel:how-week" title="Your week">
        <ul className="howlist">
          <Item name={`You get ${cfg.hoursPerWeek} hours.`}>Walking, working, studying and resting all use them up. The clock shows what's left.</Item>
          <Item name="Tap a building to walk there.">Then tap what you want to do. It happens straight away and there's no undo.</Item>
          <Item name="Tap End week when you're done.">The rent goes out, the weekend costs you a bit, and the next player has a go. Online, everyone plays at the same time.</Item>
        </ul>
      </Panel>
      <Panel dataRef="panel:how-first" title="A good first week">
        <ol className="howlist">
          <li><span>Walk to <b>{jobs}</b>, open the job board and apply for something with no requirements.</span></li>
          <li><span>Walk to your new job and do a few shifts. They're {starter.shiftHours} hours each.</span></li>
          <li><span>Buy something to eat before the week ends.</span></li>
          <li><span>Once you can spare {money(fee)}, enrol on a course at the {poly}. Better jobs ask for them.</span></li>
        </ol>
      </Panel>
      <Panel dataRef="panel:how-traps" title="What catches people out">
        <ul className="howlist">
          <Item name="Not eating.">Buy a meal every week, or keep groceries in a fridge. Go hungry and next week starts {cfg.hungerHours} hours short.</Item>
          <Item name="Rent.">{CORE ? <>It goes out every week, and even your mum charges {money(mum.rent)}. If you can't pay, half of every shift goes on what you owe.</> : <>It goes out every week.</>}</Item>
          <Item name="Skipping work.">{CORE ? 'Miss two weeks in a row, or let your reliability drop too far, and you\'re fired.' : 'Miss two weeks in a row and you\'re fired.'}</Item>
          <Item name="Getting stuck.">{CORE ? <>Every job has a limit on how far it can take you. {CORE.rut ? 'Weeks on end at your mum\'s, in the same basic job or on takeaway also cost you happiness.' : ''}</> : 'Better jobs pay more. Keep looking.'}</Item>
          <Item name="Being turned down.">Better jobs ask for courses, experience, the right clothes{CORE?.address ? ' and a home of your own' : ''}. Apply anyway and you'll be told exactly what's missing.</Item>
        </ul>
      </Panel>
    </main>
  );
}

/** The rules on top of the title, a running game or an online room; closing it leaves you where you were. */
export function HowToOverlay({ onClose }: { onClose: () => void }) {
  if (useView().text) return <Dialog dataRef="how-to-play" title="How to play"><HowTo /><Btn dataRef="button:close-how-to-play" kind="primary" onClick={onClose}>Close</Btn></Dialog>;
  return <div className="overtop" data-ref="overlay:how-to-play"><Framed title="How to play" onBack={onClose}><HowTo /></Framed></div>;
}
