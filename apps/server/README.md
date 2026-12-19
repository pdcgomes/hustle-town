# @hustle/server: online rooms (Cloudflare Worker + Durable Object)

One Worker, `hustle-rooms`, with one Durable Object class `Room` (SQLite-backed, hibernating WebSockets, one alarm).
It also serves the built client as static assets. **Not deployed yet.** Nothing here logs in to Cloudflare.

```
POST /api/room        {timing?}   → {code, link}      make a room on a fresh 5-character code
GET  /api/room/CODE               → summary | 404     (a probe for a code that doesn't exist writes nothing)
GET  /ws/CODE  (Upgrade)          → the room's socket (protocol: packages/net/src/protocol.ts)
GET  /r/CODE                      → 302 /#/r/CODE     the join link
```
The room's rules are the pure Sequencer in `packages/net`; `src/roomhost.ts` is the plain class that moves bytes, persists and sets
one alarm (storage, sockets, clock and entropy are injected, so it also runs in tests); `src/index.ts` is the Worker and the DO shell.

## Develop and test locally (no account needed)
```
pnpm --filter @hustle/client build         # the Worker serves apps/client/dist
pnpm --filter @hustle/server dev           # wrangler dev --local on http://localhost:8787
pnpm --filter @hustle/server test          # vitest + @cloudflare/vitest-plugin (Miniflare/workerd), real WebSockets
```
Open `http://localhost:8787`, press **Play online**. A client served from another dev port (`vite`) finds this server on :8787, or pass `?server=URL` once (remembered).
`ALLOW_TEST_TIMING=1` (tests only, set in `wrangler.test.toml`) lets a create request shrink the timers; the production config does not set it.

## Deploy (target decided 2026-12-19: the existing Cloudflare account, free plan, `hustle-rooms.pdcgomes-uk.workers.dev`)
Do this from the Director's machine, not from an agent session.
1. `pnpm install && pnpm --filter @hustle/client build`
2. `pnpm --filter @hustle/server exec wrangler login` (or export `CLOUDFLARE_API_TOKEN` with "Workers Scripts: Edit"; never commit it).
3. Check the name: `wrangler.toml` says `name = "hustle-rooms"`. **Never** reuse Alfama's Worker name (`alfama-cups`): an upload replaces the whole Worker and closes its sockets.
4. First run only: the `[[migrations]] tag = "v1"  new_sqlite_classes = ["Room"]` block creates the SQLite-backed class (the free plan allows only SQLite-backed Durable Objects). Do not edit a shipped tag; add `v2` for later class changes.
5. `pnpm --filter @hustle/server exec wrangler deploy` → prints `https://hustle-rooms.<subdomain>.workers.dev`.
6. Smoke test: `curl -s -X POST https://hustle-rooms.pdcgomes-uk.workers.dev/api/room -d '{}'` returns a code; open the site, **Play online**, create a room, join from a second browser.
7. `ALLOWED_ORIGINS` (a comma-separated list in `[vars]`) is only for a client hosted somewhere else, for example a custom domain later. Every deploy must repeat it, or the Worker locks out its own origins. The Worker's own host and `localhost` are always allowed.
8. Custom domain later: add a route in `wrangler.toml` and put the domain in `ALLOWED_ORIGINS` if the client lives elsewhere.

## Free-plan cost notes
- Cloudflare's free tier is shared by the whole account (100k Worker requests a day, shared with Alfama). A 6-player, 16-week game is a few hundred billed requests (WebSocket messages bill 20:1), plus a ping every 10 s per player, so about 1,000 for a two-hour night. Revisit the $5 plan when Alfama launches.
- Hibernation: idle sockets cost no duration. Pings wake the object briefly; they change nothing stored, so they write no rows (`RoomHost.persist` skips unchanged state).
- Rows written: one per log entry plus one per state change (about 15 a week). Drafts are never stored.
- One alarm is set, and only when the deadline moves (week deadline, host grace, ping window, 30-day expiry). Expiry wipes the room (`deleteAll`).
- Limits in the code: 16 KB a message (close 4008), a token bucket per socket (close 4009), at most 12 members and 6 seats a room.

## Known gaps (P3–P4)
No deals or chat online yet, no spectators, no snapshots or "re-host this game", no per-IP rate limit on room creation, Durable Objects are not pinned to a jurisdiction.
