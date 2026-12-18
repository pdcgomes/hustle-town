# Contract: Engine API (v0.1, draft)

**Owner:** Engineering. **Consumers:** client, room server (Durable Object), bots, simulator, tests.
Status: **DRAFT, awaiting Director review.** Data shapes come from `game-data.md`. Networking context is in `docs/network-architecture.md`.

## Principles
- `packages/engine` is **pure and deterministic**: the same input always gives the same output. No DOM, I/O, clock or `Math.random`. All state is plain JSON-serialisable data, and all numbers are integers.
- Every change to the game goes through **one function**: `apply(state, command) → { state, events }`. Hot-seat play, online play, bots, replays and tests all drive the game this way.
- **The online room orders commands; it never interprets them** (for v1). Every client runs `apply` on the same ordered log, and `hashState` after each week detects when a client has drifted out of sync.
- **Events** describe what happened, for the UI animations, the week replay, sound cues, narrator lines and the Feed.

## Public API
```ts
// setup
createGame(content: Content, opts: { seed: string; mode: 'simultaneous'|'sequential';
           players: { id: PlayerId; name: string; avatar: Id; bot?: BotLevel }[];
           config?: Partial<Config> }): GameState

// the one state transition
apply(state: GameState, cmd: Command): { state: GameState; events: GameEvent[] }   // throws EngineError on illegal cmd
validate(state: GameState, cmd: Command): EngineError | null

// planning helpers (pure, no state change)
previewPlan(state, player: PlayerId, plan: PlanStep[]): PlanPreview
legalSteps(state, player: PlayerId, at: Id /*location*/, hourUsed: number): PlanStep[]

// views
viewFor(state, player: PlayerId | 'spectator'): PlayerView   // removes hidden info (other players' goals, plans)
scores(state): ScoreLine[]                                   // goal progress per player

// integrity
hashState(state): string            // canonical JSON → FNV-1a 64 (hex)
serialize(state): string; deserialize(s: string): GameState

// bots (used for empty seats, missing plans, the simulator)
botPlan(state, player: PlayerId, level: BotLevel): PlanStep[]
```

## State shape
```ts
interface GameState {
  v: 1; seed: string; mode: 'simultaneous'|'sequential';
  week: number; phase: Phase;
  config: Config;
  players: PlayerState[];            // seat order = array order
  jobs: Record<Id, { filled: PlayerId[] }>;   // shared openings
  assets: Record<Id, { price: number }>;
  world: { event?: Id; flags: Record<Id, number /*expires week*/> };
  pending: { plans: Record<PlayerId, PlanStep[]>; deals: DealOffer[]; goalPicks: Record<PlayerId, Id[]> };
  pools: Record<PoolId, { drawn: Id[] }>;
  winner?: PlayerId[];
}
interface PlayerState {
  id: PlayerId; name: string; avatar: Id; bot?: BotLevel; connected: boolean;
  location: Id; stats: { cash: number; savings: number; vibes: number; clout: number; experience: number };
  job?: Id; housing: Id; items: { id: Id; weeksLeft?: number }[];
  courses: Record<Id, number /*classes done*/>; holdings: Record<Id /*asset*/, number /*units*/>;
  goals: Id[]; flags: Record<Id, number>;
  offered?: Id[];                     // life goals offered at the start (pick 3)
}
type Phase = 'goal-draft' | 'planning' | 'resolving' | 'week-end' | 'game-over';
```
The `resolving` phase exists only while `apply` runs. A saved state is never in it.

## Commands
```ts
type Command =
  | { t: 'pick-goals'; p: PlayerId; goals: Id[] }               // goal-draft
  | { t: 'submit-plan'; p: PlayerId; plan: PlanStep[] }          // planning (hidden until close)
  | { t: 'close-week' }                                          // room timer or last submit → resolution
  | { t: 'answer-deal'; p: PlayerId; deal: string; accept: boolean }   // week-end
  | { t: 'next-week' }                                           // week-end → planning
  | { t: 'set-bot'; p: PlayerId; bot: BotLevel | null }          // player left/rejoined
  | { t: 'set-connected'; p: PlayerId; connected: boolean };

type PlanStep =
  | { do: 'go'; to: Id }                         // explicit travel; also implied before an action elsewhere
  | { do: 'action'; at: Id; action: Id; arg?: Id | number }   // arg: item/job/course/asset id or amount
  | { do: 'interact'; at: Id; interaction: Id; target: PlayerId };
```
**Missing plans:** when `close-week` arrives, any player without a submitted plan gets `botPlan(level: 'autopilot')`. The room only sends `close-week` once every player has submitted or the timer has run out.

## Week resolution (simultaneous mode)
1. **Validate** every plan against the start-of-week state. Steps that aren't allowed or can't be afforded are skipped and produce a `step-failed` event.
2. **Interleave** all plans on one shared clock in hours. Each step gets a start hour from the travel and action hours before it in that player's plan, with Burnout adding to action time.
3. **Execute in start-hour order.** Ties go by **rotating seat priority**: whoever went first last week goes last this week. This decides who gets scarce things such as job openings, apartments and sabotage targets. Cash and requirements are re-checked when the step runs, so earlier steps (yours or a sabotage) can make it fail.
4. **End of week:** rent is paid and housing vibes applied, item weeks tick down, assets move, savings interest is paid, one world event is drawn, flags expire, and deals wait for answers.
5. **Check goals.** If anyone has met all 3 life goals, they win; ties go to the highest net worth. Otherwise, at `maxWeeks` the player with the most goal progress wins.

**Sequential mode (hot-seat):** players take turns submitting in seat order, and each plan resolves immediately (steps 1–3 for that player only). The end-of-week step (4–5) runs after the last player. The engine and commands are the same; only the room or hot-seat controller's ordering differs.

## Randomness
- RNG: `sfc32`, with its state derived per **stream**, not shared globally:
  `rng(seed, week, purpose, playerId?, stepIndex?)` = a hash of those values used as the seed. Purposes include `roll`, `pool`, `asset`, `goals` and `bot`.
- Because no global RNG is shared, the order in which code runs can't change the results. A preview never consumes randomness, and adding a new kind of roll doesn't shift existing ones.
- `previewPlan` shows `roll` outcomes as ranges with odds, never the result. Re-planning therefore can't be used to fish for good rolls.

## Events (for UI, replay, audio, narrator)
```ts
type GameEvent = { week: number; hour?: number; p?: PlayerId } & (
  | { e: 'moved'; from: Id; to: Id }
  | { e: 'action'; action: Id; at: Id }
  | { e: 'rolled'; outcome: number; text: Txt }
  | { e: 'stat'; stat: StatId; delta: number; reason: string }
  | { e: 'item'; item: Id; gained: boolean }
  | { e: 'hired' | 'fired' | 'job-full'; job: Id }
  | { e: 'course-done'; course: Id }
  | { e: 'step-failed'; step: number; why: string }
  | { e: 'burnout'; on: boolean }
  | { e: 'interacted'; interaction: Id; target: PlayerId; blocked?: boolean }
  | { e: 'deal-offered' | 'deal-answered'; deal: string; accept?: boolean }
  | { e: 'world-event'; event: Id }
  | { e: 'asset-moved'; asset: Id; pct: number }
  | { e: 'rent-paid'; amount: number }
  | { e: 'goal-met'; goal: Id }
  | { e: 'week-summary'; netWorth: Record<PlayerId, number> }
  | { e: 'game-won'; winners: PlayerId[] });
```
The audio cue list and narrator lines (`BarkDef.trigger`) refer to the `e` values above.

## Hidden information
- Before `close-week`, the room holds submitted plans and doesn't relay them. Clients only ever see their own plan.
- Each player's life goals are hidden from the others until the game ends. Note that the v1 room doesn't run the engine, so a player's own client technically holds everyone's state. Hiding stats beyond goals and plans would mean running the engine on the room server, which is phase P5 in the network doc.

## Packages
```
packages/engine    pure logic, this contract (depends on content types only)
packages/content   data JSON + zod schemas + loader
packages/bots      botPlan levels: 'autopilot' | 'easy' | 'sharp'
tools/sim          headless N-game runner, outputs balance CSV
apps/client        renderer + UI; talks to engine directly (hot-seat) or via Transport (online)
apps/server        Cloudflare Worker + Durable Object room
```

## Tests (acceptance for M1)
- **Golden replay:** a fixed seed plus a fixed command log always produces the same `hashState` after every week.
- **Property tests:** random legal plans never cause a throw, never leave vibes outside 0–100, and never produce non-integer stats.
- **Fairness:** shuffling the order of players' `submit-plan` commands gives the same result.
