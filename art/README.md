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

## Live board (shipping): `art/board/`, board v2 option B "River Split"
```sh
python3 tools/art/board_town.py       # window/ chrome, keepers, bunker vignette (its v1 plate now goes to art/board/v1/)
python3 tools/art/board_v2b.py        # LIVE: board.png, board-mild.png, board.json, staged-*@3x, guides@3x (+ art/board/v2/b/ copy)
python3 tools/art/check.py art        # must say "0 failing"
```
- Adopted 2026-12-21, replacing the v1 organic ring (`board_town.py`, retired; rerunning it writes v1 to `art/board/v1/` and never touches the live plate). Run `board_town.py` first if the window chrome changed, then `board_v2b.py`.
- Review stagings written with the live board: `staged-idle@3x.png`, `staged-bunker@3x.png` / `-mild`, `staged-{club-velvet-hangover,gig-o-matic-hq,megamart}@3x.png`, `guides@3x.png` (hud, window, idle, clock, path, stops, hit rects).
- `board.json`: every rect is `{x,y,w,h}` in **absolute native board px** (384×216); image paths are relative to `art/board/`. `window.*` and `idle.*` sub-rects are absolute too. `stops[]` are in clockwise ring order: `x,y` = token foot point on the path (the plate), `door` = the doorstep the fork leads to, `hit` = the clickable building (roof + facade). `path.points` is the closed loop, clockwise from stop 0, a vertex every ~4 px; each stop is one of its vertices. Walk tokens along it the short way round; travel cost stays ring distance.
- `board.png` / `board-mild.png`: full plates, HUD strip blank (ink0 with a gold2 bottom row). Mild differs only in Mum's washing line.
- `clock` in `board.json`: the overlay's rect, `dial` (the face's middle pixel) and `num` (where the number goes). The plate has the empty tower; the game draws the wedge, hand and hours left (`apps/client/src/board/WeekClock.tsx`).
- `window/frame.png` (270×106, at `window.x,y`): frame, title plate, vignette and menu wells. Draw in order: frame, `vignette`, keeper portrait at `window.portrait` (inside the vignette), `window/bubble.png` at `window.bubble` (tail on top), bubble text, menu rows, `window/done.png` (`done-down.png` while pressed) at `window.done`.
  - Title: Velvet 7 gold6 at title.x+4, title.y+1 (ink0 shadow); keeper name optional, Sign 5 stone2, right-aligned.
  - Bubble (112×37): the tail is rows 0–2, over the vignette's last two rows. Text: Velvet 7 ink1, **no shadow**, at bubble.x+4, bubble.y+4, wrapped to 104 px, max 3 lines at 10 px leading (rows 4–34 are clear).
  - `done.png` and `done-down.png` are blank plates: the client writes the label (DONE, BACK).
  - Menu: row k at menu.y + 10k (6 rows), `window/row-hover.png` under the hovered/selected row; label at x+7, y+1 (stone3, hovered stone4, locked ink5); right-aligned metas, 5 px apart, ending at menu.x+w−2: cost cyan4, pay green2, hours stone3. All with an ink0 shadow.
- `window/idle.png` (200×76, at `idle.x,y`): title plate, divider; the rest is drawn by the game. `idle.week` (gold6) and `idle.player` (neon4) sit on the title plate; `idle.goals` holds up to three 9 px rows (`idle.bar` is the first bar's interior), a goal's name in Velvet 7 (stone3, green2 once met) and its bar (fill cyan2, top row cyan4; green2 once met); `idle.turns` = up to 6 slots of 13×13, two rows of three at a 14 px pitch, drawn by the game for whoever plays (`turn-slot.png`, `turn-slot-active.png`, token inside); `headline` and `chip`: a Sign 5 label (NEWS coral3 / CHIP neon4) then Velvet 7 at +25 px (stone4 / neon5).
- `window/nine.png`: 24×24 9-slice of the frame (8 px corners) for any other panel.
- Keepers: `art/keepers/<location>/{portrait,mouth1,mouth2,blink}.png`, whole 48×51 frames (transparent): talk = cycle mouth1/mouth2/portrait at 8–10 fps, blink ~120 ms every few seconds. Vignettes: `art/locations/<location>/vignette.png` (112×51, opaque).

## All locations (shipping): `art/locations/<id>/vignette.png`, `art/keepers/<id>/`
```sh
python3 tools/art/loc_sheets.py       # 14 vignettes + keepers, sheets, 3 staged windows
python3 tools/art/check.py art        # the new files must pass (zero off-palette, zero orphans)
```

The bank and Gerald are painted by PixelLab and finished by `tools/art/refine_bank.py` (sources in `docs/art/explorations/bakeoff/snapped/`); `loc_sheets.py` picks them up from there. `refine_rooms.py` does the same for the other thirteen (prompts in `docs/art/prompts/keepers-pixellab.json`, sources in `docs/art/explorations/keepers/`); new painted rooms go in its `KEEPERS` and `ROOMS`.
- Same contract as the bunker: `vignette.png` 112×51 opaque; keeper frames `portrait|mouth1|mouth2|blink.png` 48×51 transparent. `@6x`/`sheet@6x` are review only.
- `variants.json` (only where a gag is risqué) maps a file to its mild twin: `{"vignette.png": {"mild": "vignette-mild.png"}}`. Today only moms-basement has one.
- Review: `art/sheets/keepers@3x.png`, `art/sheets/vignettes@3x.png`, `art/board/staged-{club-velvet-hangover,gig-o-matic-hq,megamart}@3x.png`.

## Painted words
```sh
python3 tools/art/check_text.py       # finds every painted word in the shipped PNGs: whole, 1 px clear all round, enough contrast
```
- `Canvas.text()` uses Sign 5P (`fonts.F5P`): Sign 5 with wider V, K, & and %, and open 6, 8 and 9. The client's own Sign 5 (`art/fonts/`) is unchanged.
- Shadows and neon glow stay outside 3x5 letters. In vignettes, a sign near a lamp, a screen or props goes through `vigkit.label()`, which paints it last.
- A sign is its word + 2 px each way. Add new words to the list in `check_text.py`.

## Menus (shipping): `art/ui/`, `art/fonts/velvet7-*.woff2`
```sh
python3 tools/art/ui_title.py         # art/ui/title/: the title scene in layers + title.json (rects), staged@3x
python3 tools/art/ui_menus.py         # art/ui/{chrome,icon,pawn,scene}/, review sheet art/sheets/ui-menus@2x.png
python3 tools/art/webfont.py --proof  # Velvet 7 as a webfont, regular and bold (needs `pip install fonttools brotli`), proof in art/sheets/
python3 tools/art/check.py art        # must say "0 failing"
```
- `title/`: draw `sky`, `blimp` (slides), `front` (+ `front-mild` patch), then `bulbs` and `dead` (the failing T) toggled, `trolley` (rolls). `title.json` holds each rect, `menu` (empty wall for the buttons) and `scene` (the crop for upright phones); `wall` tiles City Hall's brick.
- `chrome/`: 16×16 9-slices with 5 px corners (`card*`, `paper` 24×24 with 8 px; `note` has its tail on the left). Buttons are `btn|go|bad` × rest, `-hover`, `-down`; `on` is the chosen state. The sheet frame is `art/board/window/nine.png`.
- `icon/`: goal families 24×24, medals 13×17, one-colour glyphs 13×12. `pawn/`: `p0`–`p5` 28×36 in seat order, plus `crown`, `shades`, `blind` overlays on the same box.
- `scene/`: `pass` (the active pawn goes at 118,27), `winner` (pawns on the podium steps in `PODIUM`), `masthead`, `scores`, `online`, `chip`.
- The webfont is 10 font pixels to the em: at 10 px × a whole number it lands on the pixel grid.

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

## Board v2 composition options (review drafts, not shipped): `art/board/v2/`
```
python3 tools/art/board_v2.py         # blockout-{a,b,c}.png, stops-{a,b,c}.json, key-b.png, sheets/board-v2-options@3x.png
```
- Three from-scratch compositions as flat blockouts (A hillside terraces, B river split, C old-town streets) and a rough painted colour key of B. `stops-*.json` is a draft `board.json` fragment (window, clock, path, stops with door and hit). The script fails if ring order, hit sizes (>= 28 px) or window/HUD clearance break.

## Board v2 B "River Split" (source history of the live board): `art/board/v2/b/`
```
python3 tools/art/board_v2b.py        # also: v2/b/{board,board-mild}.png, board.json, staged-{idle,window}@3x, guides@3x, sheets/board-v2b-refined@3x.png
```
- The Director's pick from the v2 blockouts, painted to final quality in the v1 camera and kit (board_ring_q), then adopted as the live board. `art/board/v2/b/` is the same output kept beside the blockouts; the sheet compares it with retired v1. Window and idle rects are unchanged from v1; the clock sits at x325 y19 (same 19x28 overlay frames).
- Mild differs only in Mum's washing line, as on the live board. The script fails if a hit rect is < 28 px, overlaps another, the window or the HUD, or the path enters the window.

## The painted board

`python3 tools/art/board_v2b.py` (or `board_paint.py`) writes the live board. Layout, taps and signs stay in `board_v2b.py`; `board_paint.py` swaps in PixelLab sprites (`docs/art/explorations/map/raw/`, prompts in `docs/art/prompts/map-pixellab.json`, made with `gen_map.py`), richer ground and water, and everything that moves: `art/board/anim/*.png` + `anim.json` (one ongoing loop plus small events, each with its own running order). The client plays them in `apps/client/src/board/Ambient.tsx`; nothing moves when the player's device asks for reduced motion.

The strip mall round the park (concrete, road, lamps, cars, puddles, the phone map's bridges) is `board_lot.py`; the other nine painted shops, with their signs and small events, are `board_shops.py`. `board_lot.on()` puts both on either map. A new event goes in `board_shops.EVENTS` and reaches both maps by itself.

Phones held upright use a second, tall map: `tools/art/board_tall.py` (run by `board_v2b.py`) re-places the same buildings round a park and writes `art/board/tall/{board,board-mild}.png`, `board.json` (`safe` = what every phone shows, `room` = where a location opens) and `anim/`. New building art lands on both maps.
