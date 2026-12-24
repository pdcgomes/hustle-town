import type { Config, HeadStart, Id, Level, PlayerId, PoolId, Rut, StatId, StoredStat, Txt } from '@hustle/content';
export type { Id, Level, PlayerId, PoolId, StatId, Rut, StoredStat, Txt, Config, HeadStart };

export type BotLevel = 'autopilot' | 'easy' | 'sharp';
export type Mode = 'simultaneous' | 'sequential';
export type Phase = 'goal-draft' | 'planning' | 'week-end' | 'game-over';
export type Why = 'invalid' | 'closed' | 'limit' | 'not-enrolled' | 'unqualified' | 'job-full' | 'broke' | 'no-time';

export interface PlayerState {
  id: PlayerId; name: string; avatar: Id; bot?: BotLevel;
  location: Id;
  stats: { cash: number; savings: number; vibes: number; clout: number; experience: number; /** core game only */ reliability?: number };
  job?: Id; idleWeeks: number;
  housing: Id; items: { id: Id; weeksLeft?: number }[];
  courses: Record<Id, number>;
  holdings: Record<Id, number>;
  offered: Id[]; goals: Id[]; met: Id[];
  flags: Record<Id, number>;
  hours: number; burnout: boolean;
  /** Hours of this week already spent, and how many steps they took (both 0 at the week start). */
  clock: number; acts: number;
  owedHours: number;
  /** Core game: rent not paid yet. Part of every shift's pay goes to it. */
  owed?: number;
  /** Core game: weeks in a row (week ends counted) in the starting home, in the same tier-1 job, and living on bought meals. */
  rut?: Record<Rut, number>;
  /** Courses whose enrolment fee is paid. */
  enrolled: Id[];
  /** Free class credits: each waives the fee of the next module you take (hours still apply). */
  freeClasses: number;
  used: Record<Id, number>;
  /** Ate this week (fast food). */
  ate: boolean;
  /** Weeks of groceries at home. */
  groceries: number;
  /** This week started hungry / with a doctor's visit (their hours are already off `hours`). */
  hungry: boolean; sick: boolean;
  /** Lifetime count of the actions some life goal counts (`did` conditions). */
  did: Record<Id, number>;
}
export interface Deal {
  id: string; interaction: Id; from: PlayerId; to: PlayerId;
  status: 'open' | 'accepted' | 'declined' | 'lapsed' | 'settled' | 'failed';
}
export type PlanStep =
  | { do: 'go'; to: Id }
  | { do: 'action'; action: Id; at?: Id; arg?: Id; qty?: number }
  | { do: 'interact'; interaction: Id; target: PlayerId };

export interface GameState {
  v: 3; seed: string; mode: Mode;
  week: number;
  phase: Phase;
  config: Config;
  players: PlayerState[];
  jobs: Record<Id, { filled: PlayerId[] }>;
  assets: Record<Id, { price: number }>;
  world: { active: { event: Id; until: number }[] };
  pending: { plans: Record<PlayerId, PlanStep[]>; deals: Deal[] };
  pools: Record<PoolId, { drawn: Id[] }>;
  winners?: PlayerId[];
}

export type Command =
  | { t: 'pick-goals'; p: PlayerId; goals: Id[] }
  | { t: 'close-draft' }
  | { t: 'propose-deal'; p: PlayerId; deal: string; interaction: Id; target: PlayerId }
  | { t: 'answer-deal'; p: PlayerId; deal: string; accept: boolean }
  /** Do one thing now. It counts at once and cannot be taken back. `salt`: the room's dice for it (simultaneous games). */
  | { t: 'act'; p: PlayerId; step: PlanStep; salt?: string }
  /** End your week, after doing `plan` with what is left of it (people send an empty one; bots play their whole week this way). */
  | { t: 'submit-plan'; p: PlayerId; plan: PlanStep[] }
  | { t: 'close-week'; salt?: string }
  | { t: 'next-week' }
  | { t: 'set-bot'; p: PlayerId; bot: BotLevel | null };

export interface EngineError { why: 'phase' | 'player' | 'shape' | 'rule'; detail: string }

export type GameEvent = { week: number; hour?: number; p?: PlayerId } & (
  | { e: 'cmd-rejected'; cmd: string; why: 'phase' | 'player' | 'shape' | 'rule' }
  | { e: 'moved'; from: Id; to: Id }
  | { e: 'action'; action: Id; at: Id; arg?: Id; /** a short shift: the hours worked */ short?: number; /** a class: which module of the course this was, and how many it has */ module?: number; of?: number }
  | { e: 'rolled'; outcome: number; text: Txt } | { e: 'say'; text: Txt }
  | { e: 'stat'; stat: StatId; delta: number; reason: string }
  | { e: 'item'; item: Id; gained: boolean }
  | { e: 'hired'; job: Id } | { e: 'fired'; job: Id; /** core game: too unreliable (else: two weeks without a shift) */ why?: 'unreliable' } | { e: 'course-done'; course: Id }
  | { e: 'step-failed'; step: number; why: Why }
  | { e: 'burnout'; on: boolean }
  /** Week end: nothing eaten; `hours` come off next week. */
  | { e: 'hungry'; hours: number } | { e: 'food-spoiled'; weeks: number }
  | { e: 'doctor'; cause: 'hungry' | 'spoiled' | 'run-down'; hours: number; cost: number }
  | { e: 'wearing-out'; item: Id; weeks: number }
  | { e: 'interacted'; interaction: Id; target: PlayerId; blocked: boolean }
  | { e: 'deal-offered'; deal: string } | { e: 'deal-answered'; deal: string; accept: boolean }
  | { e: 'deal-settled'; deal: string; ok: boolean }
  | { e: 'world-event'; event: Id } | { e: 'pool-event'; event: Id; pool: PoolId }
  | { e: 'modifier-ended'; event: Id }
  | { e: 'asset-moved'; asset: Id; pct: number } | { e: 'rent-paid'; amount: number }
  /** Core game. Week end: `short` more could not be paid; `owed` in all, fee included. A shift: `amount` of the pay went to the rent, `owed` is left. */
  | { e: 'rent-owed'; short: number; fee: number; owed: number } | { e: 'rent-docked'; amount: number; owed: number }
  /** Core game: a goal that held last week no longer does. */
  /** Core game: stuck in a rut for `weeks` weeks, costing `vibes`; 0 = a warning that it starts next week. */
  | { e: 'rut'; kind: Rut; weeks: number; vibes: number }
  | { e: 'goal-lost'; goal?: Id }
  | { e: 'goal-met'; goal?: Id } | { e: 'catch-up'; credits: number; nudges: ({ stat: StoredStat; delta: number } | { course: Id })[]; cash: number; vibes: number }
  | { e: 'head-start'; goal: Id; grant: HeadStart }
  | { e: 'free-class-used'; course: Id; saved: number }
  | { e: 'week-summary'; netWorth: Record<PlayerId, number> }
  | { e: 'game-won'; winners: PlayerId[] });

export type EventBody = GameEvent extends infer E ? (E extends unknown ? Omit<E, 'week' | 'hour' | 'p'> : never) : never;

export interface Odds { weight: number; of: number; text?: Txt }
export interface StepPreview {
  i: number; startHour: number; hours: number; travel: number; cashAfter: number;
  at: Id; // where the player stands after this step
  free?: true; // a free class credit pays this class's fee (cashAfter already shows $0)
  short?: true; // a shift cut to the hours left: paid for `hours - travel` of them
  fail?: Why; rolls?: Odds[][];
}
export interface PlanPreview {
  valid: boolean; steps: StepPreview[]; hoursUsed: number; hoursLeft: number; cashAfter: number;
  /** How gigs are valued in `cashAfter`: always the base pay (a 100% surge); the surge odds are in `rolls`. Other random gains are excluded. */
  gigPay: 'base';
  /** Where this plan leaves the player at the week end, before dice and events. */
  outlook: Outlook;
}
export interface Outlook {
  /** What feeds them: a meal in the plan, the fridge, or nothing. */
  food: 'ate' | 'fridge' | 'hungry';
  /** Weeks of groceries left afterwards; `spoils` when they have no fridge to keep them in. */
  groceries: number; spoils: boolean;
  vibes: number;
  /** Core game: the ruts that will cost happiness this week end (already in `vibes`). */
  ruts?: { kind: Rut; vibes: number }[];
}

export type PlayerView = Omit<GameState, 'players' | 'pending'> & {
  players: (Omit<PlayerState, 'offered' | 'goals' | 'met'> & Partial<Pick<PlayerState, 'offered' | 'goals' | 'met'>>)[];
  pending: { plans: Record<PlayerId, PlanStep[]>; deals: Deal[] };
};

export interface CreateOpts {
  seed: string; mode: Mode;
  players: { id: PlayerId; name: string; avatar: Id; bot?: BotLevel }[];
  config?: Partial<Config>;
}
