# STUDIO

The production board is the Atelier canvas **`.atelier/hustle-town.canvas.json`** (`studio` template). Agents read it first; the Co-Producer keeps it current.

- **Live, on the Director's Mac:** Atelier shows the canvas from this folder (`atelier open`).
- **Anywhere else (Claude app, iPad):** a static copy is kept as the private artifact "Hustle Town studio board" (slug `95d7a3d2-750c-41ce-a25c-b85c81c0cbdc`). After board changes at a checkpoint, rebuild and republish it:
  `ATELIER_DIR=<atelier checkout> node tools/canvas/export.mjs .atelier/hustle-town.canvas.json dist/canvas/index.html`
  Its buttons (Done / Skip / Ask the agent / start / tell) post a "[board]" comment to the artifact via `tools/canvas/bridge.ts`, which wakes the Co-Producer session; it acts, folds the answer into the canvas data and republishes.

## Updating the board
- Item `state`: `todo` → `doing` → `you` (waiting on the Director) → `done` (only after review).
- Times come from the clock or git (`date -Iseconds`, `git log --format=%cI`), never guessed.
- Decisions also go in `docs/decisions.md`. Add log entries; never rewrite them.
