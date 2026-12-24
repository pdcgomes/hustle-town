# Contract: Game data — v0.4.2 — locked candidate

> **v0.4.2 (2026-12-24):** `config.core.address` = `{ "<job tier>": <home tier> }` (optional). `ItemDef.limitPerWeek` (optional): how many one player may buy in a week. In `core.json` a tier may carry `wagePct` (of the full game's wage) and `openings`.

> **v0.4.1 (2026-12-24):** `config.core.rut` = `{home, job, meals}`, each `{after, vibes}` (optional). Bark triggers `rut:home`, `rut:job`, `rut:meals`, `rut:home-soon`, `rut:job-soon`.

> **v0.4.0 (the core game, 2026-12-23):** `@hustle/content` now exports the core game as `content`; the full game is `fullContent`. The core is the full data with `data/core.json` laid over it (every core number, and lists of what is switched off), plus `core-goals.json`, `core-barks.json` and `weekends.json`. New shapes: `config.core`, condition `{ "level": "money"|"vibes"|"education"|"career" }`, stat `reliability`, job `paidHours`, event pool `weekend`; bark triggers `goal-lost`, `rent-owed`, `rent-docked`.

> **v0.3.2:** `config.json` loses `underdogCash`/`underdogVibes` and gains the catch-up keys and `headStart` (below); `difficulty` now also sets a goal's head start. Changelog: v0.3.2 added `catchUpFromWeek`, `catchUpCredits`, `catchUpCreditCap`, `catchUpNudgePct`, `catchUpXp`, `catchUpClasses`, `catchUpNudges`, `catchUpCash`, `catchUpVibes`, `headStart`; engine events `catch-up`, `head-start`, `free-class-used` are valid bark triggers; `underdog` removed.

> **v0.3.1 clarifications** (wording only, from the engine review): ids sharing the engine's per-week `used` counters are unique across types and never built-in; no id is an `Object.prototype` name; world `assetPrice` may not sit inside a `roll`; stat conditions with both `gte` and `lte` are scored (engine-api §Goal progress); the loader deep-freezes loaded content.

**Owners:** Design (structure), Writing (text). **Consumers:** engine, client, bots, simulator, `tools/content/validate.py`.
Once locked, any change needs a line in `docs/decisions.md`. Rules (how data is used) live in `engine-api.md`; this doc defines shapes and their meaning.

## Principles
- All content is **data**: JSON in `packages/content/data/`, validated at load by zod (`packages/content/src/schema.ts`) and in CI by `python3 tools/content/validate.py`. **Unknown fields are errors.** No game rules hidden in the client.
- **Integers only.** No fractional numbers anywhere in data. Engine arithmetic: `engine-api.md` §Integer arithmetic.
- IDs are `kebab-case`, stable, never reused, unique per type. Content **action, gig, course and interaction ids share one id space** (the engine's per-week `used` counters key on them): they are unique across all of those types and across all locations, and never equal a built-in action id. No id, flag or pool name may be an `Object.prototype` name (`constructor`, `toString`, `__proto__`, …). `loadContent` returns deep-frozen content.
- Player-facing text is a `Txt`. `spicy` is required. `mild` is written only when the joke needs a different turn; readers fall back to `spicy`, so every string has both variants at runtime (the CLAUDE.md rule).
- `Txt` may contain the placeholders `{player}`, `{target}`, `{amount}`, `{place}`, `{item}`; the engine supplies values in event payloads. No other `{…}`.
- Vocabulary: **life goals** and **event pools**.

```ts
type Id = string;                      // kebab-case
type Txt = { spicy: string; mild?: string };
type Tag = 'work'|'study'|'social'|'post'|'sabotage'|'deal'|'rest'|'shop';
```

## Stats (per player)
| Stat | Range | Meaning |
|---|---|---|
| `cash` | any int | Money on hand. Negative = debt. Debt only comes from costs nobody chose (rent, events, sabotage). Anything a player chooses to pay for needs `cash ≥ cost`. Debt has no interest. |
| `savings` | ≥ 0 | Bank balance; earns `savingsInterestBp` a week. |
| `vibes` | 0–100, clamped after every effect | Below `burnoutThreshold` at week start = **burnout** for that week: action and interaction hours × `burnoutHoursPct`/100, rounded up (travel unaffected). |
| `clout` | ≥ 0 | Social following. |
| `experience` | ≥ 0 | Earned by shifts (and some gigs). Content magnitudes: small 6, medium 15, large 40. |
| `education` | derived | Number of completed courses. |
| `career` | derived | Tier of the current job; 0 = unemployed. |
| `netWorth` | derived | cash + savings + Σ(holdings × asset price) + Σ(resale of held items) + current housing `equity`. |

Stored stats: `cash savings vibes clout experience`. Derived stats are computed, never stored, and never targets of effects. Effects that would take `savings`, `clout` or `experience` below 0 stop at 0.

## Conditions and effects
```ts
type StatId = 'cash'|'savings'|'vibes'|'clout'|'experience'|'education'|'career'|'netWorth';
type Condition =                                   // a Condition[] means "all of these"
  | { stat: StatId; gte?: number; lte?: number }   // at least one bound
  | { hasItem: Id } | { lacksItem: Id }
  | { completedCourse: Id }
  | { housingTierGte: number } | { housingIs: Id }
  | { flag: Id; is?: boolean }                     // per-player flag; is defaults to true
  | { any: Condition[] } | { all: Condition[] };

type Effect =                                      // applied in array order
  | { stat: 'cash'|'savings'|'vibes'|'clout'|'experience'; add: number }
  | { giveItem: Id } | { takeItem: Id }
  | { setFlag: Id; value?: boolean; weeks?: number }  // per player; expires after `weeks` week ends
  | { roll: Outcome[] }                            // weighted pick, see engine-api §Randomness
  | { drawEvent: PoolId; chancePct?: number }      // draw one event for this player; chance default 100
  | { assetPrice: Id; pct: number }                // world-level: applied once per event, before targets are chosen, never per target; not allowed inside a `roll` of a world event
  | { say: Txt };                                  // narrator/shopkeeper line
type Outcome = { weight: number; effects: Effect[]; text: Txt };   // weight ≥ 1
```
Content randomness is only: `roll`, `drawEvent.chancePct`, gig `surge`, asset `weeklyMove`, and pool draws. Flags are per-player state only; world state uses event `modifiers`. A flag that is read must be set somewhere, and vice versa.

## Content types

### Location
```ts
interface LocationDef {
  id: Id; name: Txt; blurb: Txt;
  tagline?: Txt;             // 3–5 words for the board tile; client shows `name` until Writing supplies it
  ring: number;              // 0..N-1, each used once
  keeper: { name: Txt; greeting: Txt[] };   // ≥ 1 greeting
  actions: ActionDef[];
  jobs?: Id[];               // jobs hired here; must match JobDef.location
  shop?: Id[];               // items sold here; every item is sold at exactly one location
  courses?: Id[];            // courses taught here; must match CourseDef.location
  enrolFee?: number;         // paid for each course here, before its first module (v0.5.1)
  services?: ('bank'|'pawn'|'exchange'|'lettings')[];   // each service at exactly one location
}
```
Services host built-ins: `bank` → `deposit`/`withdraw`, `pawn` → `sell-item`, `exchange` → `trade-asset`, `lettings` → `move-in`.
**Travel** from A to B costs `ceil(steps × hoursPerStep × (100 − d) / 100)` hours, where `steps` is the shorter way round the ring and `d` is the best single `travelDiscount` among held items (0 if none).

### Action (content-defined)
```ts
interface ActionDef {
  id: Id; label: Txt;
  hours: number; cost?: number;        // cash, needs cash ≥ cost
  requires?: Condition[];
  effects: Effect[];
  limitPerWeek?: number;               // omitted = unlimited
  tags?: Tag[];                        // world modifiers can block tags
}
```
Built-in actions (`work-shift`, `apply-job`, `take-class`, `buy-item`, `sell-item`, `deposit`, `withdraw`, `trade-asset`, `move-in`, `gig`) are defined in `engine-api.md` §Built-in actions; content can't define or override them.

### Job
```ts
interface JobDef {
  id: Id; title: Txt; location: Id;
  tier: number;                        // 1..6; `career` = tier
  wage: number;                        // per hour; a shift pays wage × shiftHours
  shiftHours: number;
  xpPerShift: number; vibesPerShift: number;
  requires: Condition[];               // checked at hire only
  openings: number;                    // shared by all players
}
```
One job per player. Hiring elsewhere frees the old slot. Positions are kept between weeks.

### Gig (any location, via the built-in `gig`)
```ts
interface GigDef { id: Id; label: Txt; hours: number; basePay: number;
  surge: { weight: number; pct: number; text?: Txt }[];   // pay = pct(basePay, surge.pct)
  requires?: Condition[]; vibes?: number; xp?: number; limitPerWeek?: number; }   // limit omitted = unlimited
```

### Course
```ts
interface CourseDef { id: Id; name: Txt; location: Id;
  cost: number;                        // paid for every module
  classHours: number; classesNeeded: number;             // hours per module (as `cost` is), and how many modules
  requires?: Condition[]; limitPerWeek?: number; }      // modules of this course per week; omitted = unlimited
```

### Item
```ts
interface ItemDef { id: Id; name: Txt; price: number; resale: number;   // resale = pawn value
  category: 'food'|'outfit'|'gadget'|'vehicle'|'appliance'|'luxury';
  passive?: { travelDiscount?: number;   // percent off travel hours, 1..100; best single item counts
              vibesPerWeek?: number; cloutPerWeek?: number };   // applied at each week end while held
  consumable?: { effects: Effect[] };    // applied on purchase; never enters inventory
  limitPerWeek?: number;                 // purchases per player per week; omitted = unlimited
  lastsWeeks?: number; }                 // removed after this many week ends
```
A player holds at most one of each non-consumable item. A consumable has no `passive` or `lastsWeeks`.

### Housing
```ts
interface HousingDef { id: Id; name: Txt;
  tier: number;                        // unique; tier 1 is every player's starting home
  rent: number;                        // per week, paid at week end
  deposit: number;                     // paid on move-in, never refunded
  vibesPerWeek: number; homeLocation: Id;
  equity?: number;                     // owned homes: counts in netWorth; paid out in cash on moving out
  eventPool?: PoolId; eventChancePct?: number; }   // both or neither: each resident draws from the pool with this chance at week end
```

### Asset
```ts
interface AssetDef { id: Id; name: Txt; startPrice: number; crashFloor: number;
  weeklyMove: Outcome[]; }             // rolled once a week; outcomes may only use { assetPrice: <this id>, pct }
```

### Event
```ts
type PoolId = string;                  // kebab-case; today: world, personal, roommates, nightlife, van-life
interface EventDef { id: Id; pool: PoolId; weight: number;
  headline: Txt; body: Txt;
  requires?: Condition[];              // checked per target; failing targets are skipped
  target: 'all'|'richest'|'poorest'|'most-clout'   // world pool
        | 'drawer';                                // every other pool
  effects: Effect[];
  durationWeeks?: number; modifiers?: Modifiers;   // world pool only; both or neither
}
interface Modifiers {                  // active for the durationWeeks weeks after the draw; stack additively
  rentPct?: number;                    // rent + pct(rent, Σ)
  wagePct?: number; wageJobs?: Id[];   // shift pay + pct(pay, Σ); only wageJobs if given
  gigPayPct?: number;                  // gig pay + pct(pay, Σ)
  gigsOff?: true;                      // the built-in gig is unavailable
  closed?: Id[];                       // locations: every step there fails `closed` (so no shifts there)
  blockedTags?: Tag[];                 // content actions with any of these tags fail `closed`
  hoursDelta?: number;                 // added to every player's weekly hours
  vibesPerWeek?: number;               // every player, at week end
}
```
**Who draws each pool** (the validator requires every pool with events to be drawn, and every drawn pool to have events):
| Pool | Drawn by |
|---|---|
| `world` | engine, one event every week end |
| `personal` | engine, each player every week end with `config.personalEventPct` |
| `roommates`, `van-life` | the housing that names it (`eventPool`, `eventChancePct`) |
| `nightlife` | `dance-it-off` (`drawEvent`, `chancePct: 50`) |

### Life goal
```ts
interface LifeGoalDef { id: Id; name: Txt; flavor: Txt;
  target: Condition[];                 // all true at a week end = met; stat conditions use gte
  difficulty: 1|2|3;
  family?: 'wealth'|'education'|'career'|'clout'; }   // ladder goals only; mixed goals have none
```
Each player is offered `goalOffer` life goals, drawn independently per player (the same goal can be in several hands, never twice in one), and keeps `goalKeep`, **at most one per family**. Draft, progress and winning: `engine-api.md`.

### Interaction (player vs player)
```ts
interface InteractionDef { id: Id; kind: 'sabotage'|'deal'; label: Txt;
  location: Id; hours: number; cost?: number;    // cost paid by the actor/proposer
  requires?: Condition[];                        // sabotage: the actor; deal: both parties
  targetEffects: Effect[]; selfEffects: Effect[];
  counteredBy?: Id; }                            // sabotage only: an item the target holds blocks it
```
**Sabotage** is a plan step: the actor travels to `location`; the target can be anywhere. **Deals** are proposed and answered live during planning and settled at week end; nobody travels (`location` is where the Feed says it happened), and declining is the counter. Rules: `engine-api.md` §Deals.

### Narrator lines
```ts
interface BarkDef { trigger: string; lines: Txt[]; weight?: number; }   // one entry per trigger
```
`trigger` is an engine event `e`, optionally `e:qualifier`; lookup tries `e:qualifier`, then `e`. Qualifiers: `asset-moved:moon` (pct ≥ 25) / `:crash` (pct ≤ −25); `interacted:landed|blocked`; `deal-answered:accepted|declined`; `step-failed:<why>`. Client-only triggers: `game-start`, `player-last` (after `week-summary` from week 2: the single lowest netWorth; skipped on ties).

### Config (`config.json`; every key required, all integers except `headStart`, an object of integer grants)
| Key | Value | Meaning |
|---|---|---|
| `hoursPerWeek` | 60 | Weekly hour budget |
| `hoursPerStep` | 2 | Travel hours per ring step |
| `startCash` / `startVibes` | 200 / 60 | Starting stats |
| `maxWeeks` | 16 | Last week; then rank by goal progress |
| `burnoutThreshold` | 35 | Burnout when vibes below this at week start |
| `burnoutHoursPct` | 200 | Burnout: action hours × 2 (half pay per hour) |
| `goalOffer` / `goalKeep` | 5 / 3 | Life goals offered / kept |
| `savingsInterestBp` | 100 | Weekly interest in basis points (1%) |
| `assetFeePct` | 3 | Fee per asset trade |
| `personalEventPct` | 25 | Weekly chance of a `personal` event, per player |
| `catchUpFromWeek` | 3 | Catch-up runs at week ends from this week (Rule A) |
| `catchUpCredits` / `catchUpCreditCap` | 3 / 6 | Free class credits (one module each) the player furthest behind gets per week; they stack up to the cap |
| `catchUpNudges` | 1 | How many unmet goal conditions get a nudge |
| `catchUpNudgePct` | 30 | Nudge for a stored stat: % of the remaining gap (min 1) |
| `catchUpXp` | 50 | Nudge for a `career` condition: experience |
| `catchUpClasses` | 2 | Nudge for a course / `education` condition: modules added |
| `catchUpCash` / `catchUpVibes` | 0 / 0 | Optional small cash / vibes part |
| `headStart` | see `config.json` | Object keyed by goal difficulty `"1"`–`"3"`; each kept goal grants that entry once when goals are set. Entry keys: `cash`, `vibes`, `clout`, `experience`, `freeClasses` (all ints ≥ 0) |
| `weekTimerSec` | 120 | Planning timer, weeks before `weekTimerLateFromWeek` (room only; 0 = untimed) |
| `weekTimerLateSec` | 90 | Planning timer from that week on (room only; 0 = untimed) |
| `weekTimerLateFromWeek` | 4 | First week on the late timer |

The Host's lobby setting "untimed" sets both timers to 0. The simulator may sweep any key.

## Files
```
packages/content/data/
  config.json  locations.json  jobs.json  gigs.json  courses.json  items.json
  housing.json assets.json     events.json goals.json interactions.json  barks.json
tools/content/validate.py      # must pass before merge
```

## Example (event with modifiers)
```json
{ "id": "internet-down-all-week", "pool": "world", "weight": 2, "target": "all",
  "headline": { "spicy": "Internet Down For Entire Week" },
  "body": { "spicy": "Nobody can post. Influencers are seen weeping at bus stops. …" },
  "durationWeeks": 1, "modifiers": { "gigsOff": true, "blockedTags": ["post"] },
  "effects": [{ "stat": "vibes", "add": 10 }] }
```

## Added in v0.3.9
- Effects: `{ "eat": n }` (fed this week; the week's first meal also gives n vibes), `{ "groceries": weeks }` (up to `config.foodWeeks` in store, else the purchase fails `limit`).
- Condition: `{ "did": actionId, "times": n }`, progress counts towards goal scores.
- `ItemDef.keepsFood`. Config: `hungerHours`, `hungerVibes`, `spoiledVibes`, `foodWeeks`, `doctorHungryPct`, `doctorSpoiledPct`, `doctorHours`, `doctorCost`, `doctorVibes`, `wearWarnWeeks`.
- Bark triggers: `hungry`, `food-spoiled`, `doctor`, `wearing-out`.

## Changes from v0.2
The v0.2 amendments are now in the body. Flags → `modifiers` (+`gigsOff`, `blockedTags`). `closedIf`, `needsAccept`, `HousingDef.shareable` removed. Added `housingIs`, `services`, `drawEvent.chancePct`, `eventChancePct`, `family`, `cloutPerWeek` (was `passive.clout`). Course limit default 2. Config: `maxWeeks` 16, burnout ×2, underdog, personal events, timer keys. Bark triggers `asset-moon`/`asset-crash`/`job-full` → `asset-moved:moon`/`asset-moved:crash`/`step-failed:job-full`.
