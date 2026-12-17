# Hustle Town: agent conventions

- Read `STUDIO.md` first. Update it when you start, finish or block a task.
- Record decisions as one line in `docs/decisions.md` (date, decision, why).
- Shared interfaces live in `docs/contracts/`. Don't change one silently: flag it in your report.
- Stack: TypeScript, pnpm workspaces. `packages/engine` is pure and deterministic (no DOM, no Date.now, no Math.random; use the seeded RNG).
- Every player-facing string has `spicy` and `mild` variants.
- Final report to the Co-Producer: ≤150 words + list of files changed. No file dumps.
- Original IP only: no names, characters, art or text from existing games.
