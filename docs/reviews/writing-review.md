# Writing review (Story Editor)

**Verdict: strong; ship-ready with fixes applied.** Voice is consistent and jokes turn on the last word. All length limits pass (scripted). The dial runs slightly tame at the bottom, with one line over the top.

## Calibration (40 lines that carry innuendo)
| | Before | After |
|---|---|---|
| Too tame (shrug) | 8 | 5 |
| On target (wink) | 30 | 34 |
| Too far | 2 | 1 (at the ceiling, kept) |

Missing `mild` variants: none. Limp ones rewritten: polytechnic "bring gloves", Skye's "Namaste", the "weekly, on air" decline.

## What I changed
- **Too far:** "Took them from behind!" read as non-consensual (banned); now "Low blow!". "Ridden hard and put away wet" is the guide's own example, so it stays at the ceiling.
- **Tame, lifted:** algorithm event body, job-full, blocked.
- **Repetition:** the bank and Blaze both used "pull out"; Blaze has his own joke now. "Rejected!"/"Declined!" no longer open two barks each. Cut one yacht gag and one "Somewhere, X…". "Have you tried…?" down from 4 to 2.
- **Guide violations:** an age jab ("born earlier"), a looks jab ("Wow. Okay."), "hairline", "you look like you've never lifted", "Namaste" (religion) and "LinkedIn" (real brand) are all rewritten.
- **Naming conventions:** jobs were plain; they now climb the guide's ladder ("Patty Placement Associate" → "Chief Burger Officer"). Flat items got a claim.
- **Placeholders:** `locations.json` and `assets.json` were full of `TODO-writing`. I filled every name, blurb, keeper, greeting and roll text from `locations.md`, plus new text for Mum's Basement and The Blocks. Greeting arrays went from 1 to 2–3 entries; ids and numbers are untouched.
- **House style:** "Mom's" is now "Mum's"; short note added to the voice guide.

Watch: Brad's "I pat everybody down" is closest to the groping ban. It stays; your call.

## Taste sheet
**Spiciest 5**
1. Spicy: Burnout! You look like you've been ridden hard and put away wet. / Mild: Burnout! You look like a phone on 2% in a cold car park.
2. Spicy: Everything shrank. Everything. You have told nobody. / Mild: Your toes have filed a formal complaint with HR.
3. Spicy: Pick your goals, folks. Firm grip, steady hand, and nobody finish early. / Mild: Pick your goals, folks. Three goals, one dream, zero refunds.
4. Spicy: Need a quickie? Fifteen-minute gigs! No strings! No benefits! / Mild: Need cash fast? Fifteen-minute gigs! No strings! No benefits! No lunch!
5. Spicy: Let's circle back, touch base, and penetrate a new market together. / Mild: Let's circle back, touch base, and leverage our learnings. Then circle back again.

**Tamest 5**
1. Spicy: Strutting like that? Bouncer Brad's going to want your number. / Mild: Strutting like that? Bouncer Brad's going to want your skincare routine.
2. Spicy: Turned down! Happens to the best of us. Happens to me nightly. / Mild: Turned down! Happens to the best of us. Happens to me at every pitch meeting.
3. Spicy: We're doing a collab. It's super intimate. Bring a ring light and no shame. / Mild: We're doing a collab. Bring a ring light and a sponsor.
4. Spicy: Arms up. I pat everybody down. It's policy. Also cardio. / Mild: Arms up. I pat everybody down. Mum says I'm very thorough.
5. Spicy: Rejected! All that effort, and they weren't even in the mood. Door locked. / Mild: Rejected! They saw your plan and laughed. In the group chat.

**Is the dial right, or should it go up or down a notch? (Yes = right as is.)**
