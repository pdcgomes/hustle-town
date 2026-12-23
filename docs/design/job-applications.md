# Job applications: hidden or open requirements?

*Status: approved by the Director and built, 2026-12-23. The lines are in `apps/client/src/refusals.ts`; a course not started yet reads "6 modules at the Polytechnic".*

*2026-12-23. **[V]** verified in our code or data, **[J]** judgement. Nothing here has been playtested.*

## Decision

**Reject.** Requirements stay visible and a refusal never costs time. We take one thing from the original: being turned down, in person, and told why. Locked jobs become tappable and the keeper turns you down for free.

## Why

- **The hour isn't the price; the wrong course is.** With enrolment, the business diploma takes $470 and 12 hours, the MBA $1,265 and 18 [V]. A first job pays about $500 a week. Choosing blind could sink a short game [J].
- **Climbing is meant to be the player's strategy.** You can't plan a ladder you can't see [J].
- **The mystery runs out.** The 30 jobs never change [V]. By the fifth game a veteran knows them and only the newcomer pays, at the same table [J].
- **It punishes distance more than daring.** The job centre is 14 of 60 hours from Mum's [V]. A blind trip costs a quarter of the week.

What we lack today is the scene. Tapping a locked job on the board does nothing, and workplace menus leave locked jobs out altogether [V].

## The rule

**Before applying.** The job board keeps its ticks and crosses. Add "Tier N" at the start of each job's second line: career goals name tiers, but the board doesn't [V].

**At the job centre.** Every job except your own can be tapped.
- Qualified and open: apply, 1 hour, as now.
- Otherwise: the "Not this time" dialog. Locked rows stay dimmed.

**At workplaces.** List that workplace's locked and full jobs at the bottom of the menu, dimmed, lowest tier first, noted "not qualified" or "full". Tapping opens the same dialog. (Not in the job centre's menu: its board has them.)

**The dialog.** It costs nothing and changes nothing. It shows the job title, one line from the keeper of the place you're in, then *everything* missing, in this order:

| Missing | Text |
|---|---|
| Course | "[course]: 4 of 6 modules to go, at the Polytechnic" (add "after [course]" if an earlier one isn't passed) |
| Outfit | "Power Suit: $1,100 at MegaMart" |
| Clout | "900 more clout: film and post at Content House" |
| Experience | "20 more experience: about 2 shifts in your job" (round up; with no job, "work shifts to earn it") |
| Vibes | "8 more vibes: rest or have some fun" |
| Opening | "No openings: Casey has it" (name everyone who does) |

One button: "Fair enough" (mild: "OK"). It returns to the same spot in the list.

**Keeper lines.** At most 15 words.
- GIGI at the job centre: two for each row above, chosen by the first thing missing.
- The other 11 workplace keepers: two for "not qualified", one for "full".
- Rotate them, so no line repeats until its set is used up.

**Remembered.** Nothing: the board is always current, even when vibes drop or an outfit wears out.

**Certified dialog and Town sheet.** Unchanged.

**Bots.** Unchanged. They read the same requirements people see.

**Online.** The dialog is private. If someone takes the last opening first, the game refuses for free, as now.

**Game length.** No difference.

## Example lines

| Keeper | Spicy | Mild |
|---|---|---|
| GIGI (experience) | "Lots of enthusiasm! Very little experience! We've all had a night like that! :)" | "Lots of enthusiasm! Very little experience! You've described every founder we've ever deactivated! :)" |
| Sergeant Gristle | "You want to handle my buns, recruit? There's an order to these things." | "Denied, recruit. The last one we rushed through is still in the walk-in freezer." |
| Gerald Overdraft | "Flattered. But the bank prefers a little warming up before anyone goes that deep." | "Your application was processed in full confidence. The confidence was all yours." |

## Size

Small, and only in the player's app: `JobBoard.tsx`, `Window.tsx`, a helper in `planning.ts`, a new dialog beside `Certified.tsx`, tests, and 45 short lines (most of the work). Keep the lines in the app, not `barks.json`: changing content data stops old and new versions sharing an online room [V]. No change to rules, bots, balance or room code.

The original's version would be large: paid refusals in the engine, a record of what each player knows, bots that pretend not to know, hiding in the board, Town sheet and Certified dialog, then a full rebalance.

## The best argument against this

Open requirements can turn a career into a shopping list. Not knowing gives a first game discovery, nerve and a story ("I walked across town and they laughed at me"). A free refusal has no sting, so it may be a joke people see twice and skip. An hour is cheap, and here mistakes are meant to be costly.

I still say no: that story is good once; a clear ladder matters every game. And a costly mistake should be one you could have avoided.

## How we'd know I was wrong

Watch six first-timers play Quick. In week 3 ask: "Which job are you after, and what do you still need?" Afterwards: "How did getting a better job feel?"

- **Fewer than four can answer the first:** showing everything isn't creating strategy, so my main reason fails.
- **Four or more call it a checklist, or nobody mentions being turned down:** the original's tension is missing.

Either result earns a test of the Director's version: requirements hidden, one hour a refusal, every reason given at once and kept on the board.
