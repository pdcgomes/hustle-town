# Engine notes — contract readings (engine-api v0.3 / game-data v0.3)

Where the contract was silent or ambiguous the simplest reading was taken. The review rulings are now written into the contracts as the v0.3.1 clarifications (`docs/contracts`, still "v0.3 — locked candidate"); this file lists what the engine does beyond them.

## API shape
- **Content is an optional last argument** (`apply(state, cmd, content = bundled)`, same for `validate`, `previewPlan`, `legalSteps`, `scores`, `botPlan`, `botGoals`), because state holds no content. `createGame(content, …)` takes it first as specified. Tests use content variants this way.
- `validate` returns `{ why, detail } | null` (`detail` is for logs; the `cmd-rejected` event carries only `cmd` and `why`).
- `botPlan(state, p, level, content?, salt?)`: an optional salt arg exists because close-week uses "that week's salt".
- Players 1–6 allowed (contract says 2–6; solo is handy for the simulator). Player ids must match `[A-Za-z0-9_-]{1,32}` (the contract's 6–32 is the clients' business; bots/sim use short ids) and may not be `spectator` or an `Object.prototype` name; `createGame` throws. Every lookup keyed by a seat id uses `Object.hasOwn`.

## Randomness
- Key parts are `seed|salt|week|purpose|player|index`; an absent part is `-`, but the goal-offer salt `''` stays empty.
- `asset` stream: asset id is passed in the *player* slot. `event` stream: player + event id in the index slot. `weekend`: player + pool id (`personal`, or the housing pool id). Deal settlement uses `weekend` with index `deal:<id>`.
- sfc32 is the bryc reference (`t = a + b + d` using the old `d`); FNV-1a 32 over UTF-8 bytes of `key#a|b|c`.
- Sequential salt = FNV-1a 64 of `seed||week` (empty room salt); any `salt` in `close-week` is ignored there.
- `drawEvent` with no `chancePct` draws no chance number. Pool picks always consume one number.
- World event targets: `requires` filters candidates first, then richest/poorest/most-clout is picked among those left (ties → priority). `all` rolls per player; A world event's top-level `assetPrice` is applied once, before targeting (even with no eligible target); the loader forbids it inside world rolls.
- Pool event for a drawer whose `requires` fail: the event still counts as drawn but nothing is emitted.

## Rules
- Start location is the tier-1 home's `homeLocation`; start housing is tier 1.
- `gig` runs where you stand; `at`, if given, must equal your location at that step. Cannot travel.
- Step failure mapping: unknown ids, wrong `at`, buying a held item, selling an unheld one, already in the job, completed course, current housing, self/unknown target, deal interaction → `invalid`. `work-shift` with no job → `unqualified`. Selling more asset units than held → `broke`. `gigsOff` and blocked tags → `closed`.
- `qty` must be an integer, |qty| ≤ 1,000,000 (shape check); deposit/withdraw need qty > 0; trade-asset qty ≠ 0 (else `invalid`).
- Sells pay `price × |qty| − fee`. Holdings reaching 0 are deleted from the map.
- Rent is paid straight into `cash` (may go negative) and reported by `rent-paid` only (no `stat` event). Other cash changes emit `stat` (zero deltas are skipped; `delta` is the clamped, actual change).
- `weeksLeft` ticks at week end after passives apply; an item with `lastsWeeks: n` bought in week w has it for n−1 further week ends.
- Flags: `setFlag weeks: n` set while planning in week w holds through the end of week `w + n − 1`; set by a week-end effect (deal settlement, world/personal/housing events) it counts from the next week and holds through `w + n`. `value: false` clears.
- `idleWeeks`: a shift resets it; a week where the job's location is closed is excused (neither counts nor resets).
- Catch-up (v0.3.2, replaces underdog): see contract §Catch-up. `catch-up` is emitted even when credits are 0 and nothing could be nudged; the credit top-up never removes credits above the cap; nudges of conditions inside `any` are candidates too.
- Head start: granted by `grantHeadStart` right after a seat's goals are set; events of bot seats set inside `createGame` are dropped (state keeps the grant). A free credit is spent only on a first class with `cost > 0`.
- `normalize(state, content)` (exported) fills `freeClasses` and the new config keys for pre-v0.3.2 states; `deserialize`, `apply` and `previewPlan` call it.
- A player with no kept goals can never win by goals. Winners are checked before underdog; `game-won` is emitted before `week-summary`.
- Burnout event (step 13) fires after the underdog bonus when "vibes < threshold" differs from this week's `burnout`; next week start then sets the flag.
- Deals: ids are unique among this week's deals only (deals clear at week start); the contract now says so. An accepted deal moves to the end of `pending.deals`, which is how acceptance order is kept. Lapsed deals emit no event (the contract has none). Bot seats can propose and answer deals: `propose-deal`/`answer-deal` only check that `p` is seated, so drivers send them for bots (`dealMoves`/`dealPass` in `@hustle/bots`; v0.3.3, no engine change). An unanswered deal still lapses.
- `answer-deal` accept limit (2 accepted per party) counts `accepted` deals this week for either party.
- Sequential mode: a seat may submit only when every earlier seat in priority order has played or is a bot seat (bot seats ahead of it are auto-played with `botPlan`); no re-submit; `close-week` botts the rest in priority order.
- `set-bot` during the goal draft gives that seat `botGoals` at once and may start week 1. Seats that are bots at `createGame` get goals immediately.
- `pick-goals` is accepted once per seat.
- `apply` on a rejected command returns the very same state object.

## Additions beyond the contract (all additive)
- `action` events carry optional `arg` (the job/course/item/gig/asset id); `goal-met.goal` is optional so `eventsFor` can strip it.
- `StepPreview.at` (where the player stands after the step) and `PlanPreview.{valid,hoursUsed,hoursLeft,cashAfter}`; `rolls` are odds (`{weight, of, text?}`), never results. Preview skips rolls and `drawEvent`, so `cashAfter` excludes random gains, except that gigs are valued at base pay (100% surge); `PlanPreview.gigPay: 'base'` says so.
- Helpers (`src/helpers.ts`): `replay(opts, log)` (hash after every close-week), `snapshot`/`snapshotToJson`/`snapshotFromJson` (feedback mode: opts + seed + log + full state), `seatsWithoutPlan`, `nextToPlay`, `sequentialSalt`.
- Exports `isPlan`/`isStep` (plan shape check), `rng`, `pct`, `priority`, `netWorth`, `travelHours`.
- `botPlan`/`botGoals` are built in because `close-week` needs them. `botPlan` is one simple autopilot (best job it qualifies for, then shifts) for every level; `packages/bots` should supply real easy/sharp.
- `serialize` is canonical JSON (same bytes as the hash input); `deserialize` only checks `v === 3` and the top-level shape.
- `apply` stores a clone of a submitted plan (never the command's array); a `qty: -0` becomes `0` through that clone.
- `loadContent` deep-freezes content and enforces: ids unique across actions/gigs/courses/interactions, no built-in ids, no `Object.prototype` names, no world `assetPrice` inside a roll.
- Stat conditions with both `gte` and `lte` score 10000 inside the range, the `gte` formula below it, and `10000 − trunc((v − lte) × 10000 / max(1, lte))` (min 0) above it.
- State is cloned with a JSON round trip (no `structuredClone`), so every value must stay plain JSON.

## For the bots and client authors
- Plans are validated by shape only; everything else fails per step. Use `legalSteps(state, p, at, hourUsed)` + `previewPlan` to build plans. Legal steps use *start-of-week* state, so later steps may still fail `broke` after earlier spending; preview shows that.
- `viewFor` drops other players' `offered/goals/met` until `game-over`, and their plans while `phase === 'planning'` (plans are public once the week is closed).
- Test-only random planners live in `test/play.ts` (not exported).
