# Contract: Engine API — v0.8.0 — locked candidate

> **v0.8.0 (a ladder worth climbing; approved by the Director 2026-12-24):** `config.core.address` maps a job tier to the lowest home tier that gets you hired (`unqualified` otherwise). Checked by `apply-job` only: moving down later doesn't cost the job. `jobNeeds(state, job)` is exported and returns everything a job asks for, address included: use it instead of `job.requires` wherever requirements are shown or checked. `ItemDef.limitPerWeek`: the engine counts purchases in `used['@buy:<item>']` and fails the next one with `limit`. Games saved without `address` play on without it.

> **v0.7.0 (stuck in a rut; decided by the Director 2026-12-24):** core game only, on when `config.core.rut` exists. `PlayerState.rut` counts week ends in a row: `home` (starting home), `job` (same tier-1 job; 0 again on `hired`), `meals` (fed by bought meals; groceries in a fridge end it, going hungry doesn't). Past `after` weeks each costs `vibes` every week end (`stat` with reason `rut-<kind>`), before food is counted. Event `{e:'rut', kind, weeks, vibes}`; `vibes: 0` is the warning a week before (home and job only). `Outlook.ruts` lists the ones that will cost this week; `ruts(ix, state, player)` is exported for bots. The stat is still called `vibes` everywhere in code and data; players read **Happiness**.

> **v0.6.0 (the core game; decided by the Director 2026-12-23, `docs/design/core-first.md`):** on when `config.core` exists; without it every rule below is unchanged.
> - **Goals:** everyone gets every goal in the content at creation and the game starts in `planning` (no draft). Goals are public. A goal is a `{level: money|vibes|education|career}` condition measured against `config.core.goals`. `met` is recounted at every week end, so it can shrink: `goal-met`, `goal-lost`. First to hold all at a week end wins.
> - **Levels:** money = net worth less `owed`; vibes; education = courses passed; career = `stats.reliability` while employed, else 0.
> - **Work:** a shift pays `wage × paidHours`, and adds 1 experience and 1 reliability up to the job's ceiling (`jobCap`). Reliability fades by `reliabilityFade` a week; below the job's minimum less `fireMargin`: `fired` with `why: 'unreliable'`. Applying takes `applyHours`.
> - **Rent:** taken at week end from cash, then savings; the rest goes to `PlayerState.owed` plus `lateFee` (`rent-owed`). While owing, `dockPct` of each shift goes to it (`rent-docked`). Cash never goes below 0.
> - **Weekend:** one event from pool `weekend` per player per week. Vibes under `runDownBelow`: a `runDownPct` chance of the doctor (`cause: 'run-down'`).
> - Snapshots and rooms from before 0.6.0 can't be continued under the core.

> **v0.5.1 (corrected by the Director 2026-12-23):** enrolment is **per course**, not per school. `{do:'action', action:'enrol', arg: <course>}` pays the location's `enrolFee` and adds the course to `PlayerState.enrolled`; it needs the course's `requires`. Two courses at once are two fees. A head start's passed courses need none. Saves from v0.5.0: courses already started stay paid for; an unused school fee is refunded.

> **v0.5.0 (the university; decided by the Director 2026-12-22):** a location may have an `enrolFee`. `{do:'action', action:'enrol', arg: <location>}` pays it once (0 hours) and adds the location to `PlayerState.enrolled`; before that `take-class` there fails `not-enrolled`. A course is now 2–9 **modules** of 2 hours. Every module pays the course's `cost` (it used to be one fee on the first class), and there is no weekly limit unless a course sets one. A free class credit pays for one module. The `action` event of a class carries `module` and `of`. A head start with passed courses also enrols. Older saves: passed courses stay passed, half-done ones keep their share, and their school counts as joined.

> **v0.4.0 (live turns; decided by the Director 2026-12-22):** people no longer plan a week and then watch it. `{t:'act', p, step, salt?}` does one step at once and for good; `salt` (16 hex, from the room) is required in simultaneous games and seeds that step's dice, sequential games derive it. A step that can't be done emits `step-failed` and costs nothing. `{t:'submit-plan', p, plan}` now means "do this with the rest of my week, then end it": people send an empty plan, bots their whole week. `PlayerState.clock` (hours used this week) and `.acts` (steps taken, the dice index, at most `MAX_ACTS`) reset at the week start. `previewPlan` and bots start from `clock`. A seat that acted but never ended its week keeps what it did when the week closes; an untouched one gets the autopilot. The same steps taken one by one or handed in together give the same week.
>
> Online: `act {week, n, step}` → log entry `Acted {week, p, n, step, salt}`, live to everyone, in the order the room heard them. `n` makes repeats harmless. Weeks are timed at 180 s, then 150 s.

> **v0.3.11 (short shifts; approved by the Director 2026-12-22):** a `work-shift` that would run past the week is cut to the hours left after the trip, if there is at least one: pay, experience and vibes are paid in proportion (rounded toward zero), burnout included. Shifts that fit are unchanged, and no other action is cut. `StepPreview.short: true` and `{e:'action', short: hours}` mark it. (v0.3.10 changed only start cash and head starts.)

> **v0.3.9 (food, doctor, work outfits; `docs/decisions.md` 2026-12-22; approved by the Director):**
> - **Week end, step 3b, per player:** `ate` this week, else one week of `groceries` from the fridge (an item with `keepsFood`), else hungry: event `hungry{hours}`, −`hungerVibes`, and next week starts `hungerHours` short. Groceries without a fridge are lost: `food-spoiled{weeks}`, −`spoiledVibes`. Then at most one doctor roll (`doctorSpoiledPct` or `doctorHungryPct`): `doctor{cause,hours,cost}`, `doctorHours` off next week, −`doctorVibes`, and up to `doctorCost`, never more than the player's cash. Low vibes never cause a visit.
> - **Outfits:** `work-shift` fails `unqualified` while the job's required item is missing. `wearing-out{item,weeks}` fires at `wearWarnWeeks` left; from then on the item may be bought again (its weeks restart).
> - **`PlayerState`:** `ate`, `groceries`, `hungry`, `sick`, `did` (lifetime count per action id that a goal asks for). States and configs saved before v0.3.9 are filled in when they are next used.
> - **`previewPlan().outlook`:** `{food: 'ate'|'fridge'|'hungry', groceries, spoils, vibes}`: the certain part of the week end, before dice, events and other players.

> **v0.3.8 (head starts, `docs/decisions.md` 2026-12-22; approved by the Director):** `config.headStart` may also be keyed by a goal id; that entry replaces the one for the goal's difficulty. A grant may list `courses`: they count as completed from the start (no hours, no fee, no `course-done` event). `headStartFor(config, goal)` returns the grant that applies. Used by the Quick length only. `PlayerState.courses` is public, so clients should not announce these courses: they hint at the kind of goal.
>
> **v0.3.7 (goals stay met, `docs/decisions.md` 2026-12-22; approved by the Director):** a kept goal that has held at a week end stays met for the rest of the game, whatever happens to the stats behind it. `progress` counts `PlayerState.met`; the win check needs every kept goal in `met`, not all of them at once. How many goals each player has met is public; which ones is not. No new commands, events or fields.
>
> **v0.3.6 (no engine change, `docs/decisions.md` 2026-12-22):** game lengths are `config` overrides passed to `createGame` (`GAME_LENGTHS` in `@hustle/content`). Read `maxWeeks`, `goalKeep` and `goalOffer` from `state.config`, never from the bundled content. Changelog: v0.3.6 added game lengths.

> **v0.3.5 (rule, `docs/decisions.md` 2026-12-20):** `apply-job` is valid at the job's own location **or** at the job centre (`config.jobCentre`, a location id: `gig-o-matic-hq`). `at` selects the place; omitted keeps the job's location (existing plans unchanged). Same 1 hour, qualification and opening checks; the player ends at the chosen place. `legalSteps` at the job centre also lists every other job as `{do:'action', action:'apply-job', at, arg}`. `config.jobCentre` is the one non-integer config key besides `headStart`. Changelog: v0.3.5 added the job centre.

> **v0.3.4 (rule, `docs/decisions.md` 2026-12-19):** sabotage is capped at **one per target per week per actor** (blocked attempts count). A second sabotage step against the same target that week fails with `limit`; other targets stay open. Tracked in `PlayerState.used` under the reserved key `@hit:<target>` (cleared at week start like the rest of `used`). Changelog: v0.3.4 added the per-target cap.

> **v0.3.3 (wording only, no engine change):** bot seats take part in deals. `propose-deal` / `answer-deal` are ordinary commands for any seated `p`, bot seats included; the **driver** (client, room host, simulator) sends them on a bot's behalf, using `dealMoves`/`dealPass` from `@hustle/bots`, before the week closes. Deal settlement rules are unchanged. Open point 2 reworded. Changelog: v0.3.3 removed "deals to bot seats lapse".

> **v0.3.2 (Rule A + Rule B, `docs/decisions.md` 2026-12-18):** the weekly underdog cash and vibes bonus is replaced by **catch-up** (progress, not cash) and goals grant a one-time **head start**. New: `PlayerState.freeClasses`; events `catch-up`, `head-start`, `free-class-used` (`underdog` removed); `StepPreview.free`; config keys in `game-data.md`. Old states without `freeClasses` / the new config keys load with defaults (`deserialize`, and `apply`/`previewPlan` normalise a state first). Changelog: v0.3.2 added catch-up, head start, free class credits; removed `underdogCash`, `underdogVibes`, `underdog`.

> **v0.3.1 clarifications** (wording only, from the engine review): reserved PlayerIds; plans are cloned and hidden only while planning; deal ids unique per week; `botted[]` defined; a wrong-shape plan is rejected; week-end flags count from next week; burnout check after underdog; closed-week `idleWeeks` excused; `richest`/`poorest` among eligible; world `assetPrice` once before targeting; `gte`+`lte` scoring; RNG slot notes; salt is lowercase hex; preview values gigs at base pay.

**Owner:** Engineering. **Consumers:** client, room server (Durable Object), bots, simulator, tests.
Data shapes: `game-data.md`. Networking: `docs/network-architecture.md`. Once locked, any change needs a line in `docs/decisions.md`.

## Principles
- `packages/engine` is **pure and deterministic**: no DOM, I/O, clock or `Math.random`. State is plain JSON; every number is an integer.
- Every change goes through **one function**, `apply(state, cmd) → { state, events }`. Hot-seat, online, bots, replays and tests all drive it.
- **`apply` never throws on a logged command.** An invalid command leaves the state unchanged and returns one `cmd-rejected` event. It throws only on corrupt state or content (a bug).
- **The room orders commands and never interprets them** (v1). Every client runs `apply` on the same log; `hashState` after each `close-week` detects drift.

## Public API
```ts
createGame(content: Content, opts: { seed: string; mode: 'simultaneous'|'sequential';
           players: { id: PlayerId; name: string; avatar: Id; bot?: BotLevel }[];   // seat order
           config?: Partial<Config> }): GameState      // phase 'goal-draft', offers dealt

apply(state: GameState, cmd: Command): { state: GameState; events: GameEvent[] }
validate(state: GameState, cmd: Command): EngineError | null       // same check apply uses

previewPlan(state, p: PlayerId, plan: PlanStep[]): PlanPreview     // no RNG, no state change
legalSteps(state, p: PlayerId, at: Id, hourUsed: number): PlanStep[]

viewFor(state, viewer: PlayerId | 'spectator'): PlayerView         // hidden info removed
eventsFor(events: GameEvent[], viewer: PlayerId | 'spectator'): GameEvent[]
scores(state): { p: PlayerId; met: number; points: number; netWorth: number }[]

hashState(state): string            // canonical JSON (keys sorted in UTF-16 code-unit order, no spaces; `-0` → `0`) → FNV-1a 64, hex
rulesetHash(content): string        // same hash over content; pinned in GameStarted
serialize(state): string; deserialize(s: string): GameState

botPlan(state, p: PlayerId, level: BotLevel): PlanStep[]           // BotLevel = 'autopilot'|'easy'|'sharp'
botGoals(state, p: PlayerId): Id[]
```
`PlanPreview` lists each step's start hour, hours, travel, cash after, and predicted failure (assuming nobody else acts), plus roll outcomes as odds, never results. Cash after values **gigs at base pay** (a 100% surge; the surge odds are in `rolls`) and excludes every other random gain; `PlanPreview.gigPay: 'base'` says so.

## State
```ts
interface GameState {
  v: 3; seed: string; mode: 'simultaneous'|'sequential';
  week: number;                        // 0 during goal-draft, then 1..maxWeeks
  phase: 'goal-draft' | 'planning' | 'week-end' | 'game-over';
  config: Config;
  players: PlayerState[];              // seat order
  jobs: Record<Id, { filled: PlayerId[] }>;
  assets: Record<Id, { price: number }>;
  world: { active: { event: Id; until: number }[] };   // modifiers apply in weeks ≤ until
  pending: { plans: Record<PlayerId, PlanStep[]>; deals: Deal[] };   // this week only
  pools: Record<PoolId, { drawn: Id[] }>;
  winners?: PlayerId[];
}
interface PlayerState {
  id: PlayerId; name: string; avatar: Id; bot?: BotLevel;
  location: Id; stats: { cash: number; savings: number; vibes: number; clout: number; experience: number };
  job?: Id; idleWeeks: number;         // consecutive weeks with a job and no shift
  housing: Id; items: { id: Id; weeksLeft?: number }[];
  courses: Record<Id, number>;         // classes done; complete when ≥ classesNeeded
  holdings: Record<Id, number>;        // asset units
  offered: Id[]; goals: Id[]; met: Id[];   // met = kept goals that have held at a week end; they stay met (v0.3.7)
  flags: Record<Id, number>;           // value = last week it holds; 0 = permanent
  hours: number; burnout: boolean;     // this week's budget and burnout, fixed at week start
  owedHours: number;                   // deal hours charged to next week
  freeClasses: number;                 // free class credits (v0.3.2): each pays for the next module you take
  enrolled: Id[];                      // courses whose enrolment fee is paid (v0.5.1)
  used: Record<Id, number>;            // this week's uses per action/gig/course/interaction id
}
interface Deal { id: string; interaction: Id; from: PlayerId; to: PlayerId;
  status: 'open'|'accepted'|'declined'|'lapsed'|'settled'|'failed' }
```
Presence (`connected`) is not game state; the room tracks it. A saved state is never mid-resolution.

## Commands
| Command | Phase | Network log entry | Effect |
|---|---|---|---|
| `{ t:'pick-goals'; p; goals: Id[] }` | goal-draft | `GoalsPicked` (room holds them until every human has picked, then appends all) | Keep `goalKeep` of `offered`. When all seats have goals → week 1 planning |
| `{ t:'close-draft' }` | goal-draft | `DraftClosed` (timer or Host) | Seats without goals get `botGoals`; → week 1 planning |
| `{ t:'propose-deal'; p; deal: string; interaction: Id; target: PlayerId }` | planning | `DealProposed` | See §Deals |
| `{ t:'answer-deal'; p; deal: string; accept: boolean }` | planning | `DealAnswered` | See §Deals |
| `{ t:'submit-plan'; p; plan: PlanStep[] }` | planning | `PlanSubmitted` (hidden until `WeekClosed`) | Last one wins. Sequential mode: resolves at once |
| `{ t:'close-week'; salt?: string }` | planning | `WeekClosed{week, salt, submitted[], botted[]}` | Resolve the week (§Week resolution) → week-end or game-over |
| `{ t:'next-week' }` | week-end | `WeekOpened{week, deadline}` | → planning, week + 1 (§Week start) |
| `{ t:'set-bot'; p; bot: BotLevel \| null }` | any | `SeatChanged` | Seat played by a bot, or back to its human |

`p` must be a seated player. `cmd-rejected.why`: `phase | player | shape | rule`. `salt` is required in simultaneous mode (16 **lowercase** hex chars, room-generated at close); sequential mode derives it.
**Player ids.** A `PlayerId` must match `[A-Za-z0-9_-]{1,32}` (clients make 6–32 character ids; the engine only requires 1–32). `createGame` throws on an id that is off-pattern, a duplicate, `spectator` (the viewer name) or any name on `Object.prototype` (`constructor`, `toString`, `valueOf`, `__proto__`, …). The engine never keeps a reference to a command's arrays: `submit-plan` stores a copy.

**Plans.** A plan is at most 64 steps. A plan of the wrong shape is **rejected** (`cmd-rejected{shape}`): the seat's previous plan, if any, stands. At `close-week`, every seat with no stored plan (bots, AFK players) gets `botPlan(state, p, player.bot ?? 'autopilot')`, using that week's salt. `botted[]` in `WeekClosed` is exactly those seats (the engine's `seatsWithoutPlan` before the close); the room cannot compute it without interpreting commands, so the closing client reports it.
```ts
type PlanStep =
  | { do: 'go'; to: Id }
  | { do: 'action'; action: Id; at?: Id; arg?: Id; qty?: number }   // `at` derived if omitted
  | { do: 'interact'; interaction: Id; target: PlayerId };          // sabotage only
```

## Built-in actions
`at` may be omitted: the engine derives it from the table (or the content action's location). If given, it must match.
| Action | Where | Hours | arg / qty | Limit / week | Rule |
|---|---|---|---|---|---|
| `work-shift` | your job's location | `shiftHours` | – | – | Needs a job. Pay `wage × shiftHours`, + `pct(pay, Σ wagePct)`; + `xpPerShift`, `vibesPerShift` |
| `apply-job` | the job's location, or the job centre (`config.jobCentre`) when `at` names it | 1 | job | – | `requires` met, a free opening, not already in it. Frees your old slot |
| `enrol` | the course's location, if it has an `enrolFee` | 0 | course | – | Not enrolled on it, not complete; `requires` met; `cash ≥ enrolFee` |
| `take-class` | the course's location | `classHours` | course | `limitPerWeek`, else none | Enrolled on it if the location has an `enrolFee`; `requires` met; not complete. Every module pays `cost`, unless a free class credit covers it. The last one emits `course-done` |
| `buy-item` | where it's sold | 0 | item | – | `cash ≥ price`; not already held. Consumables apply now |
| `sell-item` | `pawn` | 0 | item | – | Held; + `resale` |
| `deposit` / `withdraw` | `bank` | 0 | qty > 0 | – | Moves qty between cash and savings; needs the balance |
| `trade-asset` | `exchange` | 0 | asset, qty ≠ 0 | – | qty units, + buys, − sells. Fee `pct(price × |qty|, assetFeePct)`. Buy needs `cash ≥ price × qty + fee` |
| `move-in` | `lettings` | 2 | housing | – | Not current; `cash ≥ deposit`. Old home's `equity` is paid out |
| `gig` | where you are | `hours` | gig | gig `limitPerWeek` | `requires`; not `gigsOff`. Pay `pct(basePay, surge)`, + `pct(pay, Σ gigPayPct)`; + `vibes`, `xp` |

Content actions: at their location; `cost`, `requires`, `limitPerWeek`, blocked by `blockedTags`. **Sabotage** (`interact`): at the interaction's location; once per interaction per week per actor, and at most one sabotage per target per week per actor (a blocked one counts; a second fails with `limit`); target is any other player, wherever they are; if the target then holds `counteredBy`, it is blocked (actor still pays hours and cost; no effects).

## Week resolution
**Week start** (`createGame` → week 1, and `next-week`): for each player, `hours = hoursPerWeek + Σ hoursDelta − owedHours` (min 0), `owedHours = 0`, `burnout = vibes < burnoutThreshold`, `used = {}`; deals cleared.
**Priority** for week w: `priority[k] = seats[(w + k) mod N]`, so whoever went first goes last next week. It breaks every tie below.

**The loop** (simultaneous mode; sequential mode runs it for one player at their `submit-plan`, in priority order):
1. Each player has `clock = 0` and a step pointer. Repeat: take the player with the lowest clock who has steps left (ties: priority); run their next step.
2. A step's location is `to`, `at`, or the interaction's location. Hours = travel to it + work hours (action hours × `burnoutHoursPct`/100 rounded up if burnout; `go` has no work hours).
3. Checks run now, against current state, in order: `invalid` (unknown id, wrong place, own item, self-target, deal interaction) → `closed` → `limit` → `unqualified` → `job-full` → `broke` → `no-time` (clock + hours > `hours`).
4. **Fail:** `step-failed{step, why}`; costs 0 hours; the player doesn't move. The plan continues.
5. **Succeed:** move, then apply costs and effects at the step's start hour (events carry `hour = clock`); `clock += hours`. Later steps of anyone see the result.

**Week end** (on `close-week`, after the loop), in this order:
1. Open deals lapse. Accepted deals settle in acceptance order (§Deals).
2. Rent (`+ pct(rent, Σ rentPct)`) → `rent-paid`; housing `vibesPerWeek`; modifier `vibesPerWeek`.
3. Items: passive `vibesPerWeek`, `cloutPerWeek`; `weeksLeft` ticks, expired items go.
4. Jobs: with a job: a shift worked → `idleWeeks = 0`; no shift and the job's location open → `idleWeeks + 1`; no shift and the location **closed** → unchanged (the week is excused: it neither counts nor resets). No job → 0. At 2 → `fired`, slot freed.
5. Savings interest. 6. Assets move (content order) → `asset-moved`.
7. Modifiers with `until = w` end → `modifier-ended`.
8. One `world` event is drawn and applied → `world-event`; with modifiers it joins `active` with `until = w + durationWeeks`.
9. Per player in priority order: `personal` with `personalEventPct`, then their housing pool with `eventChancePct` → `pool-event`.
10. Flags with value `w` expire. A flag set at week end (steps 1, 8, 9) counts its `weeks` from the **next** week (`setFlag weeks: n` set by a week-end effect in week w holds through `w + n`); one set while planning holds through `w + n − 1`.
11. **Goals:** `goal-met` for kept goals holding now and not yet in `met`. Win check (§Winning).
12. **Catch-up** (no winner, w < maxWeeks, w ≥ `catchUpFromWeek`): §Catch-up. 13. `burnout` event for each player whose `vibes < burnoutThreshold` differs from their `burnout` flag (checked after the catch-up step, so it never announces a burnout that won't happen); then `week-summary`; phase `week-end` (or `game-over`).

## Deals
- `propose-deal`: the interaction is a deal; the target is another player; both meet `requires`; no open or accepted deal with the same proposer, target and interaction this week. `deal` is a proposer-made id, unique **among this week's deals** (deals are cleared at week start, so ids may repeat in later weeks). → `deal-offered`.
- `answer-deal`: only the target, only an open deal. Accept is rejected if either party already has 2 accepted deals this week. → `deal-answered`.
- **Settlement** (week end): re-check `requires` for both and proposer `cash ≥ cost`. OK → proposer pays `cost`, gets `selfEffects`; target gets `targetEffects`; both get `owedHours += hours`; `deal-settled{ok:true}`. Else `deal-settled{ok:false}`.
- Because deal hours land on next week, the rules are the same in both modes and answering after submitting is fine.

## Life-goal draft
At `createGame`, for each player: for `attempt = 0, 1, …`: take stream `rng(seed, '', 0, 'goals', p, attempt)`; copy all goal ids in content order; `goalOffer` times, remove and append index `next() % remaining`. If the offer is **family-legal**, i.e. (goals without a family) + (distinct families) ≥ `goalKeep`, it is the offer; otherwise next attempt. (Validated content always admits a legal offer; about 1% of draws redraw.)
`pick-goals` is valid iff `goalKeep` distinct ids, all in `offered`, no two sharing a `family`. `botGoals` picks the legal set with the lowest Σ difficulty, ties by content order.

## Goal progress, winning, catch-up, head start
Each condition scores 0..10000 (integer):
- Met → 10000. `stat gte T` (T > 0) → `min(10000, trunc(max(0, value) × 10000 / T))`.
- `stat` with both `gte G` and `lte L`: inside `[G, L]` → 10000. Below `G` → the `gte` formula (0 if `G ≤ 0`). Above `L` → `max(0, 10000 − trunc((value − L) × 10000 / max(1, L)))`.
- `completedCourse` → `trunc(classesDone × 10000 / classesNeeded)`. `housingTierGte T` → `trunc(tier × 10000 / T)`.
- `all` → `trunc(Σ children / n)`; `any` → max child. Anything else unmet → 0.

A goal scores 10000 if met (in `met`: once met it stays met), else `trunc(Σ its conditions / count)`. **Progress** = `(met, points)`: kept goals in `met`, and Σ goal scores. Compare `met` first, then `points`.

**Winning.** At a week end, players with all kept goals met win; several → highest netWorth; still tied → shared. If nobody has won at the end of `maxWeeks`, rank by `(met, points, netWorth)`; everyone tied at the top shares the win. → `game-won`, phase `game-over`.

**Catch-up** (week-end step 12). At each week end `w ≥ catchUpFromWeek` without a winner before `maxWeeks` (2+ players), every player with the lowest progress (ties at the bottom all get it; none if every player is tied) gets, in priority order:
1. **Free class credits:** `freeClasses += max(0, min(catchUpCredits, catchUpCreditCap − freeClasses))`. Credits already above the cap are kept.
2. **Nudges:** rank the unmet `stat ≥ n` and `completedCourse` conditions of their unmet kept goals (walking `all`/`any`) by condition score, highest first, ties by goal then condition order. Take the first `catchUpNudges` with distinct targets. Per condition: `career` → `+catchUpXp` experience; `netWorth` → cash; `education` → `+catchUpClasses` classes in the started, incomplete course with the fewest classes left; `completedCourse` → `+catchUpClasses` classes in that course (capped at `classesNeeded`, `course-done` if it finishes, no hours or fee); any other stored stat → `+max(1, trunc(gap × catchUpNudgePct / 100))` on that stat (`gap` = target − value). A nudge of 0 (pct 0, xp 0, classes 0) is skipped. Stat nudges emit `stat` events with reason `catch-up`.
3. A small part: `+catchUpCash` cash, `+catchUpVibes` vibes.
→ `catch-up { credits, nudges: ({stat, delta} | {course})[], cash, vibes }` (`credits` = credits actually added). The event is emitted even when everything is zero.

**Head start** (when a seat's goals are set: `pick-goals`, `close-draft`, `set-bot`, bot seats at `createGame`). For each kept goal, `config.headStart[goal.id]`, else `config.headStart[String(goal.difficulty)]` (if present), is granted once: `courses` set to completed, `cash`, `vibes`, `clout`, `experience` through `stat` events (reason `head-start`) and `freeClasses` added to the credits (no cap). → one `head-start { goal, grant }` per goal that grants anything, in goal order, at week 0. Events of bot seats created inside `createGame` are not returned (the state shows the result).

**Free class preview.** `previewPlan` runs the same step logic: a class a credit pays shows no fee in `cashAfter` and `StepPreview.free: true`; an unaffordable first class passes the `broke` check when a credit covers it.

## Randomness
- **Streams.** `rng(seed, salt, week, purpose, player?, index?)`: key = those parts joined with `|` (absent → `-`); sfc32 seeded with FNV-1a 32 of `key#a`, `key#b`, `key#c` and 1; first 12 outputs discarded. Draws within a stream are sequential `next()` → u32.
- **Salt.** Week w uses `salt_w` from `close-week` (lowercase hex): room-generated in simultaneous mode, so nothing about week w's randomness is knowable while planning. Sequential mode: `salt_w = FNV-1a 64 hex of seed|salt|w`. Goal offers use salt `''` and week 0.
- **Purposes:** `step` (p, step index: every random thing inside that step, including a drawn event's rolls), `asset` (the asset id goes in the **player** slot), `world`, `event` (p, event id: a world event's rolls for that target), `weekend` (p, pool id: chance, pick and rolls; deal settlement uses index `deal:<deal id>` with the proposer as p), `bot` (p), `goals` (p, attempt).
- **Roll / weighted pick:** `i = next() % Σweight`, walk entries in array order. **Chance:** `next() % 100 < pct`.
- **Pool draw:** candidates = the pool's events not yet in `drawn`, content order (none left → clear `drawn`, use all). Weighted pick, add to `drawn`. `target` is resolved after the pick; `requires` filters targets first, so `richest`/`poorest`/`most-clout` mean the richest, poorest or most-followed **eligible** player. `richest`/`poorest` use netWorth, `most-clout` clout; ties → first in priority.
- **Target `all`:** rolls are made per player from that player's `event` stream. A world event's `assetPrice` applies **once**, before targets are chosen (so it moves the market even if no player is eligible); content may not put `assetPrice` inside a `roll` of a world event.
- `previewPlan` never draws; re-planning can't fish for rolls.

## Integer arithmetic
- `pct(x, p) = trunc(x × p / 100)` (toward zero). Only travel and burnout hours round **up**.
- Interest `floor(savings × savingsInterestBp / 10000)`. Asset price `max(crashFloor, price + pct(price, pct))`.
- Multiply before dividing. All values stay within ±2^53. Vibes clamp after every effect.

## Events
```ts
type Why = 'invalid'|'closed'|'limit'|'unqualified'|'job-full'|'broke'|'no-time';
type GameEvent = { week: number; hour?: number; p?: PlayerId } & (
  | { e: 'cmd-rejected'; cmd: string; why: 'phase'|'player'|'shape'|'rule' }
  | { e: 'moved'; from: Id; to: Id } | { e: 'action'; action: Id; at: Id }
  | { e: 'rolled'; outcome: number; text: Txt } | { e: 'say'; text: Txt }
  | { e: 'stat'; stat: StatId; delta: number; reason: string }
  | { e: 'item'; item: Id; gained: boolean }
  | { e: 'hired' | 'fired'; job: Id } | { e: 'course-done'; course: Id }
  | { e: 'step-failed'; step: number; why: Why }
  | { e: 'burnout'; on: boolean }
  | { e: 'interacted'; interaction: Id; target: PlayerId; blocked: boolean }
  | { e: 'deal-offered'; deal: string } | { e: 'deal-answered'; deal: string; accept: boolean }
  | { e: 'deal-settled'; deal: string; ok: boolean }
  | { e: 'world-event'; event: Id } | { e: 'pool-event'; event: Id; pool: PoolId }
  | { e: 'modifier-ended'; event: Id }
  | { e: 'asset-moved'; asset: Id; pct: number } | { e: 'rent-paid'; amount: number }
  | { e: 'goal-met'; goal: Id } | { e: 'catch-up'; credits: number; nudges: ({ stat: StoredStat; delta: number } | { course: Id })[]; cash: number; vibes: number }
  | { e: 'head-start'; goal: Id; grant: HeadStart } | { e: 'free-class-used'; course: Id; saved: number }
  | { e: 'week-summary'; netWorth: Record<PlayerId, number> }
  | { e: 'game-won'; winners: PlayerId[] });
```
Bark triggers and audio cues use these `e` values (qualifiers in `game-data.md`).

## Visibility
- **Hidden:** plans until `WeekClosed`; life goals and offers until game over. **Public:** stats, items, jobs, housing, deals, events, and how many goals each player has met.
- `viewFor` removes other players' `offered`, `goals`, `met` until game over, and other players' pending plans **while `phase` is `planning`** (spectators see none of them); once the week is closed all plans are public. `eventsFor` strips `goal` from other players' `goal-met`.
- The v1 room doesn't run the engine, so a client holds full state and devtools can read others' goals (accepted). The per-week salt is what stops the public seed predicting rolls, asset moves and draws.

## Rooms and identity (where the engine touches them)
- `PlayerId` is the device-local random `playerId` (localStorage; `[A-Za-z0-9_-]{6,32}`; reserved names: see §Commands); tokens never reach the engine. No accounts in v1.
- `GameStarted{seed, engineVersion, rulesetHash, config}` → `createGame`. The room generates `seed` (≥ 64 random bits, hex); hot-seat generates it locally.
- A game is fully rebuilt from `GameStarted` plus the log (or a snapshot plus the tail), so 30-day room persistence and rejoin-by-link need nothing from the engine.
- Clients send `StateHash{week}` of the state right after `close-week`.
- **Week timer** (room only): `weekTimerSec` for weeks before `weekTimerLateFromWeek`, then `weekTimerLateSec`; 0 = untimed (closes when every human has submitted, or the Host closes it). The goal draft uses `weekTimerSec`.

## Packages
```
packages/engine    pure logic, this contract (depends on content types only)
packages/content   data JSON + zod schemas + loader
packages/bots      botPlan levels: 'autopilot' | 'easy' | 'sharp'
tools/sim          headless N-game runner, balance CSV
tools/content      validate.py (stdlib)
apps/client        renderer + UI; engine directly (hot-seat) or via Transport (online)
apps/server        Cloudflare Worker + Durable Object room
```

## Tests (acceptance for M1)
- **Golden replay:** fixed seed + log → same `hashState` after every week.
- **Property:** random legal plans never throw, keep vibes in 0–100, keep every number an integer; random garbage commands only produce `cmd-rejected`.
- **Fairness:** reordering `submit-plan` commands within a week changes nothing.
- **Draft:** every offer is family-legal, has no duplicates and is identical across runs.
- **Salt:** same salt → same week; different salt → different rolls.

## Open points (simplest option taken; flag in playtest)
1. Course limit defaults to **2 classes per course per week** (v0.2 said 1): the economy model is balanced on 2; at 1 the career grinder doesn't win by week 20.
2. Deal hours land on the **next** week, so hot-seat and online work the same. A bot seat proposes and answers like any other seat: the engine does not care who sends the command, so the driver (client, room host, simulator) sends them for it (`@hustle/bots` `dealMoves`/`dealPass`). A deal nobody answers still lapses at week end (AFK humans, and economy-only personas).
3. `fired` = two weeks in a row holding a job without a shift (closed weeks are excused: they neither count nor reset). Gives `fired` a meaning and frees hoarded tier 5–6 slots.
4. Catch-up ties: everyone at the bottom gets it; nobody if all tied. The single-player econ model doesn't simulate it. (v0.3.2: replaces the underdog cash.)
5. Condo `equity` 4500 (75% of deposit). Deposits are never refunded; `move-in` pays the deposit only (rent at week end).
6. Untested chances: `personal` 25%, housing pools 30%, nightlife 50% per dance.
7. Flag mappings: `rise-and-grind-fortnight` → `wagePct: 10`, foam party → `vibesPerWeek: 5`. Writing should check the bodies still fit.
8. Text for Writing: (the `game-start` bark is fixed to sixteen weeks) 14 location `tagline`s are still missing (optional until then).
9. Goal offers come from the public seed, so devtools can compute other players' offers (not their picks). Accepted under the visibility decision.
10. `passive.cloutPerWeek` is per week (as the model assumed), not a flat bonus while held.
