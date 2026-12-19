#!/usr/bin/env python3
"""room_bunker.py: Burger Bunker interior (the first job), art batch 1.

Dominant ramp: stone (poured concrete). Lights: gold key (caged lamps, heat lamps),
coral (alarm beacon + the EXIT stencil), green (the CRT menu board).
Gags: DAYS WITHOUT A GREASE FIRE: 0 (painted on), Employee of the Month is the fryer (again),
the menu (TRIPLE REGRET, MYSTERY MEAT, MIL-SPEC FRIES), the periscope drive-thru, condiment
artillery shells, the shift sign (spicy LONG & HARD / mild LONG & LONGER), the ammo-can tip jar.
Loops: fryer (3), smoke (3), fan (3).
Block-in: the deep fryer started as a PixelLab pixflux draft (docs/art/explorations/batch1/raw/deep_fryer_11.png),
snapped with snap.py; the oil bubbles and placement are hand work.
  python tools/art/room_bunker.py   -> art/locations/burger-bunker/
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from scene import Canvas, C, chk, shift, tint, from_image  # noqa: E402
from archkit import h32, panel, concrete, window  # noqa: E402
from PIL import Image  # noqa: E402

ROOT = HERE.parents[1]
OUT = ROOT / "art/locations/burger-bunker"
RAW = ROOT / "docs/art/explorations/batch1/snapped"
W, H = 384, 216
WALL_TOP, FLOOR = 30, 118
F = {"fryer": 0, "smoke": 0, "fan": 0}
LOOPS = {"fryer": (3, 8), "smoke": (3, 6), "fan": (3, 10)}


# ---------------------------------------------------------------- shell
def vault(cv):
    """Barrel-vault concrete ceiling: curved ribs, conduit, camo netting sagging between the ribs."""
    cv.rect(0, 0, W, WALL_TOP, "ink0")
    for y in range(11, WALL_TOP):
        cv.hline(0, y, W, "ink3" if y < 18 else "stone0")
    cv.checker(0, 17, W, 2, "ink3", "stone0")
    for x in range(10, W, 64):   # ribs: lit left face, deep right edge
        cv.rect(x, 11, 9, WALL_TOP - 11, "stone1"); cv.vline(x, 11, WALL_TOP - 11, "stone2"); cv.vline(x + 8, 11, WALL_TOP - 11, "ink2")
        for y in range(13, WALL_TOP - 2, 5):
            cv.px(x + 4, y, "stone3"); cv.px(x + 4, y + 1, "stone0")
    cv.hline(0, WALL_TOP - 2, W, "stone1"); cv.hline(0, WALL_TOP - 1, W, "ink1")
    cv.hline(0, 22, W, "gold3"); cv.hline(0, 23, W, "gold2"); cv.hline(0, 21, W, "ink0"); cv.hline(0, 24, W, "ink0")    # conduit
    # camo netting: mesh plus 3-tone leaf scraps, heavy at the sag points
    for x in range(0, W):
        sag = int(7 * math.sin(((x + 22) % 64) / 64 * math.pi))
        y0 = WALL_TOP - 6
        for y in range(y0, WALL_TOP + sag + 1):
            if (x + y) % 4 == 0 or (x - y) % 4 == 0:
                cv.px(x, y, "green0")
        for y in range(y0, WALL_TOP + sag - 1, 3):
            r = h32(x // 3, y // 3, 9) % 5
            if r < 3 and x % 3 == 0:
                col = ["green1", "gold3", "green0"][r]
                cv.hline(x, y, 3, col); cv.px(x + 1, y + 1, col)
        cv.px(x, WALL_TOP + sag + 1, "ink0") if x % 4 == 0 else None


def cage_lamp(cv, x, y):
    cv.vline(x, 11, y - 11, "ink0")
    cv.rect(x - 3, y, 7, 2, "stone1"); cv.hline(x - 3, y, 7, "stone2")
    cv.ellipse(x + .5, y + 5, 3.5, 3, "gold7"); cv.ellipse(x, y + 4.5, 1.5, 1.5, "gold8")
    for i in (-3, 0, 3):
        cv.vline(x + i, y + 2, 6, "ink0")
    cv.hline(x - 3, y + 8, 7, "ink0")
    cv.pool(x, y + 14, 34, 30, None, 1, core=0.3)


def walls(cv):
    concrete(cv, 0, WALL_TOP, W, FLOOR - WALL_TOP, "stone0", "ink3", light="stone1", pw=16, ph=8, seed=4)
    # army-green dado stripe with a stencilled band
    cv.rect(0, 92, W, FLOOR - 92, "green0")
    for x in range(0, W, 16):
        cv.vline(x, 92, FLOOR - 92, "ink3")
    cv.hline(0, 92, W, "green1"); cv.hline(0, 93, W, "ink1")
    cv.rect(0, FLOOR - 3, W, 3, "ink2"); cv.hline(0, FLOOR - 1, W, "ink0")
    # water stains from the bunker roof (2 px drips)
    for x in (52, 140, 296, 350):
        cv.vline(x, WALL_TOP + 2, 9 + h32(x, 1) % 8, "stone0"); cv.vline(x + 1, WALL_TOP + 2, 5, "stone0")


def floor(cv):
    """Sealed concrete with expansion joints in perspective and a hazard-striped kerb by the counter."""
    cv.rect(0, FLOOR, W, H - FLOOR, "stone0")
    vx = 192
    for k in range(-10, 11):
        x0 = vx + k * 22
        cv.line(vx + k * 8, FLOOR, x0 + k * 30, H, "ink3")
    for y in (124, 134, 150, 176, 210):
        cv.hline(0, y, W, "ink3")
    for y in range(FLOOR, H, 3):
        for x in range(0, W, 7):
            if h32(x, y, 13) % 9 == 0:
                cv.hline(x + (y % 2), y, 2, "stone1")
    cv.shade(0, FLOOR, W, 3, -1)
    cv.shade(0, 168, W, H - 168, -1, checker_edge=4)
    for lx in (84, 200, 330):
        cv.pool(lx, 156, 34, 9, None, 1, core=0.35)


# ---------------------------------------------------------------- left wall: the gags
def grease_sign(cv, x, y):
    """DAYS WITHOUT A GREASE FIRE: no flip cards were ever needed, the 0 is painted on."""
    w, h = 64, 44
    panel(cv, x, y, w, h, ("stone1", "stone3", "stone4"))
    cv.rect(x + 1, y + 1, w - 2, 15, "coral1"); cv.hline(x + 1, y + 1, w - 2, "coral2"); cv.hline(x + 1, y + 15, w - 2, "coral0")
    cv.text_c("DAYS WITHOUT", x + w // 2, y + 3, "stone4", "coral0")
    cv.text_c("A GREASE FIRE", x + w // 2 + 1, y + 9, "stone4", "coral0")
    zx, zy = x + w // 2 - 8, y + 19
    cv.stamp(zx, zy, [
        "...KKKKKKKK.....",
        "..KrrrrrrrrK....",
        ".KrrrRRRRrrrK...",
        "KrrrKKKKKKrrrK..",
        "KrrK......KrrK..",
        "KrrK......KrrK..",
        "KrrK......KrrK..",
        "KrrK......KrrK..",
        "KrrK......KrrK..",
        "KrrrKKKKKKrrrK..",
        ".KrrrrrrrrrrK...",
        "..KKKrKKKrKK....",
        ".....r...r......",
        ".....r..........",
    ], {"K": "coral0", "r": "coral2", "R": "coral3"})
    cv.text("DAYS", x + w - 18, y + h - 7, "ink2", None)
    # scorch creeping up from the bottom-left corner
    cv.remap(x + 1, y + h - 12, 14, 11, lambda c, X, Y: shift(c, -2) if ((X + Y) % 3) and (X - x) + (y + h - Y) < 16 else c)


def eotm(cv, x, y):
    """Employee of the Month: a photo of the deep fryer. Third month running."""
    w, h = 34, 30
    cv.rect(x - 2, y - 2, w + 4, h + 4, "gold4"); cv.hline(x - 2, y - 2, w + 4, "gold6"); cv.vline(x - 2, y - 2, h + 4, "gold5")
    cv.box(x - 3, y - 3, w + 6, h + 6, "ink0")
    cv.rect(x, y, w, h, "cyan1"); cv.rect(x, y, w, 10, "cyan2")
    # fryer portrait: two baskets, chrome, a little gold star sticker
    cv.rect(x + 6, y + 12, 22, 14, "stone2"); cv.hline(x + 6, y + 12, 22, "stone4"); cv.vline(x + 27, y + 12, 14, "stone1")
    cv.box(x + 5, y + 11, 24, 16, "ink0")
    cv.rect(x + 8, y + 7, 7, 6, "gold6"); cv.rect(x + 19, y + 7, 7, 6, "gold6")
    for i in range(x + 8, x + 26, 2):
        cv.vline(i, y + 6, 3, "gold7")
    cv.hline(x + 7, y + 13, 20, "ink2")
    cv.px(x + 10, y + 19, "ink0"); cv.px(x + 23, y + 19, "ink0"); cv.hline(x + 13, y + 21, 8, "ink0")  # it is smiling
    cv.stamp(x + 26, y + 1, ["..#..", "#####", ".###.", ".#.#."], {"#": "gold6"})
    panel(cv, x - 2, y + h + 3, w + 4, 13, ("gold2", "gold4", "gold6"))
    cv.text_c("EMPLOYEE", x + w // 2, y + h + 4, "ink1", None)
    cv.text_c("OF MONTH", x + w // 2, y + h + 10, "ink1", None)


def drive_thru(cv, x, y):
    """Drive-thru hatch: a slit in the bunker wall, with a periscope for checking the queue."""
    cv.rect(x - 2, y - 2, 52, 22, "stone2"); cv.hline(x - 2, y - 2, 52, "stone3"); cv.box(x - 3, y - 3, 54, 24, "ink0")
    cv.rect(x, y, 48, 18, "ink2"); cv.rect(x, y, 48, 6, "ink3")
    cv.rect(x + 2, y + 8, 44, 8, "coral0")
    for k in range(4):   # a queue of headlights outside
        cv.rect(x + 4 + k * 11, y + 10, 3, 2, "gold7"); cv.rect(x + 8 + k * 11, y + 10, 3, 2, "gold7")
    cv.hline(x, y + 17, 48, "stone1")
    cv.text("DRIVE THRU", x + 4, y + 1, "gold6", "ink0")
    # periscope
    px_ = x + 54
    cv.rect(px_, y - 20, 4, 22, "green0"); cv.vline(px_, y - 20, 22, "green1"); cv.box(px_ - 1, y - 21, 6, 24, "ink0")
    cv.rect(px_, y - 24, 10, 5, "green0"); cv.hline(px_, y - 24, 10, "green1"); cv.box(px_ - 1, y - 25, 12, 7, "ink0")
    cv.rect(px_ + 8, y - 23, 2, 3, "cyan4"); cv.px(px_ + 9, y - 23, "cyan5")
    cv.rect(px_ - 6, y + 1, 7, 4, "green0"); cv.box(px_ - 7, y, 9, 6, "ink0"); cv.rect(px_ - 6, y + 1, 2, 3, "cyan3")


def sandbags(cv, x, yb, w, rows=3):
    """Burlap sandbags: pillow-ended sacks, staggered courses, each sags a pixel in the middle."""
    bag = [
        "..KKKKKKKKKK..",
        ".KsSSSSSsssssK.",
        "KsSssssssssssbK",
        "KssssTsssssssbK",
        "KssssTssssssbbK",
        ".KbbbbbbbbbbbK.",
        "..KKKKKKKKKKK..",
    ]
    for r in range(rows):
        y = yb - (r + 1) * 6
        off = (r % 2) * 6
        for k in range(-1, w // 12 + 1):
            sx = x + k * 12 + off
            if sx < x - 6 or sx + 12 > x + w + 6:
                continue
            cv.stamp(sx, y + (h32(k, r) % 2), bag, {"K": "ink0", "s": "stone1", "S": "stone2", "b": "stone0", "T": "gold3"})


# ---------------------------------------------------------------- kitchen line
def menu_board(cv, x, y):
    """Three green-phosphor CRT menu panels on a steel frame."""
    items = [["TRIPLE", "REGRET", "$9"], ["MYSTERY", "MEAT", "$6"], ["FRIES", "MIL-SPEC", "$3"]]
    pw, ph = 58, 34
    cv.rect(x - 3, y - 3, 3 * (pw + 4) + 2, ph + 6, "stone2"); cv.hline(x - 3, y - 3, 3 * (pw + 4) + 2, "stone3")
    cv.box(x - 4, y - 4, 3 * (pw + 4) + 4, ph + 8, "ink0")
    for k, (a, b, p) in enumerate(items):
        px_ = x + k * (pw + 4)
        cv.rect(px_, y, pw, ph, "ink0")
        cv.rect(px_ + 1, y + 1, pw - 2, ph - 2, "green0")
        cv.rect(px_ + 2, y + 2, pw - 4, ph - 4, "ink1")
        for j in range(y + 3, y + ph - 2, 2):
            cv.hline(px_ + 2, j, pw - 4, "ink2")
        cv.text_c(a, px_ + pw // 2, y + 5, "green2", "green0")
        cv.text_c(b, px_ + pw // 2, y + 12, "green2", "green0")
        cv.text_c(p, px_ + pw // 2, y + 22, "gold6", "ink0")
        cv.px(px_ + 3, y + 3, "green3"); cv.px(px_ + 4, y + 3, "green3")
    # the green glow onto the concrete under the board
    cv.remap(x - 4, y + ph + 4, 3 * (pw + 4) + 4, 5, lambda c, X, Y: tint(c, "green", 0) if (Y - y - ph - 4 < 2 or chk(X, Y)) else c)


def fryer(cv, x, y, frame=0):
    fr = from_image(Image.open(RAW / "deep_fryer.png"))
    # bubbles in the two oil wells (hand-placed, they drift up over 3 frames)
    for (bx, by) in ((10, 14), (13, 12), (44, 10), (47, 13), (28, 17)):
        yy = by - (frame + bx) % 3
        fr.px(bx, yy, "gold7"); fr.px(bx + 1, yy, "gold7")
        fr.px(bx, yy + 1, "gold4")
    cv.blit(fr, x, y)


def grill(cv, x, y, frame=0):
    """Flat-top grill with four patties and a smoke column (the loop)."""
    cv.rect(x, y, 44, 20, "stone1"); cv.vline(x, y, 20, "stone2"); cv.vline(x + 43, y, 20, "stone0")
    cv.box(x - 1, y - 1, 46, 22, "ink0")
    cv.rect(x + 2, y + 6, 40, 4, "ink1"); cv.hline(x + 2, y + 6, 40, "ink3")
    for k in range(4):
        cv.rect(x + 4 + k * 10, y + 3, 7, 3, "gold1"); cv.hline(x + 4 + k * 10, y + 3, 7, "gold2")
        cv.px(x + 6 + k * 10, y + 3, "gold3")
    for k in range(3):
        cv.ellipse(x + 8 + k * 14, y + 14, 2, 2, "ink0"); cv.px(x + 8 + k * 14, y + 13, "coral2")
    # smoke: three puffs of haze rising and swaying (ramp shift with a checker rim, like light)
    for k in range(3):
        t = (k + frame / 3) / 3
        sx = x + 20 + int(3 * math.sin((k + frame) * 1.7))
        sy = y - 4 - int(t * 26)
        r = 3 + k * 1.5
        for yy in range(int(sy - r), int(sy + r) + 1):
            for xx in range(int(sx - r), int(sx + r) + 1):
                d = ((xx + .5 - sx) / r) ** 2 + ((yy + .5 - sy) / (r * .8)) ** 2
                if d < .45 or (d < 1 and chk(xx, yy)):
                    c = cv.get(xx, yy)
                    if c >= 0:
                        cv.px(xx, yy, tint(c, "stone", 1))


def heat_lamp_shelf(cv, x, y):
    """Burgers under heat lamps: the warm gold pool is the room's key light on the line."""
    cv.rect(x, y + 14, 56, 3, "stone2"); cv.hline(x, y + 14, 56, "stone4"); cv.box(x - 1, y + 13, 58, 5, "ink0")
    for k in range(3):
        lx = x + 6 + k * 18
        cv.vline(lx + 3, y - 12, 10, "ink0")
        cv.stamp(lx - 1, y - 3, ["KKKKKKKKK", "KsssssssK", ".KgggggK."], {"K": "ink0", "s": "stone1", "g": "tan4"})
        cv.pool(lx + 3, y + 9, 7, 5, "tan", 1, core=0.3)
        cv.stamp(lx - 2, y + 7, ["..KKKKKK...", ".KbbbbbbK..", "KggggggggK.", "KbbbbbbbbK.", ".KKKKKKKK.."], {"K": "ink0", "b": "tan3", "g": "green1"})
        cv.px(lx, y + 8, "tan5"); cv.px(lx + 1, y + 8, "tan5")


def soda(cv, x, y):
    cv.rect(x, y, 30, 40, "coral1"); cv.vline(x, y, 40, "coral2"); cv.vline(x + 29, y, 40, "coral0"); cv.box(x - 1, y - 1, 32, 42, "ink0")
    cv.rect(x + 2, y + 2, 26, 12, "stone3"); cv.text_c("FIZZ", x + 15, y + 4, "coral1", None)
    cv.text_c("RATIONS", x + 15, y + 9, "ink2", None) if False else None
    for k in range(3):
        cv.rect(x + 3 + k * 9, y + 18, 5, 6, "stone1"); cv.px(x + 5 + k * 9, y + 24, "stone2")
    cv.rect(x + 2, y + 30, 26, 6, "stone0")
    for i in range(x + 3, x + 28, 3):
        cv.vline(i, y + 30, 6, "ink2")


# ---------------------------------------------------------------- right wall
def blast_door(cv, x, y, mild=False):
    w, h = 46, 68
    cv.rect(x - 4, y - 4, w + 8, h + 4, "stone2"); cv.hline(x - 4, y - 4, w + 8, "stone3"); cv.box(x - 5, y - 5, w + 10, h + 5, "ink0")
    cv.rect(x, y, w, h, "green0"); cv.vline(x, y, h, "green1"); cv.vline(x + w - 1, y, h, "ink2")
    for j in range(y + 4, y + h, 10):
        for i in (x + 3, x + w - 4):
            cv.px(i, j, "stone2"); cv.px(i, j + 1, "stone0")
    cx, cy = x + w // 2, y + 15
    cv.ellipse(cx, cy, 10, 10, "ink0"); cv.ellipse(cx, cy, 9, 9, "green0")
    for a in range(3):
        t = a * math.pi / 3 + 0.3
        cv.line(cx - round(8 * math.cos(t)), cy - round(8 * math.sin(t)), cx + round(8 * math.cos(t)), cy + round(8 * math.sin(t)), "stone2")
    for a in range(48):
        t = a / 48 * math.tau
        cv.px(round(cx + 8 * math.cos(t)), round(cy + 8 * math.sin(t)), "stone3" if 26 < a < 44 else "stone1")
    cv.ellipse(cx, cy, 2.5, 2.5, "stone2"); cv.px(cx - 1, cy - 1, "stone4")
    shift_sign(cv, x + 3, y + 30, mild)
    cv.rect(x + 8, y + h - 10, w - 16, 7, "coral1"); cv.box(x + 7, y + h - 11, w - 14, 9, "ink0")
    cv.text_c("CREW", cx, y + h - 9, "stone4", "coral0")


def shift_sign(cv, x, y, mild):
    """The rota board: the spicy line is what mild mode swaps."""
    w, h = 40, 24
    panel(cv, x, y, w, h, ("stone1", "stone3", "stone4"))
    cv.rect(x + 14, y - 2, 12, 3, "stone4")
    cv.rect(x + 1, y + 1, w - 2, 7, "ink2")
    cv.text_c("SHIFTS:", x + w // 2, y + 2, "gold6", "ink0")
    cv.text_c("LONG &", x + w // 2, y + 10, "ink1", None)
    cv.text_c("LONGER" if mild else "HARD", x + w // 2, y + 16, "coral1", None)


def beacon(cv, x, y):
    """Alarm beacon over the crew door: striped dome on a bracket, red wash on the concrete."""
    cv.remap(x - 16, y - 6, 34, 22, lambda c, X, Y: tint(c, "coral", 0) if (abs(X - x) * .7 + abs(Y - y - 3) < 8 or (abs(X - x) * .7 + abs(Y - y - 3) < 12 and chk(X, Y))) else c)
    cv.rect(x - 4, y + 6, 9, 3, "stone1"); cv.hline(x - 4, y + 6, 9, "stone2"); cv.box(x - 5, y + 5, 11, 5, "ink0")
    cv.stamp(x - 4, y - 2, [".KKKKKKK.", "KrRrrrrrK", "KrRrrrrrK", "KrrrrrrrK", "KrRrrrrrK", "KKKKKKKKK"], {"K": "ink0", "r": "coral2", "R": "coral3"})
    cv.hline(x - 3, y + 1, 7, "coral1")


def fan(cv, x, y, frame=0):
    cv.vline(x, 11, y - 11, "ink0")
    cv.rect(x - 2, y, 5, 3, "stone1"); cv.box(x - 3, y - 1, 7, 5, "ink0")
    blades = [[(-13, 1), (12, 3)], [(-9, 3), (14, 1)], [(-14, 2), (9, 2)]][frame]
    for (bx, by) in blades:
        x0, x1 = (x + bx, x) if bx < 0 else (x, x + bx)
        cv.rect(x0, y + by + 1, x1 - x0, 2, "ink2"); cv.hline(x0, y + by + 1, x1 - x0, "stone0")
        cv.box(x0 - 1, y + by, x1 - x0 + 2, 4, "ink0")


# ---------------------------------------------------------------- front counter
def counter(cv, x0, x1, top=108, base=140):
    # top: brushed steel
    cv.rect(x0, top, x1 - x0, 4, "stone2"); cv.hline(x0, top, x1 - x0, "stone4"); cv.hline(x0, top + 3, x1 - x0, "stone0")
    cv.box(x0 - 1, top - 1, x1 - x0 + 2, 6, "ink0")
    for x in range(x0 + 6, x1 - 4, 23):
        cv.hline(x, top + 1, 5, "stone3")
    # front: army green steel panels with rivets and a stencil
    cv.rect(x0, top + 5, x1 - x0, base - top - 5, "green0")
    for x in range(x0, x1, 24):
        cv.vline(x, top + 5, base - top - 5, "ink1"); cv.vline(x + 1, top + 5, base - top - 5, "green1")
        for yy in (top + 8, base - 4):
            cv.px(x + 3, yy, "stone2"); cv.px(x + 4, yy, "stone2")
    cv.box(x0 - 1, top + 4, x1 - x0 + 2, base - top - 3, "ink0")
    cx = (x0 + x1) // 2
    cv.stamp(cx - 33, top + 9, ["..#..", "..#..", "#####", ".###.", ".#.#."], {"#": "gold6"})
    cv.stamp(cx + 29, top + 9, ["..#..", "..#..", "#####", ".###.", ".#.#."], {"#": "gold6"})
    cv.text_c("BURGER BUNKER", cx, top + 10, "stone3", "ink0")
    cv.text_c("EST. UNDER SIEGE", cx, top + 19, "green2", "ink0")
    # hazard kerb
    for x in range(x0, x1):
        for j in range(3):
            cv.px(x, base + j, "gold6" if ((x + j) // 4) % 2 else "ink0")
    cv.shade(x0, base + 3, x1 - x0, 3, -1, checker_edge=0)


def counter_top_props(cv, top=108):
    # register
    rx = 232
    cv.rect(rx, top - 14, 26, 14, "stone1"); cv.vline(rx, top - 14, 14, "stone2"); cv.box(rx - 1, top - 15, 28, 15, "ink0")
    cv.rect(rx + 3, top - 22, 16, 8, "ink1"); cv.box(rx + 2, top - 23, 18, 9, "ink0"); cv.text("$0", rx + 5, top - 21, "green2", None)
    for j in range(2):
        for i in range(4):
            cv.rect(rx + 3 + i * 5, top - 11 + j * 4, 3, 2, "stone3")
    # tray: burger + fries + a dog tag on the receipt
    tx = 140
    cv.rect(tx, top - 2, 34, 2, "coral1"); cv.box(tx - 1, top - 3, 36, 4, "ink0")
    cv.stamp(tx + 3, top - 11, ["..KKKKKKK..", ".KtttttttK.", "KtTtttttttK", "KgggggggggK", "KbbbbbbbbbK", ".KtttttttK.", "..KKKKKKK.."],
             {"K": "ink0", "t": "tan3", "T": "tan5", "g": "green1", "b": "gold1"})
    cv.stamp(tx + 18, top - 13, ["..y.y.y..", ".yyyyyyy.", "KrrrrrrrK", "KrrssrrrK", "KrrrrrrrK", ".KKKKKKK."], {"K": "ink0", "y": "gold6", "r": "coral2", "s": "stone4"})
    # ammo-can tip jar
    ax = 264
    cv.rect(ax, top - 10, 18, 10, "green0"); cv.hline(ax, top - 10, 18, "green1"); cv.box(ax - 1, top - 11, 20, 11, "ink0")
    cv.rect(ax + 2, top - 13, 14, 3, "green0"); cv.box(ax + 1, top - 14, 16, 5, "ink0")
    cv.text("TIPS", ax + 2, top - 8, "gold6", None)
    # napkins + condiment 'artillery shells'
    for k, col in enumerate(("coral2", "gold6")):
        sx = 120 + k * 8
        cv.stamp(sx, top - 16, ["..K..", ".KcK.", "KcccK", "KcCcK", "KcccK", "KcccK", "KcccK", "KcccK", "KcccK", "KgggK", "KgggK", "KKKKK"],
                 {"K": "ink0", "c": col, "C": "stone4", "g": "gold4"})


def caution_sign(cv, x, yb):
    """A-frame floor sign: CAUTION / GREASE, with a slipping stick figure."""
    cv.poly([(x + 2, yb), (x + 7, yb - 26), (x + 15, yb - 26), (x + 20, yb)], "gold6")
    cv.line(x + 2, yb, x + 7, yb - 26, "ink0"); cv.line(x + 20, yb, x + 15, yb - 26, "ink0"); cv.hline(x + 7, yb - 27, 9, "ink0")
    cv.line(x + 3, yb - 1, x + 7, yb - 25, "gold7")
    cv.rect(x + 6, yb - 23, 11, 5, "ink0"); cv.text("!", x + 10, yb - 23, "gold6", None)
    cv.stamp(x + 6, yb - 16, ["..kk.....", "..kk.k...", ".kkkk....", "k..k.....", "..k.k....", ".k...kkk."], {"k": "ink0"})
    cv.hline(x + 4, yb - 8, 14, "ink0") if False else None
    cv.shade(x + 2, yb + 1, 22, 2, -1)


def compose(mild=False, frames=None):
    F.update({k: 0 for k in F})
    F.update(frames or {})
    cv = Canvas(W, H, "ink0")
    vault(cv)
    walls(cv)
    floor(cv)
    # left wall gags
    grease_sign(cv, 8, 36)
    drive_thru(cv, 20, 94)
    # kitchen line behind the counter
    menu_board(cv, 96, 38)
    fryer(cv, 96, 70, F["fryer"])
    grill(cv, 156, 86, F["smoke"])
    heat_lamp_shelf(cv, 204, 76)
    soda(cv, 266, 76)
    # right wall
    eotm(cv, 302, 42)
    blast_door(cv, 344, 48, mild)
    for lx in (88, 200, 330):
        cage_lamp(cv, lx, 26)
    fan(cv, 256, 34, F["fan"])
    beacon(cv, 367, 34)
    counter(cv, 88, 312)
    counter_top_props(cv)
    sandbags(cv, 0, 150, 84, rows=3)
    sandbags(cv, 322, 150, 62, rows=2)
    caution_sign(cv, 296, 156)
    cv.vignette(cx=196, cy=96, rx=220, ry=130, top=0, inner=0.62, outer=0.74)
    cv.vignette(cx=196, cy=96, rx=260, ry=160, top=0, inner=0.80, outer=0.92)
    return cv, {"keeper": {"name": "Sergeant Gristle", "x": 200, "counter_top_y": 108, "note": "behind the counter, waist up"},
                "player_mark": {"x": 180, "feet_y": 160}}


def main():
    import json
    from export import export_scene
    rep = export_scene(compose, LOOPS, OUT)
    print(json.dumps({k: v for k, v in rep.items() if k not in ("meta",)}, indent=1)[:600])


if __name__ == "__main__":
    main()
