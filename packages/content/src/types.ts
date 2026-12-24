// Types mirror docs/contracts/game-data.md v0.3. The zod schemas in schema.ts validate against them.
export type Id = string;
export type PoolId = string;
export type PlayerId = string;
export type Txt = { spicy: string; mild?: string };
export type Tag = 'work' | 'study' | 'social' | 'post' | 'sabotage' | 'deal' | 'rest' | 'shop';
export type StoredStat = 'cash' | 'savings' | 'vibes' | 'clout' | 'experience' | 'reliability';
export type StatId = StoredStat | 'education' | 'career' | 'netWorth';
export type Level = 'money' | 'vibes' | 'education' | 'career';
export type Family = 'wealth' | 'education' | 'career' | 'clout';
export type Service = 'bank' | 'pawn' | 'exchange' | 'lettings';

export type Condition =
  | { stat: StatId; gte?: number; lte?: number }
  /** Core game: one of the four goals; how much it takes comes from the game's length (`config.core.goals`). */
  | { level: Level }
  | { hasItem: Id }
  | { lacksItem: Id }
  | { completedCourse: Id }
  | { did: Id; times: number }
  | { housingTierGte: number }
  | { housingIs: Id }
  | { flag: Id; is?: boolean }
  | { any: Condition[] }
  | { all: Condition[] };

export type Outcome = { weight: number; effects: Effect[]; text: Txt };

export type Effect =
  | { stat: StoredStat; add: number }
  /** A meal eaten now: feeds the player this week; the first meal of a week also gives this many vibes. */
  | { eat: number }
  /** Weeks of food to take home; keeps only with an item that `keepsFood`. */
  | { groceries: number }
  | { giveItem: Id }
  | { takeItem: Id }
  | { setFlag: Id; value?: boolean; weeks?: number }
  | { roll: Outcome[] }
  | { drawEvent: PoolId; chancePct?: number }
  | { assetPrice: Id; pct: number }
  | { say: Txt };

export interface ActionDef {
  id: Id; label: Txt; hours: number; cost?: number; requires?: Condition[];
  effects: Effect[]; limitPerWeek?: number; tags?: Tag[];
}
export interface LocationDef {
  id: Id; name: Txt; blurb: Txt; tagline?: Txt; ring: number;
  keeper: { name: Txt; greeting: Txt[] };
  actions: ActionDef[]; jobs?: Id[]; shop?: Id[]; courses?: Id[]; services?: Service[];
  /** Paid for each course here before its first module. */ enrolFee?: number;
}
export interface JobDef {
  id: Id; title: Txt; location: Id; tier: number; wage: number; shiftHours: number;
  /** Hours a full shift pays for (default: as long as it takes). */ paidHours?: number;
  xpPerShift: number; vibesPerShift: number; requires: Condition[]; openings: number;
}
export interface GigDef {
  id: Id; label: Txt; hours: number; basePay: number;
  surge: { weight: number; pct: number; text?: Txt }[];
  requires?: Condition[]; vibes?: number; xp?: number; limitPerWeek?: number;
}
export interface CourseDef {
  /** `cost` and `classHours` are per module; `classesNeeded` is how many modules the course has. */
  id: Id; name: Txt; location: Id; cost: number; classHours: number; classesNeeded: number;
  requires?: Condition[]; limitPerWeek?: number;
}
export interface ItemDef {
  id: Id; name: Txt; price: number; resale: number;
  category: 'food' | 'outfit' | 'gadget' | 'vehicle' | 'appliance' | 'luxury';
  passive?: { travelDiscount?: number; vibesPerWeek?: number; cloutPerWeek?: number };
  consumable?: { effects: Effect[] };
  /** How many one player may buy in a week. */
  limitPerWeek?: number;
  lastsWeeks?: number;
  /** A fridge: groceries keep instead of spoiling. */
  keepsFood?: true;
}
export interface HousingDef {
  id: Id; name: Txt; tier: number; rent: number; deposit: number; vibesPerWeek: number;
  homeLocation: Id; equity?: number; eventPool?: PoolId; eventChancePct?: number;
}
export interface AssetDef { id: Id; name: Txt; startPrice: number; crashFloor: number; weeklyMove: Outcome[] }
export interface Modifiers {
  rentPct?: number; wagePct?: number; wageJobs?: Id[]; gigPayPct?: number; gigsOff?: true;
  closed?: Id[]; blockedTags?: Tag[]; hoursDelta?: number; vibesPerWeek?: number;
}
export interface EventDef {
  id: Id; pool: PoolId; weight: number; headline: Txt; body: Txt; requires?: Condition[];
  target: 'all' | 'richest' | 'poorest' | 'most-clout' | 'drawer';
  effects: Effect[]; durationWeeks?: number; modifiers?: Modifiers;
}
export interface LifeGoalDef {
  id: Id; name: Txt; flavor: Txt; target: Condition[]; difficulty: 1 | 2 | 3; family?: Family;
}
export interface InteractionDef {
  id: Id; kind: 'sabotage' | 'deal'; label: Txt; location: Id; hours: number; cost?: number;
  requires?: Condition[]; targetEffects: Effect[]; selfEffects: Effect[]; counteredBy?: Id;
}
export interface BarkDef { trigger: string; lines: Txt[]; weight?: number }
export interface HeadStart { cash?: number; vibes?: number; clout?: number; experience?: number; freeClasses?: number; /** courses already passed on day one */ courses?: Id[] }
/** The core game (docs/design/core-first.md). Present = its rules are on; absent = the full game's rules. */
export interface CoreRules {
  /** What each goal takes: dollars in hand (cash, savings, coins, less rent owed), vibes, courses passed, reliability in a job. */
  goals: Record<Level, number>;
  applyHours: number; startExperience: number; startReliability: number;
  /** Lost every week end. Each shift adds 1 (and 1 experience) up to the job's own minimum + `room` + `roomPerCourse` a course. */
  reliabilityFade: number; room: number; roomPerCourse: number;
  /** Fired at a week end when reliability is more than this far below the job's minimum. */
  fireMargin: number;
  hiredVibes: number; courseVibes: number; courseReliability: number;
  /** Rent you can't pay is owed: a fee each week it happens, and this share of every shift's pay until it's cleared. */
  lateFee: number; dockPct: number;
  /** Ending a week with fewer vibes than this may mean a doctor's visit. */
  runDownBelow: number; runDownPct: number;
  /** Stuck in a rut: extra happiness lost every week end after this many weeks in a row in the starting home, in the same tier-1 job, or living on bought meals. */
  rut?: Record<Rut, { after: number; vibes: number }>;
  /** A proper address: job tier → the lowest home tier that gets you hired. Checked on applying only: moving down later doesn't cost the job. */
  address?: Record<string, number>;
}
export type Rut = 'home' | 'job' | 'meals';
export interface Config {
  core?: CoreRules;
  /** Location id of the central job centre: `apply-job` for any job is also valid here (and still at the job's own workplace). */
  jobCentre: string;
  hoursPerWeek: number; hoursPerStep: number; startCash: number; startVibes: number; maxWeeks: number;
  burnoutThreshold: number; burnoutHoursPct: number; goalOffer: number; goalKeep: number;
  savingsInterestBp: number; assetFeePct: number; personalEventPct: number;
  /** Catch-up (week end, from this week): the player furthest behind gets `catchUpCredits` free class credits (stack to `catchUpCreditCap`), a nudge toward their closest unmet stat goal (`catchUpNudgePct` % of the gap; career goals: +`catchUpXp` experience) and a small cash/vibes part. */
  catchUpFromWeek: number; catchUpCredits: number; catchUpCreditCap: number; catchUpNudgePct: number; catchUpXp: number; catchUpClasses: number; catchUpNudges: number;
  catchUpCash: number; catchUpVibes: number;
  /** One-time grant per kept goal, keyed by goal id, else by the goal's difficulty ("1".."3"). */
  headStart: Record<string, HeadStart>;
  /** Food (week end): not fed → next week starts `hungerHours` short and costs `hungerVibes`. Groceries without a fridge spoil (`spoiledVibes`). A fridge holds `foodWeeks` weeks. */
  hungerHours: number; hungerVibes: number; spoiledVibes: number; foodWeeks: number;
  /** A doctor's visit: its chance after going hungry or finding spoiled food, and what it costs (never into debt). */
  doctorHungryPct: number; doctorSpoiledPct: number; doctorHours: number; doctorCost: number; doctorVibes: number;
  /** Outfits warn when this many weeks are left; from then on they can be bought again. */
  wearWarnWeeks: number;
  weekTimerSec: number; weekTimerLateSec: number; weekTimerLateFromWeek: number;
}
export interface Content {
  config: Config; locations: LocationDef[]; jobs: JobDef[]; gigs: GigDef[]; courses: CourseDef[];
  items: ItemDef[]; housing: HousingDef[]; assets: AssetDef[]; events: EventDef[];
  goals: LifeGoalDef[]; interactions: InteractionDef[]; barks: BarkDef[];
}
export const BUILTIN_ACTIONS = ['work-shift', 'apply-job', 'enrol', 'take-class', 'buy-item', 'sell-item', 'deposit',
  'withdraw', 'trade-asset', 'move-in', 'gig'] as const;
