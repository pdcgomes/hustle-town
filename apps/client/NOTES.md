# @hustle/client — M1 text greybox

Vite + React + TS, built to ONE `dist/index.html` (vite-plugin-singlefile; no network requests, system fonts only).
`pnpm --filter @hustle/client build | dev | test | typecheck`. Screenshots (gitignored): `apps/client/screens/`.

## Shape
- `src/session.ts` — the UI state layer (no React): `Session = { opts, log, state, events }`; `play(session, cmd)` = validate + `apply` + auto-close the draft/week once only bots are left; `routeOf(state)` says which screen is next. Sequential hot-seat only; bot seats are set at `createGame` (`bot: 'easy'`).
- `src/planning.ts` — plan-builder candidates from `legalSteps` annotated by `previewPlan`; goal progress per goal via `scores()` on a one-goal clone (no goal maths in the client).
- `src/story.ts` — events → story lines (Txt in the chosen variant, host barks via `e:qualifier` → `e`, one bark per trigger per week). Goal names in `goal-met` are hidden until game over (`eventsFor`).
- `src/refs.ts` — feedback hooks: `data-ref` everywhere, `hitTest(x, y) → string[]` (outermost first), `BUILD_ID` (git sha + UTC date, injected by Vite `define`). Also on `window.__hustle` (`hitTest`, `build`, `state()`, `log()`); the app root has `data-variant` and `data-build`. Comment UI not built.
- Persistence: `snapshotToJson` after every command (localStorage `hustle-town.save.v1`), prefs, and the unsent plan draft; `window.claude.hot.snapshot/ready` wired in `main.tsx`/`App.tsx` (a hot republish resumes the game straight away). Resume rebuilds events with `replay` (falls back to the stored state if the hash differs).
- No `alert/confirm/prompt`; the "replace game?" dialog is inline.

## Engine friction (worked around in the client; engine untouched)
1. `legalSteps` judges against **start-of-week** cash/job, so it never offers "buy it after the shift pays" or "work after applying". The client takes a second pass with a fat wallet, flags steps that `previewPlan` says fail ("can't afford it (yet)"), and synthesises `work-shift` after an `apply-job` in the plan and `deposit` at the predicted cash. Worth an engine option (`legalSteps(..., planSoFar)`).
2. `scores()` only gives totals, so per-goal progress is asked of the engine with a one-goal state clone.
3. `action` events for `work-shift` carry no job id; the story says "clocks in at <place>".
4. All bot levels play the same autopilot until `packages/bots` lands (client uses `'easy'`).

## Not done / next
- Mixed human/bot seat switching mid-game (`set-bot`) has no UI. Deals and sabotage targets are shown (sabotage appears under "Mischief"); deal proposing/answering UI is not built (engine supports it; bots never answer).
- Scoreboard is public stats only; a player's goal progress lives on their own planning screen (Me & goals tab).
