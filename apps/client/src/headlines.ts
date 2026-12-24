// The short version of a week: at most three headlines a player, plus what the week did to their money, clout and vibes.
// The whole story stays one tap away (story.ts).
import { eventsFor } from '@hustle/engine';
import type { GameEvent, GameState } from '@hustle/engine';
import { bark, barkKey, mergeHeadStarts, type Chip } from './story';
import { IX, assetName, courseName, describeGrant, describeMods, fill, goalName, housingName, itemName, jobTitle, money, RUT_NAME, signed, statName, t, tx, failText, type Mode } from './text';

export const MAX_HEADLINES = 3;
export interface Headline { key: string; ref: string; text: string; good: boolean; sub?: string }
export interface PlayerNews { id: string; lines: Headline[]; chips: Chip[] }
export interface WeekNews { players: PlayerNews[]; town: Headline[]; bark: string | null }

/** Sabotage, told from both ends. Anything new falls back to its menu label. */
const HIT: Record<string, { did: (who: string, m: Mode) => string; got: (by: string, m: Mode) => string }> = {
  'slander-post': {
    did: (x, m) => t(m, `Drags ${x} through the mud online`, `Gossips about ${x} online`),
    got: (x, m) => t(m, `Dragged through the mud online by ${x}`, `Gossiped about online by ${x}`),
  },
  'noise-complaint': {
    did: (x, m) => t(m, `Reports ${x} for bedroom noises`, `Reports ${x} for noise`),
    got: (x, m) => t(m, `Reported for bedroom noises by ${x}`, `Reported for noise by ${x}`),
  },
  'wallet-lift': {
    did: (x, m) => t(m, `Goes through ${x}'s pockets, for the wallet`, `Lifts ${x}'s wallet`),
    got: (x, m) => t(m, `Gets a cuddle from ${x} and loses a wallet`, `Wallet lifted by ${x}`),
  },
  'cv-typo-prank': {
    did: (x, m) => t(m, `Slips a filthy typo into ${x}'s résumé`, `Slips a typo into ${x}'s résumé`),
    got: (x, m) => t(m, `Résumé gets a filthy typo from ${x}`, `Résumé gets a typo from ${x}`),
  },
};
export const hitText = (id: string, side: 'did' | 'got', who: string, m: Mode): string =>
  HIT[id]?.[side](who, m) ?? (side === 'did' ? `${tx(IX.inter.get(id)?.label, m)}: ${who}` : t(m, `${who} got them good: ${tx(IX.inter.get(id)?.label, m)}`, `${who} pranked them: ${tx(IX.inter.get(id)?.label, m)}`));

const amount = (stat: string, d: number): string => `${statName(stat)} ${stat === 'cash' || stat === 'savings' ? (d > 0 ? '+' : '−') + money(Math.abs(d)) : signed(d)}`;

interface Scored extends Headline { score: number; ev: GameEvent }

export function buildHeadlines(allEvents: GameEvent[], state: GameState, week: number, m: Mode, reveal = false): WeekNews {
  const raw = allEvents.filter((e) => (e.week === week || (week === 1 && e.week === 0 && e.e === 'head-start')) && e.e !== 'cmd-rejected');
  const events = mergeHeadStarts(reveal ? raw : eventsFor(raw, 'spectator'));
  const name = (id?: string): string => state.players.find((p) => p.id === id)?.name ?? t(m, 'Somebody', 'Someone');
  const all: Scored[] = [];
  const whyOf = (f: Extract<GameEvent, { e: 'step-failed' }>): string => failText(f.why, state.pending.plans[f.p ?? '']?.[f.step], state.players.find((p) => p.id === f.p)).toLowerCase();

  const players = state.players.map((p): PlayerNews => {
    const mine = events.filter((e) => e.p === p.id);
    const got: Scored[] = [];
    const add = (score: number, good: boolean, ref: string, text: string, ev: GameEvent, sub?: string): void => { got.push({ key: `${p.id}-${got.length}`, score, good, ref, text, ev, ...(sub ? { sub } : {}) }); };
    let work = 0;
    const flops = mine.filter((e): e is Extract<GameEvent, { e: 'step-failed' }> => e.e === 'step-failed');
    for (const ev of mine) {
      switch (ev.e) {
        case 'goal-met': add(100, true, 'headline:goal-met', `${t(m, 'Nails a life goal', 'Reaches a life goal')}${ev.goal ? `: ${goalName(ev.goal, m)}` : ''}! ${p.met.length} of ${p.goals.length}`, ev); break;
        case 'hired': add(80 + (IX.job.get(ev.job)?.tier ?? 0), true, 'headline:hired', `${t(m, 'Talks their way in', 'Gets the job')}: ${jobTitle(ev.job, m)}`, ev); break;
        case 'fired': add(79, false, 'headline:fired', `${ev.why ? t(m, 'Sacked for being a no-show', 'Sacked for not turning up') : t(m, 'Shown the door', 'Loses the job')}: ${jobTitle(ev.job, m)}`, ev); break;
        case 'goal-lost': add(90, false, 'headline:goal-lost', `${t(m, 'Loses their grip', 'Loses a goal')}${ev.goal ? `: ${goalName(ev.goal, m)}` : ''}. ${p.met.length} of ${p.goals.length}`, ev); break;
        case 'rut': add(ev.vibes ? 47 : 59, false, `headline:rut kind:${ev.kind}`, `${t(m, 'Stuck in a rut', 'In a rut')}: ${RUT_NAME[ev.kind]}, week ${ev.weeks}${ev.vibes ? ` (${amount('vibes', -ev.vibes)})` : '. Next week it costs happiness'}`, ev); break;
        case 'rent-owed': add(74, false, 'headline:rent-owed', t(m, `Short on the rent: now owes ${money(ev.owed)}`), ev); break;
        case 'burnout': add(ev.on ? 72 : 35, !ev.on, 'headline:burnout', ev.on ? t(m, 'Burns out. Everything takes twice as long', 'Burnout: everything takes twice as long') : t(m, 'Back from the dead: no more burnout', 'Recovers from burnout'), ev); break;
        case 'hungry': add(70, false, 'headline:hungry', t(m, `Goes hungry: ${ev.hours} hours lost next week`), ev); break;
        case 'doctor': add(73, false, `headline:doctor cause:${ev.cause}`, `${ev.cause === 'run-down' ? t(m, 'Runs on empty until the tank falls off. Off to the doctor', 'Runs on empty. Off to the doctor') : ev.cause === 'spoiled' ? t(m, 'Eats something with a pulse. Off to the doctor', 'Eats something spoiled. Off to the doctor') : t(m, 'Faints from hunger into a doctor\'s arms', 'Too hungry to stand. Off to the doctor')}: ${ev.hours} hours${ev.cost ? ` and ${money(ev.cost)}` : ''}`, ev); break;
        case 'food-spoiled': add(58, false, 'headline:food-spoiled', t(m, 'Groceries go bad: no fridge'), ev); break;
        case 'wearing-out': add(43, false, `headline:wearing-out item:${ev.item}`, `${itemName(ev.item, m)} is wearing thin: ${ev.weeks} weeks left`, ev); break;
        case 'course-done': add(62, true, 'headline:course-done', `${t(m, 'Certified', 'Passes')}: ${courseName(ev.course, m)}`, ev); break;
        case 'action':
          if (ev.action === 'move-in') add(71, true, 'headline:move-in', `${t(m, 'Moves house', 'Moves home')}: ${housingName(ev.arg ?? '', m)}`, ev);
          else if (ev.action === 'work-shift' || ev.action === 'gig') work++;
          break;
        case 'interacted': add(ev.blocked ? 57 : 60, !ev.blocked, 'headline:sabotage', hitText(ev.interaction, 'did', name(ev.target), m), ev, ev.blocked ? t(m, 'Blocked, and everyone saw.', 'Blocked.') : undefined); break;
        case 'pool-event': { const d = IX.event.get(ev.event); if (d) { const w = d.pool === 'weekend', bits = w ? mine.flatMap((x) => (x.e === 'stat' && x.reason === d.id && x.delta ? [amount(x.stat, x.delta)] : [])).join(', ') : ''; // what it really cost them, not the price on the door
          add(48, !w || !bits.includes('−') || bits.includes('+'), `headline:event event:${d.id}`, `${w ? 'Weekend: ' : ''}${fill(tx(d.headline, m), { player: p.name, target: '', amount: '', place: '', item: '' })}${w && bits ? ` (${bits})` : ''}`, ev); } break; }
        case 'item': { const price = IX.item.get(ev.item)?.price ?? 0; if (price >= 100) add((ev.gained ? 40 : 44) + Math.min(9, price / 300), ev.gained, `headline:item item:${ev.item}`, `${ev.gained ? t(m, 'Treats themselves', 'Buys') : t(m, 'Parts with', 'Loses')}: ${itemName(ev.item, m)}`, ev); break; }
        case 'catch-up': add(30, true, 'headline:catch-up', t(m, 'Gets a pity boost from the town', 'Gets a helping hand from the town'), ev); break;
        case 'head-start': add(38, true, 'headline:head-start', `${t(m, 'Dreams big, starts ahead', 'Starts ahead')}: ${describeGrant(ev.grant)}`, ev); break;
        default: break;
      }
    }
    if (flops.length) add(46, false, 'headline:flop', flops.length > 1 ? t(m, `${flops.length} plans flop: ${whyOf(flops[0]!)}`, `${flops.length} plans fall through: ${whyOf(flops[0]!)}`) : t(m, `A plan flops: ${whyOf(flops[0]!)}`, `A plan falls through: ${whyOf(flops[0]!)}`), flops[0]!);
    // a deal belongs to both of them
    for (const ev of events) {
      if (ev.e !== 'deal-settled') continue;
      const d = state.pending.deals.find((x) => x.id === ev.deal);
      if (d ? d.from !== p.id && d.to !== p.id : ev.p !== p.id) continue;
      const other = d ? name(d.from === p.id ? d.to : d.from) : t(m, 'somebody', 'someone');
      add(ev.ok ? 50 : 52, ev.ok, 'headline:deal', ev.ok ? t(m, `Shakes on it with ${other}, for a bit too long`, `Closes a deal with ${other}`) : t(m, `Deal with ${other} goes limp`, `Deal with ${other} falls through`), ev);
    }
    // the victim's side: who did it, and what it cost
    for (const ev of events) {
      if (ev.e !== 'interacted' || ev.target !== p.id) continue;
      const cost = ev.blocked ? [] : mine.filter((x): x is Extract<GameEvent, { e: 'stat' }> => x.e === 'stat' && x.reason === ev.interaction && x.hour === ev.hour && x.delta !== 0);
      if (ev.blocked) add(56, true, `headline:victim by:${ev.p}`, t(m, `Swats away a dirty trick by ${name(ev.p)}`, `Blocks a prank by ${name(ev.p)}`), ev);
      else add(75, false, `headline:victim by:${ev.p}`, `${hitText(ev.interaction, 'got', name(ev.p), m)}${cost.length ? `: ${cost.map((x) => amount(x.stat, x.delta)).join(', ')}` : ''}`, ev);
    }
    got.sort((a, b) => b.score - a.score);
    all.push(...got);
    const lines: Headline[] = got.slice(0, MAX_HEADLINES);
    if (!lines.length) lines.push({ key: `${p.id}-q`, ref: 'headline:quiet', good: true, text: work ? t(m, `Keeps their head down: ${work} shift${work > 1 ? 's' : ''}`, `A steady week: ${work} shift${work > 1 ? 's' : ''}`) : t(m, 'Barely leaves the bed, and nobody else was in it', 'A very quiet week') });

    const sum = { money: 0, clout: 0, vibes: 0 };
    for (const e of mine) if (e.e === 'stat') { if (e.stat === 'cash' || e.stat === 'savings') sum.money += e.delta; else if (e.stat === 'clout') sum.clout += e.delta; else if (e.stat === 'vibes') sum.vibes += e.delta; }
    const chips: Chip[] = [
      ...(sum.money ? [{ good: sum.money > 0, text: `${sum.money < 0 ? '−' : '+'}${money(Math.abs(sum.money))}` }] : []),
      ...(sum.clout ? [{ good: sum.clout > 0, text: amount('clout', sum.clout) }] : []),
      ...(sum.vibes ? [{ good: sum.vibes > 0, text: amount('vibes', sum.vibes) }] : []),
    ];
    return { id: p.id, lines, chips };
  });

  const town: Headline[] = [];
  for (const ev of events) {
    if (ev.e === 'game-won') town.unshift({ key: 'won', ref: 'headline:game-won', good: true, text: `${ev.winners.length > 1 ? 'Winners' : 'Winner'}: ${ev.winners.map(name).join(' & ')}!` });
    if (ev.e === 'world-event' && town.filter((x) => x.ref.startsWith('headline:world')).length < 2) {
      const d = IX.event.get(ev.event);
      if (d) town.push({ key: `w${town.length}`, ref: `headline:world event:${d.id}`, good: true, text: fill(tx(d.headline, m), { player: name(ev.p), target: '', amount: '', place: '', item: '' }), ...(d.modifiers ? { sub: describeMods(d.modifiers, m) } : {}) });
    }
  }
  const swing = events.filter((e): e is Extract<GameEvent, { e: 'asset-moved' }> => e.e === 'asset-moved').sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))[0];
  if (swing && Math.abs(swing.pct) >= 15) town.push({ key: 'asset', ref: `headline:asset asset:${swing.asset}`, good: swing.pct > 0, text: `${assetName(swing.asset, m)} ${swing.pct > 0 ? 'up' : 'down'} ${Math.abs(swing.pct)}%` });

  // one line from Chip, about the biggest thing that happened to anyone
  const top = all.sort((a, b) => b.score - a.score).find((h) => barkKey(h.ev));
  return { players, town, bark: top ? bark(barkKey(top.ev)!, state, 'headline', m) : null };
}
