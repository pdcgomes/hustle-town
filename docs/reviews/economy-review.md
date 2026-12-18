# Economy review (balance and fun)

**Verdict: playtest-ready after 5 number changes and 2 rule changes.** Pace is on target and no life goal is broken. Three things need fixing: late wages have no counterweight, burnout does nothing, and doing nothing beats investing until about week 12.

## Decisions for the Director
1. **One life goal per family in a hand** (net worth / education / career / clout). Recommend **yes**: nested goals collapse a hand into one goal (`first-stack + comfortable + tycoon` is just "reach $14k"). Untested; it probably adds about a week to the median win.
2. **Burnout costs pay, not just hours.** Recommend **yes**, modelled as ×2 hours (= half pay): today a 0-vibes autopilot player loses almost nothing.
3. **Underdog catch-up:** the player lowest on goal progress gets +$150 and +10 vibes a week. Recommend **yes**: nothing but gambling lets you come back, and tier 5–6 slots lock out latecomers.

## Proposed number changes
Model results are expected-value and path-dependent (±10%).

| Change | Current → proposed | Effect in model |
|---|---|---|
| T5 / T6 wage | 55–57 / 85–88 → ×0.85 / ×0.77 | Grinder net worth at week 20 $20.6k → $16.3k, level with influencer ($16.2k). Win week unchanged. |
| T3 / T4 wage | 23–27 / 35–39 → ×1.1 | Grinder net worth at week 8 $982 → $1,844. Balanced wins week 16 → 14. Careers now pay back before the game ends. (Combined with the T5/T6 cut: grinder $16.6k at week 20.) |
| `BURNOUT_MULT` | 1.25 → 2.0 | Autopilot net worth at week 20 $9.0k → $5.8k. At 1.5 there is **no change**: it still fits in idle hours. |
| `hoursPerStep` | keep 2 | At 1.5 the grinder reaches $24.5k; at 1 it wins week 13 with $31k. Travel is the career tax, so speeding it up feeds the snowball. |
| `maxWeeks` | 20 → 16 (rank by goals, then net worth) | Worst-case game about 45 → 36 min. |
| `weekTimerSec` | 120 → 120 for weeks 1–3, then 90 | Mid-game about 5 min shorter. |
| Gigs (contract gap) | add `limitPerWeek: 3`, vibes −1 per gig | Cap 3 is already assumed. At cap 2 the hustler never wins; uncapped it wins week 10. Vibes cost untested. |
| Sabotage and deals | `cv-typo-prank` −25 → −60 XP; `noise-complaint` cost 30 → 20; `rent-split` +45 → +70 | Back-of-envelope, not modelled (see below). |

## Answers
**Known risks**
- **Snowball:** the first T6 job arrives at week 15, after the median win (week 13, about 15 with the model's optimism). It bites only in long, slowed games. Each T6 job has one opening and no way to lose it, so one holder owns a slot for good. The wage cut fixes the money; decision 3 fixes the lock-out.
- **Burnout:** income and vibes only interact through promotion gates, which a grind-only player never reaches.
- **Travel:** the size is right. It makes routes a decision and creates meetings for sabotage. The bike ($140, −25%) pays back in about 3 weeks, so it is a day-one auto-buy; check this in playtest.

**Life goals**
- Nothing is trivial. `out-of-the-basement` (week 8) and `micro-famous` (week 5 for an influencer) are the easiest. `bling-thing` is only a $1.7k shopping list, so call it difficulty 1.
- Nothing is impossible. Tycoon is hardest (55% of hands reach it by week 20). `zen-master` or `homeowner` with career or clout goals fails, which is a good tension.
- Degenerate: the nested families (decision 1).

**Fun**
- **Decisions:** career and balanced have 3–4 real forks (study or shift, when to move, outfit timing), then it is routine. The gig hustler is pure autopilot with no vibes tension.
- **Comebacks:** only crypto (week-12 net worth $1.9k–$16k).
- **Sabotage:** `wallet-lift` is the one good attack (+$60 for 3h against −$90 to the target). `slander-post` pays only against influencers. `noise-complaint` and `cv-typo-prank` cost the attacker more than the target loses, so nobody will use them; the buffs above address that. `collab-video` is positive-sum and will be used constantly.

**Pace**
- Median win is week 13 (about 15 realistically). At 120 s plus about 15 s of resolution a week that is about 30 min if every timer runs out, 22–26 min with early "ready" clicks. The p90 game (week 16–18) is 33–38 min.
- `hoursPerWeek` 50 pushes wins to weeks 16–19, so keep 60.
- Add a "repeat last week" macro (about 12–15 clicks a week).

## Only a real playtest will settle
- Whether contested tier 5–6 slots feel like a lock-out.
- Real use of sabotage, and whether the Feed makes it worth the cost.
- Whether a 90 s timer is too tight for new players.
- Whether the gig vibes cost makes the hustler fun or annoying.
