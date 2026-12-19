# Decision log

| Date | Decision | Why |
|---|---|---|
| 2026-12-17 | Original IP in the life-sim genre; working title **Hustle Town** | Avoid remake IP; freedom to expand |
| 2026-12-17 | Browser first (TypeScript); wrap later (Tauri/Capacitor) | Easy to share |
| 2026-12-17 | Tone: Larry-level innuendo; every string has spicy/mild variants for a later setting | Cheap now, expensive to retrofit |
| 2026-12-17 | 2–6 players; online uses simultaneous week planning | Avoid 6-player downtime |
| 2026-12-17 | AI-generated art; explore 2D flat vs 3D toon before locking | Director open to 3D |
| 2026-12-17 | Online: Cloudflare Durable Object room is source of truth (log, ordering, hidden plans); player Host runs the table only; no P2P in v1 | Host migration becomes trivial; $0 to run; see network-architecture.md |
| 2026-12-17 | Studio state lives in repo files (STUDIO.md, decisions, contracts) | Cheapest shared memory across agents/sessions |
| 2026-12-17 | Engine: single `apply(state, cmd)`; integers only; per-stream seeded RNG; simultaneous weeks interleaved by hour with rotating seat priority | Determinism, fairness, one code path for hot-seat/online/bots |
| 2026-12-17 | Art: flat vector 2D rejected; direction is refined chunky VGA-era pixel art (adventure-game craft, original IP); 3D parked | Director: r1 lacked character and charm, felt like generic AI art |
| 2026-12-18 | The Atelier `studio` canvas (`.atelier/hustle-town.canvas.json`) is the production board; a static export is kept as a private artifact for the Claude app | Orchestration-level visibility on Mac (live) and iPad (snapshot), from one source |
| 2026-12-18 | Characters: standard adult 60 px at 384×216, ~3 heads tall; Brad 73 px as a gag; every archetype and shopkeeper gets a 48×51 hand-drawn portrait | Fix the round-2 scale and finish mismatch; approved by the Director |
| 2026-12-18 | Character direction approved (round 3); production pipeline: PixelLab or Retro Diffusion block-in, then snap.py, then hand finish; portraits by hand. Keep refining | Director: general direction is good |
| 2026-12-18 | Visibility: plans and goals hidden, stats visible; room adds a per-week secret to the RNG (delegated) | Stops devtools prediction without a room-side engine |
| 2026-12-18 | Deals negotiated live during planning, settled at week end (delegated) | More social; aligns engine and network docs |
| 2026-12-18 | Sabotage reaches a target anywhere (delegated) | Same place and hour would be blind guessing against hidden plans |
| 2026-12-18 | Terminology: "goal cards" are now **life goals** and event "decks" are now **event pools** (`PoolId`, `pool`, `eventPool`, `goalOffer`, `offered`) | It isn't a card game; the old words suggested one |
| 2026-12-18 | Life goals: each player's 5 are drawn independently, so the same life goal can appear in more than one hand (never twice in one hand); grow the list from 17 to about 30 (delegated) | 17 life goals can't offer 5 each to 6 players; more variety per game |
| 2026-12-18 | Economy 1: one life goal per family in a hand; ladder goals get an optional `family` (wealth, education, career, clout), mixed goals have none (delegated) | Nested goals collapse a hand into one goal |
| 2026-12-18 | Economy 2: burnout costs pay, modelled as ×2 hours per step (delegated) | A 0-vibes autopilot player lost almost nothing |
| 2026-12-18 | Economy 3: underdog catch-up, the player lowest on goal progress gets +$150 and +10 vibes a week (delegated) | Gambling was the only comeback |
| 2026-12-18 | Network 2: no offline/LAN in v1; hot-seat covers local play, P2P stays optional phase P5 (delegated) | Not worth WebRTC complexity now |
| 2026-12-18 | Network 3: hide only plans and life goals; stats stay visible (delegated) | Matches the visibility decision; no server-side engine needed |
| 2026-12-18 | Network 4: rooms persist 30 days after last activity; device-local identity plus the rejoin link, no accounts in v1 (delegated) | Zero sign-up friction; accounts can come later |
| 2026-12-18 | Network 6: week timer 120 s for weeks 1–3, then 90 s; Host can choose untimed (delegated) | Matches the economy review; relaxed games stay possible |
| 2026-12-18 | Life goals: 30 (13 new mixed goals); ladder goals carry an optional `family`; an offer of 5 must contain at least one family-legal set of 3, else redraw (v0.3 will spell this out) | About 1% of random offers had no legal hand |
| 2026-12-18 | Contracts v0.3 accepted as the locked candidate: all must-fixes, decisions and data migration in; validator passes; open points go to playtest | Unblocks M1 |
| 2026-12-18 | Feedback mode: the Director can toggle in-game commenting anywhere; each comment carries hit-tested element refs, coordinates, full state, log and a screenshot. Client gives every element a semantic ref from M1 | Precise fix requests from the iPad without back-and-forth |
| 2026-12-18 | Engine review rulings: deal ids unique per week; week-end flags count from the next week; idle weeks excused (not reset) in closed weeks; burnout checked after the underdog bonus; plans visible once the week closes | Reviewer's readings; simplest consistent rules (contract v0.3.1 wording) |
| 2026-12-18 | Catch-up gives progress, not cash: from week 3 the player furthest behind gets a free class credit (fee waived) plus a small boost toward an unmet goal; amounts tuned by simulator | Cash didn't help beginners (easy 2.5–4.7%); steering toward goals does |
| 2026-12-18 | Hard life goals grant a one-time head start when kept (medium and hard tiers; e.g. cash and a free class), tuned by simulator | All goals count the same, so the slowest five were never kept |
| 2026-12-18 | M2 closed: balance pass 3 meets 'no dominant strategy' (influencer goal keep rate is a bot issue, fixed later) | ~770k simulated games; see docs/design/balance-pass-1.md |
| 2026-12-19 | Sabotage cap: each player may sabotage a given rival at most once a week (blocked attempts count); contracts v0.3.4 | Slander is the best clout per hour in the game; stops a human stacking every prank on the leader. Sim unchanged (bots already spread hits) |
| 2026-12-19 | Cloudflare: existing account (pdcgomes-uk.workers.dev), free plan, separate Worker `hustle-rooms`; revisit the $5 plan when Alfama launches | Alfama is not live yet, so the shared 100k requests/day is plenty; Hustle Town uses ~360 requests a game |
| 2026-12-19 | Art: native resolution 384×216 is locked (integer scaling only) | Settled by the Director; 16:9 with room for HUD and gags |
| 2026-12-19 | Art: fonts are our own in-house glyphs (Velvet 7, Sign 5), extended as needed | No licence questions; matches the mockup |
| 2026-12-19 | Art: mild mode swaps risqué signage through a per-location sign variant (`signs.json` patches over the plate) | One plate per location; mild costs only small patches |
| 2026-12-19 | Art: phone portrait is not a v1 target; landscape, iPad first | 384×216 layout is landscape; portrait would need a second layout |
| 2026-12-19 | M3 P0–P2: room logic is the pure Sequencer in `packages/net`; the room does not run the engine (it holds plans/goals and orders messages); bot seats are engine bots; hot-seat orders commands through a local room; no engine API change (contract stays v0.3.4) | One set of room rules for the Durable Object, hot-seat and the simulated network; v1 stays cheap |
| 2026-12-19 | Room codes are 5 characters, alphabet without 0/O/1/I; join link is `/#/r/CODE` (the Worker redirects `/r/CODE`) | Readable, and works on a static host |
| 2026-12-19 | Adopted from Alfama Fighter's netcode: Origin check before waking the DO, hibernation with per-socket attachments, one alarm set only when it moves, plain-class room host with injected storage/sockets/clock, reconnect backoff and final close codes 4001–4009, 16 KB message cap and token bucket, `Timers` injection. Skipped: WebRTC/TURN/relay, signed device keys and seals (device-local token is enough for v1) | Owner's own proven patterns; v1 has no stakes that justify signatures |
| 2026-12-19 | M3 P3/P4: deals are held by the room and shown only to their two seats until the week closes, then logged (`DealProposed`/`DealAnswered`) before the plans; the Host plays bot seats' deals via `@hustle/bots`; chat is 200 chars, 4 per 10 s, last 40 lines kept with the room; spectators are read-only members, never Host; kick bans the device and turns its seat into a bot; pause is lifted by a Host change; end-game closes the open week then stops; no engine change (contract stays v0.3.4) | Keeps the engine pure and the room dumb; the Host seeing bot-party deals is the only leak, accepted (a bot has no other voice) |
| 2026-12-19 | M3 P4: the Host uploads a verified snapshot every 4 weeks and at game end; the room compacts its log to one snapshot interval; each device keeps its newest verified close locally and can "Re-host this game" from it; room creation is limited to 10 an hour per IP by a small `Limiter` Durable Object (migration v2) | Cheap durability on the free plan; the only deploy-affecting change is the new `Limiter` class and its v2 migration |
| 2026-12-19 | Art batch 1 not approved as final: direction kept, but redo with one fixed camera, locked perspective layouts and an external generator for detail | Director: consistency and perspective problems in the scripted art |
