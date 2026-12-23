# Core first: a game that plays like the classic, then our own ideas on top

*Status: direction set by the Director, 2026-12-23. The rules below are a proposal. Not built.*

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
| Goals | Four for everyone: Money, Vibes, Education, Career. All four must hold **at the same moment**, checked at the start of your week. They can be lost again. |
| Length | Quick, Standard and Long set how high the goals are. First guess with 6 classes a course: levels 20, 30 and 50, for about 11, 13 and 16 weeks. |
| Jobs | Experience, reliability, courses and an outfit. Reliability rises with each shift and fades every week. Too low and you're fired. It is also your Career score. |
| Shift, class | 6 hours each. A shift pays 8. Classes are free after the $50 enrolment. |
| Rent | Mum charges. Unpaid rent becomes a debt, taken from half of each shift. No eviction. |
| Food, clothes | Dear enough to plan for: a week's food is about two starter shifts. |
| Weekend | A random line and a small cost between weeks. |
| Help from behind | None in the core. |

**Two places we differ on purpose:** requirements stay visible, and a qualified player gets the job if there's an opening. The Director approved the first; the second is a recommendation.

**Kept as it is:** the town, art, keepers, voices, clock, live turns, bots, online play.

**Switched off for now, not deleted:** goal cards, clout, sabotage, deals, gigs, random events, catch-up bonuses, head starts.

## Order of work
1. The core rules and goals in the engine, and bots that can play them.
2. Balance the three lengths with bot games, including being fired and goals slipping back.
3. Screens: four goal bars, reliability, rent owed, the weekend.
4. The Director plays it. Only then add things back, one at a time, each with a before-and-after trial. First in line: the changing economy, burglary, then sabotage.
