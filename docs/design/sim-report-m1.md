# Sim report M1 (bots + simulator)

`pnpm sim -- --games 2000 --players 4 --seats sharp,sharp,easy,easy --seed 1 [--rotate] [--json] [--config k=v] [--sequential]`. 4 vCPU sandbox, 4 workers: **150–235 games/s** (4×sharp), about 100–200 with easy or persona seats, noisy box. The engine's whole-state JSON clone is ~35% of the time. Bots never propose deals or sabotage, so those are unsimulated.

## Results
**(a) 2000 × 4 sharp.** Win week p10/p50/p90 = **7/9/12**; 1.6% reach week 16; 99.8% win on goals. Seat position is fair (24.5/25.6/24.9/25.1%). Burnout ~0%. Average net worth: wk4 1.1k, wk8 2.9k, wk12 5.4k, wk16 11.2k (a late snowball: +5k in the last 3 weeks).

**(b) 2 sharp + 2 easy (rotated).** Sharp 48% each, easy 2% each (96% of wins). 11% of games reach the cap.

**(c) Persona vs 3 sharp:** all ≤1.3% win rate (balanced 0.6, career 0.5, influencer 0.2, others ≈0). Personas play a fixed hand; goal-seeking wins.

**Model comparison** (persona alone, offered all goals so it can play its model hand; model win week in brackets): influencer p50 14, 93% by goals (13); balanced 16, 62% (14); gig-hustler 16, 30% (15); career-grinder 16, 55% (16); crypto 15% by goals (never); autopilot never (never). Ordering matches the model; personas run 0–2 weeks slower (no housing or late-item timing tweaks).

## Findings
- **The game ends too soon with four competent players.** Median win week 9 against a design target of 13–16. Partly order statistics (best of four offers; solo sharp p50 is 14), mostly cheap goals.
- **Dominant goals** (win % when kept): steady-paycheck 40, well-dressed 40, barista-baron 37, suited-booted 37, micro-famous 32. Sharp keeps them 93–100% of the time.
- **Near-unwinnable:** top-brass 0 (kept 0.7%), homeowner 1, landlord-lite 2, tycoon 3, megastar 4, professor 7, hot-tub 5. Bots drop them (kept 1–13% when offered), so they are traps for humans. **comfortable** (8k, d2) is oddly hard: kept 52%, met 12%, while first-stack (5k) is met 36%.
- **Families** (win % when kept): career 30, none 26.5, education 21, clout 21, wealth 19. Wealth is the weakest.
- **Underdog is nearly inert.** With it off, game length is unchanged (p50 9) and easy's win share goes 2.0% → 1.3% (sharp 48 → 48.7). Recipients win less (21% vs 33%) only because they are behind.
- **Burnout never bites** a goal-directed bot (0.1% of seats).
- **Gig floor:** a gig-only hustler reaches ~8k net worth by week 16 (autopilot 4.6k).
- No engine bugs found. Sequential mode runs too.

## Recommended changes (not applied)
1. Raise cheap goals: steady-paycheck savings 400 → 1000; barista-baron savings 300 → 800; well-dressed career ≥3 → ≥4; suited-booted career 4 → 5; rainy-day-fund 2500 → 3000.
2. Make the traps reachable: tycoon 14000 → 11000, megastar 7000 → 5500, homeowner deposit 6000 → 4500, top-brass tier-6 XP gate −20%, and comfortable to 7000.
3. Underdog: `underdogCash` 150 → 300, `underdogVibes` 10 → 15; re-run with `--config`.
4. Burnout: `burnoutThreshold` 25 → 35, or accept that it is a tutorial-level hazard.
5. Re-run, aiming for a 4×sharp median win week of 12–13.
