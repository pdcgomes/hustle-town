// Which sound goes with which moment. Buttons are matched by their data-ref, so screens don't have to know about sound.
import type { GameEvent } from '@hustle/engine';
import { onSfx, sfx, sting } from './player';

export { onSfx };

/** First match wins; anything else that can be pressed gets the plain tap. */
const BUTTONS: [RegExp, string][] = [
  [/^button:do go /, 'tap'],
  [/^button:do action:(buy-item|trade-asset|move-in)\b/, 'buy'],
  [/^button:do action:(work-shift|gig)\b/, 'work'],
  [/^button:do action:take-class\b/, 'class'],
  [/^button:do action:enrol\b/, 'buy'],
  [/^button:certified-ok$/, 'arrive'],
  [/^option:action:apply-job\b/, 'arrive'],
  [/^button:(done|close-menu|close-sheet|cancel|back|online-back|leave-|menu-title)/, 'close'],
  [/^button:(building|job-board|new-game|play-online|options|menu)$|^button:building\b/, 'open'],
  [/^button:(start|start-online|resume|end-week|confirm-goals)$/, 'arrive'],
  [/^button:offer-deal$/, 'deal-offer'],
  [/^button:accept-deal$/, 'deal-yes'],
  [/^button:decline-deal$/, 'deal-no'],
];
export function buttonSound(ref: string, locked = false): string {
  if (locked && /^(button:do |option:action:)/.test(ref)) return 'blocked';
  return BUTTONS.find(([re]) => re.test(ref))?.[1] ?? 'tap';
}

/** One listener for every button. Capture phase, because the board stops click propagation. */
export function listenForButtons(): () => void {
  const f = (e: MouseEvent) => {
    const el = (e.target as Element | null)?.closest?.('button, summary');
    if (!el || (el as HTMLButtonElement).disabled) return;
    sfx(buttonSound(el.getAttribute('data-ref') ?? '', !!el.closest('.locked, .warnrow')));
  };
  document.addEventListener('click', f, true);
  return () => document.removeEventListener('click', f, true);
}

/** Runs `f` unless this same moment was the last one announced (screens remount when you re-read). */
const said = new Map<string, string>();
export function once(kind: string, key: string, f: () => void): void {
  if (said.get(kind) === key) return;
  said.set(kind, key);
  f();
}

/** The week's headline sounds, at most one of each, worst news first so the report ends on a high. */
export function weekSounds(events: GameEvent[], week: number, listenFor: (p: string) => boolean): string[] {
  const on = events.filter((e) => e.week === week);
  const has = (f: (e: GameEvent) => boolean) => on.some(f);
  return [
    ...(has((e) => e.e === 'interacted' && !e.blocked && listenFor(e.target)) ? ['sabotage'] : []),
    ...(has((e) => (e.e === 'fired' || e.e === 'goal-lost') && !!e.p && listenFor(e.p)) ? ['fired'] : []),
    ...(has((e) => e.e === 'hired' && !!e.p && listenFor(e.p)) ? ['hired'] : []),
    ...(has((e) => e.e === 'goal-met' && !!e.p && listenFor(e.p)) ? ['goal'] : []),
  ];
}

/** Results fanfare, then the week's headline sounds one after another. Returns a function that cancels what's left. */
export function playWeek(ids: string[]): () => void {
  const timers: ReturnType<typeof setTimeout>[] = [];
  let off = false;
  void sting().then((secs) => {
    if (!off) ids.forEach((id, i) => timers.push(setTimeout(() => sfx(id), secs * 1000 + i * 1100)));
  });
  return () => { off = true; timers.forEach(clearTimeout); };
}
