import { content } from '@hustle/content';
import { Btn, Dialog, Panel, useMode } from '../ui';
import { useView } from '../view';
import { CORE, EDU_PER_COURSE, IX, cfg, locName, money } from '../text';
import { Framed } from '../board/Framed';

/**
 * The rules for somebody who has never seen a game like this, told the way you'd tell a friend: paragraphs, no lists, no bold labels
 * (docs/writing/voice-guide.md, "Explaining things"). Every number comes from the rules the game runs on.
 */
export function HowTo() {
  const mode = useMode();
  const mum = [...IX.housing.values()].sort((a, b) => a.tier - b.tier)[0]!;
  const starter = content.jobs.find((j) => j.tier === 1)!, course = content.courses[0]!;
  const fee = IX.loc.get('polytechnic')?.enrolFee ?? 0;
  return (
    <main className="screen howto" data-ref="screen:how-to-play">
      <Panel dataRef="panel:how-to-play">
        <p>You live in your mum's basement with {money(cfg.startCash)} and no job. So does everybody else you're playing against. Whoever sorts their life out first wins.</p>
        {CORE ? <p>To do that you need some money, a bit of happiness, an education and a steady job, and the board shows how far you've got with each. You have to have all four when the week ends. They can go down again, so you might finally get the money together and find you've made yourself miserable doing it.</p>
          : <p>You pick your own goals at the start, and nobody else gets to see them.</p>}

        <h3>Taking a turn</h3>
        <p>A turn is a week, and you get {cfg.hoursPerWeek} hours to spend. Tap a building and you'll walk there, which uses up a bit of time, then tap what you want to do. It happens as soon as you tap it and you can't take it back, so check the price first.</p>
        <p>When you've had enough, tap End week and it's the next person's go. If you're online, everyone does their week at the same time.</p>

        <h3>Where to start</h3>
        <p>Go to {locName(cfg.jobCentre, mode)} and get a job. You won't qualify for much yet, but {locName(starter.location, mode)} will take nearly anyone. Then walk over there and work. Shifts are {starter.shiftHours} hours, so you can fit quite a few in.</p>
        <p>Buy yourself something to eat before the week's out and keep some money back for the rent. After that, start saving for a course at the Polytechnic. It's {money(fee)} to sign up and there are {course.classesNeeded} modules to get through, but you won't get a decent job without one.{CORE ? ` Every course you pass puts ${EDU_PER_COURSE} on your education, whatever it's in.` : ''}</p>

        <h3>The rest of it</h3>
        <p>If you don't eat, you lose {cfg.hungerHours} hours of the following week. Takeaway is fine for now, though living on it will get you down. Groceries last longer, but get a fridge first or they'll go off.</p>
        {CORE && <p>Your mum charges {money(mum.rent)} a week. It comes out by itself, and if you haven't got it, half of whatever you earn goes to her until you've paid it off.</p>}
        <p>You'll get the sack if you don't turn up for two weeks running{CORE ? ', or if you hardly work at all and your reliability drops too low. Your career goal goes by reliability too, so keep doing a few shifts even when you don\'t need the money' : ''}.</p>
        {CORE && <p>Work does wear you out. Have a lie-down or a night out when your happiness gets low. And don't stay at your mum's or in that first job for weeks on end, because that'll drag you down as well.</p>}
        <p>If you see a better job, ask for it. It doesn't cost anything to be turned down, and they'll tell you what you're missing.{CORE?.address ? ' The good ones won\'t have you while you\'re still living with your mum.' : ''}</p>
        <p className="muted">This page is in the menu as well, if you need it halfway through a game.</p>
      </Panel>
    </main>
  );
}

/** The rules on top of the title, a running game or an online room; closing it leaves you where you were. */
export function HowToOverlay({ onClose }: { onClose: () => void }) {
  if (useView().text) return <Dialog dataRef="how-to-play" title="How to play"><HowTo /><Btn dataRef="button:close-how-to-play" kind="primary" onClick={onClose}>Close</Btn></Dialog>;
  return <div className="overtop" data-ref="overlay:how-to-play"><Framed title="How to play" onBack={onClose}><HowTo /></Framed></div>;
}
