# STUDIO: production board

> One page, always current. Every agent reads this first. Update it when work starts, finishes or blocks.

**Milestone:** M0 Pre-production
**Director:** Pedro · **Co-Producer:** main Claude session

## In progress

## Awaiting Director review
- Art r2 pixel direction: 384×216 native (5× = 1080p), 54-colour master palette; `docs/art/explorations/pixel-club.png`, `pixel-sprites.png`, `palette.png`, `docs/art/art-direction.md`
- Economy v1: content data + `tools/econ/model.py` + `docs/design/economy.md` (wins in weeks 12–16 by strategy; autopilot never wins)
- Contract amendments v0.2 (bottom of `game-data.md`)
- Writing v1: `docs/writing/voice-guide.md`, `docs/writing/locations.md`, `events.json`, `barks.json`. 
- Contracts v0.1: `docs/contracts/game-data.md`, `docs/contracts/engine-api.md`

## Up next (M0)
- Follow-up (Haiku): convert event flags → `modifiers`; add `tagline`s + location text from `docs/writing/locations.md` into `locations.json`; `van-life` events
| # | Workstream | Task | Depends on | Model |
|---|---|---|---|---|
| ~~1~~ | Design | ✅ draft: Game data contract (locations, jobs, items, events, goal cards) → `docs/contracts/game-data.md` | none | Opus |
| ~~2~~ | Engineering | ✅ draft: Engine API contract (state, actions, events, RNG) → `docs/contracts/engine-api.md` | 1 (draft) | Opus |
| 3 | Design | Economy spreadsheet + core rules one-pager | 1 | Sonnet |
| 4 | Engineering | Monorepo setup (pnpm, TS, Vite, Vitest) + engine skeleton + text-only playable version | 2 | Sonnet |
| 5 | Art | Style exploration: 2D flat vs 3D toon diorama, one location + one character each | asset manifest | Sonnet + gen tools |
| 6 | Audio | Main theme mood board, prompts, cue list contract | location list | Sonnet |
| 7 | Writing | Narrator voice guide (spicy/mild) + 20 sample events | 1 | Sonnet |

## Blocked / waiting on Director
- Art tool test: Retro Diffusion + PixelLab keys saved in the `hustle-town` cloud environment (free tiers: RD 50 credits, PixelLab 40-generation trial). Gemini key not yet set
- Network open questions 2–6 (Q1 answered: room is source of truth) (`docs/network-architecture.md`)
- Claude GitHub App access to private repos (hustle-town, alfamafighterturbo)

## Done
- Initial pitch & plan (`docs/pitch.md`)
- Network architecture proposal (`docs/network-architecture.md`)
