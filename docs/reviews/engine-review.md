# Engine review: `packages/engine` against engine-api and game-data v0.3

**Verdict: fix the two must-fix items first (both small), then lock.** The core is sound. The RNG (sfc32 = bryc reference; FNV with `Math.imul`/BigInt), the canonical hash (sorted keys, `-0`→`0`), integer math, the loop and its tie-breaks, and the week-end order all match the contract.

I ran a throwaway fuzz (40 games × 400 hostile commands, both modes), then deleted it:
- `apply` never threw.
- Each rejection returned the same state and one event.
- The input was never mutated.
- `deserialize(serialize(prev))` matched the live hash after every command.
- Every number stayed an integer.

Failing demos are in `packages/engine/test/review/engine-review.test.ts`, marked `it.fails`. Flip each to `it` when its bug is fixed.

## Must-fix
1. **Ids that match `Object.prototype` names.** The contract pattern allows `constructor`, `toString`, `valueOf` and `__proto__`, and clients choose their own `playerId`. Results:
   - `constructor` makes `close-week` throw.
   - `toString` puts a function into `pending.plans`, so the live hash ≠ the reloaded hash (desync) and `serialize` emits invalid JSON.
   - In sequential mode such a seat is always "already played".
   - A `__proto__` seat's plan is dropped.
   - Sites: `src/api.ts:140,143,205,216,224,319`, `src/helpers.ts:68`.
   - Fix: use `Object.hasOwn(plans, id)` at each site. In `createGame` (`api.ts:53`), reject ids that are off-pattern, satisfy `id in Object.prototype`, or equal `'spectator'`.
2. **`submit-plan` stores the command's array by reference** (`api.ts:200,207`). A UI that keeps editing its array changes state with nothing in the log. Fix: `clone(cmd.plan)`.

## Should-fix
- **`viewFor` hides plans until game-over** (`api.ts:319`). The contract says "until WeekClosed". Hide them only while `phase === 'planning'`.
- **World `assetPrice` applies only through targets** (`resolve.ts:82`). With no eligible target there is no move. Inside a `roll` on an `all` event it moves once per distinct outcome. Fix: apply it once before targeting, and have the loader forbid it in world rolls. Latent today.
- **Deep-freeze content in `loadContent`.** Events and previews hand out references to content `Txt` objects. A client mutating one changes `rulesetHash` and leaves the `ixOf` cache stale.
- **The loader should require ids to be unique across actions, gigs, courses and interactions, and forbid built-in ids**, because they all share the `used` counters.
- **Normalise `qty: -0`** (`JSON.parse('-0')`) in `isStep`.

## Test gaps
- Prototype ids.
- Mid-week snapshot equivalence (golden tests hash only at close).
- Aliasing between commands and state.

## NOTES.md readings I disagree with
- **"Ids may not contain `|`"**: not enough; see must-fix 1.
- **Deal ids unique per week**: the contract says "in the game". Pick one; I recommend changing the contract to per week.
- **Flags hold through `w+n−1`**: right during planning. A `weeks: 1` flag set by a week-end event (steps 8–9) expires at step 10 of the same week end, so no planning phase sees it. Count week-end flags from the next week. Latent.
- **Preview "excludes random gains"**: false for gigs, which assume 100% surge.
- **Plans hidden until game-over**: see should-fix.

All other readings accepted.

## Contract clarifications (wording only)
1. RNG slots: say that `asset` uses the player slot. Add a `deal` purpose, or document `weekend`/`deal:<id>`.
2. A wrong-shape plan is **rejected** and the previous plan stands; it does not "count as missing". Define `botted[]` as the seats the engine botted, because the room can't compute it without interpreting commands.
3. The burnout event (step 10) comes before the underdog vibes (step 12), so it can announce a burnout that never happens. Move the check after step 12.
4. With `requires`, `richest`/`poorest` means the richest *eligible* player.
5. Reserve `spectator` and the prototype names as PlayerIds. Hash keys sort in UTF-16 code-unit order.
6. `idleWeeks` in a closed week: the body says reset, but open point 3 says "excused". Pick one.
7. The salt is lowercase hex.
8. Ids sharing `used` must be unique across types.
9. Scoring for a stat condition with both `gte` and `lte` is undefined.
