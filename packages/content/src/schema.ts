import { z } from 'zod';
import type { Condition, Effect } from './types';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PLACEHOLDERS = new Set(['player', 'target', 'amount', 'place', 'item']);
const int = z.number().int();
const id = z.string().regex(KEBAB, 'must be a kebab-case id');

const text = z.string().refine((s) => s.trim().length > 0, 'empty text')
  .refine((s) => !s.includes('TODO'), 'TODO text')
  .refine((s) => [...s.matchAll(/\{([^}]*)\}/g)].every((m) => PLACEHOLDERS.has(m[1] ?? '')),
    'unknown placeholder (allowed: {player} {target} {amount} {place} {item})');
export const Txt = z.strictObject({ spicy: text, mild: text.optional() });

export const STORED = ['cash', 'savings', 'vibes', 'clout', 'experience', 'reliability'] as const;
export const STATS = [...STORED, 'education', 'career', 'netWorth'] as const;
export const TAGS = ['work', 'study', 'social', 'post', 'sabotage', 'deal', 'rest', 'shop'] as const;
const Tag = z.enum(TAGS);

/**
 * Condition/Effect are single-key unions. Dispatching on the key (instead of z.union) gives one clear error
 * ("unrecognized key", "expected integer") instead of "Invalid input".
 */
function keyed<T>(what: string, table: Record<string, () => z.ZodType>): z.ZodType<T> {
  return z.unknown().superRefine((v, ctx) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v) || Object.keys(v).length === 0) {
      ctx.addIssue({ code: 'custom', message: `bad ${what}: expected a non-empty object` });
      return;
    }
    const key = Object.keys(table).find((k) => k in v);
    if (!key) {
      ctx.addIssue({ code: 'custom', message: `unknown ${what} ${JSON.stringify(v)}` });
      return;
    }
    const r = (table[key] as () => z.ZodType)().safeParse(v);
    if (!r.success) for (const i of r.error.issues) ctx.addIssue({ code: 'custom', message: i.message, path: i.path as (string | number)[] });
  }) as unknown as z.ZodType<T>;
}

export const ConditionSchema: z.ZodType<Condition> = keyed<Condition>('condition', {
  stat: () => z.strictObject({ stat: z.enum(STATS), gte: int.optional(), lte: int.optional() })
    .refine((c) => c.gte !== undefined || c.lte !== undefined, 'stat condition needs gte or lte'),
  level: () => z.strictObject({ level: z.enum(['money', 'vibes', 'education', 'career']) }),
  hasItem: () => z.strictObject({ hasItem: id }),
  lacksItem: () => z.strictObject({ lacksItem: id }),
  completedCourse: () => z.strictObject({ completedCourse: id }),
  did: () => z.strictObject({ did: id, times: int.min(1) }),
  housingTierGte: () => z.strictObject({ housingTierGte: int.min(1) }),
  housingIs: () => z.strictObject({ housingIs: id }),
  flag: () => z.strictObject({ flag: id, is: z.boolean().optional() }),
  any: () => z.strictObject({ any: z.array(z.lazy(() => ConditionSchema)).min(1) }),
  all: () => z.strictObject({ all: z.array(z.lazy(() => ConditionSchema)).min(1) }),
});
const Conds = z.array(ConditionSchema);

const OutcomeSchema = z.strictObject({
  weight: int.min(1),
  effects: z.array(z.lazy(() => EffectSchema)),
  text: Txt,
});

export const EffectSchema: z.ZodType<Effect> = keyed<Effect>('effect', {
  stat: () => z.strictObject({ stat: z.enum(STORED, { error: 'effects only change stored stats' }), add: int }),
  eat: () => z.strictObject({ eat: int.min(0) }),
  groceries: () => z.strictObject({ groceries: int.min(1) }),
  giveItem: () => z.strictObject({ giveItem: id }),
  takeItem: () => z.strictObject({ takeItem: id }),
  setFlag: () => z.strictObject({ setFlag: id, value: z.boolean().optional(), weeks: int.min(1).optional() }),
  roll: () => z.strictObject({ roll: z.array(OutcomeSchema).min(1) }),
  drawEvent: () => z.strictObject({ drawEvent: id, chancePct: int.min(1).max(100).optional() }),
  assetPrice: () => z.strictObject({ assetPrice: id, pct: int.min(-100) }),
  say: () => z.strictObject({ say: Txt }),
});
const Effects = z.array(EffectSchema);

const RutSchema = z.strictObject({ after: int.min(1), vibes: int.min(0) });
const CoreSchema = z.strictObject({
  goals: z.strictObject({ money: int.min(1), vibes: int.min(1).max(100), education: int.min(1), career: int.min(1) }),
  applyHours: int.min(0), startExperience: int.min(0), startReliability: int.min(0),
  reliabilityFade: int.min(0), room: int.min(0), roomPerCourse: int.min(0), fireMargin: int.min(0),
  hiredVibes: int.min(0), courseVibes: int.min(0), courseReliability: int.min(0),
  lateFee: int.min(0), dockPct: int.min(0).max(100), runDownBelow: int.min(0), runDownPct: int.min(0).max(100),
  rut: z.strictObject({ home: RutSchema, job: RutSchema, meals: RutSchema }).optional(),
  address: z.record(z.string().regex(/^[1-6]$/), int.min(1)).optional(),
});
export const ConfigSchema = z.strictObject({
  core: CoreSchema.optional(),
  jobCentre: z.string().min(1), hoursPerWeek: int.min(0), hoursPerStep: int.min(0), startCash: int, startVibes: int.min(0).max(100),
  maxWeeks: int.min(1), burnoutThreshold: int.min(0), burnoutHoursPct: int.min(100),
  goalOffer: int.min(0), goalKeep: int.min(0), savingsInterestBp: int.min(0), assetFeePct: int.min(0),
  personalEventPct: int.min(0).max(100), catchUpFromWeek: int.min(1), catchUpCredits: int.min(0), catchUpCreditCap: int.min(0), catchUpNudgePct: int.min(0).max(100),
  catchUpXp: int.min(0), catchUpClasses: int.min(0), catchUpNudges: int.min(0), catchUpCash: int.min(0), catchUpVibes: int.min(0),
  headStart: z.record(z.enum(['1', '2', '3']), z.strictObject({
    cash: int.min(0).optional(), vibes: int.min(0).optional(), clout: int.min(0).optional(),
    experience: int.min(0).optional(), freeClasses: int.min(0).optional(),
  })),
  hungerHours: int.min(0), hungerVibes: int.min(0), spoiledVibes: int.min(0), foodWeeks: int.min(1),
  doctorHungryPct: int.min(0).max(100), doctorSpoiledPct: int.min(0).max(100), doctorHours: int.min(0), doctorCost: int.min(0), doctorVibes: int.min(0),
  wearWarnWeeks: int.min(0),
  weekTimerSec: int.min(0), weekTimerLateSec: int.min(0), weekTimerLateFromWeek: int.min(0),
});

export const ActionSchema = z.strictObject({
  id, label: Txt, hours: int.min(0), cost: int.min(0).optional(), requires: Conds.optional(),
  effects: Effects, limitPerWeek: int.min(1).optional(), tags: z.array(Tag).optional(),
});
export const LocationSchema = z.strictObject({
  id, name: Txt, blurb: Txt, tagline: Txt.optional(), ring: int.min(0),
  keeper: z.strictObject({ name: Txt, greeting: z.array(Txt).min(1) }),
  actions: z.array(ActionSchema),
  jobs: z.array(id).optional(), shop: z.array(id).optional(), courses: z.array(id).optional(), enrolFee: int.min(0).optional(),
  services: z.array(z.enum(['bank', 'pawn', 'exchange', 'lettings'])).optional(),
});
export const JobSchema = z.strictObject({
  id, title: Txt, location: id, tier: int.min(1).max(6), wage: int.min(1), shiftHours: int.min(1),
  paidHours: int.min(1).optional(), xpPerShift: int.min(0), vibesPerShift: int, requires: Conds, openings: int.min(1),
});
export const GigSchema = z.strictObject({
  id, label: Txt, hours: int.min(1), basePay: int.min(0),
  surge: z.array(z.strictObject({ weight: int.min(1), pct: int.min(0), text: Txt.optional() })).min(1),
  requires: Conds.optional(), vibes: int.optional(), xp: int.optional(), limitPerWeek: int.min(1).optional(),
});
export const CourseSchema = z.strictObject({
  id, name: Txt, location: id, cost: int.min(0), classHours: int.min(1), classesNeeded: int.min(1),
  requires: Conds.optional(), limitPerWeek: int.min(1).optional(),
});
export const ItemSchema = z.strictObject({
  id, name: Txt, price: int.min(0), resale: int.min(0),
  category: z.enum(['food', 'outfit', 'gadget', 'vehicle', 'appliance', 'luxury']),
  passive: z.strictObject({
    travelDiscount: int.min(1).max(100).optional(), vibesPerWeek: int.optional(), cloutPerWeek: int.optional(),
  }).optional(),
  consumable: z.strictObject({ effects: Effects }).optional(), limitPerWeek: int.min(1).optional(),
  lastsWeeks: int.min(1).optional(),
  keepsFood: z.literal(true).optional(),
}).refine((i) => !i.consumable || (!i.passive && i.lastsWeeks === undefined), 'a consumable has no passive or lastsWeeks');
export const HousingSchema = z.strictObject({
  id, name: Txt, tier: int.min(1), rent: int.min(0), deposit: int.min(0), vibesPerWeek: int, homeLocation: id,
  equity: int.min(0).optional(), eventPool: id.optional(), eventChancePct: int.min(1).max(100).optional(),
}).refine((h) => (h.eventPool === undefined) === (h.eventChancePct === undefined), 'eventPool and eventChancePct go together');
export const AssetSchema = z.strictObject({
  id, name: Txt, startPrice: int.min(1), crashFloor: int.min(1), weeklyMove: z.array(OutcomeSchema).min(1),
});
export const ModifiersSchema = z.strictObject({
  rentPct: int.optional(), wagePct: int.optional(), wageJobs: z.array(id).optional(), gigPayPct: int.optional(),
  gigsOff: z.literal(true).optional(), closed: z.array(id).optional(), blockedTags: z.array(Tag).optional(),
  hoursDelta: int.optional(), vibesPerWeek: int.optional(),
}).refine((m) => m.wageJobs === undefined || m.wagePct !== undefined, 'wageJobs without wagePct');
export const EventSchema = z.strictObject({
  id, pool: id, weight: int.min(1), headline: Txt, body: Txt, requires: Conds.optional(),
  target: z.enum(['all', 'richest', 'poorest', 'most-clout', 'drawer']),
  effects: Effects, durationWeeks: int.min(1).optional(), modifiers: ModifiersSchema.optional(),
});
export const GoalSchema = z.strictObject({
  id, name: Txt, flavor: Txt, target: Conds.min(1),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  family: z.enum(['wealth', 'education', 'career', 'clout']).optional(),
});
export const InteractionSchema = z.strictObject({
  id, kind: z.enum(['sabotage', 'deal']), label: Txt, location: id, hours: int.min(0), cost: int.min(0).optional(),
  requires: Conds.optional(), targetEffects: Effects, selfEffects: Effects, counteredBy: id.optional(),
});
export const BarkSchema = z.strictObject({
  trigger: z.string().min(1), lines: z.array(Txt).min(1), weight: int.min(1).optional(),
});

export const ContentSchema = z.strictObject({
  config: ConfigSchema, locations: z.array(LocationSchema), jobs: z.array(JobSchema), gigs: z.array(GigSchema),
  courses: z.array(CourseSchema), items: z.array(ItemSchema), housing: z.array(HousingSchema),
  assets: z.array(AssetSchema), events: z.array(EventSchema), goals: z.array(GoalSchema),
  interactions: z.array(InteractionSchema), barks: z.array(BarkSchema),
});
