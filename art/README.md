# art/: generated, palette-locked pixel art

Everything here is **output**. Edit the scripts in `tools/art/`, not the PNGs. Native files are 1× (384×216); `@3x` files are review previews only and never ship.

## Regenerate (Python 3 + Pillow)
```sh
python3 tools/art/town.py            # art/town/       board + stops.json
python3 tools/art/room_basement.py   # art/locations/moms-basement/
python3 tools/art/room_bunker.py     # art/locations/burger-bunker/
python3 tools/art/room_club.py       # art/locations/club-velvet-hangover/
python3 tools/art/stage.py           # staged@3x previews + art/sheets/batch1(.png, @3x)
python3 tools/art/check.py art                        # ship gate, must say "0 failing"
python3 tools/art/check.py art/sheets/batch1.png
```
The output is deterministic, with no randomness beyond fixed hashes. The basement and bunker read their snapped generator drafts from `docs/art/explorations/batch1/snapped/`. Generation (`tools/art/gen_batch1.py`, PixelLab, prompts in `docs/art/prompts/batch1-props.json`) is never needed to rebuild.

## Per scene folder
- `board.png` / `bg.png`: the plate (spicy). `*-mild.png` is the same plate with the mild signs.
- `signs.json` plus `signs/N-spicy|mild.png`: small patches. Paste the patch at `x,y` over the plate for the active mode. The client needs only the plate and the patches.
- `anims.json` plus `anim/<loop>_<k>.png`: each loop is a list of frame patches at `x,y` and `fps`, pasted over the plate. Loops never overlap. `anim/<loop>@3x.png` is a review strip.
- `preview@3x.gif`: all loops playing. `staged@3x.png`: a mock HUD, dialogue panel and r3 characters for review. They are not baked into the plates.
- `art/town/stops.json`: board spaces in clockwise ring order (`id, x, y`, token foot point) plus the corners.

## Checks (`tools/art/check.py`)
- Zero off-palette pixels against `docs/art/palette.json`, and no semi-transparent alpha.
- Zero orphans (the `snap.py` rule: a lone pixel with at least 6 of 8 same-coloured neighbours; glints allowed). Image borders are skipped. Anim frames and sign patches are also checked in place on their plate.
- `--ramps` prints the share of each ramp (the dominant-ramp rule).
- Renders run `archkit.deorphan()` as the final pass, so text shadows and dither seams can't leave orphans.

Library: `scene.py` (indexed canvas, ramp shift/tint, neon, text), `fonts.py` (Velvet 7 / Sign 5 glyphs), `archkit.py` (bricks, windows, signs, lamps, deorphan), `export.py` (plates, sign diffs, loop frames, previews).

## Art reset (review only, not shipped)
```sh
python3 tools/art/blockout.py         # art/reset/: board A/B/C + bunker greybox, guides@3x, colour blocks, stops
python3 tools/art/board_reset.py --base art/reset/snapped/board_pf_scr240.png   # board B final + staged@3x
python3 tools/art/reset_sheet.py      # art/sheets/reset-compare@3x.png
python3 tools/art/blockout.py q        # layout Q (board map 3/4) greybox, guides, stops
python3 tools/art/board_ring.py       # board ring: B2 (front elevation) + Q (board map), staged, art/sheets/board-ring@3x.png
python3 tools/art/board_organic.py    # organic ring: O (board map, primary) + OE (elevation), stops + path polyline, art/sheets/board-organic@3x.png
```
`art/reset/raw` and `snapped` hold the PixelLab test results (`tools/art/gen_reset.py`, jobs in `docs/art/prompts/reset-pixellab.json`); rebuilding never calls a generator. The rules are in `docs/art/art-direction.md`, "Camera and perspective".
