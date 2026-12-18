# Feedback mode (Director's in-game comments)

**Status:** requirement. Hooks from M1; the full feature ships with the first real UI (M4), earlier if cheap.

## What it does
At any moment the Director can toggle **feedback mode** (a small floating button, plus a key such as `` ` ``). While it is on, a tap or click doesn't play the game. Instead it drops a pin and opens a comment box. Each comment is sent with enough context for an agent to tell exactly what was meant, without asking:

- **Where:** the screen and native coordinates (384×216 space) and the pin location as a percentage.
- **What:** the hit-tested element chain, for example `screen:location/club > panel:actions > button:action/dance`. This includes the content id it shows (`job:barista`, `event:foam-party`, `bark:game-start#2`) and the `Txt` key plus the variant shown (spicy or mild).
- **When:** the full engine state, the seed and the action log, so the moment can be replayed exactly. It also carries the week, phase, current player, build version and git sha.
- **Picture:** a screenshot of the canvas with the pin drawn on it.
- **Text:** the Director's note, with an optional tag of bug, change, idea or text.

## Where comments go
- **Playtest builds hosted as a private Claude artifact (default):** sent with the artifact comments capability (`sendToClaude` with an anchor). This wakes the Co-Producer session, the same way the studio board's buttons already work. The context goes in a fenced JSON block, and big state is attached by reference.
- **Online builds:** posted to `POST /feedback` on the room server and stored there for agents to read. These builds aren't hosted as artifacts, because artifacts block WebSockets to other hosts.
- **Offline fallback:** queued locally, with a "Copy all" button.

The Co-Producer triages each comment into a fix, a change request or a decision.

## Requirements on the client, from M1
1. Every rendered element carries a stable semantic ref (`data-ref` in the DOM, `ref` on Pixi display objects). The ref names the screen, the component and any content id.
2. A single `hitTest(x, y) → ref chain` works for both the DOM and Pixi layers.
3. The engine state, seed and log can be serialized at any time. This already holds because the engine is pure.
4. A build id is injected at build time.
5. Feedback mode is available in dev and playtest builds and stripped from release builds.
