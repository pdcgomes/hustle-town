#!/usr/bin/env python3
"""ui_menus.py: pixel chrome and artwork for every menu, native 1x under art/ui/.

  chrome/    9-slices (16x16, 5 px corners unless noted), used by the client as CSS border-images:
             btn, btn-hover, btn-down; go-* (primary, neon); bad-* (danger, coral); on (selected, gold);
             well (recess), panel (raised card), input, focus, card, card-on, card-off (goal cards),
             wallpaper, paper (the Tattler), note (Chip's speech), tab, tab-on, track, knob, head-row
  icon/      fam-{wealth,education,career,clout,mixed} 24x24, medal-{1,2,3} 13x15, and 13x13 one-colour glyphs
  pawn/      p0..p5 28x36 big pawns in the player colours, crown, shades, blindfold
  scene/     pass 264x72, winner 264x92, masthead 240x26, scores 240x26, online 264x56, chip 48x48 (his face, for barks)

House style: docs/art/art-direction.md. Buttons are chunky keys: ink0 outline, a lit top row, a 2 px lip below the
face that disappears when pressed. Gold means chosen, neon means go, coral means careful.

  python3 tools/art/ui_menus.py       # then: python3 tools/art/check.py art/ui
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import fonts  # noqa: E402
import ui_window as win  # noqa: E402
from scene import C, Canvas, chk, from_image, shift, tint, upscale  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/ui"
CAST = ROOT / "docs/art/explorations/r3/hand"
CHIP = ROOT / "docs/art/explorations/title/raw"
PAWNS = [("neon", 1), ("cyan", 1), ("gold", 3), ("green", 0), ("coral", 0), ("stone", 0)]


# ================================================================ chrome
def slab(w, h, fill, outline="ink0") -> Canvas:
    """A block with 1 px chamfered corners."""
    cv = Canvas(w, h, None)
    cv.rect(1, 0, w - 2, h, outline); cv.rect(0, 1, w, h - 2, outline)
    cv.rect(1, 1, w - 2, h - 2, fill)
    return cv


def key(face, top, side, lip, edge, down=False, n=16) -> Canvas:
    """A chunky key: outline, coloured rim, lit face, 2 px lip."""
    cv = slab(n, n, lip)
    y = 2 if down else 0
    h = n - (2 if down else 3)
    if down:
        cv.rect(1, 1, n - 2, 2, "ink1")
    cv.rect(1, y + 1, n - 2, h - y, edge)
    cv.rect(2, y + 2, n - 4, h - y - 2, face)
    cv.hline(2, y + 2, n - 4, side if down else top)
    cv.hline(2, h - 1, n - 4, side)
    if not down:
        cv.hline(1, h + 1, n - 2, lip)
    return cv


def chrome() -> dict[str, Canvas]:
    o: dict[str, Canvas] = {}
    for name, f, t, s, lip, e in (
        ("btn", "ink4", "ink5", "ink3", "ink2", "gold3"), ("btn-hover", "ink5", "ink6", "ink4", "ink2", "gold5"),
        ("go", "neon2", "neon4", "neon1", "neon0", "neon4"), ("go-hover", "neon3", "neon5", "neon2", "neon0", "neon6"),
        ("bad", "coral1", "coral3", "coral0", "ink1", "coral3"), ("bad-hover", "coral2", "coral3", "coral1", "ink1", "stone3")):
        o[name] = key(f, t, s, lip, e)
    o["btn-down"] = key("ink3", "ink3", "ink3", "ink2", "gold2", True)
    o["go-down"] = key("neon1", "neon1", "neon1", "neon0", "neon3", True)
    o["bad-down"] = key("coral0", "coral0", "coral0", "ink1", "coral2", True)
    # selected segment / tab / choice: a gold plate, ink text goes on it
    cv = slab(16, 16, "gold6"); cv.hline(1, 1, 14, "gold8"); cv.vline(1, 2, 12, "gold7"); cv.hline(1, 14, 14, "gold4"); cv.vline(14, 2, 12, "gold5")
    o["on"] = cv
    # recess: toggles and lists sit in it
    cv = slab(16, 16, "ink1"); cv.hline(1, 1, 14, "ink0"); cv.vline(1, 1, 14, "ink0"); cv.hline(1, 14, 14, "ink4"); cv.vline(14, 2, 13, "ink3")
    o["well"] = cv
    # raised card
    cv = slab(16, 16, "ink2"); cv.hline(1, 1, 14, "ink4"); cv.vline(1, 2, 12, "ink4"); cv.hline(1, 14, 14, "ink1"); cv.vline(14, 2, 12, "ink1")
    o["panel"] = cv
    cv = slab(16, 16, "ink0"); cv.box(1, 1, 14, 14, "ink5"); cv.hline(2, 2, 12, "ink1")
    o["input"] = cv
    cv = slab(16, 16, "ink0"); cv.box(1, 1, 14, 14, "cyan4"); cv.hline(2, 2, 12, "ink1")
    o["focus"] = cv
    # goal cards: a pawn ticket. Punched corners; the picked one is lit and gold-rimmed
    for name, f, rim, lit, lo in (("card", "ink2", "ink5", "ink6", "ink3"), ("card-on", "neon0", "gold6", "gold8", "gold4"), ("card-off", "ink1", "ink3", "ink3", "ink2")):
        cv = Canvas(24, 24, None)
        cv.rect(3, 0, 18, 24, "ink0"); cv.rect(0, 3, 24, 18, "ink0"); cv.rect(1, 2, 22, 20, "ink0"); cv.rect(2, 1, 20, 22, "ink0")
        cv.rect(3, 1, 18, 22, rim); cv.rect(1, 3, 22, 18, rim); cv.rect(2, 2, 20, 20, rim)
        cv.rect(3, 3, 18, 18, f)
        if name == "card-on":
            cv.box(2, 2, 20, 20, rim); cv.box(3, 3, 18, 18, "gold2")
        cv.hline(3, 1, 18, lit); cv.vline(1, 3, 18, lit); cv.hline(3, 22, 18, lo); cv.vline(22, 3, 18, lo)
        for (x, y) in ((2, 2), (21, 2), (2, 21), (21, 21)):
            cv.px(x, y, "ink0")
        o[name] = cv
    # newsprint: a torn bottom edge
    cv = Canvas(24, 24, None)
    cv.rect(0, 0, 24, 24, "ink0"); cv.rect(1, 1, 22, 21, "stone3"); cv.hline(1, 1, 22, "stone4"); cv.vline(22, 2, 20, "stone2")
    for x in range(1, 23):
        cv.vline(x, 21 + (1 if (x // 2) % 2 else 0), 2, "stone2" if (x // 2) % 2 == 0 else "ink0")
    cv.hline(1, 23, 22, "ink0")
    o["paper"] = cv
    # Chip's speech: cream, with a tail on the left
    cv = Canvas(24, 20, None)
    cv.rect(5, 0, 17, 20, "ink0"); cv.rect(4, 1, 20, 18, "ink0"); cv.rect(5, 1, 18, 18, "stone3"); cv.hline(5, 1, 18, "stone4"); cv.hline(5, 18, 18, "stone2")
    for k in range(4):
        cv.hline(k, 6 + k, 6 - k, "ink0") if k == 0 else None
    cv.stamp(0, 5, ["KKKKK.", "KwwwwW", ".KKwwW", "...KwW", "....KW"], {"K": "ink0", "w": "stone3", "W": "stone3"})
    o["note"] = cv
    # tabs: folder tabs standing on the sheet's bar
    for name, f, t, rim in (("tab", "ink1", "ink2", "ink4"), ("tab-on", "ink4", "ink6", "gold5")):
        cv = Canvas(16, 16, None)
        cv.rect(1, 0, 14, 16, "ink0"); cv.rect(0, 1, 16, 15, "ink0"); cv.rect(1, 1, 14, 15, rim); cv.rect(2, 2, 12, 14, f); cv.hline(2, 2, 12, t)
        o[name] = cv
    # volume
    cv = Canvas(16, 9, None); cv.rect(0, 1, 16, 7, "ink0"); cv.rect(1, 2, 14, 5, "ink1"); cv.hline(1, 2, 14, "ink2"); cv.hline(1, 6, 14, "ink4")
    o["track"] = cv
    cv = key("gold6", "gold8", "gold5", "gold3", "gold4", n=16).crop(0, 0, 16, 16)
    for x in (6, 9):
        cv.vline(x, 4, 7, "gold3"); cv.vline(x + 1, 4, 7, "gold8")
    o["knob"] = cv
    # the bar of a progress meter
    cv = Canvas(12, 9, None); cv.rect(1, 0, 10, 9, "ink0"); cv.rect(0, 1, 12, 7, "ink0"); cv.rect(1, 1, 10, 7, "ink1"); cv.hline(1, 1, 10, "ink0"); cv.hline(1, 7, 10, "ink3")
    o["meter"] = cv
    # sheet wallpaper: tone on tone
    cv = Canvas(32, 32, "ink1")
    for (x, y) in ((4, 4), (20, 20)):
        cv.stamp(x, y, ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."], {"#": "ink2"})
    for (x, y) in ((21, 5), (5, 21)):
        cv.stamp(x, y, [".##.", ".##.", "..#.", ".##.", "####"], {"#": "ink2"})
    o["wallpaper"] = cv
    # leader row of a table
    cv = Canvas(16, 16, "neon0"); cv.hline(0, 0, 16, "neon2"); cv.hline(0, 15, 16, "ink1")
    o["row-on"] = cv
    # screw holes for the frame's corners come with window/nine.png, reused as the sheet frame
    return o


# ================================================================ icons
def disc(cv, cx, cy, r, c, lit, dark):
    cv.ellipse(cx, cy, r + 1, r + 1, "ink0"); cv.ellipse(cx, cy, r, r, dark); cv.ellipse(cx - .5, cy - .5, r - .6, r - .6, c)
    cv.ellipse(cx - 1.5, cy - 1.8, r - 2.6, r - 2.8, lit) if lit else None


def families() -> dict[str, Canvas]:
    o = {}
    # wealth: a money bag that has burst its seam
    cv = Canvas(24, 24, None)
    cv.ellipse(12, 15, 10.4, 8.6, "ink0"); cv.poly([(8, 8), (15, 8), (18, 2), (5, 2)], "ink0")
    cv.ellipse(12, 15, 9.4, 7.6, "gold3"); cv.ellipse(11, 14, 8, 6.4, "gold4"); cv.ellipse(9, 12.5, 4.5, 3.4, "gold5")
    cv.poly([(9, 7), (14, 7), (16, 3), (7, 3)], "gold4"); cv.hline(7, 3, 9, "gold6"); cv.rect(8, 7, 8, 2, "coral2"); cv.hline(8, 7, 8, "coral3")
    cv.ellipse(12.5, 15.5, 4.6, 5, "gold3"); cv.text("$", 10, 12, "gold8", None, "F7")      # one flat tone behind it, or its gaps fill in
    cv.rect(18, 19, 6, 4, "ink0"); cv.rect(19, 20, 4, 2, "gold7"); cv.rect(1, 20, 6, 4, "ink0"); cv.rect(2, 21, 4, 2, "gold6")
    o["wealth"] = cv
    # education: mortarboard, tassel, and a price tag's worth of learning
    cv = Canvas(24, 24, None)
    cv.poly([(5, 11), (18, 11), (18, 18), (12, 21), (5, 18)], "ink0"); cv.poly([(6, 12), (17, 12), (17, 17), (12, 19), (6, 17)], "cyan1"); cv.vline(6, 12, 6, "cyan2"); cv.vline(7, 12, 6, "cyan2")
    cv.poly([(12, 1), (23, 8), (12, 15), (0, 8)], "ink0"); cv.poly([(12, 3), (21, 8), (12, 13), (2, 8)], "cyan2"); cv.poly([(12, 3), (20, 7), (12, 11), (4, 7)], "cyan3")
    cv.rect(11, 6, 3, 2, "gold6"); cv.line(13, 7, 20, 10, "gold6"); cv.rect(20, 10, 2, 7, "gold5"); cv.rect(19, 16, 4, 5, "ink0"); cv.rect(20, 16, 2, 4, "gold6")
    o["education"] = cv
    # career: a briefcase with a tie caught in it
    cv = Canvas(24, 24, None)
    cv.rect(7, 2, 10, 6, "ink0"); cv.rect(8, 3, 8, 5, "gold2"); cv.rect(10, 5, 4, 3, "ink0")
    cv.rect(1, 6, 22, 15, "ink0"); cv.rect(0, 7, 24, 13, "ink0"); cv.rect(1, 7, 22, 13, "gold3"); cv.hline(1, 7, 22, "gold5"); cv.vline(1, 8, 11, "gold4"); cv.hline(1, 19, 22, "gold2")
    cv.hline(1, 13, 22, "gold1"); cv.hline(1, 14, 22, "gold2")
    for x in (4, 18):
        cv.rect(x, 12, 2, 4, "gold7")
    cv.poly([(10, 13), (14, 13), (15, 20), (12, 23), (9, 20)], "ink0"); cv.poly([(11, 13), (13, 13), (14, 20), (12, 22), (10, 20)], "coral2"); cv.line(10, 18, 13, 15, "coral3"); cv.line(11, 21, 14, 18, "coral3")
    o["career"] = cv
    # clout: a phone that loves you back
    cv = Canvas(24, 24, None)
    cv.rect(4, 0, 15, 24, "ink0"); cv.rect(3, 1, 17, 22, "ink0"); cv.rect(4, 1, 15, 22, "stone1"); cv.vline(4, 1, 22, "stone2"); cv.rect(5, 3, 13, 16, "neon2"); cv.rect(5, 3, 13, 3, "neon1")
    cv.rect(10, 20, 3, 2, "ink2")
    cv.stamp(6, 6, [".KK...KK.", "KwwK.KwwK", "KwwwKwwwK", "KwwwwwwwK", ".KwwwwwK.", "..KwwwK..", "...KwK...", "....K...."], {"K": "ink0", "w": "stone4"})
    cv.rect(13, 0, 11, 9, "ink0"); cv.rect(14, 1, 9, 7, "coral1"); cv.text("99", 15, 2, "stone4", None)
    o["clout"] = cv
    # mixed: every plate in the air at once
    cv = Canvas(24, 24, None)
    for (x, y, a, b) in ((4, 9, "gold6", "gold4"), (12, 3.6, "neon4", "neon2"), (20, 9, "cyan4", "cyan2")):
        cv.ellipse(x, y, 4.2, 3.8, "ink0"); cv.ellipse(x, y, 3.2, 2.8, b); cv.ellipse(x - .6, y - .6, 2.2, 1.8, a)
    cv.ellipse(12, 12, 3.6, 3.6, "ink0"); cv.ellipse(12, 12, 2.6, 2.6, "skin2"); cv.rect(10, 11, 1, 1, "ink0"); cv.rect(13, 11, 1, 1, "ink0"); cv.hline(11, 13, 2, "coral1")
    cv.poly([(6, 24), (8, 16), (16, 16), (18, 24)], "ink0"); cv.poly([(8, 23), (9, 17), (15, 17), (16, 23)], "green1"); cv.vline(12, 17, 7, "green0")
    cv.line(8, 18, 4, 14, "ink0"); cv.line(9, 18, 5, 14, "skin2"); cv.line(16, 18, 20, 14, "ink0"); cv.line(15, 18, 19, 14, "skin2")
    o["mixed"] = cv
    for c in o.values():
        ak.deorphan(c)
    return o


GLYPH = {
    "play": ["..kk.......", "..kkkk.....", "..kkkkkk...", "..kkkkkkkk.", "..kkkkkkkkk", "..kkkkkkkk.", "..kkkkkk...", "..kkkk.....", "..kk......."],
    "dice": ["kkkkkkkkk..", "k.......k..", "k.kk....k..", "k.kk....k..", "k...kk..k..", "k...kk..k..", "k.....kk.k.", "k.....kkkk.", "kkkkkkkkk.."],
    "globe": ["...kkkkk...", "..k..k..k..", ".k...k...k.", ".kkkkkkkkk.", ".k...k...k.", ".kkkkkkkkk.", ".k...k...k.", "..k..k..k..", "...kkkkk..."],
    "gear": ["....kkk....", ".kk.kkk.kk.", ".kkkkkkkkk.", "..kkk.kkk..", "kkkk...kkkk", "..kkk.kkk..", ".kkkkkkkkk.", ".kk.kkk.kk.", "....kkk...."],
    "note": ["....kkkkkk.", "....kkkkkk.", "....k....k.", "....k....k.", "....k....k.", "..kkk..kkk.", ".kkkk.kkkk.", ".kkkk.kkkk.", "..kk...kk.."],
    "speaker": ["....kk...k.", "...kkk.k..k", ".kkkkk..k.k", ".kkkkk..k.k", ".kkkkk..k.k", ".kkkkk..k.k", ".kkkkk..k.k", "...kkk.k..k", "....kk...k."],
    "house": [".....k.....", "....kkk....", "...kkkkk...", "..kkkkkkk..", ".kkkkkkkkk.", "..kkkkkkk..", "..kkk.kkk..", "..kkk.kkk..", "..kkk.kkk.."],
    "text": [".kkkkkkkkk.", ".kk.kkk.kk.", "....kkk....", "....kkk....", "....kkk....", "....kkk....", "....kkk....", "....kkk....", "...kkkkk..."],
    "fill": ["kkkk...kkkk", "kk.......kk", "k.k.....k.k", "k.........k", "...........", "k.........k", "k.k.....k.k", "kk.......kk", "kkkk...kkkk"],
    "chat": [".kkkkkkkkk.", "kkkkkkkkkkk", "kk..k..k.kk", "kk..k..k.kk", "kkkkkkkkkkk", ".kkkkkkkkk.", "..kkk......", "..kk.......", "..k........"],
    "help": ["...kkkkk...", "..kk...kk..", "..kk...kk..", ".......kk..", ".....kkk...", "....kk.....", "....kk.....", "...........", "....kk....."],
    "back": ["....kk.....", "...kkk.....", "..kkkkkkkkk", ".kkkkkkkkkk", "kkkkkkkkkkk", ".kkkkkkkkkk", "..kkkkkkkkk", "...kkk.....", "....kk....."],
}


def glyphs() -> dict[str, Canvas]:
    o = {}
    for n, rows in GLYPH.items():
        cv = Canvas(13, 12, None)
        for d, c in ((1, "ink0"), (0, "gold7")):
            for y, r in enumerate(rows):
                for x, ch in enumerate(r):
                    if ch == "k":
                        cv.px(x + d, y + 1 + d, c)
        o[n] = cv
    return o


def medals() -> dict[str, Canvas]:
    o = {}
    for n, (a, b, c) in {1: ("gold6", "gold8", "gold4"), 2: ("stone2", "stone4", "stone1"), 3: ("tan3", "tan5", "tan1")}.items():
        cv = Canvas(13, 17, None)
        cv.poly([(2, 0), (10, 0), (8, 6), (4, 6)], "ink0"); cv.rect(4, 0, 2, 5, "neon3"); cv.rect(7, 0, 2, 5, "cyan3")
        cv.ellipse(6.5, 10.5, 6.3, 6.3, "ink0"); cv.ellipse(6.5, 10.5, 5.3, 5.3, c); cv.ellipse(6.2, 10.2, 4.4, 4.4, a)
        cv.hline(4, 6, 4, b)
        cv.text_c(str(n), 7, 8, "ink1", None)
        o[f"medal-{n}"] = cv
    return o


# ================================================================ pawns
def pawn(ramp: str, base: int) -> Canvas:
    """The board's 7x9 pawn at speaking distance: ball head, collar, flared body, foot. Lit from the upper left, neon rims."""
    top = len({"neon": 7, "cyan": 6, "gold": 9, "green": 4, "coral": 4, "stone": 5}[ramp] * "x") - 1
    st = lambda k: f"{ramp}{max(0, min(top, base + k))}"  # noqa: E731
    w = [0, 8, 12, 14, 14, 16, 16, 16, 16, 14, 14, 12, 8, 12, 14, 12, 8, 8, 10, 10, 12, 12, 14, 14, 16, 16, 18, 20, 22, 22, 24, 24, 24, 22]
    cv = Canvas(28, 36, None)
    cx = 14
    rows = [(y + 1, n) for y, n in enumerate(w) if n]
    for y, n in rows:
        cv.rect(cx - n // 2 - 1, y - 1, n + 2, 3, "ink0")
    for y, n in rows:
        x0 = cx - n // 2
        for i in range(n):
            t = (i + .5) / n
            k = 3 if t < .16 else 2 if t < .55 else 1 if t < .8 else 0
            if y in (14, 15, 30, 31):
                k = min(3, k + 1)
            if y in (16, 33, 34) or y == 13:
                k = max(0, k - 1)
            cv.px(x0 + i, y, st(k))
    cv.rect(cx - 5, 4, 3, 2, "stone4" if ramp != "stone" else "stone4"); cv.rect(cx - 6, 6, 1, 2, "stone4")
    # neon rims: magenta left, cyan right
    for y in range(18, 30):
        n = w[y - 1]
        if ramp != "cyan":
            cv.px(cx + n // 2 - 1, y, "cyan3")
        if ramp != "neon":
            cv.px(cx - n // 2, y, "neon3")
    return cv


def pawns() -> dict[str, Canvas]:
    o = {f"p{i}": pawn(r, b) for i, (r, b) in enumerate(PAWNS)}
    cv = Canvas(28, 36, None)                                         # crown, sits on the head
    cv.stamp(5, 0, ["KKK...KKK...KKK..", "KgK..KKGKK..KgK..", "KgKKKKgggKKKKgK..", "KggggKgggKggggK..", "KgcggggrggggcgK..", "KgggggggggggggK..", "KoooooooooooooK..", ".KKKKKKKKKKKKK..."],
             {"K": "ink0", "g": "gold6", "G": "gold8", "o": "gold4", "r": "coral2", "c": "cyan4"})
    cv.b = np.roll(cv.b, 1, axis=1)
    o["crown"] = cv
    cv = Canvas(28, 36, None)                                         # shades
    cv.rect(6, 6, 16, 1, "ink0"); cv.rect(7, 6, 6, 4, "ink0"); cv.rect(15, 6, 6, 4, "ink0"); cv.rect(8, 7, 2, 1, "cyan4"); cv.rect(16, 7, 2, 1, "cyan4")
    cv.rect(11, 12, 6, 1, "ink0")
    o["shades"] = cv
    cv = Canvas(28, 36, None)                                         # blindfold with a knot
    cv.rect(5, 6, 18, 5, "ink0"); cv.rect(6, 7, 16, 3, "stone3"); cv.hline(6, 9, 16, "stone2"); cv.rect(22, 8, 4, 3, "ink0"); cv.rect(23, 9, 2, 5, "stone2"); cv.rect(22, 11, 1, 3, "ink0")
    o["blind"] = cv
    return o


# ================================================================ scenes
def curtain(cv, x, w, h, flip=False):
    for i in range(w):
        k = (i if not flip else w - 1 - i) % 8
        cv.vline(x + i, 0, h, ["neon1", "neon2", "neon2", "neon1", "neon0", "ink3", "ink3", "neon0"][k])


def pass_scene() -> Canvas:
    """Pass the device: a spot-lit stage, everyone else blindfolded. The client puts the player's pawn in the light."""
    W, H = 264, 72
    cv = Canvas(W, H, "ink2")
    for y in range(0, 52, 6):
        cv.hline(0, y, W, "ink1")
    # sunburst behind the star of the show
    cx, cy = 132, 46
    for y in range(0, 54):
        for x in range(60, 204):
            a = np.arctan2(y - cy, x - cx)
            if int((a + np.pi) / (np.pi / 12)) % 2 == 0:
                d = np.hypot(x - cx, (y - cy) * 1.2)
                if d < 60 or (d < 72 and chk(x, y)):
                    cv.px(x, y, "ink3" if d > 34 else "ink4")
    # floor
    cv.rect(0, 54, W, H - 54, "gold2"); cv.hline(0, 54, W, "gold4")
    for y in (58, 63, 69):
        cv.hline(0, y, W, "gold1")
    for x in range(8, W, 26):
        cv.vline(x + 3, 55, 3, "gold1"); cv.vline(x + 14, 59, 4, "gold1"); cv.vline(x, 64, 5, "gold1")
    # spotlight cone and pool
    for y in range(0, 60):
        hw = 7 + y * 26 // 60
        for x in range(cx - hw, cx + hw + 1):
            if abs(x - cx) < hw - 3 or chk(x, y):
                c = cv.get(x, y)
                cv.px(x, y, shift(c, 1))
    cv.pool(cx, 61, 36, 6, None, 2, core=.6)
    cv.ellipse(cx, 62, 11, 2, "gold1")
    # curtains
    curtain(cv, 0, 26, 56); curtain(cv, W - 26, 26, 56, True)
    cv.rect(0, 0, W, 7, "neon1"); cv.hline(0, 6, W, "ink0")
    for x in range(0, W, 12):
        cv.ellipse(x + 6, 7, 6, 4, "ink0"); cv.ellipse(x + 6, 6, 5.4, 4, "neon2"); cv.ellipse(x + 4.5, 5, 2.6, 2, "neon3")
    cv.rect(0, 0, W, 3, "gold4"); cv.hline(0, 0, W, "gold6"); cv.hline(0, 3, W, "ink0")
    # the rest of the table, blindfolded
    ps = pawns()
    for x, i in ((34, 3), (64, 4), (170, 2), (200, 5)):
        p = ps[f"p{i}"].copy()
        p.b[p.b >= 0] = np.array([shift(int(tint(int(c), "ink", 1)), 0) if c != C["ink0"] else c for c in p.b[p.b >= 0]])
        cv.ellipse(x + 14, 60, 13, 2, "gold1")
        cv.blit(p, x, 25); cv.blit(ps["blind"], x, 25)
    # signs
    ak.sign(cv, 28, 12, 44, 9, ("coral0", "coral1", "coral2"), "NO PEEKING", shadow=None, bolts=False)
    ak.sign(cv, 194, 12, 42, 9, ("stone1", "stone3", "stone4"), "APPLAUSE", col="coral1", shadow=None, bolts=False)
    ak.deorphan(cv)
    return cv


PODIUM = [(112, 59, 40, "1"), (74, 66, 38, "2"), (152, 70, 38, "3")]    # step x, top y, width, number: pawns stand 6 (1st) or 5 px in, feet on y


def winner_scene() -> Canvas:
    """Game over: podium, sunburst, confetti, Chip on the mic. Pawns and crown are the client's."""
    W, H = 264, 92
    cv = Canvas(W, H, "neon0")
    cx, cy = 132, 40
    for y in range(H):
        for x in range(W):
            a = np.arctan2(y - cy, x - cx)
            if int((a + np.pi) / (np.pi / 10)) % 2 == 0:
                cv.b[y, x] = C["neon1"]
    cv.pool(cx, 36, 46, 34, None, 1, core=.6)
    # skyline silhouette
    x = k = 0
    while x < W:
        w = 10 + ak.h32(k, 31) % 14
        t = 52 + ak.h32(k, 32) % 18
        cv.rect(x, t, w, H - t, "ink1")
        for j in range(t + 4, H - 14, 5):
            for i in range(x + 2, x + w - 3, 4):
                if ak.h32(i, j, 33) % 4 == 0:
                    cv.rect(i, j, 2, 2, "gold4")
        x += w + 1
        k += 1
    cv.rect(0, 82, W, 10, "ink2"); cv.hline(0, 82, W, "ink4")
    # banner
    cv.line(20, 4, 62, 9, "ink0"); cv.line(202, 9, 246, 4, "ink0")
    ak.panel(cv, 60, 5, 144, 11, ("gold4", "gold6", "gold7"))
    cv.text_c("WORLD'S OKAYEST HUSTLER", 132, 8, "ink1", None)
    # podium
    for (x, y, w, n) in PODIUM:
        cv.rect(x - 1, y - 1, w + 2, 84 - y, "ink0"); cv.rect(x, y, w, 82 - y, "gold3"); cv.rect(x, y, w, 3, "gold6"); cv.hline(x, y, w, "gold8")
        cv.vline(x, y + 3, 79 - y, "gold5"); cv.rect(x + w - 2, y + 3, 2, 79 - y, "gold2")
        cv.text_c(n, x + w // 2, y + 3 + (79 - y - 7) // 2, "gold8", "gold1", "F7")     # centred on the front, whole on the low step
    # confetti
    cols = ["cyan4", "gold6", "neon5", "green2", "stone4", "coral3"]
    for i in range(74):
        x, y = ak.h32(i, 1, 41) % W, ak.h32(i, 2, 42) % 80
        if 58 < x < 206 and y < 19 or 74 < x < 192 and y > 54 or 190 < x < 246:
            continue
        cv.rect(x, y, 2, 1 + ak.h32(i, 3) % 2, cols[i % 6])
    # Chip has the mic
    chip = from_image(Image.open(CHIP / "chip_host_31.png").convert("RGBA"))
    cv.blit(chip, W - chip.w, H - chip.h)
    # a janitor's bucket for the runners-up
    cv.line(39, 72, 50, 46, "ink0"); cv.line(40, 72, 51, 46, "gold4")
    cv.rect(18, 73, 27, 12, "ink0"); cv.rect(19, 74, 25, 10, "cyan1"); cv.vline(19, 75, 9, "cyan2"); cv.hline(19, 74, 25, "cyan4")
    cv.text("TEARS", 22, 77, "stone4", None)
    ak.deorphan(cv)
    return cv


SERIF = {  # a slab-serif caps for the masthead, 11 px tall
    "T": ["##########", "##.####.##", "#..####..#", "...####...", "...####...", "...####...", "...####...", "...####...", "...####...", "...####...", "..######.."],
    "H": ["#####.#####", ".###...###.", ".###...###.", ".###...###.", ".#########.", ".#########.", ".###...###.", ".###...###.", ".###...###.", ".###...###.", "#####.#####"],
    "E": ["#########", ".###...##", ".###....#", ".###..#..", ".######..", ".######..", ".###..#..", ".###.....", ".###....#", ".###...##", "#########"],
    "O": ["..#####..", ".###.###.", "###...###", "###...###", "###...###", "###...###", "###...###", "###...###", "###...###", ".###.###.", "..#####.."],
    "W": ["####.###.###", ".##..###..##", ".##..###..##", ".##..###..##", ".##.##.##.##", ".##.##.##.##", ".####...####", ".####...####", ".###.....###", "..##.....##.", "..##.....##."],
    "N": ["####...####", ".###....##.", ".####...##.", ".#####..##.", ".##.##..##.", ".##.###.##.", ".##..##.##.", ".##..#####.", ".##...####.", ".##....###.", "####...###."],
    "A": ["....##....", "....###...", "...####...", "...#.###..", "..##.###..", "..#...##..", "..#######.", ".##...###.", ".#.....##.", ".#.....###", "###...####"],
    "L": ["#####....", ".###.....", ".###.....", ".###.....", ".###.....", ".###.....", ".###.....", ".###....#", ".###...##", ".###..###", "#########"],
    "R": ["########..", ".###..###.", ".###...###", ".###...###", ".###..###.", ".#######..", ".###.##...", ".###..##..", ".###..###.", ".###...###", "#####..###"],
    " ": ["....."] * 11,
}


def masthead() -> Canvas:
    """THE TOWN TATTLER, all the news that was already on your phone. Transparent, printed on the paper 9-slice."""
    s = "THE TOWN TATTLER"
    w = sum(len(SERIF[c][0]) + 1 for c in s) - 1
    cv = Canvas(w + 2, 13, None)
    x = 0
    for c in s:
        for y, r in enumerate(SERIF[c]):
            for i, ch in enumerate(r):
                if ch == "#":
                    cv.px(x + i + 1, y + 1, "stone1") if False else None
                    cv.px(x + i, y, "ink1")
        x += len(SERIF[c][0]) + 1
    return cv


def scores_scene() -> Canvas:
    """A lit scoreboard header."""
    W, H = 240, 26
    cv = Canvas(W, H, None)
    ak.panel(cv, 1, 1, W - 2, H - 2, ("gold1", "gold2", "gold4"))
    cv.rect(5, 5, W - 10, H - 10, "ink0"); cv.rect(6, 6, W - 12, H - 12, "ink1")
    for x in range(4, W - 2, 6):
        for y in (3, H - 4):
            cv.rect(x - 1, y - 1, 3, 2, "gold6" if (x // 6) % 2 else "gold3")
    for x in range(8, W - 8, 4):
        for y in range(8, H - 8, 4):
            cv.rect(x, y, 2, 2, "ink2")
    s = "THE DAMAGE SO FAR"
    pts = Canvas.glyph_pts(s, 120 - (fonts.text_width(s, "F7", 2)) // 2, 9, "F7", 2)
    cv.neon(pts, "gold7", "gold3", "gold", radius=1)
    for x in (10, W - 27):
        for i, (a, b) in enumerate((("coral2", "coral3"), ("gold5", "gold7"), ("green1", "green2"))):
            cv.rect(x + i * 6, 10, 5, 6, "ink0"); cv.rect(x + i * 6 + 1, 11, 3, 4, a); cv.rect(x + i * 6 + 1, 11, 2, 1, b)
    ak.deorphan(cv)
    return cv


def online_scene() -> Canvas:
    """Play online: three phones across the rooftops, one signal, no excuses."""
    W, H = 264, 56
    cv = Canvas(W, H, "ink1")
    cv.rect(0, 22, W, 34, "ink2"); cv.checker(0, 22, W, 2, "ink1", "ink2"); cv.rect(0, 38, W, 18, "ink3"); cv.checker(0, 38, W, 2, "ink2", "ink3")
    for x, y in ((20, 8), (66, 14), (108, 6), (178, 10), (240, 7)):
        cv.star(x, y)
    x = k = 0
    while x < W:
        w = 12 + ak.h32(k, 51) % 14
        t = 36 + ak.h32(k, 52) % 12
        cv.rect(x, t, w, H - t, "ink0"); cv.hline(x, t, w, "ink4")
        for j in range(t + 3, H - 2, 5):
            for i in range(x + 2, x + w - 3, 4):
                if ak.h32(i, j, 53) % 3 == 0:
                    cv.rect(i, j, 2, 2, "gold4")
        x += w + 2
        k += 1
    ps = pawns()
    for n, (px_, i, col) in enumerate(((40, 0, "cyan"), (120, 1, "gold"), (200, 2, "green"))):
        y = 8 if n != 1 else 5
        cv.rect(px_, y - 1, 26, 48, "ink0"); cv.rect(px_ - 1, y, 28, 46, "ink0"); cv.rect(px_, y, 26, 46, "stone1"); cv.vline(px_, y, 46, "stone2"); cv.vline(px_ + 25, y, 46, "stone0")
        cv.rect(px_ + 2, y + 4, 22, 37, f"{col}1"); cv.rect(px_ + 2, y + 4, 22, 5, f"{col}0"); cv.rect(px_ + 10, y + 1, 6, 1, "ink1"); cv.rect(px_ + 11, y + 42, 4, 2, "ink2")
        head = ps[f"p{i}"].crop(3, 0, 22, 34)
        cv.blit(head, px_ + 2, y + 7)
    # signal: dashes that hop from phone to phone
    for (a, b) in ((68, 118), (148, 198)):
        for k, x in enumerate(range(a + 4, b - 3, 7)):
            h = [0, 3, 5, 5, 3, 0, 0][k]
            cv.rect(x, 20 - h, 4, 2, "cyan4"); cv.hline(x, 22 - h, 4, "cyan2")
    ak.deorphan(cv)
    return cv


def chip_face() -> Canvas:
    """Chip's winking head (PixelLab, docs/art/prompts/title-pixellab.json), for the notes he leaves on every menu."""
    chip = from_image(Image.open(CHIP / "chip_wink_31.png").convert("RGBA"))
    N = 48
    cv = Canvas(N, N, None)
    cv.ellipse(24, 25, 22.9, 22.9, "ink0"); cv.ellipse(24, 25, 21.9, 21.9, "neon1"); cv.ellipse(24, 25, 20.6, 20.6, "ink3")
    head = Canvas(N, N, None)
    head.blit(chip, 1, 1)
    yy, xx = np.mgrid[0:N, 0:N]
    disc_ = ((xx + .5 - 24) ** 2 + (yy + .5 - 25) ** 2) <= 21.4 ** 2
    for y in range(N):
        for x in range(N):
            v = head.get(x, y)
            if v >= 0 and (disc_[y, x] or y < 20):
                cv.px(x, y, v)
    ak.deorphan(cv)
    return cv


def main():
    groups = {"chrome": chrome(), "icon": {**{f"fam-{k}": v for k, v in families().items()}, **medals(), **glyphs()}, "pawn": pawns(),
              "scene": {"pass": pass_scene(), "winner": winner_scene(), "masthead": masthead(), "scores": scores_scene(), "online": online_scene(), "chip": chip_face()}}
    total = 0
    for g, items in groups.items():
        for n, cv in items.items():
            p = OUT / g / f"{n}.png"
            ak.deorphan(cv) if g != "chrome" else None
            cv.save(p)
            total += p.stat().st_size
    print("menus ok", total, "bytes")
    # review sheet
    sh = Canvas(560, 420, "ink1")
    x = y = 6
    rowh = 0
    for g, items in groups.items():
        for n, cv in items.items():
            if g == "chrome":
                big = nine(cv, 46, 26)
            else:
                big = cv
            if x + big.w > 552:
                x, y, rowh = 6, y + rowh + 6, 0
            sh.blit(big, x, y)
            x += big.w + 6
            rowh = max(rowh, big.h)
        x, y, rowh = 6, y + rowh + 8, 0
    upscale(sh.image(), 2, ROOT / "art/sheets/ui-menus@2x.png")


def nine(cv: Canvas, w, h) -> Canvas:
    s = 8 if cv.w >= 24 else 5
    s = min(s, cv.h // 2)
    out = Canvas(w, h, None)
    for y in range(h):
        sy = y if y < s else cv.h - (h - y) if y >= h - s else s + (y - s) % max(1, cv.h - 2 * s)
        for x in range(w):
            sx = x if x < s else cv.w - (w - x) if x >= w - s else s + (x - s) % max(1, cv.w - 2 * s)
            out.b[y, x] = cv.b[sy, sx]
    return out


if __name__ == "__main__":
    main()
