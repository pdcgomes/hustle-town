import core from '../data/core.json';
import coreBarks from '../data/core-barks.json';
import coreGoals from '../data/core-goals.json';
import weekends from '../data/weekends.json';
import type { Condition, Content } from './types';

type Raw = Record<string, unknown>;
type Table<T> = Record<string, T>;

/**
 * The core game (docs/design/core-first.md): the full game's places, people and texts with the numbers in `data/core.json`,
 * and the extras left out. Nothing is copied: names and texts live in the full data, every core number in one table.
 */
export function coreRaw(full: Content): Raw {
  const offActions = new Set(core.off.actions), offItems = new Set(core.off.items);
  const tiers = core.tiers as Table<{ reliability: number; experience: number; wagePct?: number; openings?: number }>;
  const housing = core.housing as Table<object>, prices = core.prices as Table<number>, items = core.items as Table<object>;
  const extra = core.extraCourses as Table<string[]>;
  const actions = core.actions as Table<{ hours?: number; cost?: number; vibes?: number }>;
  const fits = (x: { spicy: string }): boolean => !core.off.lines.some((l) => x.spicy.startsWith(l) || x.spicy.includes(l));
  const moves = core.assetMoves as Table<Table<number>>; // full pct -> core pct: the wild ones shouldn't pay on average
  const noStats = (l: Condition[] = []): Condition[] => l.filter((x) => !('stat' in x));
  return {
    config: { ...full.config, ...core.config },
    locations: full.locations.map((l) => ({
      ...l, keeper: { ...l.keeper, greeting: l.keeper.greeting.filter(fits) },
      ...(l.courses?.length ? { enrolFee: core.enrolFee } : {}),
      ...(l.shop ? { shop: l.shop.filter((i) => !offItems.has(i)) } : {}),
      actions: l.actions.filter((a) => !offActions.has(a.id)).map((a) => {
        const { vibes, ...over } = actions[a.id] ?? {};
        return { ...a, ...over, ...(vibes === undefined ? {} : { effects: [{ stat: 'vibes', add: vibes }] }) };
      }),
    })),
    jobs: full.jobs.map((j) => {
      const t = tiers[j.tier]!;
      const need: Condition[] = [];
      if (t.reliability) need.push({ stat: 'reliability', gte: t.reliability });
      if (t.experience) need.push({ stat: 'experience', gte: t.experience });
      return { ...j, ...core.shift, wage: Math.round((j.wage * (t.wagePct ?? 100)) / 100), openings: t.openings ?? j.openings, requires: [...noStats(j.requires), ...(extra[j.id] ?? []).map((completedCourse) => ({ completedCourse })), ...need] };
    }),
    gigs: [],
    courses: full.courses.map((k) => ({ ...k, ...core.class, ...(k.requires ? { requires: noStats(k.requires) } : {}) })),
    items: full.items.filter((i) => !offItems.has(i.id)).map((i) => ({ ...i, ...(prices[i.id] ? { price: prices[i.id] } : {}), ...(items[i.id] ?? {}) })),
    housing: full.housing.map(({ eventPool: _p, eventChancePct: _c, ...h }) => ({ ...h, ...housing[h.id] })),
    assets: full.assets.map((a) => ({ ...a, weeklyMove: a.weeklyMove.map((w) => ({ ...w, effects: w.effects.map((e) => ('pct' in e ? { ...e, pct: moves[a.id]?.[String(e.pct)] ?? e.pct } : e)) })) })),
    events: weekends, goals: coreGoals, interactions: [], barks: [...full.barks.map((b) => ({ ...b, lines: b.lines.filter(fits) })), ...coreBarks],
  };
}
