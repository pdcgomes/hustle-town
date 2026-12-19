# @hustle/client — M1 text greybox

Vite + React + TS, built to ONE `dist/index.html` (vite-plugin-singlefile; no network requests, system fonts only).
`pnpm --filter @hustle/client build | dev | test | typecheck`. Screenshots (gitignored): `apps/client/screens/`.

## Shape
- `src/session.ts` — the UI state layer (no React): `Session = { opts, log, state, events }`; `play(session, cmd)` = validate + `apply` + auto-close the draft/week once only bots are left; `routeOf(state)` says which screen is next. Sequential hot-seat only. Bot seats are **human seats in the engine**; `Session.botLevels` (`{ p2: 'sharp' }`) maps them to `@hustle/bots` levels (Easy/Sharp, default Sharp) and `settle` submits their `pick-goals`/`submit-plan` from `pickGoals`/`planWeek` (in priority order, until a human is due). `routeOf(state, botLevels)`. `handOver`/`takeBack` change the mapping only (a legacy engine-bot seat is freed with `set-bot null`). Saves carry `botLevels` as an extra top-level JSON key; old saves without it keep their engine bots.
- `src/planning.ts` — plan-builder candidates from `legalSteps` annotated by `previewPlan`; goal progress per goal via `scores()` on a one-goal clone (no goal maths in the client).
- `src/story.ts` — events → story lines (Txt in the chosen variant, host barks via `e:qualifier` → `e`, one bark per trigger per week). Goal names in `goal-met` are hidden until game over (`eventsFor`).
- `src/refs.ts` — feedback hooks: `data-ref` everywhere, `hitTest(x, y) → string[]` (outermost first), `BUILD_ID` (git sha + UTC date, injected by Vite `define`). Also on `window.__hustle` (`hitTest`, `build`, `state()`, `log()`); the app root has `data-variant` and `data-build`. Comment UI not built.
- Persistence: `snapshotToJson` after every command (localStorage `hustle-town.save.v1`), prefs, and the unsent plan draft; `window.claude.hot.snapshot/ready` wired in `main.tsx`/`App.tsx` (a hot republish resumes the game straight away). Resume rebuilds events with `replay` (falls back to the stored state if the hash differs).
- No `alert/confirm/prompt`; the "replace game?" dialog is inline.

- v0.3.2: the draft cards show each goal's head start (`data-ref="head-start"`); the plan screen shows free class credits (`line:free-classes`, `tag:free-class`, `$0` classes in the option list); the story tells `catch-up`, `head-start` (told with week 1) and `free-class-used`; the stats grid shows credits (`stat:freeClasses`).

- M2 deals + mischief: `Deals` tab on the plan screen (`screens/Deals.tsx`, logic in `src/deals.ts`): offers for you (accept/decline), make an offer (partner → deal → terms → "Offer it"), your deals this week. Only your own deals are shown. Offers can go to bot seats (they answer at once, `session.botDeals` → `dealPass`) and to humans who haven't played yet (hot-seat moves on once you have). Bots make their offers at week start. Mischief (`Pranks` in `Plan.tsx`, `planning.mischief`) lists every sabotage × victim with hours, trip, fee and "will be blocked" from `previewPlan`; interact steps work from anywhere. Story names deals and settlements. Test: `test/deals.test.tsx`.

## Engine friction (worked around in the client; engine untouched)
1. `legalSteps` judges against **start-of-week** cash/job, so it never offers "buy it after the shift pays" or "work after applying". The client takes a second pass with a fat wallet, flags steps that `previewPlan` says fail ("can't afford it (yet)"), and synthesises `work-shift` after an `apply-job` in the plan and `deposit` at the predicted cash. Worth an engine option (`legalSteps(..., planSoFar)`).
2. `scores()` only gives totals, so per-goal progress is asked of the engine with a one-goal state clone.
3. `action` events for `work-shift` carry no job id; the story says "clocks in at <place>".
4. Bots API: `planWeek` has no way to see the seat's partly-played week, so the client plays a bot's whole plan at its turn; no engine change was needed.

## Not done / next
- Hand-over UI: "Let a bot finish for me" on the plan screen, per-seat hand over/take back under the scoreboard.
- Scoreboard is public stats only; a player's goal progress lives on their own planning screen (Me & goals tab).
- M3 P3 online social (`screens/OnlineSocial.tsx`, `Online.tsx`): Deals tab online (state = `RoomClient.planningState()`, the room's game plus this device's own held deals; offers also show while you wait), table chat (`panel:chat`), Host tools (pause/resume, swap a seat for a bot, make host, kick, end the game after this week, each destructive step behind a confirm), spectator view (`screen:watching`, "Just watch" on the landing), ended-early scoreboard, and "Re-host this game" (`button:rehost-game`, shown when a room is gone but `hustle-town.copy.CODE.v1` holds this device's last verified week). Test: `test/online-social.test.tsx`.
