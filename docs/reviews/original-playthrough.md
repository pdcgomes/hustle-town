# How the original works, and what that means for us

*2026-12-23. Two sessions played in a browser, then the rules read from a public decoding of the game's scripts (version 1.000.060, the same as the one played). This page records rules and numbers in our own words. No text, art, sound or code from the original is in this project, and none should be added.*

"Chance" below is the exact roll in the scripts. Prices and wages are base values: the town's economy moves them up and down.

## Time
- 60 hours a week. Entering a building: 2. Applying: 4. A shift: 6. A class: 6. Resting at home: 6. Walking costs extra, by distance.
- The last action of the week counts even if it doesn't fit. A shift is paid pro rata; a class counts in full.

## Jobs
- A job asks for experience, dependability, up to two degrees and an outfit. The list shows only title and wage.
- **Meeting the requirements isn't enough.** The chance of being hired is 30% plus a third of (experience + dependability + 10 + 8 per degree): 43% on day one. Failing that roll is the "no openings" answer, and that job stays shut to you for the rest of the week. One starter job (burger cook) skips the roll.
- A shift takes 6 hours and pays 8. It adds 1 experience and 1 dependability, up to a cap set by the job and your degrees.
- **Dependability drops 3 every week**, so fewer than three shifts a week means sliding back. Fall 5 below what the job asks and you're fired.
- The career score is built from dependability alone, and is zero without a job.
- A raise is applying again for your own job when the going wage is higher, if you've been dependable enough.
- 37 jobs, $4 to $25 an hour.

## Studying
- $50 (moves with the economy) buys one enrolment, and each course under way or passed uses one. Classes are then free.
- 11 courses, 10 classes each. Dictionary, atlas and encyclopedia together save one class; a computer on top saves another.
- Education score: 9 points a degree, plus 1. A goal of 50 is six degrees.

## Rent
- $325 every four weeks at the cheap home, about $475 at the secure one. The Rent Office opens only in the fourth week (or if you've asked for more time, or work there).
- Asking for more time gives one week. It always works the first time, then 75%, 50% and 25%. After wages have been docked, the next request is refused.
- Unpaid rent becomes a debt at the end of week four. From then on, half of every shift goes to it, plus $2 each time that doesn't reduce the debt. Cash and savings are never touched.
- **There is no eviction and no way to lose the game**, except by someone else winning first.

## Food, health and home
- A week needs a burger, chicken or fries ($65 to $124), or groceries ($55 a week, less in bulk) with a fridge. Drinks don't count.
- Hungry: 20 hours lost and a 25% chance of the doctor. Spoiled groceries: 50%. The doctor takes 10 hours and $30 to $50, or up to $200 if you hold $500 or more.
- Rest fades by 1 a week unless you relax at home. Low rest means more burglaries at the cheap home, and at its lowest, extra doctor's visits.
- Work clothes last 9 to 13 weeks.

## Money and mood
- Money score: $100 in cash, savings and investments, less debts, is 1 point. A goal of 50 is $5,000. Belongings don't count.
- Happiness starts at zero. Being hired, graduating, buying things and resting raise it; hunger, burglary and refusals lower it.
- Each weekend costs $5 to $20, sometimes up to $55, rarely up to $100. Tickets and belongings decide which joke you get.
- The economy drifts all game. From week four a crash can cut pay, cost you the job, or wipe out savings.

## Winning
- All four goals must be met **at the same moment**, checked at the start of your turn. Goals can be lost again.

## Against ours
| | The original | Ours |
|---|---|---|
| Cheapest home, per week | $81: about 2.5 starter shifts | free at Mum's |
| Eating, per week | $65 to $79: 2 or more starter shifts | $9 to $38: under half a shift |
| Unpaid rent | half of each shift until paid | cash goes below zero, nothing else |
| Hired when qualified | a dice roll | always, if there's an opening |
| Requirements | hidden | shown |
| Reliability | fades 3 a week | doesn't exist |
| A course | $50 and 60 hours | $50, then $20 to $135 and 2 hours a module |
| Hunger, doctor's odds and hours | 20 hours, 25% or 50%, 10 hours | the same |
| Goals | all at once, can be lost | met once, kept |

## Trial: charging rent at Mum's (simulator, 200 games each, four sharp bots, nothing else changed)
| Mum's rent a week | Quick, mean weeks (hit the limit) | Standard | Long |
|---|---|---|---|
| $0 (today) | 8.8 (2.5%) | 11.7 (0%) | 14.4 (0%) |
| $60 | 9.2 (2.5%) | 11.9 (0.5%) | 14.8 (0%) |
| $120 | 9.8 (12%) | 12.3 (1.5%) | 15.3 (0%) |
| $180 | 10.4 (18.5%) | 13.0 (6.5%) | 15.7 (0%) |

The bots move house for their goals, not to save rent, so this says nothing about whether people would move out.

## Worth considering, for the Director to decide
1. Rent at Mum's, with unpaid rent docked from wages. No eviction: the original doesn't need it either.
2. A random weekend between weeks, with our own jokes.
3. Reliability that fades if you barely work, so a good job has to be kept, not just won.

Leave out: hidden requirements and the hiring roll. Together they make a refusal feel like bad luck you can't learn from.
