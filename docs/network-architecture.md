# Hustle Town: Network Architecture Proposal

*Networking specialist, draft v1, 2026-12-17*


> **Live turns (2026-12-22) replace hidden weekly plans.** Where this document says plans are hidden until the week closes, read: every move is live. A client sends `act {week, n, step}`; the room appends `Acted {week, p, n, step, salt}` with a fresh salt and everyone sees it at once, in the order the room heard them (first come, first served). `submitPlan` with an empty plan ends your week. Only bots' weeks are still worked out at the close, and only life goals (and deals, to outsiders) stay hidden. A seat that moved but ran out of time keeps its week; an untouched seat gets the autopilot. Weeks are timed at 180 s for the first three, then 150 s. Each move is one message in and about two stored rows, so a six-player Standard game is roughly 2,500 rows of the free plan's 100,000 a day. The per-connection limit is a burst of 300 messages, then 20 a second (it was 40 and 8, which a busy week could trip, and tripping it is final).

## Recommendation

Build online play on a **thin Cloudflare Durable Object (DO) "room"**. The room is a sequencer and relay: it orders messages into an append-only action log, stores the log, keeps hidden plans hidden, and runs the week timer. Every client runs the deterministic engine over that log (deterministic lockstep). One player is the **Host**, with admin authority: game settings, kicks, pausing, extending the timer and approving late joiners. If the Host drops, the room **promotes the next seat deterministically**. Because no game state lives with the Host, nothing has to be recovered. Skip WebRTC for v1. Our traffic is a few kilobytes per week, so peer-to-peer saves nothing, and host migration over a mesh is the hardest and buggiest part of this whole design. A room over WebSockets avoids that work, gets past every NAT without TURN, and gives us hidden plans and resumable games without extra effort. Expected cost is **$0/month** on Cloudflare's free tier for friend-group usage, or $5/month on Workers Paid if the game takes off. Every transport sits behind one `Transport` interface, so hot-seat, the simulated test network, online play and an optional later WebRTC mode share one code path.

## 1. Options compared

| | 1. WebRTC + host authority (DO signalling, TURN fallback) | 2. Serverless signalling (Trystero) | 3. DO room relay + log (recommended) |
|---|---|---|---|
| Servers we run | Worker + DO for signalling, TURN key | None | Worker + DO |
| NAT problems | Yes. Some peers need TURN | Yes. TURN must be configured separately | None (WSS on port 443) |
| Host migration | Hard: mesh, re-election, rebuilding the log, split-brain | Hard, and no neutral party to break ties | Easy: the room holds the log and picks the next Host |
| Hidden plans | Host sees all plans unless we add commit–reveal | Same as option 1 | Hidden by construction |
| Persistence / resume | Peers only | Peers only | Room + peers |
| Failure modes | ICE failures, TURN cost, many edge cases | Public relays rate-limit, disappear or change | A Cloudflare outage (rare). Mitigated by local logs |
| Cost | ~$0 (TURN 1,000 GB/month free) | $0 | ~$0 |

**Option 1** is a good fit for real-time games such as Alfama Fighter, and much heavier than a turn-based game needs. We would build a TURN credential endpoint, a mesh, heartbeats, election and log reconciliation. The data moved stays tiny either way.

**Option 2 (Trystero)** is active. The README now carries a 0.27 upgrade guide and lists Nostr, MQTT, BitTorrent, Supabase and Firebase strategies, plus a self-hostable `ws-relay` ([github.com/dmotz/trystero](https://github.com/dmotz/trystero)). Downstream projects still pick up fixes for P2P connection failures in 2026 ([obsidian-livesync 0.25.68 notes](https://newreleases.io/project/github/vrtmrz/obsidian-livesync/release/0.25.68)). Honest risks:
- It is pre-1.0 and maintained mostly by one person.
- Its default signalling runs on third-party public relays and brokers that we don't control, with no SLA. They can rate-limit, go offline or change.
- It still needs TURN for strict NATs, which brings back a credentials server.
- Nothing is persisted, so resuming a game depends on peers.

It is fine for a game-jam prototype. I don't recommend it for a game we want to share with confidence.

**Option 3** is the simpler and more robust choice, and I recommend it. It keeps the director's "player authority" where it matters to people, a Host who runs the table. The job that makes host migration painful, owning the canonical state, moves to a neutral sequencer that never drops.

## 2. Topology

```
            ┌───────────────────────────── Cloudflare ─────────────────────────────┐
Browser A ──┤ WSS ─┐                                                              │
(Host)      │      │   Worker (router, /api/room, static assets)                  │
Browser B ──┤ WSS ─┼──▶ Durable Object "room:7KQ2M"                               │
Browser C ──┤ WSS ─┘      • sequencer (seq numbers)  • SQLite: log, snapshots      │
Spectator ──┤ WSS (read-only)   • alarm: week deadline  • seat/presence table     │
            └──────────────────────────────────────────────────────────────────────┘
Every browser: engine + full log copy + snapshots in IndexedDB
```

This is a star with the room at the centre. A star of 6 sockets on the WebSocket Hibernation API is cheap: an idle room costs no duration charges ([DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing)).

## 3. Signalling, NAT traversal and TURN

- **v1:** there is no signalling layer, because clients connect directly over `wss://` on port 443. That works on corporate, hotel and mobile networks where WebRTC often needs TURN.
- **Later (optional P2P/LAN mode):** the same DO relays SDP/ICE messages. For TURN we would use Cloudflare Realtime TURN. STUN at `stun.cloudflare.com` is free. TURN is free for the first 1,000 GB/month, shared with the SFU, then $0.05/GB on egress ([Realtime pricing](https://developers.cloudflare.com/realtime/pricing/), [TURN FAQ](https://developers.cloudflare.com/realtime/turn/faq/)).
- **TURN credentials:** the long-lived TURN key stays a Worker secret. An authenticated room member calls `POST /api/ice`. The Worker calls `rtc.live.cloudflare.com/v1/turn/keys/{id}/credentials/generate-ice-servers` with a short TTL (for example 2 h) and returns `iceServers` ([docs](https://developers.cloudflare.com/calls/turn/generate-credentials)). We rate-limit per room. The credentials expire on their own, and Cloudflare supports revoking them.

## 4. Join flow

```mermaid
sequenceDiagram
  participant A as Alice (creator)
  participant W as Worker
  participant R as Room DO
  participant B as Bob
  A->>W: POST /api/room {name}
  W->>R: init(code=7KQ2M, hostSeat=0)
  W-->>A: {code, link: hustle.town/r/7KQ2M}
  A->>R: WSS hello{playerId, token}
  B->>R: WSS hello{playerId, token} (opened link)
  R-->>B: welcome{seats, logTail, snapshot?}
  B->>R: claimSeat(2, avatar)
  A->>R: startGame{config}  (Host only)
  R-->>All: GameStarted{seed, engineVersion, config} (seq n)
```

- **Room codes:** 5 characters from an alphabet without look-alike characters (no 0/O or 1/I). The link `/r/CODE` opens the lobby directly.
- **Identity:** the first visit generates a random `playerId` and a secret `token`, stored in localStorage. Accounts aren't needed. The room binds a seat to its `playerId`, and the token proves ownership on reconnect.
- **Lobby:** up to 6 seats, each human or bot. Ready flags. The Host sets rules and the length of the week timer.
- **Spectators** (optional, cheap): read-only sockets. They receive the sequenced log, but never plans before the week closes, and they cannot submit.
- **Late join:** before the game starts, anyone can join. After it starts, a newcomer can take over a **bot seat** with Host approval. They receive the latest snapshot plus the log tail.
- **Reconnect:** the client sends `resume{lastSeq}` and the room replays the entries after it. If the gap is large, the room sends the latest snapshot plus the tail. A disconnected player's seat runs on the bot and stays reserved for them.

## 5. Authority model and protocol

**Who decides what.** The engine decides the outcome of the game, deterministically on every client. The **room** decides message order and when a week closes. The **Host** makes administrative choices. Nobody owns the game state, so losing anyone loses no state.

**Envelope** (JSON in v1, MessagePack later if needed):

```ts
{ v: 1,                 // protocol version; room rejects unknown majors
  t: "PlanSubmitted",   // message type
  seq?: 4182,           // assigned by room for log entries only
  epoch: 3,             // host epoch (increments on each host change)
  week: 17, from: "p_ab12", ts: 1734450000000, // room clock
  body: {...} }
```

**Log entries**, all sequenced, append-only and stored by the room:
- `GameStarted{seed, engineVersion, rulesetHash, config}`
- `SeatChanged`
- `HostChanged{epoch}`
- `WeekOpened{week, deadline}`
- `PlanSubmitted{week, player, plan}`. The room holds it privately and only appends it to the public log when the week closes.
- `GoalsPicked{player, goals}`. Held privately like plans; appended once every human has picked. `DraftClosed` ends the draft early (timer or Host).
- `DealProposed / DealAnswered{dealId}`
- `WeekClosed{week, salt, submitted[], botted[]}`. `salt` is a fresh random secret for that week's RNG (engine-api §Randomness).
- `StateHash{week, player, hash}`

**Ephemeral messages** are not logged: presence, typing, chat (optionally logged), and the "plan draft saved" indicator.

**Determinism rules:**
- The engine version and ruleset hash are pinned in `GameStarted`. A client on a different build is told to refresh.
- Seeded RNG streams are derived as `rng(seed, salt, week, purpose, player, index)`; the per-week `salt` arrives only in `WeekClosed`, so the public seed can't predict a week while it is being planned.
- No `Date.now()`, no float-order hazards (prefer integer cents), and no reliance on iteration order of unordered collections.

**Desync detection:** after resolving week *w*, each client sends `StateHash{w, H(canonicalSerialize(state))}`. The room compares the hashes. If they disagree, the majority wins. A minority client reloads from a snapshot uploaded by a majority peer and reports telemetry. Because the engine is plain TypeScript, a later phase could run it **inside the DO** as a referee that settles ties. This is cheap, and it is the place to start if desyncs show up in practice.

**Snapshots:** every 4 weeks, and at game end, the Host uploads `Snapshot{week, state, hash}`. The room accepts it only if it matches the majority hash for that week. Log entries before the snapshot can then be compacted, but we keep them for end-of-game replays if storage allows. Every client also keeps its own snapshots plus the log in IndexedDB.

## 6. Simultaneous turns

```
WeekOpened(w, deadline) ─▶ players plan locally (drafts never leave the device)
   ├─ deals: DealProposed / DealAnswered relayed and sequenced immediately
   ├─ PlanSubmitted (each player once; resubmit allowed until close → last wins)
   └─ close when: all seated humans submitted  OR  DO alarm fires at deadline
WeekClosed(w, submitted[], botted[]) + all plans revealed in seq order
   ─▶ every client: resolve(state, plans, deals) → events → replay animation
   ─▶ StateHash(w) ─▶ WeekOpened(w+1) once majority hashes agree (or after 10 s)
```

- **Timer:** the deadline is a room timestamp, stored in a DO alarm. Clients correct for clock skew using the `ts` of the welcome message. The Host can pause or extend the timer, and the room logs the change.
- **No submission:** the player's seat appears in `botted[]`. Every client then computes the same **bot plan** from `(state, rng(seed, salt_w, w, "bot", player))`, so the network carries nothing extra. The bot plays carefully and modestly ("Autopilot Jones"), so an AFK player is not wrecked.
- **Deals:** proposals and answers are sequenced as they happen, and an accepted deal settles at week end. If a deal is unanswered at close, it lapses. Sabotage is part of the hidden plan and resolves inside the week.
- **Mid-week drops:** submissions are already in the room, so a dropped player simply resolves with whatever they submitted, or with a bot plan.

**Cheating threat model (friends, low stakes):**

| Threat | Mitigation |
|---|---|
| Host or player peeks at other plans | The room withholds plans until `WeekClosed`. The Host gets nothing extra |
| Modified client submits an illegal plan | Every client validates plans with the engine. An invalid plan is replaced by the bot plan, deterministically |
| Modified client fakes its state | Hash majority. Optional DO referee later |
| Player reads hidden state, e.g. other players' cash, from memory | Accepted. The engine already holds full state, so hiding it would require server authority. Don't bother |
| Replaying or spoofing as another player | Per-seat token checked by the room |

**Commit–reveal** is not needed while the room is trusted, because it only protects against us. It *is* required in any pure-P2P mode where a player relays plans. In that mode each player sends `H(plan‖salt)` first and reveals after everyone has committed. The format should leave room for it now (an optional `commit` field).

## 7. Host migration

The Host holds no state, so migration is a short protocol:

1. **Detection:** the room sees the Host's socket close or miss heartbeats: a client ping every 10 s, and missing for more than 25 s counts as a drop. A grace window of 20 s allows a reconnect without migration.
2. **Election (deterministic):** the new Host is the connected human seat with the lowest seat index. Ties are impossible. The room appends `HostChanged{epoch+1, seat}`. Every message carries `epoch`, and admin commands with a stale epoch are rejected. That gives a single writer and no split-brain.
3. **Replicated state:** every client already holds the full log plus snapshots, so any of them can act as Host straight away.
4. **Week in progress:** unaffected. Submissions are held in the room and the deadline alarm still fires. A pause that the old Host started is lifted automatically on migration.
5. **Old host returns:** they rejoin as a normal player, catch up through `resume{lastSeq}`, and stay demoted. Not reverting keeps things stable. The new Host can hand the role back with an explicit `TransferHost`.
6. **If every human drops:** the room hibernates. The game stays in SQLite and can be resumed from the link.

**If the room itself is unreachable** (a Cloudflare incident, or our Worker broken by a deploy), every client still holds the log and snapshot. Any player can choose "Re-host this game", which uploads the log to a new room, and the other players' clients check it against their own hashes. This is our disaster recovery, and it covers what peer-to-peer resilience would give us.

**For comparison, migration in a P2P mesh (option 1)** would need:
- a full mesh, with every peer holding the log
- heartbeats on every edge
- an election by lowest seat among the peers that a majority can reach
- an epoch fencing token
- a new host that reconciles logs by taking the longest prefix that a majority agrees on

Re-collecting in-flight submissions also raises a hidden-plan problem: the old host had seen them, and that is why commit–reveal becomes mandatory. Two isolated halves with three players each cannot reach a majority, so the game has to stall. All of this is doable, and it would take weeks of edge-case testing for no benefit to players.

## 8. Persistence and resume

- **Room (DO SQLite):** seats, the log, the latest verified snapshot and the Host epoch. An alarm deletes rooms idle for more than 30 days, and the period is configurable. The Free plan uses SQLite-backed DOs, with 5 GB in total and up to 1 GB per object, which is far more than we need ([DO FAQ](https://developers.cloudflare.com/durable-objects/reference/faq), [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing)).
- **Clients (IndexedDB):** the log, snapshots and room credentials. The home screen has "Continue game" buttons. The same store backs hot-seat saves.
- **Resume later:** open the link, and the room restores the seats. Players who don't come back are played by bots until they return or the Host frees the seat.

## 9. Cost estimate

From the free-tier figures published by Cloudflare: Free plan, DO 100k requests/day, 13,000 GB-s/day duration, 100k rows written/day. Incoming WebSocket messages bill at 20:1, and outgoing messages are free ([pricing](https://developers.cloudflare.com/durable-objects/platform/pricing)). I couldn't load the live pricing page from this sandbox, so figures come from search snapshots. Re-check them before launch.

For one 6-player game of 30 weeks:

| Item | Usage |
|---|---|
| Incoming messages | ~6 players × 30 weeks × ~40 (pings, submits, deals, hashes, chat) ≈ 7,200 → ~360 billed requests, plus ~50 connects |
| Rows written | ~15 per week × 30 ≈ 450, plus snapshots |
| Duration | Hibernation keeps active wall time to a fraction of the session |

On these figures, **~150+ games per day fit in the free tier**. The binding limit is rows written, so drafts are never stored server-side. Static hosting on Workers static assets or Pages is free.

| Scenario | Monthly cost |
|---|---|
| Friends and playtests (<20 games/day) | **$0** |
| Small public release (hundreds of games/day) | **$5** Workers Paid base, and likely within its included usage |
| Optional WebRTC mode with TURN | $0 up to 1,000 GB egress, then $0.05/GB (realistically still $0) |

A custom domain is about $10/year and optional; `*.workers.dev` works at no cost.

## 10. Code structure and testing

```ts
interface Transport {
  connect(room: RoomRef, identity: Identity): Promise<Welcome>;
  send(msg: ClientMsg): void;
  onMessage(cb: (m: ServerMsg) => void): Unsub;
  onStatus(cb: (s: "connecting"|"live"|"reconnecting"|"closed") => void): Unsub;
}
```

- **`Sequencer`:** a pure module, `(roomState, clientMsg, now) -> (roomState', outMsgs[], alarms)`. It is shared by the DO and by the local transports, so the rules for room behaviour exist **once**.
- **Transports:**
  - `LocalTransport` runs the Sequencer in-process, for hot-seat and single-device play.
  - `SimNetTransport` uses the in-process Sequencer with a seeded scheduler. It injects latency (distribution per link), loss, duplication, reordering and partitions, and can kill or revive clients and "crash" the room by reloading it from its persisted state.
  - `WsTransport` connects to the DO.
  - `RtcTransport` is reserved for a later phase.
- **Property tests** (e.g. fast-check over SimNet), which assert that:
  - all live clients have equal state hashes every week
  - no plan is visible before close
  - every week closes by its deadline
  - Host changes always increase the epoch
- **Chaos tests:**
  - kill the Host at every protocol step
  - kill the room mid-week, then rehydrate it from storage
  - drop 30% of packets
  - delay messages by 2 s with jitter
  - reconnect storms
  - a client on the wrong engine version
- **Integration:** `wrangler dev` (Miniflare) together with Playwright, using 6 browser contexts. Network throttling comes from Playwright/CDP. Run one nightly soak game with all-bot seats.

## 11. Phased implementation

1. **P0, foundation:** `Transport` interface, `Sequencer` module, `LocalTransport`, with hot-seat running on them. Canonical serialisation and state hashing in the engine.
2. **P1, simulated network:** `SimNetTransport`, determinism and property tests, bots for missing plans.
3. **P2, online MVP:** Worker + DO room, room codes and links, lobby and seats, `WsTransport`, reconnect and resume, week timer.
4. **P3, social:** deals, sabotage, chat, the Host role and admin commands, Host migration, spectators.
5. **P4, durability:** snapshots and compaction, IndexedDB resume, "Re-host this game" recovery, idle cleanup, rate limits.
6. **P5 (optional):** a DO-side engine referee, a WebRTC P2P/LAN mode using the same DO signalling plus Cloudflare TURN, and commit–reveal for that mode.

## Open questions for the director

1. Are you comfortable with the room, not a player, being the source of truth for message order, given that a player Host still runs the table? This choice removes most of the migration risk.
2. Is offline or LAN play without internet a real need? It is the only strong reason to build WebRTC P2P.
3. Should hidden plans hide only *plans*, or also parts of the state such as cash and inventory? Hiding state means the server runs the engine, which is doable in phase P5.
4. How long should rooms persist: 30 days, or until the game ends? Do you want accounts or cross-device resume, or is device-local identity enough?
5. Which Cloudflare account and domain should we use, and is that the account from the earlier project, which may already have a TURN key?
6. Default week timer length, and should the Host be able to set "untimed" for relaxed games?

### Answers (2026-12-18, delegated to the Co-Producer)
1. Yes: the room is the source of truth for message order.
2. No offline/LAN in v1. Hot-seat covers local play; P2P stays optional phase P5.
3. Hide only plans and life goals. Stats stay visible.
4. Rooms persist 30 days after last activity. Device-local identity plus the rejoin link; no accounts in v1.
5. Existing Cloudflare account, free plan, Worker `hustle-rooms` on `pdcgomes-uk.workers.dev` (Director, 2026-12-19). Custom domain later.
6. Week timer 120 s for weeks 1–3, then 90 s. The Host can choose untimed.
7. **The week report is held** (2026-12-22): after a week closes the room stays in `between` until every online player has sent `ready {week}`, or `readMs` (25 s) after the close, whichever comes first; the planning clock starts only then. A dropped player never holds the others up. An untimed room has no limit: it waits for everyone, or for the Host's `closeWeek`. `RoomView.nextBy` carries the limit. The end of the game is not held.

## 12. As built: M3 P0–P2 (2026-12-19)
- **`packages/net` (`@hustle/net`)**: `protocol.ts` (messages, log entries, `RoomState`), `sequencer.ts` (pure `step(room, input, now, rnd) → {room, out, alarm, wipe}`; `rnd` is the one impure input, fresh entropy for seeds and per-week salts), `transport.ts` (`Transport`, `LocalHub`/`LocalTransport`), `simnet.ts` (`SimNet`), `ws.ts` (`WsTransport`, backoff 0/.5/1/2/4/5 s, final close codes 4001–4009 not retried), `client.ts` (`RoomClient`: hello/resume, liveness, re-sends of plan/goals/hash until the room's view shows them), `replica.ts` (log → engine), `brain.ts` (bot-driven simulated players).
- **The room does not run the engine.** It computes `submitted[]`/`botted[]` itself (it knows who holds a plan), appends held plans only inside the close, and takes the next week's opening from the majority `StateHash`. Bot seats are engine bots (`CreateOpts.players[].bot`); the engine fills them, and any seat without a plan, at `close-week`. An invalid pick or plan is rejected by the engine on every client alike, so `DraftClosed` always follows the picks (bot goals for any seat that has none).
- **Host**: first hello = Host (epoch 1). A Host silent for `deadMs` (25 s) or gone is replaced after `hostGraceMs` (20 s) by the lowest connected seat; admin messages carry the epoch; the old Host returns demoted. One live socket a device: the newest wins (close 4002).
- **Take-over after the start**: the Host may hand a seat to a bot (`SeatChanged`); the seat's owner device takes it back at once, anyone else needs the Host's yes. The engine id of a seat never changes.
- **Hot-seat** keeps the engine's sequential mode but orders every command through a local room (`createLocalRoom`/`localSend`, log entry `Cmd`).
- **Tests**: Sequencer unit tests; SimNet chaos (15% loss, 10% duplication, reordering, partitions, kills, Host drops, room crashes and rehydrate) asserting equal hashes every week, no plan on the wire or in any client before close, every week closed by its deadline, epochs only increasing, AFK seats botted; real WebSocket games through the Worker in workerd, including a Host drop/return and a hibernation eviction.
- **Left**: P3 deals/chat/spectators, P4 snapshots/compaction/"re-host", per-IP create limits.

## 13. As built: M3 P3 social and P4 durability (2026-12-19)
Engine contract unchanged (v0.3.4): deals, sabotage, chat and admin are all room/transport features.
- **Deals.** `{t:'deal', cmd, as?}` carries a `propose-deal` / `answer-deal` command. The room **holds** them (`heldDeals`, max 40 a week, deduped, an answer must follow a held proposal addressed to its sender) and tells only the two seats involved (`deal` push, `deals` resync on ping count mismatch and on welcome). At close they enter the log as `DealProposed` / `DealAnswered` **before** the plans, in arrival order, so every replica applies them identically and the engine's own rules decide validity (`cmd-rejected` otherwise). A device validates against its own `planningState()`, the room's state plus the deals it may see. Bot seats answer and propose through `@hustle/bots` `dealMoves`, driven by `driveBots` on **whoever is Host**; the Host therefore also sees deals that involve a bot seat (accepted: a bot has no one else to speak for it). A new Host asks the room for the held deals on taking over; commands are idempotent.
- **Sabotage** is a plan step; it already travelled hidden with the plan. Tested through the Worker.
- **Admin** (Host, epoch-checked): `kick` (lobby: seat freed; in game: seat to an easy bot; the pid is banned, close code 4005, `denied: kicked`), `setBot` (swap a seat to a bot, also online players), `pause` (clock stops, no auto-close; lifted automatically by a Host change), `setTimed` (untimed), `setLength` (lobby only: quick, standard, long), `endGame` (the open week closes, then `GameEnded`; the engine state stays at week-end, the UI shows the scores), `transferHost`.
- **Host migration** was built in P2 (grace 20 s, lowest connected seated human, epoch+1); P3 adds the gate test (6 real WebSocket clients, Host leaves mid-week for good, game finishes, no week lost or doubled, hashes agree) and keeps spectators out of the election.
- **Chat**: 200 characters, 4 lines per 10 s per person, the last 40 lines kept in the room (they die with it, 30 days after the last activity) and sent on welcome. Spectators may chat (marked).
- **Spectators**: `hello.spectate`: read-only members; no seat, plans or goals (room rejects), never elected Host; they get the same log (plans are public only after close).
- **Snapshots and compaction** (every 4 weeks and at game end): the Host uploads `Snapshot{week, hash, seq, state, started, controllers, seats}`; the room accepts only the week it has verified by majority hash, with the matching hash and the `WeekClosed` seq. It then keeps the log from the previous snapshot onward (`logFrom`) and drops older rows. A device behind `logFrom` gets `snapshot` in `welcome` or `resync` and continues from it (its replica is then not replayable from entry 1). The snapshot is stored under its own key, not in the meta row.
- **Per-IP create limit**: a tiny `Limiter` Durable Object per address, 10 rooms an hour (`CREATE_LIMIT`), 429 with `retry-after`.
- **Re-host this game**: each client keeps its newest verified close in localStorage (`hustle-town.copy.CODE.v1`). If the room is gone, `POST /api/room {rehost, code}` makes a room in the `between` stage of that week (same seats and pids, same code if free). Devices that reconnect report their hashes; the next week opens; a device whose own copy differs from the snapshot shows a warning (`mismatch`). Trust: seats are claimed by device id (first hello binds the token), the same low-stakes model as everywhere else.
- **Left**: nothing from P3/P4 except IndexedDB (localStorage holds the one snapshot; plenty for this size) and idle-room cleanup beyond the existing 30-day alarm.
