// Being turned down for a job: why, what would fix it, and who says so. Free: nothing here reaches the engine.
import type { Condition } from '@hustle/content';
import { content } from '@hustle/content';
import { ixOf, jobCap, jobNeeds, meets } from '@hustle/engine';
import type { GameState, PlayerState } from '@hustle/engine';
import { IX, cfg, courseName, describeCond, homeNeed, itemName, locName, money, playerName, type Mode } from './text';

export type Lack = 'course' | 'address' | 'outfit' | 'clout' | 'experience' | 'reliability' | 'vibes' | 'opening';
export interface Missing { kind: Lack; text: string }
const ORDER: Lack[] = ['course', 'address', 'outfit', 'clout', 'experience', 'reliability', 'vibes', 'opening'];

const place = (id: string, m: Mode): string => { const n = locName(id, m).replace(/ of .*$/, ''); return id === 'polytechnic' ? `the ${n}` : n; };
const num = (n: number): string => n.toLocaleString('en-GB');

/** Core game: how many shifts would close the gap, or that this job can't. */
function byWorking(state: GameState, me: PlayerState, stat: 'experience' | 'reliability', need: number): Missing {
  const n = need - (me.stats[stat] ?? 0), job = me.job ? IX.job.get(me.job) : undefined;
  const how = !job ? 'get a job and turn up for it'
    : jobCap(ixOf(content), state, me, job, stat) < need ? "your job can't take you that far. Pass a course or find a better one"
      : `about ${n} shift${n === 1 ? '' : 's'} in your job${stat === 'reliability' ? ', and it fades every week' : ''}`;
  return { kind: stat, text: `${num(n)} more ${stat}: ${how}` };
}

function fix(state: GameState, c: Condition, me: PlayerState, m: Mode): Missing {
  if (state.config.core && 'stat' in c && c.gte !== undefined && (c.stat === 'experience' || c.stat === 'reliability')) return byWorking(state, me, c.stat, c.gte);
  if ('completedCourse' in c) {
    const k = IX.course.get(c.completedCourse)!, left = k.classesNeeded - (me.courses[k.id] ?? 0);
    const first = (k.requires ?? []).flatMap((r) => ('completedCourse' in r && (me.courses[r.completedCourse] ?? 0) < (IX.course.get(r.completedCourse)?.classesNeeded ?? 1) ? [courseName(r.completedCourse, m)] : []));
    return { kind: 'course', text: `${courseName(k.id, m)}: ${left < k.classesNeeded ? `${left} of ${k.classesNeeded} modules to go,` : `${left} modules`} at ${place(k.location, m)}${first.length ? `, after ${first.join(' and ')}` : ''}` };
  }
  if ('housingTierGte' in c) {
    const h = [...IX.housing.values()].filter((x) => x.tier >= c.housingTierGte).sort((a, b) => a.tier - b.tier)[0], at = [...IX.loc.values()].find((l) => l.services?.includes('lettings'));
    return { kind: 'address', text: `${homeNeed(c.housingTierGte)}${h && at ? `: from ${money(h.rent)} a week and ${money(h.deposit)} up front at ${place(at.id, m)}` : ''}` };
  }
  if ('hasItem' in c) {
    const it = IX.item.get(c.hasItem), shop = [...IX.loc.values()].find((l) => l.shop?.includes(c.hasItem));
    return { kind: 'outfit', text: `${itemName(c.hasItem, m)}${it && shop ? `: ${money(it.price)} at ${place(shop.id, m)}` : ''}` };
  }
  if ('stat' in c && c.gte !== undefined && (c.stat === 'clout' || c.stat === 'experience' || c.stat === 'vibes')) {
    const n = Math.max(1, c.gte - me.stats[c.stat]);
    if (c.stat === 'clout') return { kind: 'clout', text: `${num(n)} more clout: film and post at ${place('content-house', m)}` };
    if (c.stat === 'vibes') return { kind: 'vibes', text: `${num(n)} more happiness: rest or have some fun` };
    const xp = me.job ? IX.job.get(me.job)?.xpPerShift ?? 0 : 0, shifts = xp > 0 ? Math.ceil(n / xp) : 0;
    return { kind: 'experience', text: `${num(n)} more experience: ${shifts ? `about ${shifts} shift${shifts === 1 ? '' : 's'} in your job` : 'work shifts to earn it'}` };
  }
  return { kind: 'experience', text: describeCond(c, m) };
}

/** Everything between this player and this job, in the order the dialog lists it; empty when they'd be hired. */
export function missingFor(state: GameState, who: string, jobId: string, m: Mode): Missing[] {
  const job = IX.job.get(jobId), me = state.players.find((p) => p.id === who);
  if (!job || !me) return [];
  const out = jobNeeds(state, job).filter((c) => !meets(state, who, c)).map((c) => fix(state, c, me, m));
  const filled = state.jobs[jobId]?.filled ?? [];
  if (filled.length >= job.openings) {
    const names = filled.map((id) => playerName(state, id));
    out.push({ kind: 'opening', text: `No openings${names.length ? `: ${names.join(' and ')} ${names.length === 1 ? 'has it' : 'have them'}` : ''}` });
  }
  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** [spicy, mild], 15 words at most. */
export type Line = readonly [string, string];
export const HUB_LINES: Record<Lack, Line[]> = {
  course: [
    ['Your file has a gap! We tried to fill it! It needs a qualification! :)', 'Your file has a gap! It is shaped exactly like a certificate! :)'],
    ['You said you learn on the job! The job said not on it, please! :)', 'You said you learn on the job! The job would like proof first! :)'],
  ],
  address: [
    ["Management visits at home! Yours can't fit two in one bed! :)", 'Management visits at home! There was nowhere to sit! :)'],
    ['We sent someone to your address! They keep mentioning the mattress! :)', 'We looked up your address! The map apologised! :)'],
  ],
  outfit: [
    ["We love what you're nearly wearing! Compliance would prefer more of it! :)", 'We love your outfit! Compliance has asked us to stop lying! :)'],
    ["Dress for the job you want! You've dressed for somebody's sofa! :)", "Dress for the job you want! You've dressed for laundry day! :)"],
  ],
  clout: [
    ['This role needs exposure! Not that kind! We had to specify! :)', 'This role needs followers! Your mum counts once! :)'],
    ["We looked you up! We couldn't find it! Is it in yet? :)", 'We searched for you! Did you mean: somebody else? :)'],
  ],
  experience: [
    ["Lots of enthusiasm! Very little experience! We've all had a night like that! :)", "Lots of enthusiasm! Very little experience! You've described every founder we've ever deactivated! :)"],
    ['You finished the application very quickly! Experience teaches you to last longer! :)', "Your experience loaded instantly! There wasn't much to load! :)"],
  ],
  reliability: [
    ["Your last boss says you pull out early! We need someone who stays! :)", 'Your last boss says you leave early! And arrive late! :)'],
    ["We asked for a reference! They asked who you were! :)", 'We asked for a reference! They laughed for a while! :)'],
  ],
  vibes: [
    ["Our camera says you're only faking it! Management can always tell! :)", 'Our camera rated your smile! Two stars! Practise on a houseplant! :)'],
    ['Your enthusiasm is flagged as limp! Perk up and present yourself again! :)', 'Your enthusiasm is flagged as drizzle! Come back sunnier! :)'],
  ],
  opening: [
    ["Someone's already in it! You're welcome to watch! :)", "Someone's already doing that job! You may wait! Unpaid! :)"],
    ['That position is taken! So are most of the fun ones! :)', 'That position is filled! By a person! For now! :)'],
  ],
};
export const KEEPER_LINES: Record<string, { unqualified: Line[]; full: Line[] }> = {
  'burger-bunker': {
    unqualified: [
      ["You want to handle my buns, recruit? There's an order to these things.", 'Denied, recruit. The last one we rushed through is still in the walk-in freezer.'],
      ["I don't let just anyone near my sausage, recruit. Earn it.", 'Eager. I like that. The fryer likes it more. Come back trained.'],
    ],
    full: [["That post's filled, recruit. Two behind my grill gets sweaty.", 'That post is manned, recruit. Fall out and await further fries.']],
  },
  megamart: {
    unqualified: [
      ["I've swiped you both ways, hon. Nothing's going beep.", "Hon, that application's past its best-before. And you only just wrote it."],
      ["You can't just reach for the top shelf, hon. Start lower. Take your time.", "Hon, I've seen stronger applications on the back of a receipt."],
    ],
    full: [["Somebody's already squeezed into that slot, hon. It was snug for one.", "That one's out of stock, hon. I checked the back. I didn't, but still."]],
  },
  'pawn-and-prosper': {
    unqualified: [
      ['You want behind my counter? Show me something worth handling first.', "Your credentials? I'll give you four bucks for the frame."],
      ["I know quality by touch, friend. I'm keeping my hands in my pockets.", 'I appraised you, friend. Some wear, missing parts, no paperwork.'],
    ],
    full: [["Spot's taken. I only want one pair of hands on the merchandise.", "Spot's taken. Make me an offer, and I'll still say no."]],
  },
  'crypto-kiosk': {
    unqualified: [
      ["Fam, you can't go in this deep on your first dip.", 'Fam, your CV is pre-launch. Come back with a roadmap.'],
      ["You're all pump and no staying power, fam. I should know.", 'Fam, I believe in you. Not financially. Not for this.'],
    ],
    full: [["That position's filled, fam. They went long. Very long.", "That seat's minted, fam. One of one. Total scarcity."]],
  },
  'bank-of-mild-regret': {
    unqualified: [
      ['Flattered. But the bank prefers a little warming up before anyone goes that deep.', 'Your application was processed in full confidence. The confidence was all yours.'],
      ["I've gone through your particulars twice. I'm afraid once was plenty.", "I'm declining you gently. There's usually a fee for gently."],
    ],
    full: [["That position is taken. We've tried it with two. Somebody always pulls out.", 'That position is occupied. Your regret has been noted, and will accrue interest.']],
  },
  polytechnic: {
    unqualified: [
      ['Enthusiasm is no substitute for technique, scholar. My evening students learn that the hard way.', "You lack the paperwork, scholar. We're a university. Paperwork is all we have."],
      ["I've sat through your oral, scholar. You peaked during the introduction.", "I've graded your application, scholar. I had to invent a letter."],
    ],
    full: [['That chair is occupied, scholar. And no, you may not share it. Again.', 'That chair is taken, scholar. We can only afford the one chair.']],
  },
  'rent-a-hovel': {
    unqualified: [
      ["Charming frontage! But there's simply not enough going on round the back.", "Huge potential! By which I mean nothing's been installed yet!"],
      ["Compact! Intimate! Over before you know it! That's your CV, I'm afraid!", "Your CV is open-plan! Mostly because there's nothing in it!"],
    ],
    full: [["Already let! They're very comfortable on top and won't budge!", "Already let, I'm afraid! You're welcome to view it from the pavement!"]],
  },
  'kombucha-loft': {
    unqualified: [
      ["I love your energy. I just don't want it inside the company yet.", "You're not ready, and that's a journey. Please journey over there."],
      ["You popped your cork too early. Let's build some pressure first.", "You're still fermenting. Right now you're basically sweet tea."],
    ],
    full: [['That beanbag holds one. We tried two at the retreat. Things got sticky.', "That beanbag's taken. Let's circle back when it deflates."]],
  },
  'swole-gym': {
    unqualified: [
      ['Bro, you went straight for the heavy stuff. Never skip foreplay. Warm-ups. I said warm-ups.', "Bro, that job's three plates. You're on the towel. Respect the towel."],
      ["Great passion, bro. Weak finish. We'll work on your stamina.", "Bro, you can't spot a career you can't lift."],
    ],
    full: [["Somebody's already on that one, bro. Wait your turn and wipe it down.", "That rack's taken, bro. Stretch. Hydrate. Grieve."]],
  },
  'club-velvet-hangover': {
    unqualified: [
      ["Not tonight. It takes more than a wink to get behind my bar.", "You're not on the list. This one's a real list."],
      ["Checked your CV, front and back. I've had more action on the coat rack.", 'Checked your CV like a bag. Mostly tissues and a mint.'],
    ],
    full: [["It's one in, one out. And they're still very much in.", "It's one in, one out. Nobody's out. I'd tell you."]],
  },
  'content-house': {
    unqualified: [
      ["That's just a teaser, babe. We need the full uncensored CV.", 'Your CV buffered, and then nothing happened. Iconic, but no.'],
      ["Amateur stuff does well, babe. Just not on this channel.", "Okay, so I love you, but you're giving 'audience'."],
    ],
    full: [["That slot's filled, babe. We're not that kind of collab house. Today.", "That slot's taken, bestie. Like and subscribe for future openings!"]],
  },
};

/** The next line of a set, so none comes back before all have been heard. */
const turn = new Map<string, number>();
const next = (key: string, set: Line[], m: Mode): string => {
  const n = turn.get(key) ?? 0;
  turn.set(key, n + 1);
  return set[n % set.length]?.[m === 'spicy' ? 0 : 1] ?? '';
};
/** What the keeper of the place you're in says about it. */
export function refusalLine(at: string, first: Lack, m: Mode): string {
  if (at === cfg.jobCentre || !KEEPER_LINES[at]) return next(`hub:${first}`, HUB_LINES[first], m);
  const why = first === 'opening' ? 'full' : 'unqualified';
  return next(`${at}:${why}`, KEEPER_LINES[at][why], m);
}
