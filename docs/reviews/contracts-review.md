# Contracts review: game-data v0.2 + engine-api v0.1

**Verdict: needs another pass.** The core design is sound, but week resolution and the built-in actions leave the engine guessing, and one modified client can stall every client. After the 9 must-fixes, one short pass to lock.

## Decisions for the Director
1. **Visibility rule:** keep it, plus a per-week salt (must-fix 4).
2. **Deals:** negotiate them live during planning and resolve them at week end. It's more social and needs no extra round; the engine and network docs disagree today.
3. **Sabotage reach:** the target can be anywhere. Requiring the target at the same place and hour is blind guessing against hidden plans.
4. **Life goals with more than 3 players:** allow duplicates across hands. 17 life goals can't offer 5 each to 6 seats, so Writing should reach about 30.

## Must-fix (ranked)
1. **Resolution loop.** Start hours set in advance break on failed steps, mid-week vehicles and Burnout. Replace resolution steps 2–3 with an event loop. Run the next step of the player with the earliest clock; ties go by `priority[k] = seats[(week+k) mod N]`. Effects apply at the step's start hour. A failed step costs 0 hours. Burnout is fixed at week start. Cash and requirements are re-checked when the step runs.
2. **Integer rule.**
   - `pct(x,p) = trunc(x*p/100)`. Only travel and Burnout hours round up.
   - Interest = `floor(savings*bp/10000)`.
   - Asset price = `max(crashFloor, price+pct(price,p))`.
   - A roll is `u32 % totalWeight`, walking outcomes in array order. Add a draw counter `n` to the stream.
3. **`apply` never throws on a logged command.** An invalid command becomes a no-op plus `cmd-rejected`. A plan with the wrong shape is replaced by the bot plan, as the network doc says.
4. **Per-week salt.** The public `GameStarted.seed` lets anyone compute next week's asset moves, world event and plan rolls. Add `salt` to `WeekClosed` and use `rng(seed, salt_w, week, purpose, player?, step?, n)`. Hot-seat derives it from the seed.
5. **Built-in actions table.** Give the location, hours, arg and limit for each built-in, `move-in` included, plus a new `gig` action. Change `PlanStep` to `arg?: Id; qty?: number`, because `trade-asset` needs both an asset and units. A gig is `{action:'gig', arg:gigId}`, usable anywhere.
6. **World modifiers.**
   - Replace `world.event` with `active:{event,until}[]`; multi-week events overlap draws. Modifiers stack additively and apply from week w+1.
   - Add `blockedTags?` and `gigsOff?`. `internet-down` is impossible to express today: post actions exist at 4 other locations, and closing the two locations also shuts 6 jobs.
   - `assetPrice` effects apply **once**, not once per target.
7. **Event pools.**
   - Draws are weighted and without replacement, and the pool reshuffles when empty.
   - `requires` is checked per target.
   - `richest`, `poorest` and `most-clout` ties go by priority.
   - Housing pools need a draw rule, such as `eventChancePct`.
8. **Winning.**
   - netWorth = cash + savings + Σholdings×price + Σresale + equity. Drop "− debts", which double-counts.
   - "Progress" = goals met, then Σ`min(10000, value*10000/threshold)`, then netWorth, then seat.
   - Missing plans use `botPlan(player.bot ?? 'autopilot')`.
9. **Data migration** (see the summary): move the 5 flag events to `modifiers`, add the 4 config keys, and wire up the pools.

## Should-fix
- Say that positions carry over between weeks. One job at a time, and a new hire frees the old slot. `requires` is checked at hire. Define `fired` or drop it.
- Consumables act on purchase. `passive.clout` counts while you hold the item. `travelDiscount` uses the best single vehicle.
- Add a `housingIs` condition: condo owners pass `sleep-in-van`.
- Define what debt does. Spending you choose needs cash ≥ cost.
- Rotate hot-seat turn order. Remove `connected` from GameState, since presence is ephemeral and churns the hash.
- Network: add a hidden `GoalsPicked` log entry, and hash after `close-week`.
- CLAUDE.md requires `mild`, but the contract makes it optional. Align them.
- Merge the `step-failed.why` enum, and define the moon and crash thresholds.

## Visibility rule
Keep it. Hidden plans are the only secrecy that shapes play, and the room enforces them. Stats are public by design. Others' goals and hands leak only to someone in devtools, and friends can infer goals from play anyway. The leak that matters is the public seed. One console snippet turns GourdCoin into a sure thing and lets a player fish rolls offline. Must-fix 4 closes that without a room-side engine.

## Network fit
Mostly clean:
- `PlanSubmitted` maps to `submit-plan`, `WeekClosed` to `close-week` and `SeatChanged` to `set-bot`.
- Reconnecting is a log replay.
- The fairness test makes the order of revealed plans irrelevant.

The gaps are deals (decision 2), the goal-pick entry and throwing on commands (must-fix 3).

## Data validation summary
A Python check over 12 files and 171 records found:
- **Unknown fields:** 0.
- **Missing v0.2 fields:** `tagline` on 14 of 14 locations, and 4 config keys.
- **Dangling ids:** 0 for locations, jobs, items, courses and assets.
- **Event pools:** `van-life` is empty. `personal` (10) and `nightlife` (3) can never be drawn, because no `drawEvent` exists.
- **Flags:** 5 set, 0 read.
- **Non-integers:** 0 stored. 8 gig surge outcomes produce fractional pay, e.g. 22×140%.
- **`Txt` without `spicy`:** 0. Without `mild`: 389. `TODO-writing` text: 104.
- **Flag events not yet on `modifiers`:** 5 of 5, e.g. `rent-up-20`.
- **Other:** 2 bad bark triggers (`asset-moon`, `asset-crash`). 0 of 8 gigs have `vibes`, `xp` or `limitPerWeek`. `owner-condo` has no `equity`.
