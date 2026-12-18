# Balance pass 1 (data only)

Starting point: sim-report-m1 recommendations, then iterated. ~470,000 simulated games in total (final verification: 72,000 on seeds 4–6, 2,000 per scenario per seed; the same suite on seeds 1–3 gave the same results within ±1 week / ±1 pp). `tools/econ/model.py` reads the JSON directly (no number copies) and still runs.

## Targets: before → after
| # | Target | Before | After (seeds 4/5/6) | |
|---|---|---|---|---|
| 1 | 4×sharp win wk p10 / p50, cap % | 7 / 9, 1.6% | 10 / 12, 6.6–7.1% | ✅ |
| 2 | 2p / 6p median | 10 / 8 | 12 / 12 | ✅ |
| 3 | Goal win\|kept ≤1.5× avg (37.5%) | top 40; 7 goals ≤4% | max 37.5 (bling), low end 13–18%; top-brass met sometimes | ✅ (see risks) |
| 3b | Every goal kept ≥15% when offered | 0.7–13% for 8 goals | unchanged (0.6–13.5%) | ❌ bot-bound |
| 4 | Families vs mean (25.0) | wealth 19, career 30 | 25.3 / 25.8 / 25.9 / 25.1 / 21.7 (clout −13%) | ✅ |
| 5 | 2 sharp + 2 easy, easy each ≥8% | 2.0 | 2.5 (1.6 with underdog off); sharp 47.5 vs 48.4 off | ❌ rule needed |
| 6 | Seat fairness (4p, 2p, 6p, sequential) | ±1 | 24.8–25.2; 49.2/50.8; 15.5–17.8; 23.9–26.2 | ✅ |
| 7 | Personas solo, goals by wk 16 | gig 30, infl 93, career 55, bal 62, crypto 16, auto 0 | gig 58–60, infl 95, career 88, bal 52–54, crypto 11–13, auto 0; mean finish wk 14.3–15.1 (crypto 15.9) | ✅ |
| 8 | Burnout | 0.1% of sharp seats | sharp 8% of seats (0.7% seat-weeks), career-grinder 32%, influencer 30%, autopilot 100%, balanced 0.1% | ✅ |
| 9 | Wk13–16 NW gain (4p sharp) | +5.0k | +4.2k. Unbiased check (4×easy, hardly any early wins): +2.1k, steady growth | ◐ |

## Numbers changed (old → new, why)
- **config**: burnoutThreshold 25→35 (grinders now burn, sharp rarely); underdogCash 150→500, underdogVibes 10→20 (measurable help, leader loses ~1 pp).
- **Cheap goals up** (sim: median 9→12): rainy-day 2500→7000; steady-paycheck career 3→4, savings 400→5500; barista savings 300→5000; well-dressed career 3→5; suited-booted career 4→5; gym-rat vibes 75→90; big-brain 8→11 courses; party-animal clout 1000→1800; verified-legend clout 3000→4000; quant-bro NW 4000→7500; full-stack savings 2000→6000; out-of-basement NW 1500→1800; cheap-thrills savings 1000→1500.
- **Traps eased**: tycoon 14000→10000; megastar 7000→4600; comfortable 8000→6000; influencer 4500→4000; professor 12→11; landlord-lite NW 9000→7500; first-stack 5000→4800; owner-condo deposit 6000→2200, equity 4500→3000; hot-tub 2200→1800; tier-6 XP gates dean 520→340, VP 500→330, CHO 540→360.
- **Wages** (late snowball was tier 5–6 at 520 per shift): tier 4 ≈41→30–31, tier 5 48/47→33, tier 6 65–68→38–40; tier 2 ×1.2 (e.g. 15→18), tier 3 ×1.15 (28→32). Keeps the personas viable.
- **Gigs** ×1.255 (14→18 … 89→112): gig-hustler 30%→59%. ×1.26 jumps it to 98% (cliff).
- **Prices/costs** (slow item and course goals): business-admin 240→500, mixology 150→300, trainer-cert 250→600, data-science 900→1200; interview-outfit 120→200, power-suit 450→650, espresso-machine 200→400, gold-chain 900→1750, designer-sunglasses 600→800.
- **assets**: gourd-coin crash 62%→55% (crypto persona 4–8% → 11–13%).
- Tests: engine tests with hard-coded content numbers updated (burnout, goal thresholds, equity, deposit); golden replays regenerated (`UPDATE_GOLDEN=1`; only data-driven command logs and hashes changed).

## Risks
- **Flavor text now stale** (not edited, text is off-limits): rainy-day "2,500", first-stack "Five grand", comfortable "Eight grand", tycoon "Fourteen grand", big-brain "Eight courses", professor "Twelve courses", megastar "Seven thousand", cheap-thrills "a grand", plus docs/design/economy.md.
- Persona results are cliffy (gigs, chain price): small changes swing a persona 40 pp.
- Burnout at 35 hits the easy bot (~89% of seats burn out once, it deliberately idles at vibes 30).
- The week 14+ NW jump in 4×sharp is survivor bias plus the bot's end-game spurt.
- bling-thing sits at the 1.5× limit (37.5%); top-brass is kept <1%, so its win rate is noise.

## Proposed rule/bot changes (not implemented)
1. **Beginner help**: no numbers fix target 5. Even underdog cash 3000 + 40 vibes gives easy only 4.7% (and breaks game length). Underdog should deliver progress, not cash: e.g. from week 3 the lowest-progress player gets a free class credit or +XP toward their unmet goal, or half-price goal items.
2. **Keep rate ≥15%** is decided by the hard-coded `EST` table in `packages/bots/src/levels.ts` (tycoon, megastar, professor, hot-tub, homeowner, landlord, full-stack, top-brass all 22–24 weeks). After this pass they take ~14–25 weeks solo; the table needs re-fitting, then the keep rates re-measured.
3. Easy bot `vmin` 30 is below the new burnout threshold 35; raise to 40 so beginners are not punished by design.
