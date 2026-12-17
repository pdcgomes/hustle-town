# Hustle Town: Art Direction Proposal v0.1

Look at `explorations/2d-flat.png` and `explorations/3d-toon.png` first. Both show the same scene: Club Velvet Hangover, Chip Shimmer, bouncer "Brad" and a strip of the board.

## Visual pillars
1. **Ludicrous but legible.** Every screen reads in one second: a big silhouette, one hero gag, then small background gags.
2. **Sleazy-glam, never explicit.** Innuendo lives in props, signs and posture (martini olives, tan lines).
3. **Neon after dark, candy by day.** Saturated colour on deep plum. Every location gets one dominant hue.
4. **Everything reacts.** Idle wobble, squash on click, Chip pops in with every outcome.

## Palette
| Role | Name | Hex |
|---|---|---|
| Ground / shadow | Midnight Plum | `#2A0F3D` |
| Outline / ink | Hangover Ink | `#1B0B2A` |
| Hero | Hangover Magenta | `#E8218C` |
| Neon pink | Velvet Glow | `#FF4FB0` |
| Accent | Chip Gold | `#FFC83D` |
| Accent | Neon Cyan | `#19E3D8` |
| Warm | Tangerine | `#FF7A2F` |
| Skin, Chip | Spray-Tan | `#F59A3C` |
| Money / good | | `#7BE0A3` |
| Bad / alert | Hot Coral | `#FF5A6E` |
| Paper / bubbles | Cream | `#FFF1D6` |

Rule: ≤5 hues per screen, plus Ink and Cream.

## Shape language and outlines
- Rounded rectangles and blobs; no sharp corners except gags (a pointy tie).
- A thick, uniform Ink outline (about 4–5 px at 1280 wide, 3 px for details). In 3D this is an inverted-hull outline.
- Flat fills plus **one** shade shape and **one** highlight. No gradients on characters. Dots and halftone are allowed on fabric and furniture.
- Bubbles and signs are cream with a thick outline and a tail.

## Character proportions
- **Chibi-chunky: 2.5 heads tall.** Head is 40% of the body.
- Huge grin or sunglasses, tiny hands and feet, oversized props (mic, chain, hat).
- Shopkeepers are silhouette archetypes: wide, tall-thin, round.
- **Chip Shimmer:** pompadour, a pale tan-line band, a too-white grin, a raised eyebrow, a sparkle jacket and a mic.

### Six avatar archetypes
1. **Gig Goblin**: delivery backpack, helmet, always rushing.
2. **Influencer**: ring light as halo, phone fused to hand.
3. **Crypto Bro**: gilet, laser eyes, rocket cufflinks.
4. **Landlord Larry**: monocle, key ring, tiny moustache.
5. **Wellness Guru**: linen, kombucha, smug aura.
6. **Basement Dweller**: dressing gown, controller, cat.

## Typography (free, open licence)
- **Display: Lilita One**, SIL OFL 1.1 (titles, signs, Chip's name).
- **UI / body: Fredoka**, SIL OFL 1.1 (buttons, numbers, bubbles).
- **Accent, gag text: Bangers**, SIL OFL 1.1 (sparingly: "VIRAL!", stamps).
- Fonts are bundled locally (woff2) in production. The explorations fall back to a heavy system sans because they must run offline.

## UI style and animation principles
- **UI is a game show.** Pill buttons, a "marquee" frame for the HUD (cash, hours) and chunky sticker panels.
- A button press squashes (scale 0.92 → 1.05 → 1) in about 180 ms.
- **Squash and stretch** on every character: idle breathe (2–3 s loop), anticipation before a reaction, overshoot on arrival.
- Chip pops from the corner bubble with a bounce; his text types in.
- Money numbers tick up and burst coins. Burnout adds a screen desaturation.
- Keep ambient motion (neon flicker) low-amplitude.
- Respect `prefers-reduced-motion`: keep only press feedback.

## 2D flat vs 3D toon
| | **2D flat** | **3D toon (clay diorama)** |
|---|---|---|
| Look | Bold, graphic, sticker-like. Closest to the comedic "cartoon" feel and best for gag legibility. | Tactile, claymation, charming. Strong "toy diorama" appeal. The orbiting camera gives "wow". |
| AI pipeline | Strong fit. Generate backgrounds and characters as separate layers. Cut out, tidy, animate with rig or tweens. | Harder. AI image to 3D (image-to-mesh) is inconsistent, and the output needs retopo and cleanup. Or hand-build from primitives, as in the exploration. |
| Consistency risk | **Medium.** Controlled by a style sheet, a locked prompt and a LoRA. | **High.** Mesh quality, topology and materials vary. Eyes and hands often fail. |
| Browser perf | Excellent. Static images and CSS/Canvas, low memory. | Fine on desktop. Mobile needs budgets (≤150k tris/scene, texture atlases). Three.js adds about 600 KB. |
| Cost (rough) | Low: about 12 locations + 12 shopkeepers + 6 avatars + Chip ≈ 40–60 hero images, plus expressions. | Medium to high: about 25 modelled characters/sets, rigging, QA, plus technical-art time. |

## Keeping AI art consistent
1. **Style reference sheet** (the "bible"): approved Chip, bouncer, avatar and location images. Locked palette, outline weight, eye style and proportions. Every generation uses 2–3 of these as image references.
2. **Fixed prompt template** (below). Only the `{subject}` slots change. Same negative prompt always.
3. **Style LoRA** (about 30 approved images) if allowed. Pin and record seed and model version per asset.
4. **Post-processing:** palette-snap to the 11 hex values, add or redraw the Ink outline in vector or shader, cut backgrounds, and normalise size and baseline. A human checks hands, eyes and text. AI-rendered text is always replaced with real fonts.
5. **Review gate:** every asset is compared against the sheet side by side before it enters the repo.

## Prompt templates
**Shared style block (S):** `flat vector illustration, thick uniform dark plum outline, bold saturated neon palette of magenta #E8218C, cyan #19E3D8, gold #FFC83D, tangerine #FF7A2F on deep plum #2A0F3D, chunky rounded shapes, cheeky satirical cartoon, suggestive but family-safe, no text, no nudity`

1. **Location interior:** `{S}. Full-screen interior of "{location}", a satirical {one-line gag}, wide 16:10 composition, empty foreground space for UI, shopkeeper counter on the right, three small background gags: {gag1}, {gag2}, {gag3}.`
2. **Shopkeeper:** `{S}. Full-body character, 2.5 heads tall, chunky proportions, {archetype} shopkeeper, {outfit}, {signature prop}, expression: {expression}, plain flat background, front 3/4 view, same style as reference image.`
3. **Avatar archetype:** `{S}. Small chibi pawn character, 2.5 heads tall, {archetype}, {2 signature props}, neutral pose, turnaround-friendly, transparent-style plain background, readable at 96 px.`
4. **Chip Shimmer expression:** `{S}. Chip Shimmer, over-tanned game-show host, sparkle jacket, white pompadour, huge grin, microphone, same character as reference, expression: {smug / shocked / delighted / fake-sympathetic}, circular portrait crop, sunburst background.`

For 3D, replace S with: `chunky claymation toy figure, toon-shaded, soft rounded forms, googly eyes, studio lit diorama, same palette`.

## Recommendation
**Commit to 2D flat for the shipped game, with a light 3D touch.** It is the best fit for AI production, consistency, browser performance and gag legibility. Keep the **3D toon style for marketing and one hero moment** (for example the title screen or victory screen) built from primitives, where it is cheap and delightful. Run a one-week **prototype gate**: generate 5 shopkeepers with the template and judge consistency before locking.

## Open questions for the Director
1. Is the 2D-first plus 3D-hero hybrid acceptable, or do you want a pure 3D commitment?
2. How spicy should the visual innuendo go for the "spicy" text mode? Does the mild mode also swap props and signs?
3. Which AI tools are approved, and is training a style LoRA allowed?
4. Mobile browser as a first-class target? That affects the 3D decision.
