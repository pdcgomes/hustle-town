#!/usr/bin/env python3
"""refine_rooms.py: hand finish of the PixelLab keepers and rooms (docs/art/explorations/keepers/snapped/), as refine_bank.py does for Gerald:
our words on top, soft edges where an arm was cut off, and talking and blinking frames. loc_sheets.py builds the shipped files from here.
  python3 tools/art/refine_rooms.py out.png     -> review sheet of every room with its keeper's four frames
"""
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
from scene import from_image  # noqa: E402

SRC = Path(__file__).resolve().parents[2] / "docs/art/explorations/keepers/snapped"


def src(name, w):
    return from_image(Image.open(SRC / f"{name}.png").convert("RGBA").crop((0, 0, w, 51)))


def rows(cv, key, *lines):
    """Paint little rows of pixels: (y, x, "letters"), each letter a colour in key, a dot leaves the pixel alone."""
    for y, x, s in lines:
        for i, ch in enumerate(s):
            if ch != ".":
                cv.px(x + i, y, key[ch])


def edge(cv, left=None, right=None):
    """Close the outline where the body runs off the side; {row: inset} rounds a shoulder or an elbow."""
    w, h = cv.b.shape[1], cv.b.shape[0]
    for y in range(h):
        for ins, xs in ((left, range(w)), (right, range(w - 1, -1, -1))):
            n = (ins or {}).get(y, 0)
            xs = list(xs)
            if cv.b[y, xs[n]] >= 0:
                for x in xs[:n]:
                    cv.b[y, x] = -1
                cv.px(xs[n], y, "ink1")


# ------------------------------------------------------------------------------------------------ keepers
def gristle(f="portrait", mild=False):
    cv = src("gristle_1", 48)
    K = {"k": "ink1", "r": "coral1", "w": "stone4", "s": "brad3", "S": "brad4", "d": "brad2"}
    if f == "mouth1":
        rows(cv, K, (27, 26, "kkkkkk"), (28, 26, "kkrrkk"), (29, 26, "dkkkkd"))
    if f == "mouth2":
        rows(cv, K, (27, 26, "kwwwwk"), (28, 25, "kkkkkkk"), (29, 25, "kkrrrkk"), (30, 26, "kkkkkk"), (31, 26, "dssssd"))
    if f == "blink":
        rows(cv, K, (17, 19, "SSSSSS"), (18, 19, "kkkkkk"), (17, 29, "SSS"), (18, 29, "kkk"))
    edge(cv)
    ak.deorphan(cv)
    return cv


def brad(f="portrait", mild=False):
    cv = src("brad_1", 48)
    K = {"k": "ink0", "r": "coral1", "w": "stone4", "s": "gold4", "d": "gold3", "l": "gold1", "g": "stone3"}
    rows(cv, K, (16, 23, "sssss"), (17, 23, "ssssssss"), (17, 24, "llllll"), (18, 25, "dddd"))      # he had no mouth
    if f == "mouth1":
        rows(cv, K, (17, 24, "llllll"), (18, 24, "lkkkkl"), (19, 25, "llll"))
    if f == "mouth2":
        rows(cv, K, (16, 24, "llllll"), (17, 23, "lwwwwwl"), (18, 23, "lkkrrkl"), (19, 24, "lllll"))
    if f == "blink":                                                 # behind shades nobody sees a blink: the light slides across
        rows(cv, K, (9, 24, "k"), (8, 27, "g"), (9, 26, "gg"), (10, 25, "gg"))
    # MUM, on the forearm
    cv.rect(5, 43, 17, 7, "gold4"); cv.rect(4, 45, 19, 3, "gold4")
    cv.text("MUM", 6, 44, "ink1", None)
    edge(cv, {37: 3, 38: 2, 39: 1, 48: 1, 49: 2, 50: 3})
    ak.deorphan(cv)
    return cv


def vinnie(f="portrait", mild=False):
    cv = src("vinnie_1", 48)
    K = {"k": "ink1", "r": "coral1", "w": "stone4", "G": "gold6", "s": "tan5", "m": "skin2", "l": "brad2"}
    if f == "mouth1":
        rows(cv, K, (25, 17, "kkkkkk"), (26, 17, "lkrrkkl"), (27, 18, "llll"))
    if f == "mouth2":
        rows(cv, K, (25, 16, "kwwGwwk"), (26, 16, "kkkkkkk"), (27, 17, "krrrk"), (28, 18, "lll"))
    if f == "blink":
        rows(cv, K, (15, 16, "mmmm"), (16, 16, "mmmm"), (17, 16, "kkkk"), (18, 25, "kkkk"))
    # everything is forty
    cv.rect(29, 28, 15, 10, "ink1"); cv.rect(30, 29, 13, 8, "tan5"); cv.hline(30, 29, 13, "stone4")
    cv.text_c("$40", 36, 31, "coral1", None)
    edge(cv, {28: 3, 29: 2, 30: 1})
    ak.deorphan(cv)
    return cv


# ------------------------------------------------------------------------------------------------ rooms
def sign(cv, x, y, w, h, base, lit, dark):
    cv.rect(x - 1, y - 1, w + 2, h + 2, "ink0"); cv.rect(x, y, w, h, base); cv.hline(x, y, w, lit); cv.hline(x, y + h - 1, w, dark)


def bunker(mild=False):
    cv = src("bunker_2", 112)
    sign(cv, 15, 34, 29, 13, "gold6", "gold7", "gold4")             # the safety record
    ak.deorphan(cv)
    cv.text_c("0 DAYS", 29, 35, "ink1", None); cv.text_c("NO FIRE", 29, 41, "coral0", None)
    return cv


def club(mild=False):
    cv = src("club_1", 112)
    cv.rect(10, 28, 36, 13, "neon0")                                # the rope: tied to a post at one end and to nothing at the other
    cv.hline(10, 28, 36, "ink0"); cv.hline(10, 40, 36, "ink0")
    cv.rect(24, 41, 5, 5, "ink1")
    ak.deorphan(cv)
    for x, y in ((7, 31), (8, 33), (8, 35), (9, 37), (10, 39), (10, 41), (11, 43), (12, 45), (14, 46)):
        cv.rect(x, y, 2, 2, "coral2")
    sign(cv, 14, 30, 41, 9, "ink1", "ink2", "ink0")
    cv.text("NO", 16, 32, "ink5", None); cv.text("REGRETS", 26, 32, "neon5", None)
    return cv


def pawn(mild=False):
    cv = src("pawn_1", 112)
    ak.deorphan(cv)
    for x in (5, 18):                                               # every dream has a price; it's the same price
        sign(cv, x, 23, 11, 7, "tan5", "stone4", "tan4")
        cv.text("40", x + 2, 24, "coral1", None)
    return cv


KEEPERS = {"burger-bunker": ("Sergeant Gristle", gristle), "club-velvet-hangover": ("Bouncer Brad", brad), "pawn-and-prosper": ("Vinnie Lowball", vinnie)}
ROOMS = {"burger-bunker": bunker, "club-velvet-hangover": club, "pawn-and-prosper": pawn}


if __name__ == "__main__":
    n = len(ROOMS)
    sh = Image.new("RGBA", (112 * 4 + 12, 55 * n), (90, 80, 100, 255))
    for j, lid in enumerate(ROOMS):
        v = ROOMS[lid]().image()
        for i, f in enumerate(("portrait", "mouth1", "mouth2", "blink")):
            m = v.copy(); m.alpha_composite(KEEPERS[lid][1](f).image(), (64, 0)); sh.paste(m, (i * 116, j * 55))
    sh.resize((sh.width * 4, sh.height * 4), 0).save(sys.argv[1])
