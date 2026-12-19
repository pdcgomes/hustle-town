#!/usr/bin/env python3
"""room_basement.py: Mum's Basement interior (the start home), art batch 1.

Dominant ramp: gold (70s wood panelling). Lights: cyan (the CRT), neon (the gamer LED strip),
gold key from the bare bulb and the kitchen light falling down the stairs.
Gags: Mum's WIFI note, the race-car bed, participation trophies, the 5-year plan, the gnome at the
window, Mum's calendar (spicy HUNKS / mild KITTENS), the pizza-box tower, MUM'S water heater.
Loops: tv (3), lava (4), dryer (2).
Block-in: the race-car bed started as a PixelLab pixflux draft (docs/art/explorations/batch1/raw/racecar_bed_11.png),
snapped with snap.py and finished here (number repainted, mattress, duvet, pillow added).
  python tools/art/room_basement.py   -> art/locations/moms-basement/
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from scene import Canvas, C, chk, shift, tint, from_image  # noqa: E402
from archkit import h32, panel, bricks, door, window  # noqa: E402
from PIL import Image  # noqa: E402

ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "docs/art/explorations/r3/hand"))
from kit import Sprite  # noqa: E402

OUT = ROOT / "art/locations/moms-basement"
RAW = ROOT / "docs/art/explorations/batch1/snapped"
W, H = 384, 216
WALL_TOP, FLOOR = 24, 122
F = {"tv": 0, "lava": 0, "dryer": 0}
LOOPS = {"tv": (3, 6), "lava": (4, 4), "dryer": (2, 8)}


# ---------------------------------------------------------------- shell
def ceiling(cv):
    cv.rect(0, 0, W, WALL_TOP, "ink0")
    cv.rect(0, 11, W, WALL_TOP - 11, "gold0")
    for x in range(-4, W, 30):          # joists
        cv.rect(x, 11, 9, WALL_TOP - 11, "gold1")
        cv.vline(x, 11, WALL_TOP - 11, "gold2"); cv.vline(x + 8, 11, WALL_TOP - 11, "ink0")
        cv.hline(x, WALL_TOP - 1, 9, "gold0")
    # copper pipe + grey duct
    cv.hline(0, 15, W, "gold4"); cv.hline(0, 16, W, "gold3"); cv.hline(0, 14, W, "ink0"); cv.hline(0, 17, W, "ink0")
    for x in range(20, W, 64):
        cv.rect(x, 13, 3, 6, "stone1"); cv.vline(x, 13, 6, "stone2")
    cv.rect(236, 18, W - 236, 6, "stone0"); cv.hline(236, 18, W - 236, "stone1"); cv.hline(236, 23, W - 236, "ink0")
    for x in range(240, W, 18):
        cv.vline(x, 18, 6, "ink3")
    cv.vline(235, 17, 7, "ink0")


def panelling(cv):
    cv.rect(0, WALL_TOP, W, FLOOR - WALL_TOP, "gold3")
    for x in range(0, W, 7):
        cv.vline(x, WALL_TOP, FLOOR - WALL_TOP, "gold1")
        cv.vline(x + 1, WALL_TOP, FLOOR - WALL_TOP, "gold4")
        # grain: 2-3 px darker streaks, staggered
        for y in range(WALL_TOP + 3, FLOOR - 4, 9):
            if h32(x, y, 3) % 3 == 0:
                cv.vline(x + 3 + h32(x, y) % 3, y + h32(y, x) % 5, 3, "gold2")
        if h32(x, 7, 5) % 6 == 0:   # a knot
            ky = WALL_TOP + 20 + h32(x, 9) % 50
            cv.rect(x + 3, ky, 2, 2, "gold1"); cv.px(x + 4, ky - 1, "gold2")
    cv.hline(0, WALL_TOP, W, "gold1")
    # baseboard
    cv.rect(0, FLOOR - 5, W, 5, "gold2"); cv.hline(0, FLOOR - 5, W, "gold4"); cv.hline(0, FLOOR - 1, W, "ink0")


def carpet(cv):
    """Brown shag in the room's gold ramp: staggered 3 px tufts (placed, not noise), darker toward the wall."""
    cv.rect(0, FLOOR, W, H - FLOOR, "gold2")
    for y in range(FLOOR + 1, H, 3):
        row = (y - FLOOR) // 3
        for x in range(-6, W, 6):
            xx = x + (row % 2) * 3 + h32(x, row, 2) % 2
            r = h32(xx, y, 17) % 5
            if r == 0:
                cv.hline(xx, y, 3, "gold3"); cv.px(xx + 1, y - 1, "gold3")
            elif r == 1:
                cv.hline(xx, y + 1, 3, "gold1")
    cv.shade(0, FLOOR, W, 4, -1)
    cv.shade(0, FLOOR + 4, W, 2, -1, checker_edge=2)


def rug(cv, cx, cy, rx, ry):
    """Braided oval rug: concentric rings, a 2 px braid texture on each."""
    rings = ["coral0", "gold4", "coral1", "stone1", "coral1", "gold4", "coral2"]
    n = len(rings)
    for k, col in enumerate(rings):
        f = 1 - k / n
        cv.ellipse(cx, cy, rx * f, ry * f, col)
    for y in range(int(cy - ry), int(cy + ry) + 1):
        for x in range(int(cx - rx), int(cx + rx) + 1):
            dx, dy = (x + .5 - cx) / rx, (y + .5 - cy) / ry
            d = dx * dx + dy * dy
            if d <= 1 and (x // 2 + y) % 3 == 0 and cv.get(x, y) >= 0:
                cv.px(x, y, shift(cv.get(x, y), -1))
    for a in range(160):
        t = a / 160 * math.tau
        cv.px(round(cx + math.cos(t) * (rx + .3)), round(cy + math.sin(t) * (ry + .3)), "ink0")
    cv.shade(int(cx - rx), int(cy + ry * 0.45), int(2 * rx) + 1, int(ry * 0.6) + 1, -1, checker_edge=2)


def laundry_pile(cv, x, y):
    cv.stamp(x, y, [
        "......KKKKK.........",
        "...KKKwwwwwKK.......",
        "..KcccKwwwwwwKKK....",
        ".KcccccKwwKnnnnnK...",
        "KcccccccKKnnnnnnnK..",
        "KccCcccKssKnnNnnnnK.",
        "KKKKKKKKKKKKKKKKKKKK",
    ], {"K": "ink0", "w": "stone3", "c": "cyan2", "C": "cyan3", "n": "neon2", "N": "neon4", "s": "coral3"})


def stairs(cv):
    """Open stair up the left wall; the kitchen light pours down it from the top-left."""
    # wall cut-out where the stair meets the floor above
    cv.rect(0, 11, 54, 30, "ink1")
    cv.rect(0, 11, 50, 26, "gold5")                 # light from the hall upstairs
    cv.rect(0, 11, 50, 6, "gold6")
    cv.hline(0, 37, 54, "ink0"); cv.vline(50, 11, 27, "ink0"); cv.vline(51, 11, 27, "gold1")
    # Mum's slippers on the top step, Mum not in view
    cv.stamp(14, 31, ["KKKKK..KKKKK", "KppppK.KppppK", ".KKKK...KKKK"], {"K": "ink0", "p": "neon4"})
    steps = 9
    for k in range(steps):
        x = 96 - k * 9
        y = FLOOR - k * 9
        # riser + tread
        cv.rect(x - 9, y - 9, 9 + 10, 9, "gold2")
        cv.hline(x - 9, y - 9, 19, "gold5"); cv.hline(x - 9, y - 8, 19, "gold4")
        cv.hline(x - 9, y - 1, 19, "gold1")
        cv.box(x - 10, y - 10, 21, 11, "ink0")
    # stringer + rail
    cv.line(106, FLOOR - 1, 16, FLOOR - 91, "ink0")
    for k in range(4):
        cv.line(107 + k, FLOOR - 1 + k, 18 + k, FLOOR - 90 + k, "gold1" if k else "gold3")
    for k in range(0, steps, 2):
        x = 99 - k * 9
        cv.rect(x, FLOOR - 30 - k * 9, 2, 22, "gold4"); cv.vline(x, FLOOR - 30 - k * 9, 22, "gold6")
    cv.line(100, FLOOR - 31, 18, FLOOR - 113, "ink0")
    cv.line(100, FLOOR - 32, 18, FLOOR - 114, "gold5")
    cv.line(100, FLOOR - 33, 18, FLOOR - 115, "gold6")
    # light spilling down the treads (ramp shift, checker rim)
    for k in range(steps):
        x, y = 96 - k * 9, FLOOR - k * 9
        if k >= 4:
            cv.shade(x - 9, y - 9, 19, 2, 1)
            cv.shade(x - 9, y - 7, 19, 2, 1, checker_edge=2)
    # under-stair storage: XMAS / TAX boxes
    for bx, by, bw, bh, lab in ((8, FLOOR - 22, 22, 15, "XMAS"), (30, FLOOR - 16, 22, 11, "TAX"), (12, FLOOR - 36, 18, 13, "")):
        cv.rect(bx, by, bw, bh, "tan3"); cv.hline(bx, by, bw, "tan4"); cv.vline(bx + bw - 1, by, bh, "tan1")
        cv.vline(bx + bw // 2, by, 3, "tan1"); cv.box(bx - 1, by - 1, bw + 2, bh + 2, "ink0")
        if lab:
            cv.text_c(lab, bx + bw // 2, by + 4, "coral1", None)
    cv.shade(0, FLOOR - 40, 60, 40, -1, checker_edge=0)


def wifi_note(cv, x, y):
    """Mum's note taped to the newel post."""
    cv.rect(x, y, 31, 15, "stone3"); cv.vline(x + 30, y, 15, "stone2"); cv.hline(x, y + 14, 31, "stone2")
    cv.box(x - 1, y - 1, 33, 17, "ink0")
    cv.rect(x + 11, y - 2, 9, 3, "stone4")
    cv.text("WIFI:", x + 2, y + 2, "cyan1", None)
    cv.text("GETAJOB", x + 2, y + 8, "coral1", None)
    cv.stamp(x + 22, y + 2, [".#.#.", "#####", ".###.", "..#.."], {"#": "coral2"})


# ---------------------------------------------------------------- laundry corner
def calendar(cv, x, y, mild):
    """Mum's calendar by the washer. Spicy: HUNKS 2026. Mild: KITTENS 2026."""
    w, h = 30, 36
    cv.rect(x, y, w, h, "stone3"); cv.vline(x + w - 1, y, h, "stone2"); cv.box(x - 1, y - 1, w + 2, h + 2, "ink0")
    cv.px(x + w // 2, y - 3, "stone1"); cv.px(x + w // 2, y - 2, "ink0")
    cv.rect(x + 2, y + 2, w - 4, 18, "cyan3" if mild else "coral3")
    cv.rect(x + 2, y + 14, w - 4, 6, "cyan2" if mild else "coral2")
    if mild:   # a kitten in a teacup
        cv.stamp(x + 8, y + 4, [
            "K...K.....",
            "KK.KK.....",
            "KwwwK.....",
            "KwKwKw....",
            ".KwwK.....",
            "KKKKKKKKK.",
            "KsssssssKK",
            ".KsssssK.K",
            "..KKKKK...",
        ], {"K": "ink0", "w": "stone4", "s": "stone3"})
        lab = "KITTENS"
    else:      # a beefcake doing a double-biceps pose, cropped at the waist
        cv.stamp(x + 4, y + 2, [
            "KK.......KK.......",
            "KbK.....KbbK...KK.",
            "KbbK...KbbbbK.KbK.",
            ".KbbK..KbbbbKKbbK.",
            "..KbbKKKbbbbKbbK..",
            "...KbbbbbbbbbbK...",
            "....KbBbbbbBbK....",
            "....KbbBbbBbbK....",
            ".....KbbBBbbK.....",
            ".....KbbBBbbK.....",
            ".....KhhhhhhK.....",
            ".....KhhhhhhK.....",
        ], {"K": "ink0", "b": "tan3", "B": "tan1", "h": "cyan1"})
        lab = "HUNKS"
    cv.text_c(lab, x + w // 2, y + 22, "ink1", None)
    for j in range(2):
        for i in range(5):
            cv.rect(x + 3 + i * 5, y + 29 + j * 3, 3, 2, "stone2")
    cv.rect(x + 8, y + 29, 3, 2, "coral2")      # a circled date: Mum's book club


def washer(cv, x, y, w=24, h=30, frame=0, kind="washer"):
    sh = 1 if (kind == "dryer" and frame == 1) else 0
    x += sh
    cv.rect(x, y, w, h, "stone2"); cv.vline(x, y, h, "stone3"); cv.vline(x + w - 1, y, h, "stone1"); cv.hline(x, y + h - 1, w, "stone1")
    cv.box(x - 1, y - 1, w + 2, h + 2, "ink0")
    cv.rect(x + 1, y + 1, w - 2, 5, "stone3"); cv.hline(x + 1, y + 6, w - 2, "stone1")
    cv.px(x + 3, y + 3, "green2"); cv.px(x + 4, y + 3, "green2")
    cv.rect(x + w - 9, y + 2, 6, 2, "ink3")
    cx, cy = x + w // 2, y + 17
    cv.ellipse(cx, cy, 8, 8, "ink0"); cv.ellipse(cx, cy, 7, 7, "stone1"); cv.ellipse(cx, cy, 5.5, 5.5, "cyan1")
    cv.ellipse(cx - 1, cy - 1, 4, 4, "cyan2")
    if kind == "dryer":   # a sock tumbling
        a = frame * math.pi
        sx, sy = cx + round(math.cos(a) * 2) - 1, cy + round(math.sin(a + 1) * 2) - 1
        cv.stamp(sx, sy, ["cc.", "cc.", "ccc"] if frame == 0 else ["ccc", ".cc", ".cc"], {"c": "coral3"})
    else:
        cv.hline(cx - 4, cy + 2, 9, "cyan3"); cv.hline(cx - 3, cy + 3, 7, "stone3")
    cv.px(cx - 3, cy - 4, "stone4"); cv.px(cx - 2, cy - 4, "stone4")
    if kind == "dryer" and frame == 1:   # rattle lines
        cv.vline(x - 3, y + 8, 3, "ink5"); cv.vline(x + w + 2, y + 14, 3, "ink5")


def water_heater(cv, x, y):
    cv.rect(x, y, 16, 44, "stone1"); cv.vline(x, y, 44, "stone2"); cv.vline(x + 15, y, 44, "stone0")
    cv.vline(x + 3, y + 2, 40, "stone2")
    cv.ellipse(x + 8, y, 8, 2, "stone2"); cv.box(x - 1, y - 1, 18, 46, "ink0")
    cv.vline(x + 6, y - 14, 13, "gold4"); cv.vline(x + 7, y - 14, 13, "gold3")
    cv.rect(x + 1, y + 14, 14, 7, "stone3"); cv.box(x, y + 13, 16, 9, "ink0")
    cv.text("MUM", x + 2, y + 15, "coral1", None)
    cv.rect(x + 5, y + 36, 6, 3, "coral1"); cv.px(x + 6, y + 37, "gold6"); cv.px(x + 7, y + 37, "gold6")   # pilot light


# ---------------------------------------------------------------- the den
def gnome_window(cv, x, y):
    """High basement window at garden level; a gnome presses its face to the glass."""
    w, h = 44, 18
    cv.rect(x - 3, y - 3, w + 6, h + 6, "gold2"); cv.hline(x - 3, y - 3, w + 6, "gold4"); cv.box(x - 4, y - 4, w + 8, h + 8, "ink0")
    cv.rect(x, y, w, h, "ink2")
    cv.rect(x, y, w, 8, "ink3"); cv.px(x + 34, y + 2, "ink6"); cv.px(x + 35, y + 2, "ink6")
    for i in range(0, w, 2):   # grass blades at the bottom of the pane
        gh = 4 + h32(i, 1) % 4
        cv.vline(x + i, y + h - gh, gh, "green0"); cv.vline(x + i + 1, y + h - gh + 1, gh - 1, "green1")
    gx = x + 6
    cv.stamp(gx, y + 1, [
        ".....KK.......",
        "....KrrK......",
        "...KrrrrK.....",
        "..KrrrrrrK....",
        ".KRrrrrrrrK...",
        "KKKKKKKKKKKK..",
        "KssKsssKssK...",
        "KsKwKssKwKsK..",
        "KsssssnssssK..",
        "KwwwsssswwwK..",
        "KwwwwKKwwwwK..",
        ".KwwwwwwwwK...",
        "..KwwwwwwK....",
        "...KKKKKK.....",
    ], {"K": "ink0", "r": "coral2", "R": "coral3", "s": "skin3", "n": "skin2", "w": "stone3"})
    # glass glare + mullion
    cv.vline(x + w // 2 + 4, y, h, "gold2")
    cv.line(x + 26, y + 1, x + 31, y + 6, "cyan2"); cv.line(x + 28, y + 1, x + 33, y + 6, "cyan2")
    cv.hline(x - 3, y + h + 1, w + 6, "gold5"); cv.hline(x - 3, y + h + 2, w + 6, "gold1")


def crt(cv, x, y, frame=0):
    """CRT on a crate; the screen shows a platformer (the loop scrolls it)."""
    # crate
    cv.rect(x - 2, y + 30, 46, 14, "gold4")
    for j in (y + 33, y + 38):
        cv.hline(x - 2, j, 46, "gold3")
    cv.vline(x - 2, y + 30, 14, "gold5"); cv.vline(x + 43, y + 30, 14, "gold2")
    cv.box(x - 3, y + 29, 48, 16, "ink0")
    cv.text("APPLES", x + 9, y + 35, "gold2", None)
    # set
    cv.rect(x, y, 42, 30, "ink2"); cv.hline(x, y, 42, "ink4"); cv.vline(x, y, 30, "ink3"); cv.box(x - 1, y - 1, 44, 32, "ink0")
    cv.rect(x + 34, y + 4, 6, 22, "ink1")
    for j in range(y + 6, y + 18, 2):
        cv.hline(x + 35, j, 4, "ink3")
    cv.px(x + 36, y + 21, "coral3"); cv.px(x + 37, y + 21, "coral3"); cv.rect(x + 36, y + 24, 2, 2, "stone1")
    sx, sy, sw, sh = x + 3, y + 3, 30, 23
    cv.rect(sx - 1, sy - 1, sw + 2, sh + 2, "ink0")
    cv.rect(sx, sy, sw, sh, "cyan1")
    cv.rect(sx, sy, sw, 9, "cyan0")
    off = frame * 4
    for i in range(sw):                      # hills scroll
        hh = 4 + int(3 * math.sin((i + off) / 4))
        cv.vline(sx + i, sy + sh - 5 - hh, hh, "cyan2")
    for i in range(0, sw, 1):                # ground blocks
        cv.vline(sx + i, sy + sh - 5, 5, "green1" if ((i + off) // 4) % 2 else "green0")
    cv.hline(sx, sy + sh - 5, sw, "green2")
    cv.stamp(sx + 9, sy + sh - 11, [".nn.", "nssn", ".nn.", "n..n"] if frame % 2 == 0 else [".nn.", "nssn", ".nn.", ".nn."], {"n": "neon4", "s": "skin3"})
    cv.stamp(sx + 20 - off % 8, sy + 6, ["#.#", ".#.", "#.#"], {"#": "gold6"})
    cv.text("1UP", sx + 1, sy + 1, "stone4", None)
    # scanlines + glass curve
    for j in range(sy + 1, sy + sh, 2):
        cv.remap(sx, j, sw, 1, lambda c, X, Y: shift(c, -1) if chk(X, Y) and c != C["stone4"] else c)
    cv.px(sx + 1, sy + sh - 2, "cyan3"); cv.px(sx + sw - 2, sy + 1, "cyan4")
    # console + cables
    cv.rect(x + 4, y + 46, 18, 4, "stone2"); cv.hline(x + 4, y + 46, 18, "stone3"); cv.box(x + 3, y + 45, 20, 6, "ink0")
    cv.px(x + 18, y + 47, "green2")
    cv.line(x + 22, y + 48, x + 34, y + 52, "ink0"); cv.line(x + 34, y + 52, x + 48, y + 50, "ink0")


def lava_lamp(cv, x, y, frame=0):
    """Lava lamp on a speaker. Blobs rise over 4 frames."""
    cv.rect(x - 1, y + 26, 13, 18, "ink1"); cv.box(x - 2, y + 25, 15, 20, "ink0")
    cv.ellipse(x + 5.5, y + 34, 4, 4, "ink3"); cv.ellipse(x + 5.5, y + 34, 2, 2, "ink0")
    cv.stamp(x + 1, y + 18, [".KKKKKKK.", "KgggggggK", ".KgggggK."], {"K": "ink0", "g": "gold5"})
    glass = Canvas(9, 17, None)
    glass.poly([(2, 0), (6, 0), (8, 16), (0, 16)], "neon1")
    for b, (bx, by, r) in enumerate(((4, 13, 2.5), (3.5, 6, 1.8), (5, 9, 1.4))):
        yy = (by - frame * (2 + b)) % 16
        glass.ellipse(bx, yy + .5, r, r * 1.2, "neon4")
        glass.ellipse(bx - .5, yy, r * .5, r * .6, "neon5")
    glass.poly([(0, 16), (8, 16), (8, 17), (0, 17)], "neon1")
    m = glass.b >= 0
    edge = m.copy()
    edge[1:-1, 1:-1] = m[1:-1, 1:-1] & ~(m[:-2, 1:-1] & m[2:, 1:-1] & m[1:-1, :-2] & m[1:-1, 2:])
    glass.b[edge] = C["neon0"]
    cv.blit(glass, x + 1, y + 1)
    cv.stamp(x + 3, y - 1, ["KKKKK", ".ggg."], {"K": "ink0", "g": "gold4"})
    cv.pool(x + 5, y + 10, 9, 10, "neon", 1, core=0.0, edge=1.0)
    cv.blit(glass, x + 1, y + 1)


def beanbag(cv, x, y):
    """Hand-pixelled with the r3 kit: a slumped sack, lit upper left, a shallow body dent."""
    s = Sprite(50, 36)
    NE = ["neon0", "neon1", "neon2", "neon3"]
    body = s.mask_poly([(3, 35), (1, 27), (4, 18), (10, 12), (18, 6), (27, 2), (34, 3), (39, 8), (44, 17), (48, 27), (48, 35)])
    s.shape(body, NE, shadow=(3, 2))
    # the dent: a darker crescent where someone has been sitting for six years
    dent = s.mask_ellipse(22, 22, 14, 6) - s.mask_ellipse(23, 19, 14, 6)
    s.flat(dent & body, "neon1", rim=False)
    s.line(10, 25, 34, 26, "neon0")
    # seams, creases (darkest local step), vinyl shine in 2-3 px clusters
    s.line(18, 7, 14, 15, "neon1"); s.line(36, 6, 40, 14, "neon1"); s.line(30, 30, 40, 29, "neon0"); s.line(6, 30, 12, 32, "neon1")
    s.stamp(8, 19, ["hh", "h."], {"h": "neon5"}, rim=False)
    s.stamp(22, 6, ["hhh", ".h."], {"h": "neon5"}, rim=False)
    s.stamp(29, 4, ["hh"], {"h": "neon4"}, rim=False)
    s.stamp(14, 13, ["h", "h"], {"h": "neon4"}, rim=False)
    # a controller left on the seat, cable trailing off the side
    s.stamp(22, 17, ["KKKKKKKK", "KsscsdsK", "KssssssK", ".KK..KK."], {"K": "ink0", "s": "stone1", "c": "coral3", "d": "cyan3"}, rim=False)
    s.line(30, 19, 44, 24, "ink0")
    s.finish(outline="ink0", rim_left=None, rim_right=None)
    cv.blit(from_image(s.image()), x, y)


def racecar_bed(cv, x, y):
    """PixelLab pixflux draft (snapped), hand-finished: mattress + duvet + pillow, our own number."""
    car = from_image(Image.open(RAW / "racecar_bed.png"))
    # paint out the generator's '2L' with body colour, then our roundel: a participation 8
    body = car.get(70, 22)
    car.rect(33, 15, 40, 14, body)
    car.rect(34, 26, 38, 2, car.get(70, 27))
    car.hline(33, 15, 40, car.get(70, 15))
    car.ellipse(46, 21, 6, 6, "ink0"); car.ellipse(46, 21, 5, 5, "stone3")
    car.text("8", 45, 19, "coral1", None)
    car.hline(56, 21, 14, "stone3"); car.hline(56, 22, 14, "stone3")      # racing stripe, ours
    # mattress + rumpled duvet + pillow on top of the body
    duv = Canvas(car.w, car.h, None)
    duv.poly([(24, 9), (30, 3), (44, 1), (60, 3), (74, 1), (86, 5), (92, 10), (24, 10)], "cyan2")
    for (a, b) in (((32, 4), (40, 8)), ((52, 3), (58, 8)), ((70, 3), (76, 8))):
        duv.line(a[0], a[1], b[0], b[1], "cyan1")
    duv.line(31, 3, 43, 1, "cyan4"); duv.line(61, 3, 72, 1, "cyan4"); duv.line(75, 1, 85, 5, "cyan3")
    duv.rect(24, 9, 69, 2, "stone2"); duv.hline(24, 9, 69, "stone3")
    duv.ellipse(19, 6, 7, 3.5, "stone3"); duv.ellipse(18, 5, 5, 2, "stone4"); duv.hline(13, 8, 12, "stone1")
    m = duv.b >= 0
    edge = m.copy()
    edge[1:-1, 1:-1] = m[1:-1, 1:-1] & ~(m[:-2, 1:-1] & m[2:, 1:-1] & m[1:-1, :-2] & m[1:-1, 2:])
    duv.b[edge] = C["ink0"]
    car.blit(duv, 0, 0)
    cv.blit(car, x, y)


def trophy_shelf(cv, x, y, w):
    cv.rect(x, y, w, 3, "gold5"); cv.hline(x, y, w, "gold7"); cv.hline(x, y + 3, w, "ink0")
    cv.stamp(x + 4, y + 4, ["k", "k", "kk"], {"k": "ink0"}); cv.stamp(x + w - 6, y + 4, ["k", "k", "kk"], {"k": "ink0"})
    labels = ["8TH", "TRY", "YAY", "4TH"]
    for k, lab in enumerate(labels):
        tx = x + 4 + k * (w - 8) // len(labels)
        cv.stamp(tx + 2, y - 13, [
            "KKKKKKKK.",
            "KggggggK.",
            "KgGgggKK.",
            ".KgggK...",
            "..KgK....",
            "..KgK....",
            ".KKKKK...",
            "KwwwwwwK.",
            "KwwwwwwK.",
            "KKKKKKKK.",
        ], {"K": "ink0", "g": "gold6" if k != 3 else "stone2", "G": "gold8", "w": "ink3"})
    # gamer LED strip under the shelf: the neon light source
    cv.remap(x - 2, y + 5, w + 4, 8, lambda c, X, Y: tint(c, "neon", 1) if (Y - y < 9 or chk(X, Y)) and Y - y < 12 else c)
    cv.remap(x - 2, y + 5, w + 4, 3, lambda c, X, Y: tint(c, "neon", 2))
    cv.hline(x, y + 4, w, "neon5")
    for k, lab in enumerate(labels):
        tx = x + 4 + k * (w - 8) // len(labels)
        cv.text(lab, tx + 1, y - 2, "stone3", None) if False else None


def plan_board(cv, x, y):
    """Corkboard: the 5-year plan. MOVE OUT, crossed out, every year."""
    w, h = 46, 38
    cv.rect(x, y, w, h, "gold4"); cv.box(x - 1, y - 1, w + 2, h + 2, "ink0")
    cv.box(x, y, w, h, "gold2"); cv.hline(x, y, w, "gold6")
    for i in range(3, w - 3, 5):
        for j in range(3, h - 3, 4):
            if h32(i, j, 4) % 4 == 0:
                cv.px(x + i, y + j, "gold3"); cv.px(x + i + 1, y + j, "gold3")
    cv.rect(x + 3, y + 3, w - 6, h - 6, "stone3"); cv.vline(x + w - 4, y + 3, h - 6, "stone2")
    cv.px(x + w // 2, y + 2, "coral3"); cv.px(x + w // 2 + 1, y + 2, "coral3")
    cv.text_c("5YR PLAN", x + w // 2, y + 5, "ink2", None)
    for k in range(3):
        yy = y + 12 + k * 6
        cv.text("MOVE OUT", x + 6, yy, "ink3", None)
        cv.line(x + 4, yy + 3, x + 39, yy + 1, "coral2")
    cv.text("MAYBE?", x + 6, y + 30, "cyan2", None)


def pizza_tower(cv, x, yb, n=7):
    for k in range(n):
        by = yb - (k + 1) * 3
        dx = (h32(k, 3) % 3) - 1
        cv.rect(x + dx, by, 18, 3, "tan4" if k % 2 else "tan3")
        cv.hline(x + dx, by + 2, 18, "tan1"); cv.box(x + dx - 1, by - 1, 20, 5, "ink0")
        if k == n - 1:
            cv.text("ZA", x + dx + 5, by - 1, "coral1", None) if False else None
    top = yb - n * 3
    cv.stamp(x + 3, top - 5, ["...cc..", "..cssc.", ".cssssc", "cKKKKKKc"], {"c": "tan2", "s": "gold6", "K": "ink0"})   # last slice


def bulb(cv, x, y):
    cv.vline(x, 11, y - 11, "ink0")
    cv.rect(x - 1, y, 3, 2, "stone1")
    cv.ellipse(x + .5, y + 4, 2.6, 3, "gold7"); cv.ellipse(x, y + 3.5, 1.2, 1.4, "gold8")
    cv.vline(x + 3, y + 1, 9, "stone2"); cv.px(x + 3, y + 10, "gold4")      # pull chain
    for dy in range(-5, 12):
        for dx in range(-7, 8):
            d = abs(dx) + abs(dy - 4)
            if 4 <= d <= 7 and cv.get(x + dx, y + dy) not in (-1, C["gold7"], C["gold8"], C["stone2"], C["stone1"], C["ink0"]):
                if d <= 5 or chk(x + dx, y + dy):
                    cv.px(x + dx, y + dy, shift(cv.get(x + dx, y + dy), 1))


def compose(mild=False, frames=None):
    F.update({k: 0 for k in F})
    F.update(frames or {})
    cv = Canvas(W, H, "ink0")
    ceiling(cv)
    panelling(cv)
    carpet(cv)
    # back wall dressing
    gnome_window(cv, 170, 32)
    calendar(cv, 118, 46, mild)
    plan_board(cv, 300, 34)
    trophy_shelf(cv, 246, 70, 46)
    stairs(cv)
    # laundry corner
    water_heater(cv, 104, 76)
    washer(cv, 124, 92, kind="washer")
    washer(cv, 150, 92, frame=F["dryer"], kind="dryer")
    cv.stamp(126, 85, ["..KKKKKKKKKKK..", ".KbbbbbbbbbbbK.", "KbwbcbwbbsbbbbK", "KbbbbbbbbbbbbbK", ".KKKKKKKKKKKKK."],
             {"K": "ink0", "b": "tan4", "w": "stone4", "c": "cyan3", "s": "neon4"})   # laundry basket on the washer
    # entertainment corner
    crt(cv, 190, 72, F["tv"])
    lava_lamp(cv, 238, 86, F["lava"])
    racecar_bed(cv, 272, 104)
    pizza_tower(cv, 252, FLOOR + 10)
    cv.pool(212, 138, 50, 16, "cyan", 1, core=0.0)       # TV spill on the carpet (checker only)
    rug(cv, 214, 150, 64, 11)
    laundry_pile(cv, 128, FLOOR + 6)
    beanbag(cv, 188, 120)
    # TV rim light on the beanbag's top edge (1 px, cyan): light = ramp shift on the lit edge only
    for X in range(196, 236):
        for Y in range(118, 140):
            if cv.get(X, Y) in (C["neon2"], C["neon3"], C["neon5"], C["neon4"]) and cv.get(X, Y - 1) == C["ink0"]:
                cv.px(X, Y, "cyan4")
                break
    wifi_note(cv, 92, 98)
    bulb(cv, 128, 24)
    # light: TV glow on the floor + beanbag; bulb pool; the stair light on the floor
    cv.pool(134, 140, 46, 12, "gold", 1, core=0.25)
    cv.pool(60, 128, 40, 8, "gold", 1, core=0.2)
    cv.vignette(cx=200, cy=100, rx=240, ry=150, top=0)
    return cv, {"keeper": {"name": "Mum", "x": 70, "feet_y": 156, "note": "Mum stands at the foot of the stairs"},
                "player_mark": {"x": 230, "feet_y": 158}}


def main():
    import json
    from export import export_scene
    rep = export_scene(compose, LOOPS, OUT)
    print(json.dumps({k: v for k, v in rep.items() if k not in ("meta", "signs")}, indent=1)[:900])


if __name__ == "__main__":
    main()
