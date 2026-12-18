# Contract: Game data (v0.2, draft)

**Owners:** Design (structure), Writing (text). **Consumers:** engine, client, bots, simulator.
Status: **DRAFT, awaiting Director review.** Changes after lock need a line in `docs/decisions.md`.

## Principles
- All content is **data**: JSON files in `packages/content/data/`, validated at load by zod schemas in `packages/content/src/schema.ts`. No game rules hidden in the client.
- **Integers only** (cash in whole dollars, hours, points), so every machine computes the same results.
- IDs are `kebab-case`, stable and never reused. Display names can change freely.
- Text that players see is a `Txt` object. `mild` is optional; if left out, the `spicy` text is used for both settings, so only write it when the joke needs toning down.

```ts
type Id = string;                      // kebab-case
type Txt = { spicy: string; mild?: string };
```

## Stats (per player)
| Stat | Range | Meaning |
|---|---|---|
| `cash` | any int, can go negative (debt) | Money on hand |
| `savings` | ≥0 | Money in the bank; interest is an Effect of world rules |
| `vibes` | 0–100 | Happiness/energy. <25 = **Burnout**: actions take +25% hours (rounded up) |
| `clout` | ≥0 | Social following |
| `experience` | ≥0 | Career experience points, earned by working shifts |
| `education` | derived | Count of completed courses (from `courses`) |
| `career` | derived | Tier of the player's current job (0 = unemployed) |
| `netWorth` | derived | cash + savings + asset value + resale value of items − debts |

Derived stats are computed by the engine, never stored.

## Conditions and effects (shared building blocks)
```ts
type Condition =
  | { stat: StatId; gte?: number; lte?: number }
  | { hasItem: Id } | { lacksItem: Id }
  | { completedCourse: Id }
  | { housingTierGte: number }
  | { flag: Id; is?: boolean }
  | { any: Condition[] } | { all: Condition[] };

type Effect =
  | { stat: StatId; add: number }                 // vibes is clamped to 0–100
  | { giveItem: Id } | { takeItem: Id }
  | { setFlag: Id; value?: boolean; weeks?: number }  // weeks = expires
  | { roll: Outcome[] }                           // weighted random, see below
  | { drawEvent: PoolId }
  | { assetPrice: Id; pct: number }              // world-level: move an asset's price
  | { say: Txt };                                 // narrator/shopkeeper line

type Outcome = { weight: number; effects: Effect[]; text: Txt };
```
Random results always come from `roll` outcomes. That is the only kind of randomness content can define.

## Content types

### Location
```ts
interface LocationDef {
  id: Id; name: Txt; blurb: Txt;
  ring: number;              // position on the ring board, 0..N-1
  keeper: { name: Txt; greeting: Txt[] };
  actions: ActionDef[];
  jobs?: Id[];               // JobDef ids hired here
  shop?: Id[];               // ItemDef ids sold here
  courses?: Id[];            // CourseDef ids taught here
  closedIf?: Condition[];    // e.g. a world event shuts it
}
```
Travel costs `config.hoursPerStep` × the number of ring steps, going whichever way round is shorter. Vehicles can reduce this.

### Action
```ts
interface ActionDef {
  id: Id; label: Txt;
  hours: number; cost?: number;       // cash cost
  requires?: Condition[];
  effects: Effect[];
  limitPerWeek?: number;
  tags?: ('work'|'study'|'social'|'post'|'sabotage'|'deal'|'rest'|'shop')[];
}
```
Built-in actions that the engine provides at the right locations (content can't define these): `work-shift`, `apply-job`, `take-class`, `buy-item`, `sell-item`, `deposit`, `withdraw`, `trade-asset`, `go-home`.

### Job
```ts
interface JobDef {
  id: Id; title: Txt; location: Id;
  tier: number;                       // 1..6, career goal measures this
  wage: number;                       // per hour
  shiftHours: number;
  xpPerShift: number; vibesPerShift: number;   // vibes usually negative
  requires: Condition[];              // courses, experience, clout, outfit
  openings: number;                   // shared across ALL players: scarcity drives interaction
}
```
### Gig (Gig-O-Matic app, usable at any location)
```ts
interface GigDef { id: Id; label: Txt; hours: number; basePay: number;
  surge: { weight: number; pct: number; text?: Txt }[];  // pay = basePay * pct / 100
  requires?: Condition[]; }
```
### Course
```ts
interface CourseDef { id: Id; name: Txt; location: Id;
  cost: number; classHours: number; classesNeeded: number;
  requires?: Condition[]; }
```
### Item
```ts
interface ItemDef { id: Id; name: Txt; price: number;
  category: 'food'|'outfit'|'gadget'|'vehicle'|'appliance'|'luxury';
  resale: number;                     // pawn value
  passive?: { travelDiscount?: number; vibesPerWeek?: number; clout?: number };
  consumable?: { effects: Effect[] };
  lastsWeeks?: number; }
```
### Housing
```ts
interface HousingDef { id: Id; name: Txt; tier: number;
  rent: number; deposit: number;      // per week / one-off
  vibesPerWeek: number; homeLocation: Id;
  eventPool?: PoolId;                 // e.g. the roommates pool
  shareable?: boolean; }              // roommate deals between players
```
### Asset (meme coin, stonks)
```ts
interface AssetDef { id: Id; name: Txt; startPrice: number;
  weeklyMove: Outcome[];              // rolled once per week; outcomes use { assetPrice, pct }
  crashFloor: number; }
```
### Event
```ts
type PoolId = 'world' | 'personal' | 'roommates' | 'nightlife' | string;
interface EventDef { id: Id; pool: PoolId; weight: number;
  headline: Txt; body: Txt;
  requires?: Condition[];
  target: 'all' | 'drawer' | 'richest' | 'poorest' | 'most-clout';
  effects: Effect[];
  durationWeeks?: number;             // ongoing world effects via flags
}
```
One `world` event is drawn every week. `personal` events are drawn when an effect such as `drawEvent` triggers them.

### Life goal
```ts
interface LifeGoalDef { id: Id; name: Txt; flavor: Txt;
  target: Condition[];                // all must be true at week end
  difficulty: 1|2|3; }
```
Each player is offered 5 life goals and keeps 3. A player wins when all 3 are met at the end of a week.

### Interaction (player vs player)
```ts
interface InteractionDef { id: Id; kind: 'sabotage'|'deal'; label: Txt;
  location: Id; hours: number; cost?: number;
  requires?: Condition[];
  targetEffects: Effect[]; selfEffects: Effect[];
  needsAccept?: boolean;              // deals: target accepts/declines at week end
  counteredBy?: Id; }                 // item or flag that blocks it
```
### Narrator lines
```ts
interface BarkDef { trigger: string;  // engine event type, e.g. 'burnout', 'job-hired'
  lines: Txt[]; weight?: number; }
```
### Config
`config.json`: `hoursPerWeek` (60), `hoursPerStep` (2), `startCash`, `maxWeeks` (20), `burnoutThreshold` (25), `goalOffer` (5), `goalKeep` (3), `weekTimerSec` (120). These are balance knobs that the simulator can sweep.

## Files
```
packages/content/data/
  config.json  locations.json  jobs.json  gigs.json  courses.json
  items.json   housing.json    assets.json events.json goals.json
  interactions.json  barks.json
```

## Example
```json
{ "id": "club-velvet-hangover", "ring": 8,
  "name": { "spicy": "Club Velvet Hangover" },
  "blurb": { "spicy": "Bottle service, bad decisions, and a bouncer who's seen things.",
             "mild": "Bottle service, bad decisions, and a very tired bouncer." },
  "keeper": { "name": { "spicy": "Big Lenny" }, "greeting": [{ "spicy": "Name's not on the list, but your wallet is." }] },
  "actions": [
    { "id": "dance-it-off", "label": { "spicy": "Dance it off" }, "hours": 4, "cost": 40,
      "effects": [{ "stat": "vibes", "add": 15 },
        { "roll": [
          { "weight": 3, "effects": [], "text": { "spicy": "You danced. Nobody filmed it. A win." } },
          { "weight": 1, "effects": [{ "stat": "clout", "add": 50 }], "text": { "spicy": "Your worm went viral. Your mother has questions." } } ] }],
      "tags": ["social"] } ],
  "jobs": ["bartender", "bouncer"] }
```

## Amendments v0.2 (from the Economy and Writing passes; to be merged inline when the contract is locked)
1. **Text placeholders:** a `Txt` may contain `{player}`, `{target}`, `{amount}`, `{place}`, `{item}`. The engine supplies the values in event payloads.
2. **`LocationDef.tagline: Txt`:** 3–5 words for the board tile.
3. **Bark sub-triggers:** `BarkDef.trigger` is an event `e`, optionally followed by `:qualifier`. Lookup tries `e:qualifier` first, then `e`. Qualifiers: `asset-moved:moon|crash`, `interacted:landed|blocked`, `deal-answered:accepted|declined`, `step-failed:<why>`. Non-engine triggers: `game-start`, `player-last`.
4. **`step-failed.why` enum:** `broke | unqualified | closed | no-time | job-full | blocked | invalid`.
5. **World modifiers instead of free-form flags:** `EventDef.modifiers?` applies while the event is active (`durationWeeks`):
   `{ rentPct?: number; wagePct?: number; wageJobs?: Id[]; gigPayPct?: number; closed?: Id[]; hoursDelta?: number; vibesPerWeek?: number }`.
   Writing's flags map like this: `rent-up-20` → `rentPct: 20`; `burger-bunker-closed` → `closed: ["burger-bunker"]`; `internet-down` → gigs and `post` actions unavailable (`closed: ["gig-o-matic-hq", "content-house"]`); `grind-fortnight` / `foam-party` → `wagePct` / `vibesPerWeek`. Flags remain for per-player state only.
6. **Rolls on `target: 'all'` events** are rolled **per player**, each from that player's own RNG stream.
7. **Experience magnitudes:** small = 6, medium = 15, large = 40.
8. **Housing:** built-in action `move-in` at `rent-a-hovel` (arg = housing id) pays `deposit` plus the first week's rent. `HousingDef.equity?: number` is the owner's resale value, and it counts in `netWorth`.
9. **Gigs** gain `vibes?: number`, `xp?: number`, `limitPerWeek?: number`.
10. **Courses** gain `limitPerWeek?: number` (default 1 class per week).
11. **Config** gains `startVibes` (60), `savingsInterestBp` (weekly interest in basis points), `assetFeePct` (fee per trade), `burnoutHoursPct` (25).
12. **`ItemDef.passive.travelDiscount`** is a percentage off travel hours, rounded up.
13. **Deals:** `counteredBy` is optional; declining is the counter.
14. **Event pool ids:** `van-life` added; Writing will supply its events.
