#!/usr/bin/env python3
"""loc_sheets.py: build all 13 location vignettes + keepers, the review sheets and three staged windows.

  python3 tools/art/loc_sheets.py
    -> art/locations/<id>/vignette.png (+ vignette-mild.png, variants.json where a gag is risqué, @6x review)
    -> art/keepers/<id>/{portrait,mouth1,mouth2,blink}.png (+ sheet@6x.png review)
    -> art/sheets/keepers@3x.png     all 14 keepers in ring order, named
    -> art/sheets/vignettes@3x.png   all 14 window vignettes with the keeper composed as in the window
    -> art/board/staged-{club-velvet-hangover,gig-o-matic-hq,megamart}@3x.png   the window over the board

Burger Bunker (the reference) is read from its shipped PNGs (vignettes.py / keepers.py build it).
Menus and bubble lines are real content from packages/content/data (read only).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import archkit as ak  # noqa: E402
import loc_keepers as LK  # noqa: E402
import loc_vignettes as LV  # noqa: E402
import ui_window as ui  # noqa: E402
from fonts import text_width  # noqa: E402
from scene import Canvas, from_image, upscale  # noqa: E402

RING = [s["id"] for s in json.loads((ROOT / "art/board/board.json").read_text())["stops"]]
LOC = {l["id"]: l for l in json.loads((ROOT / "packages/content/data/locations.json").read_text())}
SHORT = {  # two-line sheet labels (Sign 5)
    "moms-basement": ("MUM", ""), "burger-bunker": ("SGT.", "GRISTLE"), "megamart": ("DEB FROM", "CUST. SERV."),
    "pawn-and-prosper": ("VINNIE", "LOWBALL"), "crypto-kiosk": ("BLAZE", "CHAINSWORTH"),
    "bank-of-mild-regret": ("GERALD", "OVERDRAFT"), "polytechnic": ("DEAN C.", "CREDENTIAL"),
    "gig-o-matic-hq": ("GIGI", "THE APP"), "the-blocks": ("TREV THE", "CARETAKER"),
    "rent-a-hovel": ("LANDON", "LORDSWORTH"), "kombucha-loft": ("SKYE", "FERMENT"),
    "swole-gym": ("COACH BRICK", "DELTOID"), "club-velvet-hangover": ("BOUNCER", "BRAD"),
    "content-house": ("KENZIE", "KLOUT"),
}


def png(path) -> Canvas:
    return from_image(Image.open(path))


def keeper(lid, frame="portrait") -> Canvas:
    return png(ROOT / "art/keepers" / lid / f"{frame}.png")


def vignette(lid) -> Canvas:
    return png(ROOT / "art/locations" / lid / "vignette.png")


# ============================================================================ sheets
def keepers_sheet():
    cw, ch, cols = 56, 51 + 16, 7
    W, H = cols * cw + 8, 14 + 2 * ch + 4
    cv = Canvas(W, H, "ink1")
    cv.text("THE KEEPERS", 4, 3, "gold6", "ink0", "F7")
    cv.text("48X51 PORTRAITS, RING ORDER", W - text_width("48X51 PORTRAITS, RING ORDER", "F5") - 5, 5, "stone2", "ink0", "F5")
    for k, lid in enumerate(RING):
        x, y = 4 + (k % cols) * cw + 4, 14 + (k // cols) * ch
        cv.rect(x - 2, y + 40, 52, 11, "ink2"); cv.hline(x - 2, y + 51, 52, "gold2")
        ui.paste(cv, keeper(lid), x, y)
        a, b = SHORT[lid]
        cv.text_c(a, x + 24, y + 53, "stone3", "ink0", "F5")
        if b:
            cv.text_c(b, x + 24, y + 59, "stone2", "ink0", "F5")
    ak.deorphan(cv)
    out = ROOT / "art/sheets/keepers@3x.png"
    upscale(cv.image(), 3).save(out)
    return out


def vignettes_sheet():
    cols, cw, ch = 3, 118, 51 + 12
    rows = (len(RING) + cols - 1) // cols
    W, H = cols * cw + 6, 14 + rows * ch + 2
    cv = Canvas(W, H, "ink1")
    cv.text("THE WINDOW VIGNETTES", 4, 3, "gold6", "ink0", "F7")
    for k, lid in enumerate(RING):
        x, y = 4 + (k % cols) * cw, 14 + (k // cols) * ch
        name = LOC[lid]["name"]["spicy"].upper().replace("&", "+")
        if len(name) > 27:
            name = name[:26] + "."
        cv.text(name, x, y + 1, "stone3", "ink0", "F5")
        cv.rect(x - 1, y + 8, 114, 53, "ink0")
        ui.paste(cv, vignette(lid), x, y + 9)
        ui.paste(cv, keeper(lid), x + 64, y + 9)
    out = ROOT / "art/sheets/vignettes@3x.png"
    upscale(cv.image(), 3).save(out)
    return out


# ============================================================================ staged windows
STAGED = {
    "club-velvet-hangover": dict(
        title="Club Velvet Hangover", keeper="BOUNCER BRAD", mouth="mouth1",
        bubble="Chain's from my mum. Tattoo's for my mum. Be nice or I'll tell her.",
        menu=[("Dance it off", [("$40", "cyan4"), ("4h", "stone3")], True),
              ("Post a club selfie", [("1h", "stone3")], True),
              ("Garment Custody Assoc.", [("$10/h", "green2")], True),
              ("Senior Mixture Strategist", [("$19/h", "green2")], False),
              ("Mixology class", [("$300", "cyan4"), ("4h", "stone3")], True)]),
    "gig-o-matic-hq": dict(
        title="Gig-O-Matic HQ", keeper="GIGI", mouth="mouth2",
        bubble="Hi! I'm GIGI! You're an independent contractor! That means no!",
        menu=[("Complain at the kiosk", [("1h", "stone3")], True),
              ("Task Allocation Assoc.", [("$18/h", "green2")], True),
              ("Algorithm Babysitter", [("$31/h", "green2")], False),
              ("Chief Hustle Officer", [("$38/h", "green2")], False)]),
    "megamart": dict(
        title="MegaMart", keeper="DEB, CUSTOMER SERVICE", mouth="mouth1",
        bubble="Unexpected item in your bagging area? Hon, that's your whole life.",
        menu=[("Free-sample crawl", [("1h", "stone3")], True),
              ("Shelf Experience Assoc.", [("$11/h", "green2")], True),
              ("Aisle Ops Visionary", [("$32/h", "green2")], False),
              ("Retail Resilience class", [("$80", "cyan4"), ("4h", "stone3")], True),
              ("Sleep in the van", [("6h", "stone3")], False)]),
}


def staged(lid, plate_bits):
    import board_town as bt
    cfg = STAGED[lid]
    plate, loop, stops = plate_bits
    cv = plate.copy()
    bt.tokens(cv, stops, loop, visiting=1)
    ui.paste(cv, bt.clock_overlay(3), bt.CLOCK["x"], bt.CLOCK["y"])
    wx, wy, ww, wh = bt.WIN
    cv.shade(wx + 3, wy + wh, ww - 1, 2, -1); cv.shade(wx + ww, wy + 3, 2, wh - 1, -1)
    ui.paste(cv, ui.window_chrome(), wx, wy)
    R = {k: (wx + v[0], wy + v[1], v[2], v[3]) for k, v in ui.WIN_REL.items()}
    cv.text(cfg["title"], R["title"][0] + 4, R["title"][1] + 1, "gold6", "ink0", "F7")
    k = cfg["keeper"]
    cv.text(k, R["title"][0] + R["title"][2] - text_width(k, "F5") - 5, R["title"][1] + 3, "stone2", "ink0", "F5")
    ui.paste(cv, vignette(lid), R["vignette"][0], R["vignette"][1])
    ui.paste(cv, keeper(lid, cfg["mouth"]), R["portrait"][0], R["portrait"][1])
    bx, by, bw, bh = R["bubble"]
    ui.paste(cv, bt.bubble_patch(), bx, by)
    ui.button(cv, *R["done"])
    ak.deorphan(cv)
    bt.hud_text(cv)
    lines = ui.wrap(cfg["bubble"])
    assert len(lines) <= 3, (lid, lines)
    ui.bubble_text(cv, bx, by, bw, bh, lines)
    mx, my, mw, mh = R["menu"]
    ui.menu_rows(cv, mx, my, mw, cfg["menu"], hover=0)
    out = ROOT / f"art/board/staged-{lid}@3x.png"
    upscale(cv.image(), 3).save(out)
    return out


def main():
    LV.build()
    LK.build()
    print(keepers_sheet())
    print(vignettes_sheet())
    import board_town as bt
    import board_v2b as b2         # the live board (v2 B) under the staged windows
    import board_lot; board_lot.on()                 # with the painted buildings and the strip mall
    plate, loop, total, stops, spurs, B = b2.render(False)
    b2.contract(loop, total, stops, B)
    bt.WIN = b2.WIN
    bt.CLOCK.clear(); bt.CLOCK.update(b2.CLOCK)
    for lid in STAGED:
        print(staged(lid, (plate, loop, stops)))


if __name__ == "__main__":
    main()
