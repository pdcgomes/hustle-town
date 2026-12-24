# Core first: a game that plays like the classic, then our own ideas on top

*Status: direction set by the Director, 2026-12-23. Built the same day on the `core-first` branch; waiting for the Director to play it.*

**Direction (Director):** start from a well balanced game that plays like the original, then add new things. Goals don't stay met. You can be fired.

## What the trials say
**1. The original's core rules on their own** (`node tools/sim/bin/core-model.mjs`; our own model of the rules, one player, 400 to 600 games a row). "Good" plans ahead. "Casual" dithers, sometimes forgets to eat and doesn't save for rent.

| Classes per course | Goal level (all four) | Good play, typical weeks | Casual |
|---|---|---|---|
| 10 (original) | 50 (original default) | 21 | 25 |
| 10 | 20 | 13 | 15 |
| 6 | 20 | 11 | 12 |
| 6 | 30 | 13 | 15 |
| 6 | 50 | 16 | 19 |

- Good play with 10 classes at level 50 has about $500 in hand in weeks 4 to 12. Casual play has about $200 to $300 and pays rent late at some point in more than 8 games of 10.
- Hiring luck turned good players away about three times a game. Removing it shortens a game by about a week and changes little else.
- Limits: happiness and the economy are simplified, there are no burglaries, crashes, shares or loans, and the bots study first and save last, so money is always the last goal. They also always work enough to stay hired, so these runs don't test being fired.

**2. The original's prices in today's game** (dollar amounts x2.5, because our starter wage is 2.5 times theirs; 160 games a row, four sharp bots).

| Added one at a time | Standard, mean weeks with no limit | Standard games that hit the 16-week limit |
|---|---|---|
| Today | 11.9 | 1% |
| + their rent, unpaid rent docked from pay | 14.3 | 14% |
| + their food and clothes | 18.2 | 68% |
| + their courses (10 classes of 6 hours, no fee per class) | 26.5 | 97% |

So their prices can't be dropped into today's goals. The goals, lengths and prices have to be set together.

## The core
| | Rule |
|---|---|
| Goals | Four for everyone: Money, Happiness (`vibes` in the code), Education, Career. All four must hold **at the same moment**, checked at the start of your week. They can be lost again. |
| Length | Quick, Standard and Long set how high the goals are. See the table below. A week limit stays only as a backstop (20, 24 and 30 weeks). |
| Jobs | Experience, reliability, courses and an outfit. Reliability rises with each shift and fades every week. Too low and you're fired. It is also your Career score. |
| Shift, class | 6 hours each. A shift pays 8. Six classes a course, free after the $125 enrolment. |
| Rent | Mum charges. It is taken every week from cash, then savings. What's missing becomes a debt with a $10 fee, taken from half of each shift. No eviction. |
| Food, clothes | Dear enough to plan for: a week's food is about two starter shifts. |
| Weekend | A random line and a small cost (sometimes happiness) between weeks. |
| Travel, applying | 1 hour a stop (was 2). Applying for a job takes 4 hours. |
| Stuck in a rut | Extra happiness lost each week: −2 at Mum's from your 4th week there (on top of −1), −1 in the same bottom job from the 4th week, −1 for each week of takeaway in a row after the first. Moving out, a better job or groceries in a fridge end it. |
| Running on empty | Burnout is off. Very low happiness can end at the doctor's instead. |
| Coins | Still here and count as money. The two wild ones now average about break-even (they used to gain about 8% a week). |
| Help from behind | None in the core. |

**Two places we differ on purpose:** requirements stay visible, and a qualified player gets the job if there's an opening. The Director approved both.

**Kept as it is:** the town, art, keepers, voices, clock, live turns, bots, online play.

**Switched off for now, not deleted:** goal cards, clout, sabotage, deals, gigs, random events, catch-up bonuses, head starts.

## The three lengths, as built
Every number is in `packages/content/data/core.json` and `src/lengths.ts`. Weeks: fast, typical and slow games (40 games each, four sharp bots, `node tools/sim/bin/core.mjs`).

| | Money | Happiness | Courses | Reliability | Weeks |
|---|---|---|---|---|---|
| Quick | $4,500 | 30 | 3 | 30 | 10 / 10 / 10 |
| Standard | $7,000 | 40 | 4 | 40 | 12 / 12 / 12 |
| Long | $11,000 | 50 | 6 | 50 | 14 / 14 / 15 |

- 2026-12-24, with the rut rules (100 games each): everyone starts with 25 happiness (was 20) and the mini-fridge costs $400 (was $600), so there is a way out of the takeaway rut. Good bots now move out of Mum's in nearly every game (Quick: never before, 99% now, around week 8). Four easy bots finish Standard in about 17 weeks. A flat version of the same penalties from week 1 was tried and dropped: it slowed Standard by 4 weeks and 93% of easy games ran out of time.
- No game hit the week limit. Good play has about $400 in week 4.
- Money and happiness are the last goals to land. A goal is lost at some point in 10% of Quick seats and about 1% of the longer games.
- **Weak spots:** no bot is ever fired (they always work enough), so that is only covered by a unit test. An easy bot never beats a sharp one in Standard. Every sharp bot starts on the same shelf job and most go through the bank.

## Order of work
1. Done: the core rules and goals in the engine, and bots that can play them.
2. Done, first pass: balance the three lengths with bot games.
3. Done: screens for the four goals, reliability, rent owed and the weekend.
4. The Director plays it. Only then add things back, one at a time, each with a before-and-after trial. First in line: the changing economy, burglary, then sabotage.
