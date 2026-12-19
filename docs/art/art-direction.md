# Hustle Town: Art Direction v0.3 (VGA pixel)

See `explorations/pixel-club.png`, `pixel-sprites.png` and `palette.png`; `pixel-club.html` renders all three offline. Round 1 is in `explorations/archive/`.

## Pillars
1. **Placed, not generated.** Every pixel is deliberate. A screen reads in one second at 1×.
2. **Caricature with a face.** Big silhouettes; faces act in 3–5 px.
3. **Warm dark, neon light.** Plum shadows and a gold key light. Magenta and cyan are light sources, not fills.
4. **Gag density.** At least three jokes per room. The club has:
   - a "NO REGRETS" neon with a dead "NO"
   - a SPEED ~~DATING~~ PITCHING poster
   - a RENT tip jar, an MVP wall where every frame is Brad, and a VIP plaque reading "NOPE"
5. **Cheeky, never explicit.**

## Resolution
- **Native 384×216 (16:9)**, square pixels, integer scaling only (3×, 5× = 1080p, 10× = 4K). Letterbox the remainder.
- Not 320×200: it is 16:10 and letterboxes everywhere. 384×216 adds 20% more width for HUD and gags.
- Layout: 11 px HUD, full-frame scene, dialogue panel over y 158–214.
- Render to an indexed buffer, nearest-neighbour blit. No rotation, no non-integer scaling, no sub-pixel positions.

## Palette (54 colours, 10 ramps, dark → light)
| Ramp | Use | Hex |
|---|---|---|
| ink | shadows, velvet | 0B0716 1B0B2A 2A0F3D 3E1655 57206E 733186 934A9C B874B4 |
| neon | hero magenta | 4A0A3E 7E0E56 B8186E E8218C FF4FB0 FF8FC8 FFD0E6 |
| gold | wood → brass → gold | 2B1218 4A1E1E 74301F A04A24 CB6F2A EE9A31 FFC83D FFE27E FFF6C8 |
| tan | Chip's tan | 74301F B4471E E2692A F79039 FFB866 FFDDB0 |
| brad | deep skin | 2B1218 4A1E1E 6E3A26 955A38 BC8156 |
| skin | light/medium skin | 6E3A26 B06A4C DC9F7A F6CBA6 |
| cyan | neon, glass | 0A2238 0B3F57 0E7380 12B3B4 19E3D8 9DFFF2 |
| green | money | 1F5A44 3FAE6E 7BE0A3 CFF8D8 |
| coral | alerts, rope | 5E0F24 A81E3A E03A50 FF5A6E |
| stone | chrome, silver, paper | 5F4E6B 9C8798 D2BCB0 FFF1D6 FFFFFF |

**From round 1:** every hero colour survives as a ramp step. Tangerine and Spray-Tan merge into tan and gold.

**Rules**
- Hue-shift every ramp: darks lean violet, lights lean yellow or pink. Never mix in black or white.
- Use 3–4 steps per material. Skip steps for contrast.
- **Light = ramp shift.** Coloured light re-expresses the surface in the light's ramp, +1 or +2 steps.
- One dominant ramp per room, plus at most two neon light hues and the gold key.
- The shared dark ends (wood, Brad, tan) glue characters to sets.

## Dithering and anti-aliasing
- Dither **only light**: halos, beams, pools, vignette and UI fades. Use 50% checker, or ordered 25/50/75 bands no wider than 6 px. No noise or error diffusion.
- No dithering on skin; texture is placed as 2–3 px clusters.
- Anti-aliasing: manual, one tone, large curves only. Never AA against transparency.
- **Banned:**
  - pillow shading
  - orphan pixels (except glints)
  - uneven line steps
  - banding
  - smooth gradients
  - downscaled high-resolution art

## Outlines
- **Characters:** ink0 silhouette; interior lines use the darkest local step. On lit edges the inner pixel becomes the room's rim light (Brad: magenta and cyan). Black clothing may merge with its outline.
- **Props:** hero props outlined; architecture separated by value.
- **UI:** ink0 plus a gold bevel, with corner studs.

## Characters
Round 3 closes the Brad gap: see `explorations/r3/lineup.png`.

**Scale.** A standard adult is **60 px sole to crown** at 384×216. Hair, hats and props add up to 10 px. Shopkeepers are 56–64 px; background extras stay ≤ 16×32.

**Brad is the gag, not a different scale.** At 73 px (1.22×) he stays the biggest; nobody else's crown passes 64. His 14 px head against everyone's 19–20 px makes his size read as mass, not zoom.

**Proportions.** About 3 heads tall, hands 5–7 px, shoes 8–11 px. Each character gets one silhouette that reads filled black, plus one gag:

| Character | Silhouette | Gag |
|---|---|---|
| Chip | pompadour, padded shoulders, pin legs | too-white grin, mic, sequins |
| Gig Goblin | hunched under a box bigger than him | 1-star sticker, phone glow |
| Influencer | exclamation mark in a ring-light halo | duck pout, dog in handbag |
| Crypto Bro | inverted triangle, laser beams | literal diamond hands |

**Portraits.** Every player archetype and shopkeeper gets a 48×51 portrait like Chip's (3 mouths, blink, 4 expressions). The sprite sells the silhouette; the portrait carries the personality.

**Finish (Brad's level for everyone).**
- 1 px ink0 silhouette, 4-connected; interior lines in the darkest local step.
- Rim light on the inner silhouette pixel, magenta left and cyan right, only on forms ≥ 8 px wide.
- 3–4 steps per material, lit from the upper left; shadow bands hug the lower-right edge.
- About one placed detail (seam, sequin, glint) per 4×4 px of torso. Eyes 2–4 px, mouths ≥ 6 px wide.
- Stubble, curls and sequins are 2–3 px clusters, never checker dither.
- ≤ 24 colours per body, plus ≤ 6 for rim light and emissive FX. FX are drawn after the outline and cut through it.

## Fonts (open licence only)
- The mockup uses in-house glyphs: **Velvet 7** (proportional, cap 7, 10 px leading) and **Sign 5** (3×5 caps).
- **Decided 2026-12-19:** we extend our own glyphs (`tools/art/fonts.py`). Third-party pixel fonts are not used.
- Text is always native, with a 1 px ink0 shadow. Pink marks stakes; cyan marks costs.

## Animation budgets
Animate on 2s (8–12 fps). No sub-pixel tweening.

| Asset | Frames |
|---|---|
| Idle | 2–4 (1 px breath, mic bob) |
| Talk | 2–3 mouth shapes + 1 gesture (see Chip talk, Brad peer) |
| Portrait | 3 mouths, blink, 4 expressions |
| Avatar walk | 6 |
| React | 4–6 |
| Room loops | ≤ 3 per room, 2–4 frames each (neon flicker, sparkle, dancer bounce) |

Budget: about 16 frames per avatar, about 60 per room.

## AI pipeline for pixel art
General diffusion fakes pixel art (drifting grid, hundreds of colours). Use pixel-native tools for drafts. **Nothing ships raw.**

1. **Generate drafts.**
   - **Retro Diffusion:** pixel-native models trained at ≤256 px, colour-limited, Aseprite extension, per-image API. https://astropulse.itch.io/retrodiffusionai, https://replicate.com/retro-diffusion/rd-plus
   - **PixelLab:** characters, 4/8-direction rotation, skeleton animation, Aseprite plugin. https://www.pixellab.ai
   - Use them for block-ins, props and walk drafts. Never for hero faces, text or UI.
2. **Downscale to native.** Detect the true pixel size and downscale nearest-neighbour. Reject anything off-grid.
3. **Quantise to the master palette.** Nearest colour in OKLab, no dithering; a script flags off-ramp pixels.
   - Steps 2–3 plus orphan clean-up, transparency and an upscaled preview: `tools/art/snap.py` with `docs/art/palette.json`.
4. **Clean up in Aseprite.**
   - By hand: silhouette, outlines and orphans; redraw faces and hands; replace any text with our fonts.
   - By script:
     - zero off-palette pixels
     - colour budget per **Characters** (≤ 24 + FX)
     - orphan finder
     - size and baseline check
5. **Consistency gate.** Compare against the bible sheet at 1× and 3× with these tests:
   - silhouette (filled black)
   - greyscale value
   - room-ramp check
   - "does the face act?"
6. **Record** the prompt, seed and model, and commit the cleaned `.aseprite` file.

Expect 30–50% savings on sets and props. Characters stay hand-finished.

**Round 3 test** (`explorations/r3/compare.png`, prompts in `prompts/r3-characters.json`):
- **PixelLab:** pixflux with the palette forced (`color_image`) gave the best drafts: on-palette, on-scale and on-prompt, but generic indie faces with no caricature. Bitforge with Brad as a style image copied Brad's colours and dropped the props.
- **Retro Diffusion:** not tested. The API refuses the account's free credits (`insufficient_balance`); it needs a USD balance.
- **Verdict:** use generators for pose and prop block-ins at 56×64 with the palette forced, then hand-finish. Hand-pixel portraits.

## Prompt templates
**S:** `pixel art, late-80s VGA adventure game, 256-colour hand-painted look, chunky pixels, hue-shifted ramps, dithering only in lighting, warm plum shadows, magenta and cyan neon accents, satirical caricature, no text`

**Negative:** `anti-aliased, blurry, smooth gradient, 3D render, photo, noise, text, watermark, nudity`

1. **Location:** `{S}. Interior of {location}, 384x216, side view, clear floor band, hero prop {prop}, gags {g1}, {g2}, {g3}, {neon} rim light.`
2. **Character:** `{S}. Full-body caricature, {h}px tall, 3.5 heads, {archetype}, {props}, expression {expr}, 3/4 facing right, selective dark outline, transparent background.`
3. **Prop:** `{S}. Single prop {w}x{h}px, {object}, dark outline, light from upper left.`
4. **Animation (PixelLab):** `{action}, {n} frames, same palette and proportions.`
5. **Character, short form (r3):** `full-body standing {subject}, {frame}`, under ~60 words, because PixelLab drops the tail of long prompts. Fields live in `prompts/r3-characters.json`.

## Open questions
1. ~~Lock 384×216, or go chunkier with 320×180?~~ Locked 384×216 (2026-12-19).
2. ~~Fonts: our own glyphs or Pixel Operator?~~ Our own glyphs (2026-12-19).
3. Approve a paid generator (Retro Diffusion about $0.03–0.06 per image; PixelLab is a subscription)?
4. ~~Mild mode: swap gag signage?~~ Yes, per-location sign variants (2026-12-19).
5. ~~Talking portraits for every shopkeeper, or Chip only?~~ Every archetype and shopkeeper (r3, see **Characters**).
6. ~~Is mobile portrait a target?~~ Not in v1; landscape, iPad first (2026-12-19).

## Batch 1 (M4, 2026-12-19)
**Made** (all under `art/`, how to rebuild in `art/README.md`):
- **Town board** 384×216: 14 building fronts on a clockwise loop of two roads with 14 stop plates and 4 corners in ring order (`stops.json`), a clear 11 px HUD strip, at least one gag per building, and 3 loops (gig rain cloud, kombucha vane, LIVE blink).
- **Interiors** at production finish: moms-basement (gold ramp), burger-bunker (stone ramp), club-velvet-hangover (ink ramp, the mockup redone). Each has 3 loops, 5 or more gags and a clear dialogue band.
- **Spicy/mild sign swaps:** board laundry and two marquees; the club loo sign; the basement calendar; the bunker shift sign.
- A contact sheet (`art/sheets/batch1.png`) and staged @3x previews with HUD, dialogue and r3 characters.

**Generator.** PixelLab pixflux with the palette forced: 3 generations (racecar bed, deep fryer, beanbag) out of the 26 trial generations left, so 23 remain and $0 was spent. The bed and the fryer were usable block-ins after snapping and repainting. The beanbag came back pillow-shaded and was redrawn by hand. Everything else is scripted. Retro Diffusion was not used. Agent time was one long session.

**Checks.** `tools/art/check.py art` passes 110 checks: zero off-palette pixels, zero orphans, and loop frames and sign patches judged in place on their plates. Every render goes through `deorphan()`.

**Open taste questions**
1. The bunker is the darkest room. Is it too gloomy next to the warm basement?
2. Does the fallen "W" on the HUSTLE TOWN hill read at 1×?
3. Stop plates: are brass plates on the kerb the right token target, or should they be painted road squares?
4. Keepers: Mum and Sergeant Gristle aren't drawn yet. Should keepers live in the plate or as sprites? (Batch 1 keeps rooms empty.)
5. Board scale: buildings are about 40 px tall. Is that enough detail at iPad 3×, or do we want a zoomed district view later?
