# Review: Alfama Fighter Turbo's network stack, and what Hustle Town can take

*Read-only review of `/home/user/alfamafighterturbo`, 2026-12-19. All of it is the owner's own code. `THIRD_PARTY_NOTICES.txt` says the game and its servers use no one else's code (esbuild and TypeScript build it, and nothing from npm ships). Nothing needs a licence note.*

## 1. How Alfama's netcode works

- **Hosting.** The static game and a few functions (`api/*`: match, ice, board, player, run, versus) run on Vercel. The tournament room and the relay run on **one Cloudflare Worker, `alfama-cups`**. It has one Durable Object class, `CupRoom`, with a `CUPS` binding. It sits on a `workers.dev` subdomain with no custom domain and uses no Wrangler. `tools/cf_deploy.py` uploads the modules through the Cloudflare API with an API token, and `mise room:deploy` and `room:dry-run` wrap it. There is no `wrangler.toml`.
- **1v1 play (the 2026-10-07 design).** Rollback netcode over a WebRTC DataChannel. A Vercel "matchmaker" (`api/match.js`) holds the offer and answer SDP under a 6-character code, then drops out.
  - Codes use a 31-character alphabet: A–Z and 2–9 without 0, O, 1, I, L (`src/net/code.ts`). The link is `?join=CODE`.
  - ICE servers come from `api/ice.js`. It generates Cloudflare TURN credentials with a 12 h TTL, falls back to STUN only, and allows 30 answers per 10 minutes per IP.
  - Fallback is a WebSocket relay (`worker/cuprelay.js`). It is used when a side has no WebRTC or the channel isn't open after 15 s. Each relay is an object of the same `CupRoom` class named `relay:CODE`, with no storage. The host decides and the guest follows.
- **Rooms (the tournaments design, M13).** `worker/cup.js` routes `wss://…/cup/CODE` to a Durable Object named by the code. It sits in the EU jurisdiction and checks the `Origin` header before waking the object. The room logic is in `worker/cuproom.js`. It is a plain class that is handed `sql()`, `sockets()` and `now()`, so the same code runs in the Durable Object, in a Node dev room (`tools/cups.mjs`) and in the tests.
  - Sockets use the Hibernation API. Each socket's state is kept in its attachment.
  - One alarm drives all timers. The room reports its next deadline and the object calls `setAlarm` only when that deadline moves.
  - A code tried and not found writes no storage.
- **Identity.** There are no accounts. A device makes a WebCrypto ECDSA P-256 key with a non-extractable private half, kept in IndexedDB (`identity.ts`).
  - The room sends `{challenge, nonce}`.
  - The client replies `{hello, key, sig}`, signing the text `AFT1 cup\nCODE\nNONCE`.
  - The key id (a SHA-256 of the public key) is the player.
  - A newer socket for the same key closes the older one with 4002.
  - `sign.js` is a versioned, kind-prefixed text format. A new "kind" line means a new signed meaning.
- **Reconnect.** `src/net/cup.ts` backs off at `[0, 0.5, 1, 2, 4, 5]` s and pings every 15 s. The DO answers `ping` with `pong` through `setWebSocketAutoResponse`, without waking. Close codes 4001–4009 are "final" and don't retry. On rejoin the same hello restores the seat and `catchUp()` resends state. A dropped match is rewritten from the room's persisted log.
- **Framing.** JSON text messages `{t:"…"}` for the lobby and state. Binary frames (a type byte first) carry inputs and relayed peer frames. Limits are 16 KB per message, token buckets, and close 4008 when exceeded. A `PROTOCOL` integer is checked at the hello.
- **Anti-cheat.** There is no server authority over the fight. Both sims run and compare checkpoint hashes every second. Ranked matches add signed "seals", a hash chain of the inputs, signed per second (`seals.ts`, `sign.js`). Requests to Vercel carry a signature header with a 5-minute window. The room takes both players' results and their hashes, and a disagreement replays the match.
- **Tests.** About 70 files with `node --test`, no framework.
  - `test/cups.ts` is a `Harness` that runs the same scenario two ways, against stand-in sockets with a fake clock and against the dev room over real WebSockets.
  - There are stand-in WebRTC (`fake-rtc.ts`) and a simulated lossy link (`simlink.ts`, `net-link.test.ts`).
  - `cup-worker.test.ts` fakes Cloudflare itself.
  - Python tools drive 8 headless Chromes through a whole night (`cupcheck.py`) and check the live deployment (`roomcheck.py`, `icecheck.py`, run in `.github/workflows/live.yml`).

## 2. Verdicts for Hustle Town M3

| M3 piece | Verdict | Take / why |
|---|---|---|
| Transport interface | **Borrow idea** | Alfama's `transport.ts` is a datagram interface for WebRTC. Hustle Town's `Transport` (connect/send/onMessage/onStatus) is better suited. Take `cup.ts`'s injected-timers and injected-socket style (`SocketLike`, `Timers`), which makes the client testable on a fake clock. |
| Pure Sequencer | **Borrow idea** | Alfama's `Cup` takes `sql/sockets/now` and the adapters are thin. Hustle Town's pure `(state, msg, now) → …` is the same idea made stricter. Copy the "room gives `deadline()`, adapter sets one alarm only on change" pattern from `cup.js`'s `settle()`. |
| LocalTransport / SimNetTransport | **Borrow idea** | `test/cups.ts` (two harnesses, one scenario list), `Clock` and seeded `dice()` are the right shape. `simlink.ts` models latency/loss for rollback and doesn't map onto a sequencer, so skip it. |
| DO room + Worker | **Reuse (adapt)** | `worker/cup.js` is about 180 lines and covers most of what Hustle Town needs: Origin check, `idFromName(code)` in a jurisdiction, `acceptWebSocket`, attachments via `wrap()`, one alarm, `deleteAll()` on close, and a 404 JSON summary on plain GET. Copy the file and swap `Cup` for the Sequencer. |
| Room codes and links | **Reuse** | `src/net/code.ts` is about 30 lines: alphabet, `newCode`, `cleanCode`, `joinLink`, `codeFromSearch`. A 6-character code gives 887M. The design's 5-character code gives about 28M, which is still fine for a 30-day room life. |
| Device identity | **Reuse** | `sign.js` (162 lines, WebCrypto, no dependencies, runs in browser, Node and Worker) and `identity.ts`'s `Keep` interface with `indexedKeep` and `memoryKeep`. Drop the player-name and recovery parts. Only the hello challenge, `AFT1 cup`-style, matters. This is the "device-local identity plus rejoin link" decision. |
| Lobby / seats | **Borrow idea** | Seat-by-key-id, "one socket a device, newer wins" (4002), and nickname checks. `names.js` has a Portuguese-aware filter and doesn't suit this game, so skip it. |
| WsTransport + reconnect | **Reuse (adapt)** | `src/net/cup.ts`, roughly lines 150–420. It has backoff, ping/dead timers, a FINAL close-code list, hello-then-catch-up and hidden-tab "away". Strip the tournament types. |
| Week timer | **Reuse idea** | `deadline()`/`tick()` in `cuproom.js` is the model. Server time rides in `welcome.now`, and clients convert deadlines to local time. Take this. |
| Relay fallback / ICE / TURN | **Skip for v1** | WSS over 443 needs neither. Park `api/ice.js` (STUN plus Cloudflare TURN, 12 h TTL, `relay-failed` fallback) and `cuprelay.js` for P5 only. |
| Signing / seals / hash chain | **Skip** | The room's log is the truth. Reuse only the idea of comparing state hashes each week. Alfama compares hashes between peers (`result.hash`, `desync`), and Hustle Town's engine already hashes state. |
| Deploy | **Reuse** | `tools/cf_deploy.py`, or plain Wrangler (it is a normal tool on the director's machine). The script's strengths are its dry-run, import walker, migration tag `v1` (`new_sqlite_classes`) and AFT_ORIGINS handling. Python is fine if the repo accepts it. |
| Tests | **Borrow idea** | The dual harness (stand-in vs real sockets), the fake clock, the fake-Cloudflare worker test, a live-check workflow and a "reload a page mid-match" Chromium script. For Playwright, `cupcheck.py` is the closest model. |

## 3. Shared infrastructure and cost

- **Cloudflare account.** Alfama's `vercel.json` shows a Worker at `alfama-cups.pdcgomes-uk.workers.dev`, so the owner already has a Cloudflare account with a `workers.dev` subdomain. `tools/cf_deploy.py` also expects `CLOUDFLARE_API_TOKEN` and optionally `CLOUDFLARE_ACCOUNT_ID` in an untracked `.env.local`.
- **TURN key.** The design says "where the TURN key already is". The key id and API token are Vercel environment variables (`CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_KEY_API_TOKEN`). I did not look at their values. The key belongs to the account and can be reused if Hustle Town ever does P5 WebRTC. Its 1,000 GB/month free tier is shared.
- **Workers free tier.** The 100,000 requests/day limit is **per account**, shared across Workers, so it is shared with Alfama's tournaments and relay. Alfama's relay alone costs about 24,000 requests/hour of play (frames count 20:1). A relay-heavy night could starve Hustle Town on the shared free plan. Options: use a separate account, or pay the $5/month Workers Paid plan, which lifts both. Hustle Town's own load is tiny (about 360 requests for a 6-player game), so this is the only real cost risk.
- **Names.** Pick a new Worker name (for example `hustle-rooms`). Deploying under Alfama's name would replace its live Worker and drop every socket (`cf_deploy.py` warns about this).
- **Vercel.** Hustle Town doesn't need it. Static hosting can be Workers static assets or Pages.
- **Secrets.** `.env.local` is gitignored and not tracked. No tracked file I found holds a token. `tools/vercel_env.py` only sends variables. Nothing printed.

## 4. Pitfalls Alfama hit

1. **Hibernation wakes the object fresh.** All state must be in SQLite or the socket attachment, never in fields. Alfama keeps per-socket token counts in memory only, and `load()` marks seats with no socket as "away" because a hibernated room may miss closes.
2. **`setTimeout` in a DO keeps it awake and billed.** Use one `setAlarm`, written only when the deadline changes (each call is a row written). After `deleteAll()` the alarm goes too (compat date 2026-02-24+). Set `compatibility_date` deliberately.
3. **Replace-on-upload.** An upload replaces bindings and closes every socket, so clients must auto-reconnect. Every upload must repeat `AFT_ORIGINS` or the Worker locks out its own origins.
4. **Node timer overflow.** The dev room's `setTimeout` fires after 1 ms for delays over about 24.8 days. A 30-day room expiry ticked every millisecond. Clamp the delay and re-arm it. This matters for Hustle Town's "30 days after last activity".
5. **Ghost rooms.** A mistyped code woke an object. Create the tables only on an explicit "make" and write nothing on probing. Check `Origin` in the Worker before waking the DO.
6. **Reload races.** Duplicate sockets for one device (page reload before the old close): newest wins, old gets a final close code, and the client must not retry on final codes. A rematch/"other fighters" crossing desynced two peers until messages named the match they follow. Hustle Town's equivalent is to number or epoch every message.
7. **Backgrounded tabs.** Calls waited on an "away" flag set from the page's visibility, with a 30 s grace period and the host's walkover at 2 minutes. Take this for the week timer.
8. **Browsers and the TURN endpoint.** TURN on port 53 is blocked by browsers, so drop it from the credential list. Credentials must outlive the longest connection (12 h). A relay can fail silently, so `ice.js` returns STUN with an `error` field rather than throwing.
9. **Free-plan blind spots.** The relay's request cost is easy to underestimate, and past the daily cap every request fails until midnight. Add per-socket token buckets and size limits from day one (Alfama uses 16 KB per message and 4008 on overflow).
10. **Slow clients in tests.** The one slow-start incident in the 8-Chrome night was a page loading assets, not the network. Assert on server time and not on wall-clock sleeps. `Clock` and the seeded `dice()` are what made the suite stable.
11. **CSP.** `vercel.json` needs `connect-src wss://<worker>` (and `trusted-types` handling). Hustle Town's static host will need the same entry.
