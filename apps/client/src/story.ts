// Turns engine events into readable story lines (Txt rendered in the chosen variant, barks from the host).
import { content as C } from '@hustle/content';
import { eventsFor } from '@hustle/engine';
import type { GameEvent, GameState } from '@hustle/engine';
import {
  RUT_NAME,  IX, assetName, describeGrant, courseName, fill, goalName, housingName, itemName, jobTitle, locName, money, signed, stepLabel,
  statName, t, tx, failText, type Mode,
} from './text';

export type LineKind = 'plain' | 'move' | 'good' | 'bad' | 'stat' | 'news' | 'bark' | 'say';
export interface Chip { text: string; good: boolean }
export interface Line { key: string; kind: LineKind; text: string; sub?: string; hour?: number; ref: string; chips?: Chip[] }
export interface Section { id: string; title: string; kind: 'player' | 'town'; lines: Line[] }

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** Host bark: tries `e:qualifier`, then `e`. Deterministic per (seed, week, trigger, salt). */
export function bark(trigger: string, state: GameState, salt: string, m: Mode): string | null {
  const keys = [trigger, trigger.split(':')[0] as string];
  for (const k of keys) {
    const b = C.barks.find((x) => x.trigger === k);
    if (b && b.lines.length) {
      const line = b.lines[hash(`${state.seed}|${state.week}|${k}|${salt}`) % b.lines.length]!;
      return tx(line, m);
    }
  }
  return null;
}

const BARKED = new Set(['hired', 'fired', 'burnout', 'course-done', 'world-event', 'asset-moved', 'interacted', 'goal-met', 'game-won', 'step-failed', 'rent-paid', 'deal-answered', 'hungry', 'food-spoiled', 'doctor', 'wearing-out', 'goal-lost', 'rent-owed']);

export function barkKey(ev: GameEvent): string | null {
  switch (ev.e) {
    case 'asset-moved': return ev.pct >= 25 ? 'asset-moved:moon' : ev.pct <= -25 ? 'asset-moved:crash' : null;
    case 'interacted': return `interacted:${ev.blocked ? 'blocked' : 'landed'}`;
    case 'step-failed': return `step-failed:${ev.why}`;
    case 'deal-answered': return `deal-answered:${ev.accept ? 'accepted' : 'declined'}`;
    case 'burnout': return ev.on ? 'burnout' : null;
    case 'rut': return `rut:${ev.kind}${ev.vibes ? '' : '-soon'}`;
    default: return BARKED.has(ev.e) ? ev.e : null;
  }
}

/** Each goal pays its own head start; the player hears about it once, added up. Passed courses are left out: they would tell the table which kind of goal it is. */
export function mergeHeadStarts(events: GameEvent[]): GameEvent[] {
  const first = new Map<string, Extract<GameEvent, { e: 'head-start' }>>();
  const out: GameEvent[] = [];
  for (const ev of events) {
    if (ev.e !== 'head-start') { out.push(ev); continue; }
    const { courses: _secret, ...grant } = ev.grant;
    const had = first.get(ev.p ?? '');
    if (!had) { const copy = { ...ev, grant }; first.set(ev.p ?? '', copy); out.push(copy); continue; }
    for (const [k, v] of Object.entries(grant) as [keyof typeof grant, number][]) had.grant[k] = (had.grant[k] ?? 0) + v;
  }
  return out;
}

const an = (w: string): string => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`;

/** Build the story for one week from that week's events. `viewer` hides other players' goal names until game over. */
export function buildStory(allEvents: GameEvent[], state: GameState, week: number, m: Mode, reveal: boolean): Section[] {
  // head starts happen at the goal draft (week 0): they are told with week 1
  const raw = allEvents.filter((e) => (e.week === week || (week === 1 && e.week === 0 && e.e === 'head-start')) && e.e !== 'cmd-rejected');
  const events = mergeHeadStarts(reveal ? raw : eventsFor(raw, 'spectator'));
  const name = (id?: string): string => (id ? state.players.find((p) => p.id === id)?.name ?? id : 'Someone');
  const sections: Section[] = [];
  const byPlayer = new Map<string, Section>();
  const town: Section = { id: 'town', title: 'Around town', kind: 'town', lines: [] };
  const barked = new Set<string>();
  const plans = state.pending.plans;
  const lastAct = new Map<Section, Line>(); // the line stat chips attach to
  const sectionFor = (p?: string): Section => {
    if (!p) return town;
    let s = byPlayer.get(p);
    if (!s) {
      s = { id: `player:${p}`, title: `${name(p)}'s week`, kind: 'player', lines: [] };
      byPlayer.set(p, s);
      sections.push(s);
    }
    return s;
  };
  // seat order for stable section order
  for (const pl of state.players) sectionFor(pl.id);

  let n = 0;
  events.forEach((ev, i) => {
    const sec = sectionFor(ev.p);
    const who = name(ev.p);
    const vars = { player: who, target: '', amount: '', place: '', item: '' };
    const push = (kind: LineKind, text: string, ref: string, sub?: string): void => {
      const line: Line = { key: `${week}-${n++}`, kind, text, sub, ...(ev.hour !== undefined ? { hour: ev.hour } : {}), ref };
      sec.lines.push(line);
      if (kind === 'plain' || kind === 'move') lastAct.set(sec, line);
    };
    switch (ev.e) {
      case 'moved': push('move', `${who} heads to ${locName(ev.to, m)}.`, `event:moved to:${ev.to}`); break;
      case 'action': {
        const a = ev.arg;
        const text = ((): string => {
          switch (ev.action) {
            case 'work-shift': return ev.short ? `${who} squeezes in ${ev.short} hour${ev.short === 1 ? '' : 's'} at ${locName(ev.at, m)}.` : `${who} clocks in at ${locName(ev.at, m)}.`;
            case 'apply-job': return `${who} applies to be ${an(jobTitle(a ?? '', m))}.`;
            case 'enrol': return t(m, `${who} signs up for ${courseName(a ?? '', m)}.`, `${who} enrols on ${courseName(a ?? '', m)}.`);
            case 'take-class': return `${who} ${(ev as { times?: number }).times ? `gets through ${(ev as { times?: number }).times} modules` : 'gets through a module'} of ${courseName(a ?? '', m)}${ev.module ? ` (${ev.module} of ${ev.of})` : ''}.`;
            case 'buy-item': return `${who} buys ${itemName(a ?? '', m)}.`;
            case 'sell-item': return `${who} pawns ${itemName(a ?? '', m)}.`;
            case 'deposit': return `${who} makes a deposit.`;
            case 'withdraw': return m === 'mild' ? `${who} withdraws some savings.` : `${who} pulls out some savings.`;
            case 'trade-asset': return `${who} trades ${assetName(a ?? '', m)}.`;
            case 'move-in': return `${who} moves to ${housingName(a ?? '', m)}.`;
            case 'gig': return `${who} takes a gig: ${tx(IX.gig.get(a ?? '')?.label, m)}.`;
            default: return `${who}: ${tx(IX.action.get(ev.action)?.a.label, m) || ev.action}.`;
          }
        })();
        push('plain', text, `event:action action:${ev.action}${a ? ` arg:${a}` : ''}`);
        break;
      }
      case 'rolled': push('say', fill(tx(ev.text, m), vars), 'event:rolled'); break;
      case 'say': push('say', fill(tx(ev.text, m), vars), 'event:say'); break;
      case 'stat':
        if (ev.delta !== 0) {
          const isMoney = ev.stat === 'cash' || ev.stat === 'savings';
          const chip: Chip = { good: ev.delta > 0, text: `${statName(ev.stat)} ${isMoney ? (ev.delta > 0 ? '+' : '−') + money(Math.abs(ev.delta)) : signed(ev.delta)}` };
          const prev = lastAct.get(sec);
          const tail = sec.lines[sec.lines.length - 1];
          if (prev && ev.hour !== undefined && prev.hour === ev.hour) (prev.chips ??= []).push(chip);
          else if (tail?.kind === 'stat') tail.chips!.push(chip);
          else sec.lines.push({ key: `${week}-${n++}`, kind: 'stat', text: ev.hour === undefined ? 'Week end:' : '', chips: [chip], ref: 'event:stat', ...(ev.hour !== undefined ? { hour: ev.hour } : {}) });
        }
        break;
      case 'item': push(ev.gained ? 'good' : 'bad', `${ev.gained ? 'Got' : 'Lost'} ${itemName(ev.item, m)}`, `event:item item:${ev.item}`); break;
      case 'hired': push('good', `${who} is hired: ${jobTitle(ev.job, m)}!`, `event:hired job:${ev.job}`); break;
      case 'fired': push('bad', `${who} is fired from ${jobTitle(ev.job, m)}${ev.why ? ': too few shifts to rely on' : ''}.`, `event:fired job:${ev.job}`); break;
      case 'course-done': push('good', `${who} finishes ${courseName(ev.course, m)}.`, `event:course-done course:${ev.course}`); break;
      case 'step-failed': {
        const st = plans[ev.p ?? '']?.[ev.step];
        push('bad', `${st ? `${who}'s plan (${stepLabel(st, m, name)}) fell through` : `${who} is turned away`}: ${failText(ev.why, st, state.players.find((p) => p.id === ev.p)).toLowerCase()}.`, `event:step-failed why:${ev.why}`);
        break;
      }
      case 'hungry': push('bad', `${who} went hungry: ${ev.hours} hours gone from next week.`, 'event:hungry'); break;
      case 'food-spoiled': push('bad', t(m, `${who}'s groceries went bad: no fridge.`), 'event:food-spoiled'); break;
      case 'doctor': push('bad', `${who} ends up at the doctor${ev.cause === 'run-down' ? ', completely run down' : ev.cause === 'spoiled' ? ' after eating the spoiled food' : ', too hungry to stand'}: ${ev.hours} hours of next week${ev.cost ? ` and ${money(ev.cost)}` : ''}.`, `event:doctor cause:${ev.cause}`); break;
      case 'wearing-out': push('bad', `${who}'s ${itemName(ev.item, m)} has ${ev.weeks} weeks of wear left.`, `event:wearing-out item:${ev.item}`); break;
      case 'burnout':
        push(ev.on ? 'bad' : 'good', ev.on ? `${who} is running on fumes (burnout).` : `${who} has recovered from burnout.`, 'event:burnout');
        break;
      case 'interacted': {
        const it = IX.inter.get(ev.interaction);
        push(ev.blocked ? 'plain' : 'bad', `${who}: ${tx(it?.label, m)} → ${name(ev.target)}. ${ev.blocked ? 'Blocked!' : 'It lands.'}`, `event:interacted interaction:${ev.interaction}`);
        // the victim hears who it was; what it cost them hangs off this line
        const at = sectionFor(ev.target);
        const hit: Line = {
          key: `${week}-${n++}`, kind: ev.blocked ? 'plain' : 'bad', ...(ev.hour !== undefined ? { hour: ev.hour } : {}), ref: `event:victim by:${ev.p}`,
          text: ev.blocked ? t(m, `${name(ev.target)} swats away a dirty trick by ${who}.`, `${name(ev.target)} blocks a prank by ${who}.`) : t(m, `${who} did ${name(ev.target)} dirty: ${tx(it?.label, m)}.`, `${who} pranked ${name(ev.target)}: ${tx(it?.label, m)}.`),
        };
        at.lines.push(hit);
        lastAct.set(at, hit);
        break;
      }
      case 'deal-offered': {
        const d = state.pending.deals.find((x) => x.id === ev.deal);
        push('plain', `${who} offers ${d ? name(d.to) : 'someone'}: ${tx(IX.inter.get(d?.interaction ?? '')?.label, m) || 'a deal'}.`, `event:deal-offered deal:${ev.deal}`);
        break;
      }
      case 'deal-answered': {
        const d = state.pending.deals.find((x) => x.id === ev.deal);
        const what = tx(IX.inter.get(d?.interaction ?? '')?.label, m);
        push('plain', ev.accept
          ? `${who} shakes on it${d ? ` with ${name(d.from)}` : ''}${what ? `: ${what}` : ''}.`
          : `${who} turns ${d ? name(d.from) : 'them'} down${what ? `: ${what}` : ''}.`, `event:deal-answered accept:${ev.accept}`);
        break;
      }
      case 'deal-settled': {
        const d = state.pending.deals.find((x) => x.id === ev.deal);
        const it = IX.inter.get(d?.interaction ?? '');
        const label = it ? tx(it.label, m) : 'a deal';
        const who2 = d ? `${name(d.from)} and ${name(d.to)}` : who;
        push(ev.ok ? 'good' : 'bad', ev.ok ? `${who2} close it: ${label}.` : `${who2}: ${label} falls apart. Somebody was short.`, `event:deal-settled deal:${ev.deal}`, ev.ok && it ? `Both give up ${it.hours}h of next week.` : undefined);
        break;
      }
      case 'world-event': case 'pool-event': {
        const d = IX.event.get(ev.event);
        if (d) push('news', fill(tx(d.headline, m), vars), `event:${ev.e} event:${d.id}`, fill(tx(d.body, m), vars));
        break;
      }
      case 'modifier-ended': {
        const d = IX.event.get(ev.event);
        push('plain', `That's a wrap on: ${tx(d?.headline, m)}.`, `event:modifier-ended event:${ev.event}`);
        break;
      }
      case 'asset-moved': push(ev.pct >= 0 ? 'good' : 'bad', `${assetName(ev.asset, m)} ${ev.pct >= 0 ? 'up' : 'down'} ${Math.abs(ev.pct)}%.`, `event:asset-moved asset:${ev.asset}`); break;
      case 'rent-paid': push('bad', `${who} pays rent: ${money(ev.amount)}.`, 'event:rent-paid'); break;
      case 'rent-owed': push('bad', `${who} is ${money(ev.short)} short on the rent${ev.fee ? ` and gets a ${money(ev.fee)} late fee` : ''}. Owes ${money(ev.owed)}, taken from half of each shift.`, 'event:rent-owed'); break;
      case 'rent-docked': push('bad', `${money(ev.amount)} of it goes straight to the rent. ${ev.owed ? `${money(ev.owed)} to go.` : 'All paid up.'}`, 'event:rent-docked'); break;
      case 'rut': push(ev.vibes ? 'bad' : 'plain', ev.vibes ? `${who} is stuck in a rut: ${RUT_NAME[ev.kind]}, week ${ev.weeks}.` : `${who}: ${RUT_NAME[ev.kind]} for ${ev.weeks} weeks. From next week it costs happiness.`, `event:rut kind:${ev.kind}`); break;
      case 'goal-lost': push('bad', `${t(m, `${who} lets a goal slip`, `${who} loses a goal`)}${ev.goal ? `: ${goalName(ev.goal, m)}` : ''}.`, `event:goal-lost${ev.goal ? ` goal:${ev.goal}` : ''}`); break;
      case 'goal-met': push('good', `${who} nails a life goal${ev.goal ? `: ${goalName(ev.goal, m)}` : ''}!`, `event:goal-met${ev.goal ? ` goal:${ev.goal}` : ''}`); break;
      case 'catch-up': {
        const bits = [ev.credits > 0 ? `${ev.credits} free class${ev.credits > 1 ? 'es' : ''}` : ''];
        for (const nu of ev.nudges) bits.push('course' in nu ? `a class knocked off ${courseName(nu.course, m)}` : `${statName(nu.stat)} ${signed(nu.delta)}`);
        if (ev.cash) bits.push(money(ev.cash));
        if (ev.vibes) bits.push(`${signed(ev.vibes)} happiness`);
        const what = bits.filter(Boolean).join(', ');
        push('good', m === 'mild' ? `A little help for ${who}, still way back: ${what}.` : `The town had a whip-round for ${who}: ${what}.`, 'event:catch-up');
        break;
      }
      case 'head-start':
        push('good', m === 'mild' ? `${who} dreams big and starts ahead: ${describeGrant(ev.grant)}.` : `${who} picked the hard goals and starts ahead: ${describeGrant(ev.grant)}.`, 'event:head-start');
        break;
      case 'free-class-used':
        push('good', m === 'mild' ? `${who}'s module is on the house, ${money(ev.saved)} saved.` : `On the house! ${who} skips the ${money(ev.saved)} fee for ${courseName(ev.course, m)}.`, `event:free-class-used course:${ev.course}`);
        break;
      case 'week-summary': break;
      case 'game-won': push('news', `Winner${ev.winners.length > 1 ? 's' : ''}: ${ev.winners.map(name).join(' and ')}!`, 'event:game-won'); break;
      default: break;
    }
    // one host bark per trigger per week, placed right after the line that earned it
    const bk = barkKey(ev);
    if (bk && !barked.has(bk)) {
      barked.add(bk);
      const line = bark(bk, state, String(i), m);
      if (line) sec.lines.push({ key: `${week}-${n++}`, kind: 'bark', text: line, ref: `bark:${bk}` });
    }
  });

  const out = [...sections, town].filter((s) => s.lines.length > 0);
  return out;
}

/** `player-last` bark: whoever is alone at the bottom of the scoreboard (goals met, then net worth), from week 2. */
export function lastPlaceBark(state: GameState, events: GameEvent[], m: Mode): { who: string; text: string } | null {
  if (state.week < 2) return null;
  const sum = [...events].reverse().find((e) => e.week === state.week && e.e === 'week-summary');
  if (!sum || sum.e !== 'week-summary') return null;
  const met = (id: string): number => state.players.find((p) => p.id === id)?.met.length ?? 0;
  const entries = Object.entries(sum.netWorth).sort((a, b) => met(a[0]) - met(b[0]) || a[1] - b[1]);
  if (entries.length < 2 || (met(entries[0]![0]) === met(entries[1]![0]) && entries[0]![1] === entries[1]![1])) return null;
  const text = bark('player-last', state, entries[0]![0], m);
  return text ? { who: entries[0]![0], text } : null;
}
