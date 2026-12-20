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

## Camera and perspective (reset, 2026-12-19)
Batch 1 mixed projections inside one image (frontal walls, an oblique staircase, a 3/4 bed, floor grids the furniture ignored; flat and slanted facades on one board). From now on there is **one camera per screen type**, and geometry comes from `tools/art/blockout.py`, never from a generator. Blockouts and guides: `art/reset/`.

**Rooms: one stage camera for all 12 interiors** (constants `CAM` in `blockout.py`)
- One-point perspective. **VP (192, 88)**, horizon y 88. The camera sits 68 stage px above the floor, just over a 60 px adult's crown, so the horizon never cuts a face.
- **Stage line y 156** = floor at scale 1.0. Every character's feet sit in the band y 148–160, at full scale: no depth scaling. Keepers stand on the stage line as well, behind a counter whose front face sits on it.
- **Back wall:** a frontal plane at scale 0.53, with its floor line at y 124. It spans the full frame width; rooms are wider than the frame, so side walls never show. The wall top is at y 18 (ceiling 200 stage px), so the ceiling shows only as a soffit sliver.
- **Floor:** a grid of 32 stage px tiles. Orthogonals converge on the VP; transversals are horizontal. The floor continues below the stage line to y 215, under the dialogue band.
- **Furniture and props:** axis-aligned boxes parallel to the back wall.
  - Front faces are true rectangles, and depth edges run to the VP.
  - Tops show only below the horizon (counters, tables); undersides show only above it (shelves, lamps).
  - A side face shows only on the VP side: left of x 192 you see the right face, right of it the left face.
  - No rotated or 3/4 objects, no oblique stairs, no second VP. Stairs run parallel to the back wall. Round things are horizontal ellipses.
- **Maths:** `s(z) = 288 / (288 + z)`, `x = 192 + X·s`, `y = 88 + (68 − Y)·s`. X, Y and Z are in stage px.

**Town board: flats on a plan** (`MODULE`, `BUILDINGS`, `layout_*` in `blockout.py`)
- **Ground** (streets, pavements, plaza, grass) is drawn in plan as flat bands, with no perspective.
- **Every building is a strict front elevation** standing on its ground line: no side faces, no roof tops, no VP. Depth comes only from overlap and value. Roofs are elevation silhouettes: gable, parapet, pediment, sawtooth, mono-pitch.
- **Module:**
  - Plot 48 px: a 44 px facade plus 2 px gaps (38 px in layout C).
  - Ground floor 18 px: a 7 px sign band over a 7×11 door, and 6 px shop windows either side.
  - Upper storey 10 px: windows 5×6 on a regular grid, at least 2 per storey. 1–3 storeys.
  - Roof cap ≤ 8 px. One landmark prop of ≤ 20 px is allowed only where there is free sky (top row, side columns).
- **Stops:** each building has one brass plate on the road in front of its door, in clockwise ring order (`board-*-stops.json`).
- **Variety comes from silhouette, roof form and colour** (one facade ramp and one trim ramp per building), never from projection, scale or line weight.

**Finish rules (rooms and board)**
| Rule | Spec |
|---|---|
| Outline | Always 1 px, never 2. Characters and hero props (interactive, ≤ 5 per room): ink0. Room architecture: no outline; separate it from neighbours by ≥ 2 ramp steps. Board buildings: a 1 px ink0 silhouette including roof props, so they read as pieces. Interior lines use the darkest local step. |
| Sign text | Only the in-house fonts, at native size. **Sign 5** for every in-world sign: one per building, on its sign band, ≤ 9 characters. **Velvet 7** for the HUD, UI and at most one hero neon per room. Text goes only on frontal faces. Never scaled, never hand-lettered, never generated. |
| Detail per 16×16 px | Background planes (wall, floor, sky): 1–2 placed features over one texture 1 ramp step deep, ≤ 6 colours. Facades and furniture: 3–6 features, ≤ 12 colours. Hero props and signs: up to 10 features, ≤ 16 colours. Review proxy: the club mockup, batch 1 and the reset board all measure a median of 9–10 colours per tile (p90 14–15). |
| Light | One gold key from the upper left. Tops +1/+2 steps, left-facing faces +1, front faces at base, right-facing faces −1, undersides −2. Every box and building gets a 1 px lit top edge and a 1 px shaded right edge. Cast shadows fall down-right, one step, solid (no dither). Neons and windows are emissive and never move the key. |
| UI zones | HUD y 0–10 everywhere. Room dialogue band y 158–214. The board panel depends on the layout (below). |

**Board layout options** (greybox in `art/reset/board-{a,b,c}-guides@3x.png`; all show 14 buildings, the loop, 14 stops, tokens, HUD and panel):
- **A. Two streets, 7 + 7, permanent plan band** (y 158–214, the same band as the room dialogue). Biggest buildings; the plan reads as a row of chips.
- **B. Board ring, 5 top / 2 right / 5 bottom / 2 left, plaza panel in the middle** (x 78–306, y 80–146): week, hours timer, turn order, headline and Chip's line. Reads instantly as a board game, and the board is never covered. **Recommended**, rendered in `board-b-staged@3x.png`.
- **C. Docked plan panel** (x 289–381, full height) with two streets of 7 narrow 3–4 storey townhouses. Best for long plan lists; smallest plots (38 px).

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
Line weight per element is fixed in **Camera and perspective → Finish rules**. Details:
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

1. **Location:** `{S}. Interior of {location}, 384x216, one-point perspective stage view, flat frontal back wall, floor lines converging on one central vanishing point, hero prop {prop}, {neon} rim light.` Always send the room's colour blockout as the init image. Gags and text are added by script.
1b. **Board:** `pixel art night town, small shop and house facades in flat front elevation like theatre flats, no side walls, no perspective, glowing gold windows, shop sign boards, purple night sky, streets and plaza seen from above, late-80s VGA adventure game, chunky pixels, dark plum outlines`, with the scripted plate as the init (`prompts/reset-pixellab.json`).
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

*Superseded in part by the reset below: the batch-1 plates keep their gags and copy, but their geometry is redone on the stage camera and the board module.*

## Reset test (2026-12-19)
**Made.**
- `tools/art/blockout.py`: greybox for board layouts A, B and C, the bunker on the stage camera, colour blocks and stops JSON.
- `tools/art/board_reset.py`: layout B rendered with one shared building kit, the generator composite and the staged copy.
- `tools/art/gen_reset.py`: PixelLab runs, Retro Diffusion and Gemini request files, and the free RD cost check.
- Sheet: `art/sheets/reset-compare@3x.png`.

**Credits.**
- **PixelLab:** 10 of the 23 trial generations used (13 left, $0). Breakdown:
  - 7 pixflux on the board: a flat colour block at init 300, 120, 90 and 60, and the scripted plate at 100, 180 and 240.
  - 2 pixflux on the room: greybox at 200 and 120.
  - 1 bitforge.
- **Retro Diffusion:** dry run only. $0.12 per request (2 images, RD Plus), and it is blocked at a $0 balance.
- **Gemini:** not called; there is no key yet.
- **Request files:** `prompts/reset-rd-{board,room}.json` and `prompts/reset-gemini-{board,room}.json`. Run them with `jq .body FILE | curl ... -d @-`; the command is in `gen_reset.py`.

**What worked**
- **Perspective held** in every pixflux result that kept the layout. The board stayed in strict elevation, and the room ceiling beams and floor converged on the VP. A locked blockout is the right control.
- **Strength is a cliff, not a dial.**
  - ≤ 120: reinvents. You get one tidy but generic awning-shop town, made-up text everywhere, lost roads and lost silhouettes (burger, kiosk, clock).
  - 300 on a flat block: returns the block.
  - **200–240 on a detailed scripted plate:** holds footprints, heights, windows and most colours, and adds hand-made brick and plank texture. Every gag prop still turns into fake text.
- **A greybox init stays grey** (8–9 colours, almost no material). Rooms need a colour-blocked init (`bunker-colour.png`).
- **Bitforge fails for plates.** It caps at 200 px (half our resolution), ignored the init layout, and the club style image only brought teal noise.
- **Consistency between rooms and street comes from the bible and kit, not the generator.** Generator looks change with seed and strength.

**Recommendation**
- **Board:** layout B with the reset pipeline. The generator is optional: it adds texture only, and the scripted plate already passes the consistency brief. Next, add the gag layer back (batch-1 copy and jokes) inside the module.
- **Remaining 11 rooms:** PixelLab pixflux, palette forced, at init 200–240 on each room's colour blockout. Budget 1–2 generations per room; 13 are left, enough for about 8 rooms before the Director decides on paid credit.
- **When enabled, try the ready files:** Retro Diffusion **RD Core** (up to 9 reference images, so the club mockup can be the style ref; $0.10 per image) and Gemini. Gemini output is not pixel-native, so it is a paint-over reference until it returns a clean grid.

**Cleanup workflow**
1. Run `blockout.py` to lock the camera, footprints, rooflines, sign bands, stops and UI.
2. Make a colour block or scripted plate with the kit.
3. Generate with pixflux at init 200–240, palette forced.
4. Run `snap.py`.
5. Composite through locks: keep generated pixels only inside facade or furniture bodies, and re-stamp the outline, ground floor, signs, roof props, roads and UI. Then apply the identity re-tint into the building's own ramp (`board_reset.composite`).
6. Run `deorphan` and `check.py`.
7. Finish by hand: gags, faces, and any leftover fake text.

The board took 0 hand pixels; all cleanup was scripted.

## Board ring (2026-12-19)
Decision: the board is the genre's classic ring (layout B). Two projections of the same ring are up for the Director: `art/sheets/board-ring@3x.png` (singles: `art/reset/board-b2-staged@3x.png`, `board-q-staged@3x.png`). Both use the same plots, road loop, 14 stops (`board-{b2,q}-stops.json`), 6 tokens, HUD and plaza panel ("WEEK 3 OF 16"). Scripted only (`tools/art/board_ring.py`, `board_ring_q.py`): 0 generator credits.

- **B2, front elevation (board B refined).** Each building has its own silhouette, roofline, window pattern and signature prop, with at least one batch-1 gag (list below). The side buildings stand on kerbed lots that run to the side road, with a cast shadow and hedges.
  - Module changes: facade width may vary inside the 48 px plot (26–44 px).
  - A building's one sign may sit on a top band (Megamart, the Bank entablature) or over the roof edge (Hovels).
  - Gag text on props is allowed (Sign 5, at most 6 characters: 25 HRS, -99%, 0.01%, FREE, TOILET, LIVE).
- **Q, board map (3/4 top-down).** One high camera for the whole board. Every building is a box facing south: its roof at full plan depth plus a squashed facade sliver (15 px ground storey with sign band and door, 6 px per upper storey). There are no side walls and no vanishing point.
  - Geometry: `QMOD`, `QSHAPE`, `q_box`, `layout_q` in `blockout.py`; greybox `board-q-grey.png`, `board-q-guides@3x.png`.
  - Props use the same angle (a top plus a front sliver; round things are ellipses). Signs stay frontal. Shadows fall 3 px down-right.
  - Roofs carry the gags: the helmet burger, the dumbbell in the sag, the rain cloud, the tarp with bricks, facing satellite dishes, the rooftop pool.
- **Gags per building:** CEO card, heart boxers on the line and Mum waiting up (home); helmet burger and sandbags; 25 HRS and the runaway trolley; three balls and a $ guitar; -99% and the chart crashing into a bin; 0.01% and a frowning coin; POLYTECH* and the fallen clock hands; Gig-O-Matic's rain cloud and its one-star rating; the FREE sofa and the dishes; TOILET; PIVOT vane and a wheel-less fixie; SW0LE plate and the sagging roof; the rope to nowhere and Brad; LIVE and the ring light.
  - Town-wide: the fallen W, BUS NEVER, the cat, the RENT water tower, and the moon TO LET (B2 only; Q has no sky).
- **Trade-off.** B2 reads as a street of shopfronts: signs are big and the board looks the same as the room camera's frontal language. Q reads as one place: roofs fill the ring, every building sits on its plot and shares one light and one angle, at the cost of shorter facades (signs stay legible, upper floors are one window row). Mild mode: only the laundry needs a swap (socks) on either board.

## Organic board (2026-12-19)
Director note: the rectangle of roads reads as a strict grid; the genre's classic boards felt like a town because paths wound between the buildings. Gameplay is unchanged (ring order, travel by ring distance, central panel, HUD). Sheet: `art/sheets/board-organic@3x.png` (B2 | Q over O | OE). Script: `tools/art/board_organic.py`, 0 generator credits.

- **O, primary (board map 3/4).** The loop is a closed spline footpath (cobbled, lit top/left edge, dark drop) wandering past every door. Each building has a short fork to a lit doorstep; the plate sits on the loop at the fork. Buildings stand at staggered ground lines (55–70 top, 192–200 bottom) with varied roof depths. Filler: a stream from the west edge under a plank bridge into a park pond with ducks, steps down past the Bank, lamp posts with light pools, benches, Megamart's car park (the trolley escaping down its drive), two back alleys with bins and the cat, an allotment, picket fence, hedges and trees between buildings. The panel (chamfered, gold bevel) sits on a plaza with a lobed, irregular edge.
- **OE, variant (front elevation).** The same plan, loop and filler with B2's elevation painters standing on it as flats (cars drawn flat too). It works, but flats on a winding path look pasted on; O reads as one place.
- **Same rules as Q/B2:** one projection per image, 1 px ink0 silhouettes, one Sign 5 sign per building, gold key from the upper left, 3 px down-right shadows, master palette, `deorphan`. Q's painters and B2's painters are reused unchanged; only placement and ground are new.
- **Client data:** `art/reset/board-o-stops.json` has `path.points` (closed, clockwise, from stop 0, a vertex every ~4 px; 779 px long) and per stop `x, y, path_index, arc, door`. Tokens animate along the points the short way round; travel cost stays ring distance. The panel rect is `PANEL` in the script (x 89–295, y 82–142).
- **Mild:** only Mum's washing line needs a swap (as on Q).

**What a serious visual upgrade would need (later)**
1. **Resolution and finish.** The board at 384×216 gives buildings ~40 px; on large screens it is a 5× or 10× integer scale, so it stays crisp but chunky. For more detail either a zoomed district view (rooms stay 384×216) or a board-only canvas at 2× (768×432) drawn at the same pixel density as the rooms. Decide before final art; every board asset is redrawn at the new size.
2. **Ground pass.** Hand-pixelled tiles for path, grass edges, water and plaza (Wang/autotile set at 8–16 px) replacing scripted masks: worn path edges, puddles, grass overhang, a water edge animation, night light pools that really fall off.
3. **Building pass.** An artist (or a paid generator, Retro Diffusion RD Core with the club mockup as style ref, then hand cleanup) per building at the final size, inside the locked footprints, doors and sign bands from this layout. The free PixelLab trial proved texture-only value and invents fake text.
4. **Life.** Ambient loops (pond ripples, lamp flicker, a walker, the trolley), token walk cycles along `path.points`, and a day/night tint.
5. **Layout lock first.** Keep the plot positions, loop and stops from O as the greybox (`board-o-grey.png`) that any artist or generator works over.

## Board v1: window over the ring (2026-12-20)
Director decision 2026-12-19: board O, and a location opens as a window in the centre of the board. Shipping files in `art/board/` (contract `board.json`), built by `tools/art/board_town.py` (+ `ui_window.py`, `vignettes.py`, `keepers.py`); 0 generator credits. Review: `art/board/staged-{idle,bunker,bunker-mild}@3x.png`, `guides@3x.png`.

- **Tightened O.** The 14 buildings hug the screen edge in ring order (5 top / 2 right / 5 bottom / 2 left) with 4–10 px between plots; the footpath runs right at the doors and swings out at the corners (around the water tower, the clock, BUS NEVER). The middle is a park (plaza, fountain, pond fed by the stream under the plank bridge) that the window covers. Roof depths are cut to 10–16 px so the top row clears the HUD and the bottom roofs clear the window. Same Q projection, painters and finish rules.
- **Window** 270×106 at (57, 61), inside the path and above the bottom roofs. Title plate; a 112×51 room vignette with the keeper's 48×51 bust standing in it (bottom-aligned, the keeper in their room); a cream speech bubble under it (3 lines × 104 px of Velvet 7, so keeper lines ≤ ~66 characters); a 6-row menu (10 px leading: label left, cost cyan, pay green, hours stone; locked rows ink5); a full-width raised gold Done plate. Frame = ink0 chamfered outline, gold bevel lit top/left, ink1 body, corner studs. Bubble text is ink1 without a shadow: the only exception to the ink0-shadow rule (dark text on paper).
- **Idle panel** 200×76 at (92, 75): week + whose plan (title), hours bar, 6 turn slots, goals, NEWS line, CHIP line. It is smaller than the window so the park shows around it.
- **Vignettes** are the room's stage camera at 1/3 scale (VP 56,19; back wall floor y 31; stage line y 42), story props in the left 64 px because the keeper covers the right.
- **Week clock** in the bottom-right corner: a town clock tower with a 16-tick dial (week 1 at twelve; the season ends when the hand comes round) and a WK plate. Hand and number are the overlay `clock/week-NN.png`. Gag: a NO REFUNDS notice on time.
- **Keepers**: Sergeant Gristle (r3 kit): paper garrison cap with chevrons, knitted grey brows, broken nose, walrus moustache, apron over an army tee, and a lit fry chewed like a cigar. Frames portrait / mouth1 / mouth2 / blink are whole 48×51 images.
- **Mild:** the plate differs only in Mum's washing line (socks and a cardigan for heart boxers and a bra).

## All 14 locations in the window (2026-12-20)
The other 13 keepers and vignettes at the bunker's finish, in the same system. Scripted only (`tools/art/vigkit.py`, `loc_vignettes.py`, `loc_keepers.py`, `loc_sheets.py`); 0 PixelLab generations. Review: `art/sheets/keepers@3x.png`, `art/sheets/vignettes@3x.png`, `art/board/staged-{club-velvet-hangover,gig-o-matic-hq,megamart}@3x.png`.

- **Vignettes** use the bunker's 1/3 stage camera through `vigkit` (`P`, `box`, `floor`, `checker_floor`, `lamp`, `tube`, `finish`): frontal wall dressing, boxes with tops below the horizon and VP-side faces only, story props and gags in the left 64 px. Each room keeps its board building's colour and one dominant ramp (measured: moms gold, megamart cyan, pawn dark gold/brad wood, crypto ink, bank pale stone, polytech coral, gig neon, blocks stone + green gloss, hovel skin, kombucha gold/tan brick, swole ink + cyan mirror, club ink, content pastel neon). Two or more gags each, from `docs/writing/locations.md` where it lists them (5YR PLAN and the racecar bed; RETURNS with a wedding cake, the runaway trolley; guitars all tagged 40 and the framed dress; the chart arrow up the wall and across the ceiling, -99%, the cardboard supercar; SAFE* with its footnote under the carpet, 0.01%, the pen on an anchor chain; PROBABLY, the rejection letter, the clock's fallen hands; FLEX, the desk rain cloud, the wellness door on a drinks machine; the taped lift, music through the crack, the cone on the missing step; 1BR wardrobe, the yacht-sticker deposit jar, damp and the drip bucket; the pivot board, the SCOBY in a lanyard, PIVOT; NO SELFIES on a mirror wall, the treadmill coat rack noted JAN; dead NO, the rope to nothing, the workbook; FIGHT/SORRY/MERCH, the plant with its own ring light and tick, the real mould).
- **Text** in vignettes and portraits is Sign 5 at native size (badges DEB, CVO, MUM, SWOLE; tags 40, $, $5); one hero neon per room at most (GIG, PIVOT, REGRETS).
- **Keepers** (48×51, Gristle's kit and finish): one silhouette read and one prop gag each. Mum (headscarf over rollers, specs down the nose, raised wooden spoon), Deb (silver bouffant, headset, cat-eyes, DEB badge), Vinnie (comb-over, jeweller's loupe eye, toothpick, $40 tag), Blaze (frosted spikes, wraparound shades reflecting a red crash, popped collar), Gerald (long pale dome, tufts, "shh" finger with a $ fee tag), Dean (mortarboard, monocle, white brows, self-awarded medals), GIGI (support-kiosk tablet on a gooseneck: screen face, one-star rating bar, cracked corner, claw arm with a 1-star card), Trev (flat cap, eye bags, tea, the padlocked ladder with a $5 tag), Landon (slicked wave, jumper over the shoulders, too many teeth, a house-shaped key fob), Skye (giant top-knot, round specs, kombucha jar), Brick (tiny head on huge traps, sweatband, SWOLE tank), Brad (r3 Brad at portrait size: dome, brow shelf, shades parked on his head, earpiece, folded arms with the MUM tattoo), Kenzie (ponytail fountain, pout, heart sticker, phone on a selfie stick).
- **Cast spread:** skin from all ramps (very deep: Dean; deep: Gristle, Skye, Brad; medium: Deb, Kenzie, Vinnie, Brick; light: Mum, Trev; pale: Gerald, Landon; spray tan: Blaze), ages about 20 to 70, slim (Gerald) to heavy (Vinnie) to massive (Brick, Brad).
- **Rim light** only where the room has a neon source: Blaze and Brick (cyan right), GIGI and Brad (magenta left, cyan right).
- **Mild:** only Mum's room needs it: heart boxers on the washing line become socks (`art/locations/moms-basement/vignette-mild.png`, listed in its `variants.json`). No keeper needed a mild frame.
- **Open:** portraits are bust frames; the 4 expressions per keeper (art-direction "Portraits") are still 3 mouths + blink, as for Gristle.
