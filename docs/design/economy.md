# Economy v0.1 (Hustle Town)

Data: `packages/content/data/*.json` (not events/barks). Model: `python3 tools/econ/model.py [--mc N] [--hands] [--verbose NAME]`. The model checks data references too. All numbers are tunable knobs.

## Core loops and sinks
- **Work:** a shift is 8h for $10–88/h, plus XP and a vibes cost. Promotions need courses, XP, an outfit and vibes ≥30 (so burnout blocks promotion).
- **Gigs:** anywhere, no travel, $9–18/h, no XP. Safe floor, dead end.
- **Clout:** film and post at Content House (~25 clout/h). Clout unlocks sponsorships ($70/$200/$500) and some jobs.
- **Gamble:** GourdCoin (mean +7%/wk, median −6%/wk) and Stonkr Index (+1.4%/wk).
- **Sinks:** rent, courses, deposits (the $6000 condo deposit is not counted in net worth), outfits (~35% resale), vibes upkeep (club $40, retreat $120), travel (2h/step on a 14-stop ring), sabotage costs.
- **Vibes:** each shift drains 1–6, housing drains or restores each week. Burnout only costs +25% hours, so it is a mild tax. Higher-tier job gates (vibes ≥30) are the real enforcement.

## Progression
| Tier | Wage/h | Jobs (openings) | Gate |
|---|---|---|---|
| 1 | 10–11 | 7 (25) | none |
| 2 | 13–16 | 7 (17) | one cheap course or clout 100, XP 15–20 |
| 3 | 23–27 | 5 (9) | course, XP 50–60, vibes 30, often interview outfit |
| 4 | 35–39 | 6 (10) | 1–2 diplomas, XP 120–140, outfit |
| 5 | 55–57 | 2 (2) | accounting or marketing chain, XP 240–260, power suit / drip |
| 6 | 85–88 | 3 (3) | MBA, finance or data degree, XP 500+, power suit |

Courses (16): cheap certs at their own sites, $40–500, 1–3 classes of 4h. The Polytechnic chain is intro $80 → business $240 → accounting $400 → finance $700 (4 classes), and coding $480 → data $900, and MBA $1400 (5 classes).

| Housing | Rent/wk | Deposit | Vibes/wk |
|---|---|---|---|
| 1 Mom's basement | 0 | 0 | −4 |
| 2 Shared room | 90 | 150 | −1 |
| 3 Studio | 220 | 440 | +3 |
| 4 Van (wildcard pool) | 25 | 1500 | +3 |
| 5 Condo | 160 | 6000 | +7 |

Goals (17, d1–d3): wealth ($5k/$8k/$14k net worth, $2.5k savings), education (8 or 12 courses), career (tier 3, 5, 6), clout (2000/4500/7000), zen, housing (tier 3, 5), plus the odd ones: Bling Thing and Renaissance Slacker. Interactions (6): 4 sabotage, each with a purchasable counter; 2 deals, countered by declining.

## Model results (expected-value prices; the bot plays its own 3 life goals)
| Strategy | Wins wk | Net worth @4/8/12/16/20 | Note |
|---|---|---|---|
| Gig hustler | 12 | 1.6k/3.1k/5.0k/7.0k/9.0k | fast and flat; no hard goals |
| Influencer | 13 | 0.8k/1.9k/4.2k/10.3k/17.1k | posts 23h/wk |
| Career grinder | 16 | 0.6k/1.0k/3.8k/9.8k/20.6k | slow start, late snowball |
| Balanced | 16 | 0.9k/1.8k/2.8k/6.3k/10.9k | |
| Crypto degenerate | 18 (MC: p10 11, p50 16, 58% by 20) | 1.5k/2.8k/6.0k/11.2k/17.7k | high variance |
| Autopilot | never | 2.0k/3.7k/5.5k/7.2k/9.0k | $5k net worth at wk 11; $8k at 18; no third goal |

- **Draft test:** the goal-seeker bot played all 680 three-goal hands. Across all 6188 possible 5-goal offers the best available hand wins at wk 13 (p10 11, p90 16, worst 20), and 96% of deals have a hand winning by wk 16. Single hands: 78% are reachable by wk 20, and nearly all failures have difficulty-sum ≥7 (three hard cards).
- The model has no interference, events or contested jobs. Treat its times as about 2 weeks optimistic, which puts a competent human at wk 13–16.

## Known balance risks
1. **Career snowball:** tier 6 pays ~$2.8k/wk, so grinders reach $20k by wk 20 against $9–17k for others. A long game favours careerists. Lower the T5/T6 wage or push the T6 XP gate up.
2. **Burnout is cheap:** Autopilot at 0 vibes still earns ~$440/wk. Gating on vibes is the only defence.
3. **Gigs have no vibes cost or weekly limit in the schema.** I assumed 3 per gig id per week. Gigs beat tier-1 jobs.
4. **Travel is 15–26% of hours** for job and study players; the ring layout matters more than wages.
5. **Crypto:** its expected value leads at wk 20, but only about half of runs win. Check against real variance.
6. **Zen** (vibes ≥90) is the hardest goal to combine, 63% of hands; tycoon 55%.
7. **Homeowner** is a pure sink (deposit not in net worth).

## Only tunable with the real simulator
Contested job openings (tier 5–6 have 1–2 slots for 4 players), sabotage and counter rates, deal uptake, rotating seat priority, event swings (Writing's magnitudes), asset price correlation, and real bot quality. The seeker bot is a weak stand-in for humans.

## Contract gaps
- No `move-in` housing action; I assumed a built-in at Rent-a-Hovel (2h).
- `GigDef` has no vibes cost, XP or weekly limit.
- Unspecified: savings interest (assumed 1%/wk), trade fees (3%), `startVibes` (60), the unit of `travelDiscount` (I used percent), class limits per week, and whether `apply-job` costs hours (1h).
- No position reset at week start; I assumed positions persist.
- No home equity in `netWorth`.
- A deal's counter is a decline, not an item.
- Whether job `requires` are rechecked every shift. I assume hire time only.
- New event pool id `van-life` for Writing.

## Open questions for the Director
1. Should burnout also cut wages or XP, since +25% hours is easy to ignore?
2. Count condo equity in net worth?
3. Is a ~$2.8k/wk tier-6 snowball acceptable, or should careers plateau?
4. Is 14 locations at 2h/step too slow? Fewer stops or a faster step would help.
5. Are there hard-cap rules on gigs (per week or per app rating)?
