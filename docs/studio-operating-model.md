# Studio operating model

## Roles
- **Director (Pedro):** vision, taste, final calls.
- **Co-Producer (main session):** owns STUDIO.md, writes briefs, sends out work, reviews summaries and diffs, brings decisions to the Director.
- **Departments (subagents / side sessions):** Design, Engineering, Art, Audio, Writing, QA/Balance.

## Cost rules
1. Cheapest model that can do the job: Opus for orchestration, design and architecture; Sonnet for most implementation and content; Haiku for mechanical work.
2. Reports ≤150 words plus files changed. The Co-Producer reads summaries, not files.
3. Code does the bulk work: balance by headless bot simulation, asset processing by scripts.
4. Small tasks stay inline. Subagents handle self-contained tasks; separate sessions handle long independent workstreams on their own branch.
5. No large agent fan-outs by default; reviews happen at milestones.
6. Work in batches: plan a milestone → send a batch of briefs → one review pass.
7. Generation tools (image, music) have their own credits: iterate a few prompts per style before generating in volume.

## Coordination
Departments work in parallel once the contracts in `docs/contracts/` are locked:
```
Contracts ──┬─> Engine ──> Sim/bots ──> Balance
            │        └──> Client ──> Online
            ├─> Writing
            ├─> Art (style decision + asset manifest)
            └─> Audio (mood + cue list)
```

## Brief template (`docs/briefs/NNN-name.md`)
- **Goal** · **Inputs** (file paths) · **Output** (files) · **Acceptance criteria** · **Model** · **Out of scope**
