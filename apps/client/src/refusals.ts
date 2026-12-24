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
    ['There\'s a hole in your file! You need a certificate to plug it! :)', 'Your file has a gap! I put a picture of a duck there for now! :)'],
    ['You said you\'re good with your hands! We need that signed by a college! :)', 'You wrote \'fast learner\'! It has been nine years! :)'],
  ],
  address: [
    ["Management visits at home! Yours has a curtain where the front door goes! :)", 'Management visits at home! Your mum gave us soup! :)'],
    ['We sent someone to your address! They keep mentioning the mattress! :)', 'We looked up your address! It says \'ring twice and ask for Mum\'! :)'],
  ],
  outfit: [
    ["We love what you're nearly wearing! Is there a bottom half! :)", 'We love your outfit! Is the stain part of it! :)'],
    ["Dress for the job you want! You've dressed for somebody's sofa! :)", "Your shirt still has the hanger in it! We admire the posture! :)"],
  ],
  clout: [
    ['This role needs exposure! Please do your coat up, we meant online! :)', 'This role needs followers! Your mum counts once! :)'],
    ["We found your profile! Twelve photos and one towel between them! :)", 'We searched for you! We found a dentist with your name! They seem nice! :)'],
  ],
  experience: [
    ["Lots of enthusiasm! Very little experience! We've all had a night like that! :)", "Under 'experience' you wrote 'yes'! We need a little more! :)"],
    ['You have one reference and it is your own bedroom ceiling! :)', "I read your work history twice! It took four seconds! :)"],
  ],
  reliability: [
    ["Your last boss says you're always off before breakfast! We open at seven! :)", 'Your last boss says you leave early! And arrive late! :)'],
    ["We asked for a reference! They asked who you were! :)", 'We asked for a reference! They laughed for a while! :)'],
  ],
  vibes: [
    ["Our camera says you're only faking it! Management can always tell! :)", 'You sighed eleven times on the form! It is a one-page form! :)'],
    ['Your handshake went on for a minute! Management wants its hand back! :)', 'You look like you need a sit-down! We have removed the chairs! :)'],
  ],
  opening: [
    ["Someone's already in it! You're welcome to watch! :)", "Someone's already doing that job! You may wait! Unpaid! :)"],
    ['That position is taken! So are most of the fun ones! :)', 'That job went at nine! You came at ten past! :)'],
  ],
};
export const KEEPER_LINES: Record<string, { unqualified: Line[]; full: Line[] }> = {
  'burger-bunker': {
    unqualified: [
      ["You want to handle my buns, recruit? There's an order to these things.", 'Not yet, recruit. We rushed the last one and we still can\'t find the fryer.'],
      ["I don't let just anyone near my sausage, recruit. Earn it.", 'I like you, recruit, but I like my eyebrows too. Come back trained.'],
    ],
    full: [["That post's filled, recruit. Two behind my grill gets sweaty.", 'That post\'s filled, recruit. You can have some chips for the walk home.']],
  },
  megamart: {
    unqualified: [
      ["I've swiped you both ways, hon. Nothing's going beep.", "Hon, you've filled this in on a returns form. You've put yourself down as faulty."],
      ["You can't just reach for the top shelf, hon. Start lower. Take your time.", "Hon, I've seen stronger applications on the back of a receipt."],
    ],
    full: [["Somebody's already squeezed into that slot, hon. It was snug for one.", "We've got somebody in that job, hon. I can put you on the list."]],
  },
  'pawn-and-prosper': {
    unqualified: [
      ['You want behind my counter? Show me something worth handling first.', "That's a certificate for swimming, friend. Forty bucks for the frame."],
      ["I know quality by touch, friend. I'm keeping my hands in my pockets.", 'I can\'t take you without the paperwork, friend. It\'s the one thing I\'m strict about.'],
    ],
    full: [["Spot's taken. I only want one pair of hands on the merchandise.", "Spot's taken. I'll ring you if they sneeze on something valuable."]],
  },
  'crypto-kiosk': {
    unqualified: [
      ["Fam, slow down. You haven't even bought me a coin yet.", 'Fam, this CV\'s mostly drawings of rockets. I love it, but no.'],
      ["Fam, you're all pump. I need someone who can hold it a bit.", 'Can\'t do it, fam. The last trainee sold the kiosk. I was in it.'],
    ],
    full: [["That position's filled, fam. They went in long and won't come out.", "There's one stool, fam, and there's someone on it."]],
  },
  'bank-of-mild-regret': {
    unqualified: [
      ['You say you\'re flexible. Head office would like to know in which direction.', 'I showed your application to head office. They\'ve asked me to stop showing them things.'],
      ["I've gone through your particulars twice. I'm afraid once was plenty.", "I'm afraid it's a no. Would you like it in writing? That's four dollars."],
    ],
    full: [["That position is taken. They've asked for the blinds down, so I didn't enquire.", 'That desk is occupied, I\'m afraid. We only have the one good chair.']],
  },
  polytechnic: {
    unqualified: [
      ['Enthusiasm is no substitute for technique, scholar. My evening students learn that the hard way.', "You need the certificate, scholar. We sell them just down the corridor."],
      ["I've sat through your oral, scholar. You peaked during the introduction.", "I've marked your application, scholar. You spelled polytechnic the way our sign does."],
    ],
    full: [['That chair is occupied, scholar. And no, you may not sit on their lap.', 'That post\'s been filled, scholar. They came with their own projector.']],
  },
  'rent-a-hovel': {
    unqualified: [
      ["Sorry! I've had my fingers burnt taking beginners round the back!", "I'd love to! But you've got no licence and I've only just got mine back!"],
      ["I've had a good look round your CV! I was in and out in a minute!", "I held your CV up to the light! Lovely paper! Shame about the rest!"],
    ],
    full: [["Already let! They're very comfortable on top and won't budge!", "Already let, I'm afraid! You're welcome to view it from the pavement!"]],
  },
  'kombucha-loft': {
    unqualified: [
      ["We'd love to have you inside the company. Just not this quarter.", "We don't really say no here. So this is going to be awkward."],
      ["You're very keen, which is lovely, but you're steaming up the meeting room.", "We asked the group how they felt about you. One of them left the group."],
    ],
    full: [['That beanbag\'s taken. They\'ve both gone quiet, so I\'d leave them to it.', "That beanbag's taken. There's a stool, but nobody's found the fourth leg."]],
  },
  'swole-gym': {
    unqualified: [
      ['Bro, you can\'t just stick it on the bar and hope. Come back stretched.', "Bro, not yet. You tried to bench the bench."],
      ["Bro, I've seen you in the changing room. You talk too much. Clients hate it.", "You've got to build up to that job, bro. Start with the bins."],
    ],
    full: [["Somebody's already on that one, bro. Wait your turn and wipe it down.", "Somebody's got that job, bro. Keith's crying about it too."]],
  },
  'club-velvet-hangover': {
    unqualified: [
      ["Not tonight. It takes more than a wink to get behind my bar.", "Can you carry six pints? That was four, and two of them are on me."],
      ["Checked your CV, front and back. I've had more action on the coat rack.", 'I read your CV. My mum read it too. She said you\'ve got nice handwriting.'],
    ],
    full: [["It's one in, one out. And they're still very much in.", "It's one in, one out. I'll shout if anyone's sick."]],
  },
  'content-house': {
    unqualified: [
      ["That's just a teaser, babe. We need the full uncensored CV.", 'We read your CV out on a live, bestie. Your dentist joined and asked if you were okay.'],
      ["Amateur stuff does well, babe. Just not on this channel.", "Okay, so we love you, but could you hold this light instead? For free?"],
    ],
    full: [["That slot's filled, babe. They're on their ninth take and nobody's complaining.", "That slot's taken, bestie. You can be in the background if you don't blink."]],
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
