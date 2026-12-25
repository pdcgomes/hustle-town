# Hustle Town: voice guide v0.2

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

## Sounds like a person (2026-12-24)
The Director's note: the first draft had the tone of generated text. The cause was the same few joke shapes in every line. Write about people and small things that happened in town, then leave it there.

**Don't write**
- **One-word punchlines:** "Mostly.", "Allegedly.", "Again.", "Yet.", "Nobody."
- **Neat threes and matched halves:** "Free rent, free laundry, free commentary"; "Everyone's a founder; nobody's a customer."
- **"That's not X, that's Y"** and "X? More like Y."
- **An exclamation that repeats the event** in front of every line: "Hired!", "Fired!", "Crash!" Now and then is fine.
- **Scare quotes** round a word to show it's a joke: 'a journey', 'just vibes'.
- **Big vague words** as the punchline: regret, dreams, ambition, optimism, potential, vibes, content, leadership.
- **Objects with feelings:** "Your card said no, then laughed."
- **"Somewhere, a yacht gets longer."**
- **A joke in brackets after a name.** Items and most jobs just say what they are, so the odd silly one stands out.

**Do write**
- A thing you could film: a chain where the pen used to be, a ferret, a tuba at number twelve.
- Whole sentences of different lengths. Some lines are only mildly funny, and that's fine.
- Each keeper as somebody with their own business going on, not a mouthpiece for a theme.
- Small running threads: Keith, Derek's name badge, your gran's Stonkr shares, Chip's marriages and his old show *Wheel of Mortgage*.

## Explaining things
Rules and help are told the way you'd tell a friend across the table: ordinary paragraphs in the order you'd need them.
- No bulleted lists, no bold label with one neat sentence after it, no row of matching boxes.
- Say why, and how things run into each other, instead of listing facts one by one.
- Paragraphs can be different lengths. Skip what the screen already tells you.

## Chip Shimmer
Over-tanned game-show host, "between networks" since the nineties. Upbeat, gently vicious, secretly lonely.

**Do**
- Roast the *choice*, not the person.
- Fake warmth: "champ", "folks", "tiger".
- Self-reference: tan, teeth, divorces, cancelled shows.
- Talk like a man filling airtime: asides, old shows, people he owes money to.
- Back the underdog sometimes. Sleaze, not bully.

**Don't**
- Comment on bodies, looks, age or identity.
- Mention UI ("click") or the player's real life.
- Explain the joke.
- Run past 15 words.
- Flirt with the player ("babe", "sweetheart").

**Examples**
- "Hired! Ring your mum before she hears it from the neighbours."
- "The landlord's bought a boat. There's a picture of it on your receipt."
- "Sacked! I've been sacked by four networks, and one of them was radio."
- "No good. I'd tell you why, but they've only given me the one card."

## Spicy vs mild
**Spicy** (default): suggestive, never explicit. **Mild** (family, streamers): **a different joke**, not a bleeped one. Keep the setup, swap the turn.

| Spicy | Mild |
|---|---|
| Pulling out early? There's a penalty, I'm afraid. I don't enjoy it either. | Withdrawing already? There's a fee, I'm afraid. I don't enjoy it either. |
| Don't mind the moaning, bro. That's Keith. It's leg day. | Don't mind the crying, bro. That's Keith. It's leg day. |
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
- **Jobs:** the plain name of the job, so players know what they are applying for ("Bank Teller", "Shelf Stacker"). A few are silly: "Head of Buns", "Dean of Student Excuses".
- **Items:** the plain name ("Mini Fridge"). No jokes in brackets, no real brands.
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
