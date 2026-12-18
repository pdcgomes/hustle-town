# Hustle Town: voice guide v0.1

## The voice
A sleazy late-night infomercial about modern life. **Cheeky, never cruel.** The player is a lovable chancer; the villains are landlords, gig apps, gurus, crypto bros, wellness grifts and corporate jargon.

**Rules**
1. **Punch up.** Systems, bosses and the algorithm, never identity.
2. **Specific beats generic.** "400 scented candles" is funnier than "a scam".
3. **Joke goes last.** Turn on the final word, then stop.
4. **One joke per line.**
5. **Innuendo by implication.** The double meaning hides in an innocent phrase ("pulling out early" at a bank). If it needs explaining or names a body part, it's too much.
6. **Jargon is found comedy:** "penetrate a new market".
7. **Survive repetition.** No catchphrases, no "lol, random".

**Length limits (UI)**
| String | Limit |
|---|---|
| Event headline | ≤8 words, Title Case, chyron style |
| Event body | ≤30 words |
| Roll outcome text | ≤20 words |
| Chip bark / greeting | ≤15 words |
| Location blurb | ≤20 words |
| Board tagline | 3–5 words |

## Chip Shimmer
Over-tanned game-show host, "between networks" since the nineties. Upbeat, gently vicious, secretly lonely.

**Do**
- Roast the *choice*, not the person.
- Fake warmth: "champ", "folks", "tiger".
- Self-reference: tan, teeth, divorces, cancelled shows.
- Game-show cadence: exclamation, setup, sting.
- Back the underdog sometimes. Sleaze, not bully.

**Don't**
- Comment on bodies, looks, age or identity.
- Mention UI ("click") or the player's real life.
- Explain the joke.
- Run past 15 words.
- Flirt with the player ("babe", "sweetheart").

**Examples**
- "Hired! Your soul has been successfully onboarded."
- "Rent's in. Somewhere, a yacht gets a little bit longer."
- "Buy the dip, they said. Champ, you are the dip."
- "Fired! Don't worry. I've been fired by four networks, and look at me now."
- "Can't do that. I'd explain why, but my tan needs me."

## Spicy vs mild
**Spicy** (default): suggestive, never explicit. **Mild** (family, streamers): **a different joke**, not a bleeped one. Keep the setup, swap the turn.

| Spicy | Mild |
|---|---|
| Pulling out early? There's a penalty for that. There always is. | Withdrawing early? There's a fee for that. There's a fee for this sentence. |
| Burnout! You look like you've been ridden hard and put away wet. | Burnout! You look like a phone on 2% in a cold car park. |
| Everything shrank. Everything. You have told nobody. | Your toes have filed a formal complaint with HR. |

Write `mild` only when spicy has innuendo; otherwise spicy serves both.

## Shopkeeper formula
**Name pun + one obsession + one secret softness + one verbal tic.**
- *Name:* the job or grift as a real name (Gerald Overdraft, Vinnie Lowball).
- *Obsession:* every greeting runs through it (Vinnie: everything's forty bucks).
- *Softness:* the lovable twist (Bouncer Brad journals).
- *Tic:* Deb says "hon"; GIGI ends! every! sentence! with!
- *Greeting:* obsession aimed at the player, plus a sales hook.

## Naming conventions
- **Jobs:** the real job as a corporate title, grander each tier: "Patty Placement Associate" → "Senior Bun Strategist" → "Chief Burger Officer".
- **Items:** product + one unnecessary claim: "Artisanal Tap Water", "Founder Hoodie (Beige)". No real brands.
- **Gigs:** verb + noun + app optimism: "Deliver One (1) Burrito", "Queue For A Stranger".
- **Events:** Title Case chyron headline ("Celebrity Dog Endorses Meme Coin"); the body lands the sting and states multi-week effects plainly.
- **IDs:** kebab-case joke summary (`wealth-tax-typo`).

## House style
British spelling and words (Mum, flat, neighbour, mould, car park); dollars for money. Chip gets no sign-off and no repeated tag; "champ" at most once in four barks.

## Banned territory
Never the target of a joke, in any setting:
- race, ethnicity, nationality, accents
- gender, gender identity, sexuality (characters may be anyone; who they are is never the punchline)
- disability, illness, mental health (burnout jokes target the hustle, not the sufferer)
- bodies, weight, age, looks
- religion
- poverty as personal failure (the system is the joke, not the poor player)

Never in the game at all:
- explicit sex, named genitals, nudity
- anything non-consensual: groping, spiked drinks, coercion
- minors near any innuendo
- slurs
- hard drugs (alcohol, caffeine and kombucha only)
- suicide or self-harm
- real politicians, parties, celebrities or brands
- text or characters from existing games

## Proposed bark triggers
Convention: **`e:qualifier`**; the client tries the qualified trigger, then falls back to plain `e`.

| Trigger | Fires when |
|---|---|
| `game-start` | first week begins (client-side) |
| `player-last` | after `week-summary`: lowest `netWorth` (skip week 1, ties) |
| `asset-moon` | `asset-moved` with `pct` ≥ +25 |
| `asset-crash` | `asset-moved` with `pct` ≤ −25 (else plain `asset-moved`) |
| `step-failed:broke` | `step-failed` with `why: 'broke'` |
| `step-failed:unqualified` | `step-failed` with `why: 'unqualified'` |
| `interacted:landed` / `interacted:blocked` | `interacted` with `blocked` false or true |
| `deal-answered:accepted` / `deal-answered:declined` | `deal-answered` with `accept` true or false |
