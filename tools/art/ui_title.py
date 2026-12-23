#!/usr/bin/env python3
"""ui_title.py: the FIRST title screen (retired: title_scene.py builds the one in the game; title_mock.py still borrows the lettering), 384x216 native, in layers the client stacks (art/ui/title/).

  sky.png          opaque: dusk, the moon (TO LET), the far city, the sign's glow
  blimp.png        drifts across behind the sign: RENT IS DUE
  front.png        transparent sky: the marquee, one street of the town, City Hall (its wall carries the menu) and Chip
  front-mild.png   a patch (title.json gives its x, y) with the mild club sign
  bulbs.png        the marquee's other half of the bulbs (chase: shown every other beat)
  dead.png         the T of HUSTLE with its tube off (neon flicker)
  trolley.png      the runaway trolley, rolling along the road
  wall.png         a brick tile of City Hall's wall, for the menu area under the scene on a phone held upright
  title.json       rects: size, scene (the part an upright phone shows), menu, and the patch positions

  python3 tools/art/ui_title.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import fonts  # noqa: E402
import town  # noqa: E402
from scene import C, Canvas, chk, from_image, shift, tint, upscale  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs/art/explorations/title/scripted"
CAST = ROOT / "docs/art/explorations/r3/hand"
W, H = 384, 216
G = 190                                # ground line of the street
SIGN = (5, 24, 194, 92)                # the marquee board
CELL = 5                               # one font pixel of the giant letters
HALL = (246, 30)                       # City Hall: left edge, wall top
GOOSE = (186, 131)                       # top left of the goose, feet on the pawnshop's cornice
MENU = {"x": 254, "y": 60, "w": 122, "h": 128}
SCENE = {"x": 0, "y": 0, "w": 248, "h": 216}


# ================================================================ sky
def sky() -> Canvas:
    cv = Canvas(W, H, "ink1")
    bands = [(0, "ink1"), (44, "ink2"), (82, "ink3"), (112, "ink4"), (134, "neon1"), (148, "neon2"), (160, "coral2"), (170, "tan2")]
    for k, (y0, col) in enumerate(bands):
        cv.rect(0, y0, W, H - y0, col)
        if k:
            cv.checker(0, y0, W, 2, bands[k - 1][1], col)
    for x, y in [(12, 8), (52, 14), (96, 6), (150, 12), (236, 9), (286, 14), (330, 7), (366, 18), (204, 66), (238, 78), (4, 60)]:
        cv.px(x, y, "ink5"); cv.px(x + 1, y, "ink5")
    for x, y in [(30, 17), (188, 8), (262, 20), (350, 24)]:
        cv.star(x, y)
    # the moon, on the market
    mx, my = 222, 46
    cv.pool(mx, my, 19, 17, "ink", 1, core=0.0, edge=1.0)
    cv.ellipse(mx, my, 11, 11, "stone2")
    cv.ellipse(mx - 1, my - 1, 10, 10, "stone3")
    for cx, cy, r in [(mx - 4, my - 4, 2.2), (mx + 4, my + 4, 2.6), (mx - 3, my + 5, 1.6), (mx + 5, my - 5, 1.4)]:
        cv.ellipse(cx, cy, r, r, "stone2")
    cv.vline(mx + 6, my - 15, 12, "gold2"); cv.vline(mx + 7, my - 15, 12, "gold1")
    ak.panel(cv, mx - 9, my - 24, 26, 9, ("coral0", "coral1", "coral2"))      # ends clear of City Hall's cornice (x 241)
    cv.text("TO LET", mx - 7, my - 22, "stone4", None)
    # far city
    x = k = 0
    while x < W:
        w = 9 + ak.h32(k, 1) % 16
        top = 112 + ak.h32(k, 2) % 30
        cv.rect(x, top, w, H - top, "ink2")
        cv.hline(x, top, w, "ink4")
        for j in range(top + 4, G, 5):
            for i in range(x + 2, x + w - 3, 4):
                if ak.h32(i, j, 7) % 6 == 0 and j < 168:
                    cv.rect(i, j, 2, 2, "ink5" if ak.h32(i, j, 8) % 3 else "gold3")
        if ak.h32(k, 3) % 3 == 0:
            cv.vline(x + w // 2, top - 8, 8, "ink2"); cv.rect(x + w // 2, top - 9, 1, 2, "coral3")
        x += w + ak.h32(k, 4) % 5
        k += 1
    # the marquee lights up the air behind it
    sx, sy, sw, sh = SIGN
    for y in range(sy - 9, sy + sh + 9):
        for x in range(max(0, sx - 9), sx + sw + 9):
            dx, dy = max(sx - x, 0, x - sx - sw + 1), max(sy - y, 0, y - sy - sh + 1)
            d = max(dx, dy) + min(dx, dy) // 2
            if 0 < d <= 4 or (d <= 8 and chk(x, y)):
                cv.px(x, y, tint(cv.get(x, y), "neon", 0))
    ak.deorphan(cv)
    return cv


def blimp() -> Canvas:
    cv = Canvas(70, 27, None)
    cv.ellipse(35, 10, 33, 10.2, "ink0")
    cv.ellipse(35, 10, 32, 9.2, "stone1")
    m = cv.b == C["stone1"]
    for y, x in zip(*np.nonzero(m)):
        cv.b[y, x] = C["stone2" if y < 6 else "stone1" if y < 14 else "stone0"]
    cv.hline(16, 2, 34, "stone3")
    cv.poly([(1, 3), (8, 8), (8, 13), (1, 17), (0, 17), (0, 3)], "ink0")
    cv.poly([(1, 5), (6, 9), (6, 11), (1, 15)], "coral2")
    ak.panel(cv, 15, 6, 41, 8, ("ink1", "ink1", "ink2"))
    cv.text("RENT IS DUE", 15, 7, "gold6", None) if fonts.text_width("RENT IS DUE", "F5") <= 41 else cv.text("RENT DUE", 20, 7, "gold6", None)
    cv.rect(27, 19, 16, 6, "ink0"); cv.rect(28, 20, 14, 4, "gold2"); cv.hline(28, 20, 14, "gold4")
    for i in range(29, 41, 3):
        cv.rect(i, 21, 2, 2, "gold7")
    return cv


# ================================================================ the marquee
def cells_of(word: str, x: int, y: int, k: int = CELL, gap: int = 1):
    """Letters built from k-px cells: [(char, set of cells in font px, x, y)]."""
    out = []
    for ch in word:
        g = fonts.F7[ch]
        out.append((ch, {(i, j) for j, r in enumerate(g) for i, c in enumerate(r) if c == "#"}, x, y))
        x += (len(g[0]) + gap) * k
    return out


def neon_letter(cv: Canvas, ink, x, y, body, rim, ring, core, k=CELL):
    """A channel letter: outlined tin body, lit rim, and a tube running down the middle of every stroke."""
    for (i, j) in ink:
        cv.rect(x + i * k - 1, y + j * k - 1, k + 2, k + 2, "ink0")
    for (i, j) in ink:
        cv.rect(x + i * k, y + j * k, k, k, body)
    for (i, j) in ink:
        if (i, j - 1) not in ink:
            cv.hline(x + i * k, y + j * k, k, rim)
        if (i - 1, j) not in ink:
            cv.vline(x + i * k, y + j * k, k, rim)
    segs = []
    c = k // 2
    for (i, j) in ink:
        p = (x + i * k + c, y + j * k + c)
        segs.append((p, p))
        for di, dj in ((1, 0), (0, 1)):
            if (i + di, j + dj) in ink:
                segs.append((p, (p[0] + di * k, p[1] + dj * k)))
        for di in (1, -1):
            if (i + di, j + 1) in ink and (i + di, j) not in ink and (i, j + 1) not in ink:
                segs.append((p, (p[0] + di * k, p[1] + k)))
    pts = set()
    for (a, b) in segs:
        n = max(abs(a[0] - b[0]), abs(a[1] - b[1]), 1)
        for t in range(n + 1):
            pts.add((a[0] + (b[0] - a[0]) * t // n, a[1] + (b[1] - a[1]) * t // n))
    for (px_, py) in pts:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            cv.px(px_ + dx, py + dy, ring)
    for p in pts:
        cv.px(*p, core)


def bulbs_at():
    x, y, w, h = SIGN
    pts = [(i, y + 3) for i in range(x + 6, x + w - 5, 6)] + [(x + w - 4, j) for j in range(y + 9, y + h - 6, 6)]
    pts += [(i, y + h - 4) for i in range(x + w - 6 - (w - 11) % 6, x + 4, -6)] + [(x + 3, j) for j in range(y + h - 10, y + 6, -6)]
    return pts


def bulb(cv, x, y, on):
    cv.rect(x - 1, y - 1, 3, 3, "gold6" if on else "gold2")
    cv.px(x, y, "gold8" if on else "gold4"); cv.px(x - 1, y - 1, "gold8" if on else "gold3")
    if on:
        cv.px(x + 1, y + 1, "gold5")


HUSTLE = (SIGN[0] + 10, SIGN[1] + 9)
TOWN_AT = (SIGN[0] + 66, SIGN[1] + 49)


def marquee(cv: Canvas):
    x, y, w, h = SIGN
    # legs and struts down to the roofs
    for lx in (x + 22, x + w - 30):
        cv.rect(lx - 1, y + h, 8, 50, "ink0"); cv.rect(lx, y + h, 6, 50, "ink2"); cv.vline(lx, y + h, 50, "ink4")
        for k in range(0, 48, 8):
            cv.line(lx + 1, y + h + k, lx + 5, y + h + k + 6, "ink4")
    cv.rect(x + 2, y - 1, w - 4, h + 2, "ink0"); cv.rect(x - 1, y + 2, w + 2, h - 4, "ink0"); cv.rect(x, y, w, h, "ink0")
    cv.rect(x + 1, y + 1, w - 2, h - 2, "gold2")
    cv.hline(x + 2, y + 1, w - 4, "gold5"); cv.vline(x + 1, y + 2, h - 4, "gold4")
    cv.hline(x + 2, y + h - 2, w - 4, "gold1"); cv.vline(x + w - 2, y + 2, h - 4, "gold1")
    cv.rect(x + 6, y + 6, w - 12, h - 12, "ink0"); cv.rect(x + 7, y + 7, w - 14, h - 14, "ink1")
    for j in range(y + 12, y + h - 8, 6):
        cv.hline(x + 7, j, w - 14, "ink2")
    # a wash of neon on the tin behind the letters
    cv.pool(x + w // 2, y + 26, 84, 20, "neon", 0, core=0.5)
    cv.pool(x + 118, y + 66, 62, 19, "cyan", 0, core=0.5)
    for ch, ink, lx, ly in cells_of("HUSTLE", *HUSTLE):
        neon_letter(cv, ink, lx, ly, "neon2", "neon3", "neon4", "neon6")
    for ch, ink, lx, ly in cells_of("TOWN", *TOWN_AT):
        neon_letter(cv, ink, lx, ly, "cyan2", "cyan3", "cyan4", "stone4")
    # the small print
    px_, py = x + 13, y + 54
    ak.panel(cv, px_ - 1, py, 47, 27, ("gold4", "gold6", "gold7"))
    for k, (s, c) in enumerate((("OPEN SINCE", "ink1"), ("TUESDAY", "coral1"))):
        cv.text_c(s, px_ + 23, py + 4 + k * 8, c, None)
    cv.hline(px_ + 5, py + 21, 34, "gold4"); cv.hline(px_ + 10, py + 23, 24, "gold4")
    for k, (bx, by) in enumerate(bulbs_at()):
        bulb(cv, bx, by, k % 2 == 0)
    # letterboard hung underneath; the last word is having a day
    bx, by = x + 44, y + h + 1
    cv.vline(bx + 8, by, 3, "stone1"); cv.vline(bx + 82, by, 3, "stone1")
    ak.panel(cv, bx, by + 3, 95, 9, ("stone2", "stone4", "stone4"))
    cv.text("NOW HIRING", bx + 3, by + 5, "ink1", None)
    cv.text("NOW FIRING", bx + 49, by + 5, "coral1", None)


# ================================================================ street
def on_street(cv: Canvas, painter, x, w, mild, ground):
    """Run one of town.py's facade painters with its own ground line on ours (the canvas rolls under it)."""
    d = G - ground
    cv.b = np.roll(cv.b, -d, axis=0)
    painter(cv, x, w, mild)
    cv.b = np.roll(cv.b, d, axis=0)


GOLD = ("gold3", "gold6", "gold7")


def moms(cv, x, w, mild):
    town.b_moms(cv, x, w, mild)
    ak.panel(cv, x + 9, town.TG - 15, 15, 7, ("stone2", "stone3", "stone4"))
    cv.text("CEO", x + 11, town.TG - 14, "coral1", None)


# the lots are narrower here than on the town sheet, so these three signs are repainted to fit their words
def bunker(cv, x, w, mild):
    town.b_bunker(cv, x, w, mild)
    y = 64 - 12
    ak.panel(cv, x + 6, y, w - 12, 7, GOLD)
    cv.text_c("40% BEEF" if mild else "BIG BUNS", x + w // 2, y + 1, "ink1", None)


def club(cv, x, w, mild):
    town.b_club(cv, x, w, mild)
    ak.panel(cv, x, 149, w, 8, GOLD)
    for i in range(x + 1, x + w - 1, 3):
        cv.px(i, 149, "gold8")
    cv.text_c("LOOSE CHANGE" if mild else "LOOSE MORALS", x + w // 2, 150, "ink1", None)


def pawn(cv, x, w, mild):
    town.b_pawn(cv, x, w, mild)
    ak.panel(cv, x + 3, 61, w - 6, 13, ("green0", "green0", "green1"))
    cv.text_c("PAWN &", x + w // 2, 62, "gold7", None); cv.text_c("PROSPER", x + w // 2, 68, "gold7", None)


def road(cv: Canvas):
    cv.rect(0, G, W, 6, "ink4"); cv.hline(0, G, W, "ink5")
    for x in range(0, W, 12):
        cv.vline(x, G + 1, 4, "ink3")
    cv.hline(0, G + 5, W, "stone0"); cv.hline(0, G + 6, W, "ink0")
    cv.rect(0, G + 7, W, H - G - 7, "ink2")
    for x in range(6, W, 28):
        cv.hline(x, G + 16, 13, "gold4"); cv.hline(x, G + 17, 13, "gold3")
    # wet asphalt: the marquee and the signs smeared down the road in short dashes
    for x0, x1, ramp, seed in ((14, 100, "neon", 3), (92, 188, "cyan", 5), (106, 158, "neon", 9), (56, 104, "gold", 11), (252, 376, "gold", 13)):
        for y in range(G + 8, H, 2):
            for x in range(x0, x1, 4):
                if ak.h32(x // 4, y, seed) % 8 == 0:
                    n = 2 + ak.h32(x, y, seed + 1) % 4
                    cv.hline(x, y, n, f"{ramp}1" if y > G + 14 else f"{ramp}{2 if ramp != 'gold' else 3}")


def city_hall(cv: Canvas):
    """City Hall: the wall the menu hangs on. Closed for lunch since for ever."""
    x, top = HALL
    w = W - x + 2
    cv.rect(x - 1, top - 1, w, G - top + 1, "ink0")
    brick(cv, x, top, w, G - top)
    cv.vline(x, top, G - top, "ink5"); cv.vline(x + 1, top, G - top, "ink4")
    # cornice
    cv.rect(x - 5, top - 7, w + 5, 8, "ink0")
    cv.rect(x - 4, top - 6, w + 4, 2, "stone2"); cv.hline(x - 4, top - 6, w + 4, "stone3")
    cv.rect(x - 4, top - 4, w + 4, 2, "stone1"); cv.rect(x - 2, top - 2, w + 2, 2, "stone0")
    for k in range(x, W, 6):
        cv.rect(k, top, 3, 2, "stone0")
    # name, with the note taped over its opening hours
    ak.panel(cv, x + 9, top + 7, 122, 15, ("gold1", "gold2", "gold3"))
    cv.text_c("CITY HALL", x + 44, top + 11, "gold7", "ink0", "F7")
    for bx, by in ((x + 11, top + 9), (x + 11, top + 19)):
        cv.rect(bx, by, 1, 1, "gold5")
    # taped note, a corner flapping
    nx, ny = x + 86, top + 5
    cv.rect(nx - 1, ny - 1, 44, 21, "ink0"); cv.rect(nx, ny, 42, 19, "stone3"); cv.hline(nx, ny + 18, 42, "stone2")
    cv.rect(nx + 16, ny - 2, 10, 3, "gold7")
    cv.text_c("BACK IN", nx + 21, ny + 4, "ink2", None); cv.text_c("5 YEARS", nx + 21, ny + 11, "coral1", None)
    # base course and door step
    cv.rect(x, G - 4, w, 4, "ink1"); cv.hline(x, G - 4, w, "ink4")
    # on the roof: the water tower, and a gull with opinions
    tx = 338
    for lx in (tx, tx + 9, tx + 18):
        cv.rect(lx, 14, 2, 10, "ink0")
    cv.line(tx + 1, 15, tx + 18, 22, "ink0"); cv.line(tx + 18, 15, tx + 1, 22, "ink0")
    cv.rect(tx - 4, -2, 28, 17, "ink0"); cv.rect(tx - 3, -2, 26, 16, "stone1"); cv.vline(tx - 3, 0, 14, "stone2"); cv.vline(tx - 2, 0, 14, "stone2")
    cv.rect(tx + 18, 0, 5, 14, "stone0"); cv.hline(tx - 3, 11, 26, "stone0")
    cv.text_c("RENT", tx + 9, 3, "ink1", None)
    cv.stamp(268, 14, ["..KKK...", ".KwwgK..", ".KwKggo.", "KwwwK...", "KsswwKK.", ".KsswwwK", "..KKKKK.", "...o.o..", "...o.o.."], {"K": "ink0", "w": "stone4", "s": "stone1", "g": "stone3", "o": "tan2"}, flip=True)


def brick(cv, x, y, w, h):
    ak.bricks(cv, x, y, w, h, "ink3", "ink2", light="ink4", dark="ink2", bw=10, bh=5, seed=21)


def wall_tile() -> Canvas:
    """Seamless 60x40 tile of the same brick."""
    cv = Canvas(60, 40, "ink3")
    ak.bricks(cv, 0, 0, 60, 40, "ink3", "ink2", bw=10, bh=5, seed=21)
    for bx, by, n in ((11, 5, 5), (36, 15, 4), (6, 20, 6), (41, 25, 5), (26, 30, 4)):
        cv.hline(bx + 1, by, n, "ink4"); cv.hline(bx + 1, by + 1, n, "ink4")
    return cv


def front(mild=False) -> Canvas:
    cv = Canvas(W, H, None)
    marquee(cv)
    # a dark block behind the street, so the roofs have something to stand against
    for x, top, w in ((0, 158, 30), (96, 150, 14), (150, 146, 50), (198, 152, 50)):
        cv.rect(x, top, w, G - top, "ink1"); cv.hline(x, top, w, "ink3")
        for j in range(top + 5, G - 6, 6):
            for i in range(x + 3, x + w - 3, 5):
                if ak.h32(i, j, 17) % 4 == 0:
                    cv.rect(i, j, 2, 3, "gold4")
    road(cv)
    town.F.update({"rain": 0, "vane": 0, "live": 0})
    on_street(cv, moms, -2, 54, mild, town.TG)
    on_street(cv, bunker, 54, 50, mild, town.TG)
    on_street(cv, club, 104, 54, mild, town.BG)
    on_street(cv, pawn, 159, 42, mild, town.TG)
    city_hall(cv)
    ak.lamppost(cv, 4, G + 4, 34, pool=False)
    cv.stamp(300, 15, ["K..K..", "KKKK..", "KgKg..", "KKKKK.", ".KKKKK", ".KKKKK", ".KKKKK", "KK.K.K"], {"K": "ink0", "g": "gold6"})   # the cat, plotting
    cv.vline(306, 13, 6, "ink0"); cv.px(307, 12, "ink0")
    # the goose has the pawnbroker's roof: nothing passes over it there (the trolley owns the whole road)
    cv.stamp(GOOSE[0], GOOSE[1], ["..KK...", ".KgwK..", "..KwK..", "..KwK..", "..KwK..", ".KKwwKK", "KwwwwwK", "KswwwwK", ".KKgKK."][:1] + [".KKwwK.", "ggkwwK.", "..KwwK.", "..KwwK.", ".KKwwKKK", "KwwwwwwK", "KsswwwwK", ".KKoKoK.", "..oo.oo."], {"K": "ink0", "k": "ink0", "w": "stone4", "s": "stone2", "g": "tan2", "o": "tan2"})
    # Chip, in his own spotlight
    cv.pool(222, H - 6, 27, 5, "neon", 2, core=0.55)
    chip = from_image(Image.open(CAST / "chip.png"))
    cv.blit(chip, 199, H - 5 - chip.h)
    hx, hy = GOOSE[0] - 8, GOOSE[1] - 10
    ak.panel(cv, hx, hy, 21, 7, ("stone2", "stone3", "stone4"))
    cv.text("HONK", hx + 2, hy + 1, "ink1", None)
    cv.rect(hx + 7, hy + 7, 3, 2, "ink0"); cv.px(hx + 8, hy + 7, "stone3")        # tail, down to the goose
    ak.deorphan(cv)
    return cv


def diff_patch(a: Canvas, b: Canvas):
    ys, xs = np.nonzero(a.b != b.b)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1
    return b.crop(x0, y0, x1 - x0, y1 - y0), {"x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0}


def trolley() -> Canvas:
    """The runaway trolley at speed, shopping and all."""
    cv = Canvas(40, 18, None)
    cv.stamp(12, 1, [
        ".....GG...rr......KK",
        "....GGgG.rrRr....K..",
        "...KKKKKKKKKKKKKKK..",
        "...KsKsKsKsKsKsKsK..",
        "...KsKsKsKsKsKsKsK..",
        "....KKKKKKKKKKKKK...",
        ".....KssKssKssKK....",
        ".....KKKKKKKKKKK....",
        "......K.......K.....",
        ".....KKKKKKKKKKKK...",
        ".....oo.......oo....",
        "....oooo.....oooo...",
        ".....oo.......oo....",
    ], {"K": "stone2", "s": "stone0", "G": "green2", "g": "green1", "r": "coral2", "R": "coral1", "o": "ink0"})
    for y, n in ((4, 8), (7, 11), (10, 6)):
        cv.hline(12 - n, y, n, "stone1")
    return cv


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    s, f, m = sky(), front(), front(True)
    s.save(OUT / "sky.png"); f.save(OUT / "front.png")
    patch, mild_at = diff_patch(f, m)
    patch.save(OUT / "front-mild.png")
    blimp().save(OUT / "blimp.png"); wall_tile().save(OUT / "wall.png"); trolley().save(OUT / "trolley.png")
    # the other half of the bulbs
    b = Canvas(W, H, None)
    for k, (bx, by) in enumerate(bulbs_at()):
        bulb(b, bx, by, k % 2 == 1)
    x, y, w, h = SIGN
    b.crop(x, y, w, h).save(OUT / "bulbs.png")
    # the T gives up now and then
    _, ink, lx, ly = cells_of("HUSTLE", *HUSTLE)[3]
    d = f.copy()
    neon_letter(d, ink, lx, ly, "ink3", "ink4", "ink5", "neon1")
    t = {"x": lx - 1, "y": ly - 1, "w": CELL * 5 + 2, "h": CELL * 7 + 2}
    d.crop(t["x"], t["y"], t["w"], t["h"]).save(OUT / "dead.png")
    doc = {"size": [W, H], "scene": SCENE, "menu": MENU, "mild": mild_at, "bulbs": dict(zip("xywh", SIGN)), "dead": t,
           "blimp": {"y": 1, "w": 70, "h": 27}, "trolley": {"y": H - 19, "w": 40, "h": 18}}
    (OUT / "title.json").write_text(json.dumps(doc, separators=(",", ":")) + "\n")
    # review staging
    st = s.copy(); st.blit(blimp(), 96, 1); st.blit(f, 0, 0); st.blit(trolley(), 30, H - 19)
    upscale(st.image(), 3, OUT / "staged@3x.png")
    print("title ok", {p.name: p.stat().st_size for p in OUT.glob("*.png") if "@" not in p.name})


if __name__ == "__main__":
    main()
