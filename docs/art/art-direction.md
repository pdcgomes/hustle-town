# Hustle Town: Art Direction v0.2 (VGA pixel)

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
- **Proportions:** caricature at 3–4 heads, with oversized heads, hands and props. One signature read each:
  - **Chip:** silver quiff, tanning-goggle lines, too-white grin, squint and raised brow, sequins, mic.
  - **Brad:** slab jaw, no neck, tiny shades with a glint, MUM forearm, chunky gold chain.
- **Sizes:**

| Asset | Size (px) |
|---|---|
| Portrait | 48×51 |
| Chip | 26×49 |
| Brad | 42×73 (scale is the joke) |
| Avatars | 26×33–40 |
| Shopkeepers | ≤ 32×56 |
| Background extras | ≤ 16×32 rim-lit silhouettes |

- Eyes are 1–3 px; the mouth carries the expression.

## Fonts (open licence only)
- The mockup uses in-house glyphs: **Velvet 7** (proportional, cap 7, 10 px leading) and **Sign 5** (3×5 caps).
- **Option A:** extend our own glyphs.
- **Option B:** Pixel Operator, CC0 1.0 (https://notabug.org/HarvettFox96/ttf-pixeloperator). Confirm the readme, because some mirrors mislabel it.
- **Option C:** Silkscreen or Pixelify Sans (SIL OFL) for HUD caps.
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
4. **Clean up in Aseprite.**
   - By hand: silhouette, outlines and orphans; redraw faces and hands; replace any text with our fonts.
   - By script:
     - zero off-palette pixels
     - ≤ 12 colours per avatar
     - orphan finder
     - size and baseline check
5. **Consistency gate.** Compare against the bible sheet at 1× and 3× with these tests:
   - silhouette (filled black)
   - greyscale value
   - room-ramp check
   - "does the face act?"
6. **Record** the prompt, seed and model, and commit the cleaned `.aseprite` file.

Expect 30–50% savings on sets and props. Characters stay hand-finished.

## Prompt templates
**S:** `pixel art, late-80s VGA adventure game, 256-colour hand-painted look, chunky pixels, hue-shifted ramps, dithering only in lighting, warm plum shadows, magenta and cyan neon accents, satirical caricature, no text`

**Negative:** `anti-aliased, blurry, smooth gradient, 3D render, photo, noise, text, watermark, nudity`

1. **Location:** `{S}. Interior of {location}, 384x216, side view, clear floor band, hero prop {prop}, gags {g1}, {g2}, {g3}, {neon} rim light.`
2. **Character:** `{S}. Full-body caricature, {h}px tall, 3.5 heads, {archetype}, {props}, expression {expr}, 3/4 facing right, selective dark outline, transparent background.`
3. **Prop:** `{S}. Single prop {w}x{h}px, {object}, dark outline, light from upper left.`
4. **Animation (PixelLab):** `{action}, {n} frames, same palette and proportions.`

## Open questions
1. Lock 384×216, or go chunkier with 320×180 (6× = 1080p)?
2. Fonts: our own glyphs or Pixel Operator?
3. Approve a paid generator (Retro Diffusion about $0.03–0.06 per image; PixelLab is a subscription)?
4. Mild mode: swap gag signage?
5. Talking portraits for every shopkeeper, or Chip only?
6. Is mobile portrait a target?
