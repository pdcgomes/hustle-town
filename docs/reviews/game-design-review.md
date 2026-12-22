# Game design review: core loop, balance, economy

*2026-12-22. **[M]** measured in bot games (250–1,000 per setup; four "sharp" bots, Standard length, unless stated; win rates ±3 points). **[R]** read in code or seen in the running client. **[J]** judgement. Rule changes were tested on a scratch copy. Bots never misread a screen or get bored.*

## Verdict

**Not yet. The race underneath is good, but the game doesn't show it, and hot-seat is far too slow.** Online can hit the 20–30 minute promise; four people sharing one device need about 90 minutes for a Standard game. Rewards arrive as a wall of text, or online not at all. Fix presentation and pace first; one economy change is urgent.

## What works

- **Real tension [M].** The lead changes 3.7 times a game, and in 37% of games the winner wasn't leading a week before the end. In 77% the runner-up is at most one goal short.
- **A week is the right size [M].** About 8–9 steps at 3–4 stops, 14 taps. Travel takes 28% of hours, so routes matter.
- **Fast start [M].** Everyone lands a job in week 1 and reaches tier 3 around week 4.
- **Balance holds [M].** My spot-check matches earlier work: sharp seats win 35%, easy seats 15%.

## Pace

| Estimated minutes | Quick (8 wks) | Standard (12) | Long (15) |
|---|---|---|---|
| Hot-seat, 2 / 4 / 6 players | 35 / 67 / 99 | 48 / 92 / 135 | 57 / 110 / 162 |
| Online, any count | 15 | 21 | 26 |

Weeks are measured medians; times are my assumptions: 80 s a turn including handover (150 s in weeks 1–3), 30–60 s per report, a minute each to pick goals. Online assumes the timer always runs out. Between hot-seat turns you wait about 5 minutes with four players, 7–8 with six.

## Problems, ranked by effect on fun

### 1. Online players never see what happened (bug)
The room opens the next week as soon as every device confirms the result. In the simulated network the week report stayed up for **about 0.1 seconds** [M], and there is no way back to it [R].
**Fix (S):** hold the next week until everyone taps Ready, 25 s at most, then start the planning timer. Add "Last week" to the planning screen.
**Worked if:** a network test shows the report staying up.

### 2. The payoff is a wall of text
- A four-player report averages **88 lines and 800 words**, over 3 minutes of reading [M].
- The walking replay plays *behind* the report sheet; you must close it and press Replay to see it [R].
- In hot-seat, your week resolves when you lock in, but you learn nothing until everyone has played [R].
- A sabotage victim sees an unexplained "Clout −250"; the culprit is named only in the attacker's column [R].

**Fix (M):** in hot-seat, play your walk right after lock-in (about 8 s) with money and stats popping at each stop, so the others have something to watch. Then show at most three headlines per player, with detail behind a tap. Name the culprit to the victim. Showing hot-seat plans early needs a decision.
**Worked if:** reports drop below 150 words and testers can retell a rival's week.

### 3. Hot-seat is two to three times too long
Every shift is a separate tap [R], and last week's plan can't be reused, though consecutive plans overlap by about 40% [M].
**Fix (M):** a REPEAT button that loads last week's plan minus steps that would fail, a ×1–×5 control on shifts, and Quick as the default for three or more on one device.
**Worked if:** the median turn after week 3 is under 45 s, and four-player Quick takes under 45 minutes.

### 4. The race is hidden, and finished goals can un-finish
- The scoreboard ranks by net worth. The richest player at the end wins **32%** of four-player games; chance is 25% [M]. It points at the wrong rival.
- The planning screen counts goals *ever* met, but winning needs all of them true *at once* [R]. In **27%** of Standard games (45% of Long) someone sees "GOALS 3/3" (5/5 in Long) and the game carries on [M]. Bots ease off finished goals, so people may see it less.

**Fix (S):** rank by goals met and show pips (●●○) for everyone; the report already announces each goal met, so no secret leaks. Announce "Casey is one goal away". Make goals permanent once met (engine and contract change).
**Tested:** permanent goals shorten Standard from 11.8 to 11.4 weeks on average and Long by about a week.
**Worked if:** by mid-game testers can name the leader, and sabotage goes there.

### 5. Promotions stop paying after tier 3
Average weekly income by job tier: 3 **$895**, 4 **$864**, 5 **$889**, 6 **$1,123** [M]. Tier 4 costs $400–980 in courses, often plus an outfit, for no raise. Climbing is meant to be a strategy; today it's a goal checkbox.
**Fix (S, data only):** hourly wages ×0.87 at tier 3, ×1.2 at tier 4, ×1.4 at tier 5, ×1.45 at tier 6 (about $27 / $37 / $46 / $56), and savings and net-worth goals +10%.
**Tested:**

| | Before | After |
|---|---|---|
| Weekly income, tiers 3 / 4 / 5 / 6 | $895 / 864 / 889 / 1,123 | $807 / 1,051 / 1,112 / 1,466 |
| Promotions per player after week 5 | 0.72 | 1.06 |
| Median finish | week 12 | week 12 |

With permanent goals too, the median is 11–12 and easy bots still win 15%. Education goals slip (24% to 18% wins when kept), so recheck them.

### 6. New players plan blind
- There is no tutorial. The planning screen says "GOALS 0/3" but not which goals, and its brightest button is SKIP [R].
- I queued four shifts and the screen still said VIBES 60. The week ended at 35, the last safe point before burnout doubles the hours of everything [R].
- The job centre, the obvious first stop, is 14 of your 60 hours away [R].
- Free-class credits go to the next course you start: I saw one spent on a $40 class [R].

**Fix (M):** show goals and progress bars on the planning screen, forecast vibes as cash already is (red below 35), have Chip suggest a next step in weeks 1–2, and ask before spending a credit.
**Worked if:** a newcomer locks in a sensible week 1 within 3 minutes, unaided.

### 7. The middle is flat
- From week 6, **65%** of player-weeks have no promotion, purchase, move or goal [M]. The first goal lands around week 8 of 12.
- Week 8 looks like week 5, with a little less filming and a little more work [M].
- Players spend under half of what they earn in weeks 4–12 ($404 of $869), and never end a week in debt [M].
- **59% of sharp bots finish still living in Mum's basement** [M].
- Events are small: most personal ones move $25–100, and only 31% of world news affects where you can go or what work pays [R].

**Fix, in order:**
1. **(S)** Celebrate each goal *requirement* ("Mixology: done"). One completes in 42% of player-weeks, against 15% for whole goals [M].
2. **(S)** Triple personal and housing cash events of up to $100, double clout events of up to 200, and raise the personal-event chance from 25% to 40%. Tested: length and goal balance hold.
3. **(M, untested)** A public **Dare of the Week**, announced before planning: "most clout gained: $300", "first to the Gym: +15 vibes". Each week gets a different best plan.
4. **(M, untested)** Homes give time: +2 hours a week for a room, +4 for the studio or van, +6 for the condo.

**Worked if:** testers recall a specific mid-game week.

### 8. Interaction is frequent but shallow
There are about 11 deals and 8 sabotage hits a game [M]. Deals have fixed terms and pay both sides, so the answer is nearly always yes. Slander (+300 clout for you, −450 for them, one hour) beats filming, which averages 25–33 clout an hour [R]; a bot using it weekly while it needed clout rose from 27% to 33% wins [M].
**Fix (M, untested):** let the proposer add cash either way, so deals are haggled. Cut slander's own gain to +150.
**Worked if:** some offers are refused.

## Smaller finds
- **Head-start line:** not double pay. Each medium goal pays its own $300 and 40 XP, but the line doesn't name the goal, so 32% of seats see three identical lines and 70% see three of some kind. Merge them (S).
- **Big Brain and Professor** are the same goal (12 courses). Change one.
- **The scooter** is stronger than it looks: bots ignore it, but buying it early raised wins from 27% to 33% [M].
- **Naps are a trap:** 1.5 vibes an hour, against 3.75 for dancing or the silent retreat [R].
- **Risk pays:** GourdCoin instead of the bank raised wins from 27% to 32% [M].
- **Leave catch-up alone.** Without it games run 1.2 weeks longer and 10% hit the week limit, not 2% [M].

## Do first
1. Hold the online report (S).
2. Goal-based scoreboard, permanent goals, one head-start line (S).
3. New wage ladder (S).
4. Replay first, then short headlines (M).
5. REPEAT, shift stepper, Quick as the hot-seat default (M).

Fix 6 should land before outsiders play. Playtest before building Dares, homes or deal haggling.

## Only people can tell us
Real turn times, whether 120 s is enough early on, and whether sabotage is funny or sour. Ask:
1. In week 6, who did you think was winning, and why?
2. Which week do you remember best? What happened?
3. When did you feel bored or stuck waiting?
4. Did anyone's move change your plan?
5. Would you play again right now? Quick or Standard?
