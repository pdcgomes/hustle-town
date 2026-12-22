#!/usr/bin/env python3
"""town.py: the Hustle Town board screen (art batch 1), 384x216 native.

Layout (y): 0-10 HUD (client draws it; sky only here), top row grounds at y=88, top street 88-104,
back gardens 105-~120, bottom row grounds at y=184, bottom street 184-200, foreground 201-215.
Side streets x 0-15 and 368-383 close the loop. Ring order runs clockwise from Mum's Basement
(top-left), along the top row, down the right side, back along the bottom row, up the left side.

  python tools/art/town.py            -> art/town/board.png, board-mild.png, stops.json, anim strips
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from scene import Canvas, chk, shift, tint, ci, C  # noqa: E402
from archkit import (h32, panel, bricks, clapboard, concrete, shingles, window, door, awning, sign,  # noqa: E402
                     lamppost, tree, hedge, deorphan)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/town"
W, H = 384, 216
TG, BG = 88, 184          # ground lines (first pavement row) of the top and bottom rows
TROAD = (92, 104)         # top street asphalt rows [y0, y1)
BROAD = (188, 200)
SIDE = 16                 # side-street width

# x spans of each building, ring order
TOP = [("moms-basement", 16, 54), ("burger-bunker", 70, 50), ("megamart", 120, 62), ("pawn-and-prosper", 182, 42),
       ("crypto-kiosk", 224, 34), ("bank-of-mild-regret", 258, 52), ("polytechnic", 310, 58)]
BOTTOM = [("content-house", 16, 52), ("club-velvet-hangover", 68, 54), ("swole-gym", 122, 50),
          ("kombucha-loft", 172, 54), ("rent-a-hovel", 226, 42), ("the-blocks", 268, 48), ("gig-o-matic-hq", 316, 52)]
DOORS: dict[str, int] = {}   # building id -> door centre x (filled by each painter)
F = {"rain": 0, "vane": 0, "live": 0}   # animation frame per loop (see LOOPS)
LOOPS = {"rain": (3, 8), "vane": (4, 4), "live": (2, 2)}   # name -> (frames, fps)


# ====================================================================== backdrop
def sky(cv: Canvas):
    """Dusk: violet overhead to a pink-gold horizon; flat bands, 2 px checker seams (light only)."""
    bands = [(0, "ink1"), (20, "ink2"), (34, "ink3"), (46, "ink4"), (56, "neon1"), (64, "neon2"), (71, "coral2"), (77, "tan2"), (83, "tan3")]
    for k, (y0, col) in enumerate(bands):
        y1 = bands[k + 1][0] if k + 1 < len(bands) else TG
        cv.rect(0, y0, W, y1 - y0, col)
        if k:
            cv.checker(0, y0, W, 2, bands[k - 1][1], col)
    # stars: hand-placed glints + 2 px pairs, only in the dark top
    for x, y in [(30, 14), (88, 18), (140, 13), (171, 23), (205, 15), (300, 17), (338, 25), (362, 13), (58, 27), (248, 26)]:
        cv.px(x, y, "ink5"); cv.px(x + 1, y, "ink5")
    for x, y in [(112, 22), (276, 13), (322, 20)]:
        cv.star(x, y)
    # moon with a TO LET board stuck in it (Rent-a-Hovel got there first)
    mx, my = 296, 22
    cv.pool(mx, my, 15, 13, "ink", 1, core=0.0, edge=1.0)
    cv.ellipse(mx, my, 8, 8, "stone2")
    cv.ellipse(mx - 1, my - 1, 7, 7, "stone3")
    for cx, cy, r in [(mx - 3, my - 3, 1.6), (mx + 3, my + 3, 2.1), (mx - 2, my + 4, 1.2), (mx + 4, my - 4, 1.1)]:
        cv.ellipse(cx, cy, r, r, "stone2")
    cv.vline(mx + 6, my - 9, 9, "gold2"); cv.vline(mx + 7, my - 9, 9, "gold1")
    panel(cv, mx + 1, my - 15, 25, 7, ("coral0", "coral1", "coral2"))
    cv.text("TO LET", mx + 2, my - 14, "stone4", "coral0")


def skyline(cv: Canvas):
    """Distant towers + hill with the hillside letters (one has fallen over)."""
    import numpy as np
    # far city: flat ink3 silhouettes with a few lit 2x1 windows
    x = 0
    k = 0
    while x < W:
        w = 8 + h32(k, 1) % 14
        top = 52 + h32(k, 2) % 22
        cv.rect(x, top, w, TG - top, "ink3")
        cv.hline(x, top, w, "ink4")
        for j in range(top + 3, TG - 4, 4):
            for i in range(x + 2, x + w - 2, 3):
                if h32(i, j, 7) % 7 == 0:
                    cv.hline(i, j, 2, "gold4")
        if h32(k, 3) % 4 == 0:
            cv.vline(x + w // 2, top - 6, 6, "ink3"); cv.px(x + w // 2, top - 7, "coral3")
        x += w + h32(k, 4) % 4
        k += 1
    # the hill
    hill = cv.poly_mask([(130, 88), (150, 50), (176, 26), (214, 20), (246, 28), (270, 48), (290, 88)])
    cv.b[hill] = C["ink2"]
    ys, xs = np.nonzero(hill)
    for X, Y in zip(xs.tolist(), ys.tolist()):
        if not hill[Y - 1, X]:
            cv.px(X, Y, "ink4")
        elif not hill[Y - 2, X]:
            cv.px(X, Y, "ink3")
        elif h32(X // 3, Y // 2, 9) % 9 == 0:
            cv.hline(X, Y, 2, "ink3")
    # hillside letters on stilts: HUSTLE TOWN, the W lies on its back
    import fonts
    lx = 180
    word = "HUSTLE TOWN"
    for i, ch in enumerate(word):
        if ch == " ":
            lx += 3
            continue
        y = 25 + (0 if i < 6 else 1)
        if ch == "W":
            # fallen: the W lies on its side at the foot of its stilt
            cv.stamp(lx, y + 3, ["#####", "...#.", "..##.", "...#.", "#####"][::1], {"#": "stone2"})
            cv.vline(lx + 1, y + 7, 2, "ink4")
            lx += 6
            continue
        cv.text(ch, lx, y, "stone3", "ink1", font="F5")
        cv.vline(lx + 1, y + 6, 3, "ink4")
        lx += fonts.text_width(ch, "F5") + 1


# ====================================================================== streets
def streets(cv: Canvas):
    # pavements
    for y0 in (TG, BG):
        cv.rect(0, y0, W, 4, "ink4")
        cv.hline(0, y0, W, "ink5")
        for x in range(0, W, 8):
            cv.vline(x, y0 + 1, 3, "ink3")
    # asphalt + kerbs
    for (y0, y1) in (TROAD, BROAD):
        cv.rect(0, y0, W, y1 - y0, "ink2")
        cv.hline(0, y0, W, "ink1")
        cv.hline(0, y1 - 1, W, "ink5"); cv.hline(0, y1, W, "ink1")
        for x in range(0, W, 7):
            if h32(x, y0, 2) % 3 == 0:
                cv.hline(x + 2, y0 + 3 + h32(x, y0) % 5, 2, "ink3")
    # back gardens between the top street and the bottom row
    cv.rect(0, TROAD[1] + 1, W, BG - TROAD[1] - 1, "green0")
    cv.checker(0, TROAD[1] + 1, W, 2, "ink1", "green0")
    # side streets close the loop
    for x0 in (0, W - SIDE):
        cv.rect(x0, TROAD[0], SIDE, BROAD[1] - TROAD[0], "ink2")
        cv.vline(x0 + (SIDE - 1 if x0 == 0 else 0), TROAD[1] + 1, BG - TROAD[1] - 1, "ink5")
        for y in range(TROAD[1] + 4, BROAD[0] - 2, 9):
            cv.vline(x0 + SIDE // 2 - 1, y, 4, "ink3")
    # foreground: low wall + hedges + verge
    cv.rect(0, BROAD[1] + 1, W, H - BROAD[1] - 1, "ink1")
    cv.rect(0, BROAD[1] + 1, W, 3, "ink4"); cv.hline(0, BROAD[1] + 1, W, "ink5")


def stops(cv: Canvas) -> list[dict]:
    """A painted brass plate on the street in front of every door: the board spaces."""
    out = []
    ty = (TROAD[0] + TROAD[1]) // 2
    by = (BROAD[0] + BROAD[1]) // 2
    ring = [(bid, DOORS[bid], ty) for bid, _, _ in TOP] + [(bid, DOORS[bid], by) for bid, _, _ in reversed(BOTTOM)]
    for k, (bid, x, y) in enumerate(ring):
        cv.pool(x, y + .5, 11, 4.4, "gold", 1, core=0.0)
        cv.ellipse(x, y + .5, 6.5, 3.6, "ink0")
        cv.ellipse(x, y + .5, 5.5, 2.7, "gold5")
        cv.ellipse(x - .5, y, 4.2, 1.6, "gold6")
        cv.hline(x - 3, y + 2, 7, "gold3")
        cv.hline(x - 3, y - 1, 3, "gold8")
        out.append({"ring": k, "id": bid, "x": x, "y": y})
    return out


def road_marks(cv: Canvas):
    """Painted chevrons show the travel direction (clockwise), zebra crossings at the four corners."""
    ty = (TROAD[0] + TROAD[1]) // 2 - 2
    by = (BROAD[0] + BROAD[1]) // 2 - 2
    right = ["#..", ".#.", "..#", ".#.", "#.."]
    for x in range(24, W - 24, 26):
        if all(abs(x + 1 - DOORS[b]) > 10 for b, _, _ in TOP):
            cv.stamp(x, ty, right, {"#": "ink4"})
        if all(abs(x + 1 - DOORS[b]) > 10 for b, _, _ in BOTTOM):
            cv.stamp(x, by, right, {"#": "ink4"}, flip=True)
    down = ["#...#", ".#.#.", "..#.."]
    for y in range(TROAD[1] + 10, BROAD[0] - 6, 18):
        cv.stamp(W - SIDE // 2 - 3, y, down, {"#": "ink4"})
        cv.stamp(SIDE // 2 - 3, y, down[::-1], {"#": "ink4"})
    for x0 in (0, W - SIDE):
        for y0 in (TROAD[1] + 2, BROAD[0] - 6):
            for j in range(0, 5, 2):
                cv.hline(x0 + 2, y0 + j, SIDE - 4, "ink5")


def foreground(cv: Canvas, mild: bool):
    """Near pavement, a low brick wall with hedges, and the bus stop that is never served."""
    y0 = BROAD[1] + 1
    cv.rect(0, y0, W, 5, "ink3"); cv.hline(0, y0, W, "ink5")
    for x in range(0, W, 8):
        cv.vline(x, y0 + 1, 4, "ink2")
    wy = y0 + 6
    bricks(cv, 0, wy, W, H - wy, "gold1", "gold0", light="gold2", bw=8, bh=3, seed=21)
    cv.rect(0, wy - 1, W, 2, "stone1"); cv.hline(0, wy - 1, W, "stone2"); cv.hline(0, wy + 1, W, "ink0")
    for hx, hw in ((20, 34), (118, 40), (210, 30), (330, 36)):
        hedge(cv, hx, wy - 5, hw, 5)
    # a cat on the wall, judging the board
    cv.stamp(76, wy - 7, ["k...k...", "kk.kk...", "kkkkk...", "kckck...", "kkkkk..k", ".kkkkk.k", ".kkkkkkk"], {"k": "ink0", "c": "gold6"})
    # hydrant
    cv.stamp(176, wy - 8, [".rr.", "rrrr", "Rrrr", ".rr.", "rrrr", ".rr.", ".rr.", "rrrr"], {"r": "coral2", "R": "coral3"})
    cv.box(175, wy - 9, 6, 10, "ink0") if False else None
    # bus stop: NEXT BUS: NEVER
    bx = 300
    cv.vline(bx, y0 - 12, wy - y0 + 12, "stone1"); cv.vline(bx + 1, y0 - 12, wy - y0 + 12, "stone0")
    panel(cv, bx - 9, y0 - 14, 21, 7, ("cyan1", "cyan2", "cyan3"))
    cv.text_c("BUS", bx + 1, y0 - 13, "stone4", "cyan0")
    panel(cv, bx - 10, y0 - 5, 23, 7, ("stone1", "stone3", "stone4"))
    cv.text_c("NEVER", bx + 1, y0 - 4, "coral1", None)


def lamps(cv: Canvas):
    for x in (180, 256):
        lamppost(cv, x, TG + 2, height=24, pool_r=14)
    for x in (4, W - 7):
        lamppost(cv, x, BG, height=30, pool_r=10)


# ====================================================================== top row
def placeholder(cv, x, w, ground, top, ramp):
    panel(cv, x + 1, top, w - 2, ground - top, (f"{ramp}0", f"{ramp}1", f"{ramp}2"))


def ground_shadow(cv, x, w, ground):
    """Contact shadow: the pavement row under a facade drops one step."""
    cv.shade(x, ground, w, 1, -1)


# ---------------------------------------------------------------- 0 Mum's Basement
def b_moms(cv, x, w, mild):
    g = TG
    L, R = x + 4, x + w - 4          # wall span
    wall_top = 60
    # siding (teal clapboard), shadow side on the right
    clapboard(cv, L, wall_top, R - L, g - 8 - wall_top, "cyan2", "cyan1", "cyan3")
    cv.shade(R - 4, wall_top, 4, g - 8 - wall_top, -1)
    cv.vline(L - 1, wall_top, g - wall_top, "ink0"); cv.vline(R, wall_top, g - wall_top, "ink0")
    cv.vline(L, wall_top, g - 8 - wall_top, "stone2"); cv.vline(R - 1, wall_top, g - 8 - wall_top, "stone1")  # corner boards
    # foundation (the basement storey pokes out of the ground)
    cv.rect(L, g - 8, R - L, 8, "stone0"); cv.hline(L, g - 8, R - L, "stone2"); cv.hline(L, g - 7, R - L, "ink3")
    for i in range(L + 2, R - 2, 7):
        cv.hline(i, g - 4, 3, "ink3")
    # front gable roof
    peak = (x + w // 2, 33)
    roof = cv.poly_mask([(x + 1, wall_top + 1), peak, (x + w - 2, wall_top + 1)])
    shingles(cv, roof, "coral1", "coral0", "coral2", 33)
    import numpy as np
    ys, xs = np.nonzero(roof)
    for X, Y in zip(xs.tolist(), ys.tolist()):
        if not roof[Y - 1, X] or not roof[Y, X - 1] or not roof[Y, X + 1]:
            cv.px(X, Y, "ink0")
    cv.line(x + 2, wall_top, peak[0] - 1, peak[1] + 1, "stone3")      # lit barge board
    cv.line(peak[0] + 1, peak[1] + 1, x + w - 3, wall_top, "stone1")
    cv.hline(x + 1, wall_top + 1, w - 2, "ink0"); cv.hline(L, wall_top + 2, R - L, "cyan1")
    # attic: round window, Mum's sewing light
    cv.ellipse(peak[0], 47, 5, 5, "ink0"); cv.ellipse(peak[0], 47, 4, 4, "stone2"); cv.ellipse(peak[0], 47, 3, 3, "gold6")
    cv.hline(peak[0] - 2, 45, 5, "gold5"); cv.vline(peak[0], 44, 7, "stone2"); cv.hline(peak[0] - 3, 47, 7, "stone2")
    # chimney + satellite dish
    cv.rect(x + 40, 36, 5, 12, "coral0"); cv.vline(x + 40, 36, 12, "coral2"); cv.rect(x + 39, 35, 7, 2, "stone1"); cv.box(x + 39, 35, 7, 2, "ink0")
    cv.px(x + 42, 33, "ink5"); cv.px(x + 43, 32, "ink5"); cv.px(x + 42, 30, "ink6"); cv.px(x + 43, 29, "ink6")  # smoke wisps
    # ground floor: lit window with lace curtains + Mum's silhouette, door with porch light
    window(cv, L + 4, 64, 12, 11, "lit", frame=("stone1", "stone2", "stone3"), curtain="stone3")
    cv.stamp(L + 8, 67, [".kk.", "kkkk", ".kk.", "kkkk", "kkkk"], {"k": "gold3"})   # Mum, arms crossed, waiting up
    door(cv, x + 31, 65, 8, 15, ("coral0", "coral1", "coral2"), knob="gold6")
    cv.rect(x + 29, 63, 12, 2, "stone2"); cv.hline(x + 29, 63, 12, "stone3"); cv.box(x + 28, 62, 14, 4, "ink0")  # porch hood
    cv.px(x + 42, 67, "gold7"); cv.px(x + 42, 68, "gold6"); cv.px(x + 43, 67, "ink0")  # porch lamp
    cv.pool(x + 42, 68, 6, 6, "gold", 1, core=0.25)
    cv.rect(x + 29, 80, 12, 2, "stone1"); cv.hline(x + 29, 80, 12, "stone3")           # step
    # side window (shadow side): TV glow
    window(cv, R - 10, 66, 6, 8, "tv", frame=("stone0", "stone1", "stone2"), cross=False)
    # THE BASEMENT: half-window at ground level, gamer RGB glow + hand-painted CEO sign
    bx, by = L + 5, g - 6
    cv.rect(bx - 1, by - 1, 15, 6, "ink0")
    cv.rect(bx, by, 13, 4, "neon2"); cv.hline(bx, by, 13, "neon1")
    cv.rect(bx + 7, by, 6, 4, "cyan3"); cv.hline(bx + 7, by, 6, "cyan2")
    cv.vline(bx + 6, by, 4, "ink0")
    cv.pool(bx + 6, g + 1, 11, 3, "neon", 1, core=0.3)
    panel(cv, bx, by - 8, 13, 6, ("stone1", "stone2", "stone3"))
    cv.text("CEO", bx + 1, by - 8 + 1, "coral1", None)
    # pizza boxes stacked by the basement window
    for k in range(3):
        cv.rect(bx + 16, g - 2 - k * 2, 7, 2, "tan4" if k % 2 else "tan3"); cv.hline(bx + 16, g - 1 - k * 2, 7, "tan1")
    cv.box(bx + 15, g - 7, 9, 7, "ink0")
    # washing line from the porch post to a pole: the laundry is the gag (mild swaps the smalls for socks)
    cv.vline(x + 1, 58, 30, "gold2"); cv.px(x + 1, 57, "gold4")
    cv.line(x + 2, 58, L, 58, "stone1")
    # mailbox
    cv.vline(x + 48, 79, 9, "gold1")
    panel(cv, x + 45, 76, 8, 4, ("coral0", "coral1", "coral2"))
    cv.px(x + 52, 74, "coral3"); cv.px(x + 52, 75, "coral3")
    DOORS["moms-basement"] = x + 35
    ground_shadow(cv, L, R - L, g)


def laundry(cv, x, mild):
    """Washing on the line beside Mum's house (x = the house's left edge)."""
    if mild:
        items = [("socks", "stone3"), ("socks", "coral2")]
    else:
        items = [("pants", "neon4"), ("bra", "stone3")]
    cx = x + 3
    for kind, col in items:
        if kind == "pants":   # heart-print boxers
            cv.stamp(cx - 1, 58, ["KKKKKKK", "KppppPK", "KphpppK", "KpppppK", "KppKppK", "KKK.KKK"], {"K": "ink0", "p": "neon3", "P": "neon5", "h": "stone4"})
            cx += 8
        elif kind == "bra":
            cv.stamp(cx - 1, 58, ["K.....K", "KK...KK", "KwK.KwK", "KwwKwwK", ".KK.KK."], {"K": "ink0", "w": "stone3"})
            cx += 8
        else:
            cv.stamp(cx - 1, 58, ["KKK.", "KsK.", "KsK.", "KsKK", "KssK", "KKKK"], {"K": "ink0", "s": col})
            cx += 6


# ---------------------------------------------------------------- 1 Burger Bunker
def burger(cv, cx, top, helmet=True):
    """Giant roof burger (30x19) in an army helmet. Outlined hero prop."""
    import numpy as np
    m = Canvas(34, 24, None)
    # helmet
    if helmet:
        m.ellipse(17, 7, 11, 7, "ink0"); m.ellipse(17, 7, 10, 6, "green0")
        m.rect(5, 7, 24, 3, -1) if False else None
    # bun top
    m.ellipse(17, 12, 15, 7, "ink0"); m.ellipse(17, 12, 14, 6, "tan2")
    m.ellipse(15, 10, 11, 4, "tan3"); m.ellipse(13, 9, 6, 2, "tan4")
    if helmet:
        m.ellipse(17, 6, 10, 5, "ink0"); m.ellipse(17, 6, 9, 4, "green0"); m.ellipse(15, 5, 6, 2.5, "green1")
        m.hline(5, 9, 24, "ink0"); m.hline(6, 8, 22, "green0"); m.hline(8, 8, 8, "green1")
        m.px(26, 8, "stone3"); m.px(27, 9, "ink0")  # chin strap buckle
    for sx, sy in [(9, 13), (14, 12), (20, 13), (24, 12), (11, 15)]:
        m.px(sx, sy, "tan5"); m.px(sx + 1, sy, "stone3")
    # lettuce
    for i in range(3, 31):
        m.px(i, 17 + ((i // 2) % 2), "green1"); m.px(i, 18, "green1")
        if i % 4 == 0:
            m.px(i, 19, "green2")
    m.hline(3, 17, 28, "green2")
    # cheese drip
    m.rect(4, 18, 26, 1, "gold6")
    for dx in (7, 15, 22):
        m.vline(dx, 19, 2, "gold6"); m.px(dx, 21, "gold5")
    # patty
    m.rect(3, 19, 28, 2, "gold1"); m.hline(4, 19, 26, "gold2")
    for i in range(5, 29, 4):
        m.px(i, 20, "gold0"); m.px(i + 1, 20, "gold0")
    # bun base
    m.rect(4, 21, 26, 2, "tan1"); m.hline(4, 21, 26, "tan2")
    # outline everything
    a = m.b
    filled = a >= 0
    out = np.zeros_like(filled)
    out[1:, :] |= filled[:-1, :]; out[:-1, :] |= filled[1:, :]; out[:, 1:] |= filled[:, :-1]; out[:, :-1] |= filled[:, 1:]
    a[(out & ~filled)] = C["ink0"]
    cv.blit(m, cx - 17, top)


def b_bunker(cv, x, w, mild):
    g = TG
    top = 64
    body = cv.poly_mask([(x + 2, g - 1), (x + 7, top), (x + w - 8, top), (x + w - 3, g - 1)])
    import numpy as np
    ys, xs = np.nonzero(body)
    for X, Y in zip(xs.tolist(), ys.tolist()):
        c = "stone1"
        if (Y - top) % 8 == 0:
            c = "stone0"
        elif (X - x) % 13 == 0:
            c = "stone0"
        # camo blotches (big, 3 tones)
        blot = h32(X // 6, Y // 4, 11) % 7
        if blot == 0:
            c = "green0"
        elif blot == 1:
            c = "gold2"
        if not body[Y, X - 1]:
            c = "stone2"
        if not body[Y, X + 1] or not body[Y, X + 2]:
            c = "stone0"
        cv.px(X, Y, c)
    for X, Y in zip(xs.tolist(), ys.tolist()):
        if not body[Y - 1, X] or not body[Y, X - 1] or not body[Y, X + 1]:
            cv.px(X, Y, "ink0")
    cv.hline(x + 8, top + 1, w - 16, "stone3")
    # roof slab lip
    cv.rect(x + 5, top - 3, w - 10, 3, "stone2"); cv.hline(x + 5, top - 3, w - 10, "stone3"); cv.box(x + 4, top - 4, w - 8, 5, "ink0")
    # stencil name plate
    panel(cv, x + 9, top + 3, w - 18, 13, ("ink1", "ink2", "ink3"))
    cv.text_c("BURGER", x + w // 2, top + 4, "gold6", "ink0")
    cv.text_c("BUNKER", x + w // 2, top + 10, "gold6", "ink0")
    # firing slit = drive-thru window, warm fryer glow inside
    cv.rect(x + 10, top + 18, w - 20, 3, "ink0")
    cv.rect(x + 11, top + 19, w - 22, 1, "gold5"); cv.px(x + 14, top + 19, "gold7"); cv.px(x + 15, top + 19, "gold7")
    cv.text("<", x + w - 13, top + 17, "coral3", "ink0")
    # sandbags along the base
    for row, yy in enumerate((g - 4, g - 7)):
        for k in range(0 if row == 0 else 1, 9 - row):
            sx = x + 2 + k * 5 + row * 3
            if row == 1 and 3 <= k <= 5:
                continue
            cv.rect(sx, yy, 6, 3, "ink0")
            cv.rect(sx + 1, yy + 1, 4, 1, "tan3"); cv.px(sx + 1, yy + 1, "tan4"); cv.px(sx + 4, yy + 1, "tan1")
            cv.hline(sx + 1, yy + 2, 4, "tan1")
    # roof marquee (spicy/mild) + the helmeted burger
    mtxt = "40% BEEF" if mild else "BIG BUNS"
    burger(cv, x + w // 2, top - 36)
    panel(cv, x + 8, top - 12, w - 16, 7, ("gold3", "gold6", "gold7"))
    cv.text_c(mtxt, x + w // 2, top - 11, "ink1", None)
    cv.vline(x + 12, top - 5, 1, "ink0"); cv.vline(x + w - 13, top - 5, 1, "ink0")
    DOORS["burger-bunker"] = x + w // 2
    ground_shadow(cv, x + 2, w - 4, g)


# ---------------------------------------------------------------- 2 MegaMart
def b_megamart(cv, x, w, mild):
    g = TG
    top = 52
    L, R = x + 1, x + w - 1
    # big box: corrugated panels
    cv.rect(L, top, R - L, g - top, "stone1")
    for i in range(L, R, 3):
        cv.vline(i, top + 12, g - top - 12, "stone0")
    cv.vline(L, top, g - top, "stone2")
    cv.shade(R - 5, top, 5, g - top, -1)
    cv.box(L - 1, top - 1, R - L + 2, g - top + 1, "ink0")
    # roof parapet + AC units
    cv.rect(L, top - 3, R - L, 3, "stone2"); cv.hline(L, top - 3, R - L, "stone3"); cv.box(L - 1, top - 4, R - L + 2, 5, "ink0")
    for ax in (x + 5, x + 49):
        panel(cv, ax, top - 8, 8, 4, ("stone0", "stone1", "stone2"))
        cv.hline(ax + 2, top - 7, 4, "ink3"); cv.hline(ax + 2, top - 6, 4, "ink3")
    # coral brand band + sign
    cv.rect(L, top + 1, R - L, 11, "coral1"); cv.hline(L, top + 1, R - L, "coral2"); cv.hline(L, top + 11, R - L, "coral0")
    cv.text_c("MEGAMART", x + w // 2, top + 3, "stone4", "coral0", font="F7")
    # glass entrance: fluorescent aisles inside
    ex, ew = x + 20, 22
    cv.rect(ex - 1, top + 20, ew + 2, g - top - 20, "ink0")
    cv.rect(ex, top + 21, ew, g - top - 21, "stone3")
    for k, sx in enumerate(range(ex + 1, ex + ew - 1, 5)):   # shelves receding
        cv.rect(sx, top + 25, 3, g - top - 26, ["coral2", "cyan3", "gold5", "green1", "neon4"][k % 5])
        cv.hline(sx, top + 28, 3, "stone1"); cv.hline(sx, top + 32, 3, "stone1")
    cv.hline(ex, top + 21, ew, "stone4"); cv.hline(ex, top + 22, ew, "stone2")
    cv.vline(ex + ew // 2, top + 21, g - top - 21, "stone0")
    # banner above the doors: open 25 hours a day
    panel(cv, ex - 2, top + 13, ew + 4, 7, ("gold4", "gold6", "gold7"))
    cv.text_c("25 HRS", ex + ew // 2, top + 14, "ink1", None)
    # side windows: toilet roll pyramid and a SALE poster
    window(cv, L + 3, top + 18, 13, 12, "lit", frame=("stone0", "stone1", "stone2"), cross=False, sill=False)
    for row in range(3):
        for k in range(3 - row):
            rx = L + 5 + k * 3 + row
            ry = top + 26 - row * 3
            cv.rect(rx, ry, 3, 3, "stone4"); cv.px(rx + 1, ry + 1, "stone2")
    window(cv, R - 16, top + 18, 13, 12, "lit", frame=("stone0", "stone1", "stone2"), cross=False, sill=False)
    panel(cv, R - 15, top + 20, 11, 7, ("coral1", "coral2", "coral3"), outline=None)
    cv.text("SALE", R - 15, top + 21, "stone4", "coral0")
    # trolley corral by the doors
    for k in range(3):
        tx = R - 15 + k * 2
        cv.box(tx, g - 7, 6, 4, "stone1"); cv.vline(tx + 5, g - 9, 2, "stone1")
    cv.px(R - 14, g - 2, "ink0"); cv.px(R - 9, g - 2, "ink0")
    DOORS["megamart"] = ex + ew // 2
    ground_shadow(cv, L, R - L, g)


def runaway_trolley(cv, x, y):
    """The escaped trolley, mid-getaway on the top street, with its tiny FREEDOM pennant (a red flag)."""
    cv.stamp(x, y - 9, [
        "......Kf",
        "......Kff",
        "......K",
        "KKKKKKK",
        "KsKsKsK",
        "KKKKKKK",
        ".KsKsK.",
        ".KKKKK.",
        ".K...K.",
        ".o...o.",
    ], {"K": "stone2", "s": "ink2", "f": "coral3", "o": "ink0"})
    cv.hline(x - 5, y - 4, 3, "ink5"); cv.hline(x - 7, y - 2, 4, "ink5")   # speed lines


# ---------------------------------------------------------------- 3 Pawn & Prosper
def b_pawn(cv, x, w, mild):
    g = TG
    top = 42
    L, R = x + 2, x + w - 2
    bricks(cv, L, top, R - L, g - top, "brad2", "gold1", light="brad3", dark="gold1", bw=5, bh=3, seed=3)
    cv.shade(R - 4, top, 4, g - top, -1)
    cv.box(L - 1, top - 1, R - L + 2, g - top + 1, "ink0")
    # cornice
    cv.rect(L - 2, top - 3, R - L + 4, 3, "gold4"); cv.hline(L - 2, top - 3, R - L + 4, "gold6"); cv.box(L - 3, top - 4, R - L + 6, 5, "ink0")
    for i in range(L, R, 4):
        cv.px(i, top, "gold2"); cv.px(i + 1, top, "gold2")
    # upstairs: two sash windows, one with a neon $
    window(cv, R - 16, top + 5, 12, 11, "neon", frame=("gold2", "gold3", "gold4"), cross=False)
    cv.text("$", R - 13, top + 7, "neon6", None, "F7")
    # fascia sign: green money board
    panel(cv, L + 1, top + 20, R - L - 2, 13, ("green0", "green0", "green1"))
    cv.text_c("PAWN &", x + w // 2, top + 21, "gold7", "ink0")
    cv.text_c("PROSPER", x + w // 2, top + 27, "gold7", "ink0")
    # barred shop window: guitars with $40 tags
    sx, sy, sw, sh = L + 2, top + 36, 22, g - top - 38
    cv.rect(sx - 1, sy - 1, sw + 2, sh + 2, "ink0")
    cv.rect(sx, sy, sw, sh, "gold5"); cv.hline(sx, sy, sw, "gold4")
    for k, gx in enumerate((sx + 2, sx + 8)):
        cv.stamp(gx, sy + 1, ["..k", ".kk", ".k.", ".k.", "bbb", "bBb", "bbb", "bBb", ".b."], {"k": "gold1", "b": "tan1" if k else "coral1", "B": "ink0"})
    panel(cv, sx + 13, sy + 2, 8, 5, ("stone1", "stone3", "stone4"), outline=None, bevel=False)
    cv.text("40", sx + 14, sy + 2, "coral1", None)
    for i in range(sx + 1, sx + sw, 3):
        cv.vline(i, sy, sh, "ink1")
    cv.hline(sx - 1, sy + sh, sw + 2, "gold3")
    # door
    door(cv, R - 9, g - 15, 7, 15, ("gold1", "gold2", "gold3"), glass=True)
    # three gold balls on a bracket (the pawnbroker's sign)
    bx = L + 9
    cv.rect(bx - 7, top + 2, 15, 2, "gold3"); cv.hline(bx - 7, top + 1, 15, "ink0"); cv.hline(bx - 7, top + 4, 15, "ink0")
    for k, dx in enumerate((-5, 0, 5)):
        cv.vline(bx + dx + 1, top + 5, 6 if k != 1 else 2, "ink0")
    for k, (dx, dy) in enumerate(((-5, 11), (0, 7), (5, 11))):
        cv.ellipse(bx + dx + 1, top + dy + 1.5, 2.5, 2.5, "ink0"); cv.ellipse(bx + dx + 1, top + dy + 1.5, 1.6, 1.6, "gold6")
        cv.px(bx + dx, top + dy, "gold8")
    DOORS["pawn-and-prosper"] = R - 6
    ground_shadow(cv, L, R - L, g)


# ---------------------------------------------------------------- 4 Crypto Kiosk
def b_crypto(cv, x, w, mild):
    g = TG
    top = 62
    L, R = x + 3, x + w - 3
    # the chart arrow: green climb off the top of the kiosk into the sky, coral crash into the bin
    up = [(L + 4, top - 2), (L + 8, top - 10), (L + 11, top - 7), (L + 15, top - 19), (L + 18, top - 15), (L + 23, top - 32)]
    for (a, b) in zip(up, up[1:]):
        for o, col in ((1, "ink0"), (0, "green2")):
            cv.line(a[0], a[1] + o, b[0], b[1] + o, col)
            cv.line(a[0] + 1, a[1] + o, b[0] + 1, b[1] + o, col if o else "green1")
    tip = up[-1]
    cv.stamp(tip[0] - 2, tip[1] - 3, ["..g..", ".ggg.", "ggggg"], {"g": "green2"})
    down = [(tip[0] + 2, tip[1] + 1), (R + 2, top - 22), (R + 3, g - 13)]
    for (a, b) in zip(down, down[1:]):
        cv.line(a[0] + 1, a[1], b[0] + 1, b[1], "ink0")
        cv.line(a[0], a[1], b[0], b[1], "coral3"); cv.line(a[0] - 1, a[1], b[0] - 1, b[1], "coral2")
    cv.stamp(R, g - 13, ["rrrrr", ".rrr.", "..r.."], {"r": "coral3"})
    # kiosk body
    panel(cv, L, top, R - L, g - top, ("ink1", "ink2", "ink3"))
    cv.rect(L - 2, top - 4, R - L + 4, 4, "ink2"); cv.hline(L - 2, top - 4, R - L + 4, "cyan3"); cv.box(L - 3, top - 5, R - L + 6, 6, "ink0")
    cv.neon(Canvas.glyph_pts("CRYPTO", L + 1, top - 12, font="F5", sp=1), "cyan5", "cyan4", "cyan")
    # screen bank: price ticker crashing
    panel(cv, L + 2, top + 3, R - L - 4, 8, ("ink0", "ink0", "ink1"))
    cv.text("-99%", L + 3, top + 4, "coral3", None)
    # counter with a lit hatch + Blaze's shades
    cv.rect(L + 2, top + 13, R - L - 4, 7, "cyan1"); cv.hline(L + 2, top + 13, R - L - 4, "cyan2"); cv.box(L + 1, top + 12, R - L - 2, 9, "ink0")
    cv.stamp(L + 8, top + 14, [".bbbb.", "bbbbbb", "kKKkKK", "bbbbbb"], {"b": "brad2", "k": "ink0", "K": "ink0"})
    cv.px(L + 9, top + 16, "cyan4"); cv.px(L + 12, top + 16, "cyan4")
    cv.rect(L, top + 21, R - L, 2, "gold4"); cv.hline(L, top + 21, R - L, "gold6"); cv.box(L - 1, top + 20, R - L + 2, 4, "ink0")
    # the bin the arrow lands in
    cv.rect(R + 1, g - 8, 5, 8, "stone0"); cv.hline(R + 1, g - 8, 5, "stone1"); cv.box(R, g - 9, 7, 9, "ink0")
    cv.vline(R + 2, g - 6, 4, "ink3")
    DOORS["crypto-kiosk"] = x + w // 2
    ground_shadow(cv, L, R - L + 6, g)


# ---------------------------------------------------------------- 5 Bank of Mild Regret
def b_bank(cv, x, w, mild):
    g = TG
    L, R = x + 2, x + w - 2
    ent = 54   # entablature bottom
    # pediment
    import numpy as np
    ped = cv.poly_mask([(L - 2, 42), (x + w // 2, 31), (R + 1, 42)])
    cv.b[ped] = C["stone2"]
    ys, xs = np.nonzero(ped)
    for X, Y in zip(xs.tolist(), ys.tolist()):
        if not ped[Y - 1, X] or not ped[Y, X - 1] or not ped[Y, X + 1]:
            cv.px(X, Y, "ink0")
        elif not ped[Y - 2, X]:
            cv.px(X, Y, "stone3")
    # frowning coin in the tympanum
    cx = x + w // 2
    cv.ellipse(cx, 38.5, 3.5, 3.5, "ink0"); cv.ellipse(cx, 38.5, 2.6, 2.6, "gold5")
    cv.px(cx - 1, 37, "ink0"); cv.px(cx + 1, 37, "ink0"); cv.hline(cx - 1, 39, 3, "gold3"); cv.px(cx - 2, 40, "gold3"); cv.px(cx + 2, 40, "gold3")
    # entablature with the name
    cv.rect(L - 2, 42, R - L + 4, ent - 42, "stone3"); cv.hline(L - 2, 42, R - L + 4, "stone4"); cv.hline(L - 2, ent - 1, R - L + 4, "stone1")
    cv.box(L - 3, 41, R - L + 6, ent - 40, "ink0")
    cv.text_c("BANK OF", cx, 43, "gold2", None)
    cv.text_c("MILD REGRET", cx, 49 - 1, "gold2", None)
    # wall + columns
    cv.rect(L, ent, R - L, g - 4 - ent, "ink3")
    for k in range(4):
        colx = L + 2 + k * ((R - L - 7) // 3)
        cv.rect(colx, ent, 5, g - 4 - ent, "stone2")
        cv.vline(colx, ent, g - 4 - ent, "stone3"); cv.vline(colx + 4, ent, g - 4 - ent, "stone1"); cv.vline(colx + 2, ent + 2, g - 8 - ent, "stone1")
        cv.rect(colx - 1, ent, 7, 2, "stone3"); cv.hline(colx - 1, ent + 1, 7, "stone1")
        cv.rect(colx - 1, g - 6, 7, 2, "stone2"); cv.hline(colx - 1, g - 5, 7, "stone1")
        cv.vline(colx - 1, ent, g - 4 - ent, "ink0"); cv.vline(colx + 5, ent, g - 4 - ent, "ink0")
    # bronze doors between the middle columns, tall windows behind the outer bays
    dx = cx - 5
    cv.rect(dx - 1, ent + 6, 12, g - 4 - ent - 6, "ink0")
    cv.rect(dx, ent + 7, 10, g - 4 - ent - 7, "gold3"); cv.vline(dx + 5, ent + 7, g - 4 - ent - 7, "gold1"); cv.hline(dx, ent + 7, 10, "gold5")
    cv.px(dx + 3, ent + 17, "gold7"); cv.px(dx + 6, ent + 17, "gold7")
    for wx in (L + 8, R - 13):
        window(cv, wx, ent + 5, 5, 14, "dark", frame=("ink2", "ink3", "ink4"), cross=False, sill=False)
    # steps
    for k in range(3):
        cv.rect(L - 2 + k, g - 4 + k + (0 if k < 2 else -1), R - L + 4 - 2 * k, 2 if k < 2 else 1, ["stone1", "stone2", "stone3"][k])
    cv.rect(L - 3, g - 4, R - L + 6, 4, "stone1"); cv.hline(L - 3, g - 4, R - L + 6, "stone3"); cv.hline(L - 3, g - 2, R - L + 6, "stone2")
    cv.hline(L - 3, g - 1, R - L + 6, "stone0")
    # rate board on the pavement
    bx = L - 2
    panel(cv, bx, g - 13, 19, 7, ("ink1", "ink2", "ink3"))
    cv.text("0.01%", bx + 1, g - 12, "green2", None)
    cv.line(bx + 1, g - 5, bx, g - 1, "gold2"); cv.line(bx + 17, g - 5, bx + 18, g - 1, "gold2")
    DOORS["bank-of-mild-regret"] = cx
    ground_shadow(cv, L - 3, R - L + 6, g)


# ---------------------------------------------------------------- 6 Polytechnic
def b_poly(cv, x, w, mild):
    g = TG
    L, R = x + 2, x + w - 1
    wing = 52
    cx = x + w // 2
    bricks(cv, L, wing, R - L, g - wing, "coral1", "coral0", light="coral2", dark="gold2", bw=6, bh=3, seed=8)
    cv.shade(R - 4, wing, 4, g - wing, -1)
    cv.box(L - 1, wing - 1, R - L + 2, g - wing + 1, "ink0")
    cv.rect(L - 1, wing - 3, R - L + 2, 3, "stone2"); cv.hline(L - 1, wing - 3, R - L + 2, "stone3"); cv.box(L - 2, wing - 4, R - L + 4, 5, "ink0")
    # clock tower
    tl, tr = cx - 8, cx + 8
    bricks(cv, tl, 26, tr - tl, wing - 26, "coral1", "coral0", light="coral2", bw=6, bh=3, seed=9)
    cv.vline(tr - 1, 26, wing - 26, "coral0"); cv.vline(tr - 2, 26, wing - 26, "coral0")
    cv.box(tl - 1, 25, tr - tl + 2, wing - 24, "ink0")
    roof = cv.poly_mask([(tl - 2, 25), (cx, 14), (tr + 1, 25)])
    cv.b[roof] = C["cyan1"]
    import numpy as np
    ys, xs = np.nonzero(roof)
    for X, Y in zip(xs.tolist(), ys.tolist()):
        if not roof[Y - 1, X] or not roof[Y, X - 1] or not roof[Y, X + 1] or not roof[Y + 1, X]:
            cv.px(X, Y, "ink0")
        elif X < cx - 1:
            cv.px(X, Y, "cyan2")
    cv.vline(cx, 9, 5, "ink0"); cv.stamp(cx + 1, 9, ["cc.", "ccc", "c.."], {"c": "neon3"})   # pennant
    # clock: the hands have fallen off and lie at the bottom of the face
    cv.ellipse(cx, 32.5, 5.5, 5.5, "ink0"); cv.ellipse(cx, 32.5, 4.6, 4.6, "stone3"); cv.ellipse(cx - 1, 31.5, 2.5, 2.5, "stone4")
    for a in range(12):
        t = a / 12 * math.tau
        cv.px(round(cx + math.cos(t) * 3.6 - .5), round(32 + math.sin(t) * 3.6), "stone1")
    cv.hline(cx - 2, 36, 4, "ink0"); cv.px(cx + 1, 35, "ink0")
    cv.px(cx, 32, "ink0")
    # tower window
    window(cv, cx - 2, 41, 5, 7, "lit", frame=("stone1", "stone2", "stone3"), cross=False, sill=False)
    # name band across the wings
    panel(cv, L + 2, wing + 2, R - L - 4, 7, ("ink2", "ink3", "ink4"))
    cv.text_c("POLYTECHNIC", cx, wing + 3, "stone3", "ink0")
    # ACCREDITED* banner strung under the name band
    cv.rect(L + 3, wing + 11, R - L - 6, 8, "ink0")
    cv.rect(L + 4, wing + 11, R - L - 8, 7, "neon2"); cv.hline(L + 4, wing + 11, R - L - 8, "neon3"); cv.hline(L + 4, wing + 17, R - L - 8, "neon1")
    cv.text_c("ACCREDITED*", cx + 1, wing + 12, "stone4", "neon0")
    # arched windows, warm
    for wx in (L + 3, L + 12, R - 19, R - 10):
        window(cv, wx, wing + 22, 6, 9, "lit", frame=("stone1", "stone2", "stone3"), cross=False)
        cv.px(wx, wing + 22, "stone2"); cv.px(wx + 5, wing + 22, "stone2")
    # steps + door
    door(cv, cx - 3, g - 6, 7, 6, ("gold1", "gold2", "gold3"), panels=False)
    cv.rect(cx - 6, g - 1, 13, 1, "stone2")
    DOORS["polytechnic"] = cx
    ground_shadow(cv, L, R - L, g)


# ====================================================================== bottom row
STAR5 = ["..#..", ".###.", "#####", ".#.#.", "#...#"]


def gardens(cv: Canvas):
    """Back gardens behind the bottom row: fence, trees, a shed. Mostly hidden; it frames the rooftops."""
    y0 = TROAD[1] + 3
    cv.rect(SIDE, y0, W - 2 * SIDE, 3, "green0"); cv.hline(SIDE, y0, W - 2 * SIDE, "green1")
    # board fence
    for x in range(SIDE, W - SIDE, 3):
        cv.vline(x, y0 + 3, 9, "gold1"); cv.vline(x + 1, y0 + 3, 9, "gold2")
        cv.px(x + 1, y0 + 3, "gold3")
    cv.hline(SIDE, y0 + 6, W - 2 * SIDE, "gold0")
    cv.rect(SIDE, y0 + 12, W - 2 * SIDE, BG - y0 - 12, "green0")
    for k, (tx, r) in enumerate([(40, 9), (98, 8), (150, 10), (206, 8), (255, 9), (300, 7), (352, 9)]):
        tree(cv, tx, y0 + 24, r=r, trunk=7, seed=k)


# ---------------------------------------------------------------- 13 Content House
def b_content(cv, x, w, mild):
    g = BG
    L, R = x + 2, x + w - 2
    top = 128
    cx = x + w // 2
    # rooftop: LIVE sign on stilts + the plant with its own ring light and verified tick
    cv.vline(L + 7, top - 5, 5, "ink1"); cv.vline(L + 19, top - 5, 5, "ink1")
    panel(cv, L + 4, top - 13, 19, 8, ("coral1", "coral2", "coral3"))
    dot = ("stone4", "coral3") if F["live"] == 0 else ("coral1", "coral1")
    cv.ellipse(L + 8, top - 9, 2, 2, dot[1]); cv.px(L + 7, top - 10, dot[0]); cv.px(L + 8, top - 10, dot[0])
    cv.text("LIVE", L + 10, top - 11, "stone4", "coral0")
    cv.ellipse(R - 8, top - 8, 5.5, 5.5, "ink0"); cv.ellipse(R - 8, top - 8, 4.5, 4.5, "stone4"); cv.ellipse(R - 8, top - 8, 3.2, 3.2, -1)
    cv.ellipse(R - 8, top - 8, 3.2, 3.2, "coral2")
    cv.stamp(R - 11, top - 11, [".g.g.", "ggggg", ".ggg.", "..g..", ".ppp.", ".ppp."], {"g": "green1", "p": "tan1"})
    cv.stamp(R - 5, top - 15, ["..cc", ".ccc", "cWc.", ".c.."], {"c": "cyan4", "W": "stone4"})
    # white modernist box with pink trim
    cv.rect(L, top, R - L, g - top, "stone2")
    cv.vline(L, top, g - top, "stone3"); cv.shade(R - 4, top, 4, g - top, -1)
    cv.rect(L - 1, top - 2, R - L + 2, 3, "neon3"); cv.hline(L - 1, top - 2, R - L + 2, "neon5")
    cv.box(L - 1, top - 3, R - L + 2, g - top + 3, "ink0")
    cv.box(L - 2, top - 3, R - L + 4, 4, "ink0")
    # the big upstairs window: pink-lit room, ring light, someone posing in it
    wx, wy, ww, wh = L + 3, top + 4, R - L - 6, 22
    cv.rect(wx - 1, wy - 1, ww + 2, wh + 2, "ink0")
    cv.rect(wx, wy, ww, wh, "neon4"); cv.rect(wx, wy, ww, 5, "neon3"); cv.rect(wx, wy + wh - 4, ww, 4, "neon5")
    rx, ry = wx + 14, wy + 11
    cv.ellipse(rx, ry, 8, 8, "stone4"); cv.ellipse(rx, ry, 6.5, 6.5, "neon5"); cv.ellipse(rx, ry, 5.5, 5.5, "neon4")
    cv.pool(rx, ry, 11, 10, "neon", 1, core=0.0)
    cv.vline(rx, ry + 8, wh - 19 + 2, "ink1")
    cv.stamp(rx - 3, ry - 4, [".kkk.", ".kkk.", "..k..", "kkkkk", "k.k.k", ".kkk.", ".k.k.", ".k.k.", "kk.kk"], {"k": "neon0"})  # duck-face silhouette, hand on hip
    cv.stamp(wx + ww - 9, wy + 9, ["kkkk", "kssk", "kssk", "kkkk", ".k..", ".k..", "k.k."], {"k": "ink1", "s": "cyan4"})  # phone on a tripod
    cv.vline(wx + ww // 2 + 6, wy, wh, "stone2")
    cv.hline(wx - 1, wy + wh + 1, ww + 2, "neon5"); cv.hline(wx - 1, wy + wh + 2, ww + 2, "neon2")
    # name sign
    panel(cv, L + 3, top + 30, R - L - 6, 13, ("neon1", "neon2", "neon3"))
    cv.text_c("CONTENT", cx, top + 31, "stone4", "neon0")
    cv.text_c("HOUSE", cx, top + 37, "stone4", "neon0")
    # front door + merch boxes piled up
    door(cv, L + 5, g - 12, 8, 12, ("stone0", "stone1", "stone3"), knob="neon4", panels=False, glass=True)
    for bx, by, bw in ((R - 18, g - 5, 9), (R - 10, g - 5, 8), (R - 15, g - 10, 8)):
        cv.rect(bx, by, bw, 5, "tan3"); cv.hline(bx, by, bw, "tan4"); cv.vline(bx + bw // 2, by, 5, "tan1"); cv.box(bx - 1, by - 1, bw + 2, 7, "ink0")
    DOORS["content-house"] = L + 9
    ground_shadow(cv, L, R - L, g)


# ---------------------------------------------------------------- 12 Club Velvet Hangover
def mini_brad(cv, x, y):
    """Bouncer Brad as a background extra (12x30): shades, chain, crossed arms. The map-scale Brad."""
    cv.stamp(x, y, [
        "...KKKKK....",
        "..KbbbbbK...",
        "..KbccbbK...",
        "..KkkKkkK...",
        "..KbbbbbK...",
        "...KbbbK....",
        ".KKKgggKKK..",
        "KdddgdgdddK.",
        "KdddddddddK.",
        "KbbbbbbbbbK.",
        "KbmmmmmmbbK.",
        "KbbbbbbbbbK.",
        "KdddddddddK.",
        "KdddddddddK.",
        "KdddddgdddK.",
        ".KdddddddK..",
        ".KdddKdddK..",
        ".KdddKdddK..",
        ".KdddKdddK..",
        ".KdddKdddK..",
        ".KdddKdddK..",
        ".KdddKdddK..",
        ".KKKKKKKKK..",
        "KkkkK.KkkkK.",
    ], {"K": "ink0", "b": "brad2", "c": "brad3", "k": "ink0", "d": "ink2", "g": "gold6", "m": "coral2"})
    cv.px(x + 4, y + 3, "cyan4")  # shades glint


def b_club(cv, x, w, mild):
    g = BG
    L, R = x + 2, x + w - 2
    top = 126
    cx = x + w // 2
    # black brick facade
    bricks(cv, L, top, R - L, g - top, "ink1", "ink0", light="ink2", bw=6, bh=3, seed=12)
    cv.box(L - 1, top - 1, R - L + 2, g - top + 1, "ink0")
    cv.rect(L - 1, top - 3, R - L + 2, 3, "ink3"); cv.hline(L - 1, top - 3, R - L + 2, "neon2"); cv.box(L - 2, top - 4, R - L + 4, 5, "ink0")
    # neon VELVET (pink), HANGOVER (cyan)
    cv.neon(Canvas.glyph_pts("VELVET", L + 4, top + 4, font="F7", sp=1), "neon6", "neon4", "neon")
    cv.neon(Canvas.glyph_pts("HANGOVER", L + 5, top + 15, font="F5P", sp=1), "cyan5", "cyan2", "cyan", radius=2)
    # marquee (spicy / mild)
    mtxt = "LOOSE CHANGE" if mild else "LOOSE MORALS"
    panel(cv, L + 1, top + 23, R - L - 2, 8, ("gold3", "gold6", "gold7"))
    for i in range(L + 2, R - 2, 3):
        cv.px(i, top + 23, "gold8")
    cv.text_c(mtxt, cx, top + 24, "ink1", None)
    # velvet door surround + double doors
    dx, dw = cx - 9, 18
    cv.rect(dx - 4, g - 25, dw + 8, 25, "gold4"); cv.hline(dx - 4, g - 25, dw + 8, "gold6"); cv.vline(dx - 4, g - 25, 25, "gold5")
    cv.box(dx - 5, g - 26, dw + 10, 26, "ink0")
    cv.rect(dx - 1, g - 22, dw + 2, 22, "ink0")
    for yy in range(g - 21, g):
        for xx in range(dx, dx + dw):
            X, Y = xx - dx, yy - g
            a, b = X / 4 + Y / 3, X / 4 - Y / 3
            fa, fb = a - math.floor(a), b - math.floor(b)
            edge = min(fa, 1 - fa, fb, 1 - fb)
            cv.px(xx, yy, "neon0" if edge < .1 else ("neon2" if fb - fa > .2 else "neon1"))
    cv.vline(cx, g - 21, 21, "ink0")
    cv.vline(cx - 2, g - 14, 5, "gold6"); cv.vline(cx + 1, g - 14, 5, "gold6")
    # the rope: one brass post, the rope runs to nothing and lies on the pavement
    sx = R - 7
    cv.rect(sx, g - 12, 2, 12, "gold4"); cv.vline(sx, g - 12, 12, "gold6"); cv.rect(sx - 1, g - 14, 4, 3, "gold5"); cv.px(sx, g - 14, "gold8")
    cv.box(sx - 2, g - 15, 6, 16, "ink0") if False else None
    for i in range(10):
        yy = g - 10 + min(9, int(i * i / 9))
        cv.px(sx - 1 - i, yy, "coral2"); cv.px(sx - 1 - i, yy + 1, "coral1")
    cv.hline(sx - 14, g - 1, 4, "coral1")
    mini_brad(cv, dx - 15, g - 24)
    DOORS["club-velvet-hangover"] = cx
    ground_shadow(cv, L, R - L, g)


# ---------------------------------------------------------------- 11 SWOLE Gym
def b_gym(cv, x, w, mild):
    g = BG
    L, R = x + 2, x + w - 2
    top = 132
    cx = x + w // 2
    # spray-tan orange block; the roof sags under the dumbbell
    sag = lambda X: int(3 * max(0, 1 - abs(X - cx) / 16))  # noqa: E731
    for X in range(L, R):
        t = top + sag(X)
        cv.vline(X, t, g - t, "tan2")
        cv.px(X, t, "ink0"); cv.px(X, t + 1, "tan4"); cv.px(X, t + 2, "tan3")
    cv.vline(L, top, g - top, "tan3"); cv.shade(R - 4, top + 2, 4, g - top - 2, -1)
    cv.vline(L - 1, top, g - top, "ink0"); cv.vline(R, top, g - top, "ink0")
    # cracks radiating from the sag
    for (a, b) in [((cx - 4, top + 4), (cx - 8, top + 9)), ((cx + 3, top + 4), (cx + 7, top + 8)), ((cx - 8, top + 9), (cx - 10, top + 11))]:
        cv.line(a[0], a[1], b[0], b[1], "tan0")
    # the dumbbell, sunk into the roof it is crushing
    by = top - 3
    cv.rect(cx - 17, by - 1, 35, 4, "ink0"); cv.hline(cx - 16, by, 33, "stone3"); cv.hline(cx - 16, by + 1, 33, "stone1")
    for pcx in (cx - 12, cx - 15, cx + 13, cx + 16):
        cv.ellipse(pcx + .5, by + 1, 2.6, 7.5, "ink0")
    for pcx in (cx - 12, cx - 15, cx + 13, cx + 16):
        cv.ellipse(pcx + .5, by + 1, 1.7, 6.6, "ink2")
        cv.vline(pcx - 1 if pcx < cx else pcx, by - 4, 6, "ink4")
    cv.hline(cx - 2, by, 5, "stone4")
    # SWOLE sign: the O is a weight plate
    panel(cv, L + 4, top + 7, R - L - 8, 11, ("coral1", "coral2", "coral3"))
    tx = cv.text("SW", L + 9, top + 9, "stone4", "coral0", font="F7")
    cv.ellipse(tx + 2, top + 12.5, 3.6, 3.6, "ink0"); cv.ellipse(tx + 2, top + 12.5, 2.6, 2.6, "stone1"); cv.ellipse(tx + 2, top + 12.5, 1, 1, "ink0")
    cv.text("LE", tx + 7, top + 9, "stone4", "coral0", font="F7")
    # mirror-glass windows: treadmills and one man flexing at himself
    wy = top + 22
    for k, wx in enumerate((L + 3, cx + 2)):
        window(cv, wx, wy, 19, 13, "dark", frame=("tan0", "tan1", "tan3"), cross=False, glass_ramp="cyan")
        if k == 0:
            for tx_ in (wx + 2, wx + 10):
                cv.stamp(tx_, wy + 6, ["..k", "..k", "kkk", "kkk"], {"k": "ink1"})
                cv.stamp(tx_, wy + 1, [".k.", "kkk", ".k.", "k.k", "k.k"], {"k": "ink1"})
        else:
            cv.stamp(wx + 6, wy + 2, ["k.kkk.k", "kkkkkkk", "..kkk..", "..kkk..", "..k.k..", "..k.k..", ".kk.kk."], {"k": "ink1"})
    # door
    door(cv, L + 3, g - 11, 9, 11, ("tan0", "tan1", "tan3"), panels=False, glass=True)
    # protein shaker the size of a bin
    cv.rect(R - 9, g - 10, 6, 10, "stone3"); cv.vline(R - 9, g - 10, 10, "stone4"); cv.vline(R - 4, g - 10, 10, "stone1")
    cv.rect(R - 9, g - 13, 6, 3, "neon3"); cv.rect(R - 7, g - 15, 2, 2, "neon3"); cv.box(R - 10, g - 14, 8, 14, "ink0")
    cv.hline(R - 8, g - 6, 4, "tan2")
    DOORS["swole-gym"] = L + 7
    ground_shadow(cv, L, R - L, g)


# ---------------------------------------------------------------- 10 Kombucha Co-Working Loft
def vane(cv, x, y, frame=0):
    """Rooftop weathervane: an arrow that says PIVOT. frame 0 points left, 1 at us, 2 right."""
    cv.vline(x, y, 9, "ink0"); cv.px(x, y - 1, "gold6")
    if frame == 1:
        cv.rect(x - 1, y + 1, 3, 3, "ink0"); cv.px(x, y + 2, "gold6")
        return
    rows = ["..#..........", ".##..........", "#############", ".##..........", "..#.........."]
    cv.stamp(x - 6, y + 1, rows, {"#": "gold5"}, flip=(frame == 2))
    cv.text("PIVOT", x - 9, y + 8, "gold7", "ink0") if False else None


def b_kombucha(cv, x, w, mild, vane_frame=0):
    g = BG
    L, R = x + 2, x + w - 2
    top = 125
    cx = x + w // 2
    bricks(cv, L, top, R - L, g - top, "gold3", "gold1", light="gold4", dark="gold2", bw=6, bh=3, seed=10)
    cv.shade(R - 4, top, 4, g - top, -1)
    cv.box(L - 1, top - 1, R - L + 2, g - top + 1, "ink0")
    # saw-tooth factory roof with north lights
    for k in range(3):
        sx = L + k * ((R - L) // 3)
        tw = (R - L) // 3
        tooth = cv.poly_mask([(sx, top - 1), (sx, top - 9), (sx + tw - 1, top - 1)])
        cv.b[tooth] = C["ink3"]
        cv.line(sx, top - 9, sx + tw - 1, top - 1, "ink0"); cv.vline(sx, top - 9, 9, "ink0")
        cv.vline(sx + 1, top - 7, 6, "cyan3"); cv.vline(sx + 2, top - 6, 5, "cyan2")
        cv.line(sx + 1, top - 9, sx + tw - 2, top - 2, "ink5")
    cv.hline(L - 1, top - 1, R - L + 2, "ink0")
    # ghost-sign lettering painted on the brick
    cv.text_c("KOMBUCHA", cx, top + 3, "stone3", "gold1")
    cv.text_c("LOFT", cx, top + 9, "stone3", "gold1")
    # big factory windows: plants, laptops, a whiteboard of pivots
    for k, wx in enumerate((L + 3, cx + 2)):
        wy = top + 16
        window(cv, wx, wy, 20, 16, "lit", frame=("ink1", "ink2", "ink3"), cross=False)
        for i in range(wx + 5, wx + 20, 5):
            cv.vline(i, wy, 16, "ink2")
        cv.hline(wx, wy + 8, 20, "ink2")
        cv.stamp(wx + 1, wy + 10, [".g.g", "gggg", ".gg.", ".pp.", ".pp."], {"g": "green1", "p": "tan1"})
        cv.stamp(wx + 14, wy + 11, [".g..", "ggg.", ".gg.", ".pp.", ".pp."], {"g": "green0", "p": "tan1"})
        if k == 0:
            panel(cv, wx + 6, wy + 2, 8, 5, ("stone2", "stone3", "stone4"), outline=None, bevel=False)
            cv.line(wx + 7, wy + 5, wx + 9, wy + 3, "coral2"); cv.line(wx + 10, wy + 3, wx + 12, wy + 5, "cyan2")
        else:
            cv.rect(wx + 7, wy + 12, 6, 2, "stone1"); cv.hline(wx + 8, wy + 11, 4, "cyan4")  # laptop
    # string lights
    for i in range(L, R):
        yy = top + 34 + int(2 * math.sin((i - L) / (R - L) * math.pi * 2) ** 2)
        cv.px(i, yy, "ink0")
        if (i - L) % 5 == 2:
            cv.px(i, yy + 1, "gold7"); cv.px(i, yy + 2, "gold6")
    # glass roller door + bike rack with a wheel-less fixie
    door(cv, cx - 8, g - 13, 16, 13, ("ink1", "ink2", "ink3"), panels=False)
    cv.rect(cx - 7, g - 12, 14, 7, "gold6"); cv.hline(cx - 7, g - 12, 14, "gold5")
    for j in range(g - 12, g, 3):
        cv.hline(cx - 7, j, 14, "ink2")
    cv.stamp(L + 2, g - 7, ["......k.", ".kkkkkk.", "..k..k..", ".k....k.", "k......k"], {"k": "cyan3"})
    # weathervane
    vane(cv, R - 8, top - 17, [0, 1, 2, 1][F["vane"]])
    DOORS["kombucha-loft"] = cx
    ground_shadow(cv, L, R - L, g)


# ---------------------------------------------------------------- 9 Rent-a-Hovel Realty
def b_hovel(cv, x, w, mild):
    g = BG
    L, R = x + 3, x + w - 3
    top = 146
    cx = x + w // 2
    # crooked plank shack
    for X in range(L, R):
        t = top + (X - L) // 8
        col = "brad3" if (X - L) % 4 else "brad1"
        cv.vline(X, t, g - t, col)
        if (X - L) % 4 == 1:
            cv.vline(X, t, g - t, "brad4")
        if h32(X, 1, 4) % 7 == 0:
            cv.hline(X, t + 8 + h32(X, 2) % 12, 1, "brad1")
    cv.shade(R - 4, top, 4, g - top, -1)
    cv.line(L - 1, top, R, top + (R - L) // 8, "ink0")
    cv.vline(L - 1, top, g - top, "ink0"); cv.vline(R, top + (R - L) // 8, g - top - (R - L) // 8, "ink0")
    # roof: corrugated, a blue tarp weighed down with bricks
    roof = cv.poly_mask([(L - 4, top - 1), (L - 4, top - 4), (R + 3, top + (R - L) // 8 - 3), (R + 3, top + (R - L) // 8)])
    cv.b[roof] = C["stone0"]
    cv.line(L - 4, top - 4, R + 3, top + (R - L) // 8 - 3, "stone1")
    cv.line(L - 4, top - 5, R + 3, top + (R - L) // 8 - 4, "ink0"); cv.line(L - 4, top, R + 3, top + (R - L) // 8 + 1, "ink0")
    tp = cv.poly_mask([(cx - 9, top - 6), (cx + 6, top - 4), (cx + 8, top + 1), (cx - 8, top - 1)])
    cv.b[tp] = C["cyan2"]
    cv.line(cx - 9, top - 6, cx + 6, top - 4, "cyan3"); cv.line(cx - 8, top - 1, cx + 8, top + 1, "cyan1")
    for bx in (cx - 7, cx + 3):
        cv.rect(bx, top - 7, 3, 2, "coral1"); cv.hline(bx, top - 7, 3, "coral2"); cv.box(bx - 1, top - 8, 5, 4, "ink0")
    # crooked sign board: halves one pixel apart
    sy = top - 18
    cv.vline(L + 3, sy + 10, 6, "gold1"); cv.vline(R - 4, sy + 11, 7, "gold1")
    sg = Canvas(R - L + 2, 14, None)
    panel(sg, 1, 1, R - L, 12, ("tan0", "tan4", "tan5"))
    sg.text_c("RENT-A-", (R - L) // 2 + 1, 2, "gold1", None)
    sg.text_c("HOVEL", (R - L) // 2 + 1, 8, "gold1", None)
    half = (R - L) // 2 + 1
    cv.blit(sg.crop(0, 0, half, 14), L - 1, sy - 1)
    cv.blit(sg.crop(half, 0, sg.w - half, 14), L - 1 + half, sy)
    cv.px(L - 1 + half, sy - 1 + 13, "ink0")
    # window full of listing cards
    wx, wy = L + 3, top + 6
    window(cv, wx, wy, 14, 11, "lit", frame=("brad1", "brad2", "brad3"), cross=False, sill=False)
    for k, (lx, ly) in enumerate(((wx + 1, wy + 1), (wx + 7, wy + 1), (wx + 1, wy + 6), (wx + 7, wy + 6))):
        cv.rect(lx, ly, 5, 4, "stone3"); cv.stamp(lx + 1, ly, [".c.", "ccc", "c.c"], {"c": "coral1" if k % 2 else "cyan2"})
    # door with a bucket under the drip
    door(cv, R - 11, g - 14, 7, 14, ("brad1", "brad2", "brad3"), knob="gold5")
    cv.rect(R - 3, g - 4, 4, 4, "stone1"); cv.vline(R - 3, g - 4, 4, "stone2"); cv.box(R - 4, g - 5, 6, 5, "ink0")
    cv.px(R - 2, g - 8, "cyan4"); cv.px(R - 2, g - 11, "cyan3")
    DOORS["rent-a-hovel"] = R - 8
    ground_shadow(cv, L, R - L, g)


def toilet_board(cv, x, y):
    """TO LET board on a post; someone has squeezed an I in: TOILET."""
    cv.vline(x + 11, y + 7, 12, "gold1"); cv.vline(x + 12, y + 7, 12, "gold2")
    panel(cv, x, y, 25, 7, ("stone1", "stone3", "stone4"))
    e = cv.text("TO", x + 1, y + 1, "coral1", None)
    cv.text("I", e - 1, y + 1, "cyan2", None) if False else None
    cv.vline(e, y + 1, 5, "cyan2")
    cv.text("LET", e + 2, y + 1, "coral1", None)


# ---------------------------------------------------------------- 8 The Blocks
def b_blocks(cv, x, w, mild):
    g = BG
    L, R = x + 2, x + w - 2
    top = 114
    cx = x + w // 2
    concrete(cv, L, top, R - L, g - top, "stone0", "ink3", light="stone1", pw=11, ph=13, seed=8)
    cv.vline(L, top, g - top, "stone1"); cv.shade(R - 5, top, 5, g - top, -1)
    cv.box(L - 1, top - 1, R - L + 2, g - top + 1, "ink0")
    cv.rect(L - 1, top - 3, R - L + 2, 3, "stone1"); cv.box(L - 2, top - 4, R - L + 4, 5, "ink0")
    # satellite dishes facing each other on the roof
    cv.stamp(L + 3, top - 9, [".kk..", "kssk.", "ksssk", ".kss.", "..k.."], {"k": "ink0", "s": "stone2"})
    cv.stamp(R - 8, top - 9, ["..kk.", ".kssk", "ksssk", ".ssk.", "..k.."], {"k": "ink0", "s": "stone2"})
    # 4 floors of windows, two flats per floor; every window tells on its flat
    kinds = [["lit", "tv"], ["dark", "neon"], ["blind", "lit"], ["tv", "dark"]]
    for fl in range(4):
        fy = top + 3 + fl * 13
        for k, wx in enumerate((L + 4, cx + 4)):
            kind = kinds[fl][k]
            window(cv, wx, fy, 13, 8, kind, frame=("stone0", "stone1", "stone2"), cross=False, sill=False,
                   curtain="coral1" if kind == "lit" else None)
            # balcony rail
            cv.hline(wx - 2, fy + 10, 17, "stone2"); cv.hline(wx - 2, fy + 12, 17, "stone1")
            for i in range(wx - 2, wx + 15, 2):
                cv.px(i, fy + 11, "ink2")
        cv.hline(L, fy + 13, R - L, "ink3")
    # floor 2 party flat: speaker + notes, neighbour bangs on the wall with a broom
    fy = top + 3 + 13
    cv.stamp(cx + 5, fy + 1, ["kkk", "kck", "kkk", "kck", "kkk"], {"k": "ink0", "c": "stone1"})
    cv.stamp(cx + 9, fy - 3, ["##", "#.", "#."], {"#": "neon6"})
    cv.stamp(cx + 13, fy - 5, ["##", "#.", "#."], {"#": "cyan5"})
    cv.line(L + 15, fy + 5, L + 17, fy + 1, "gold3")
    cv.stamp(L + 16, fy - 1, ["###", "###"], {"#": "gold5"})
    # washing on a balcony
    for i, col in enumerate(("neon4", "stone3", "cyan3")):
        cv.rect(L + 4 + i * 4, top + 3 + 2 * 13 + 10 + 1, 3, 3, col)
    # entrance
    panel(cv, L + 1, g - 20, R - L - 2, 7, ("ink1", "ink2", "ink3"))
    cv.text_c("THE BLOCKS", cx, g - 19, "stone3", None)
    door(cv, L + 4, g - 12, 10, 12, ("stone0", "ink3", "stone1"), panels=False, glass=True)
    # dumped sofa with a FREE sign
    sx = R - 13
    cv.stamp(sx, g - 8, [
        "KKKKKKKKKKK.",
        "KccccccccccK",
        "KcCCCcCCCccK",
        "KKKKKKKKKKKK",
        "KccccccccccK",
        "KccccccccccK",
        "KK.KKKKK..KK",
    ], {"K": "ink0", "c": "green1", "C": "green2"})
    cv.vline(sx + 8, g - 11, 4, "gold2")
    panel(cv, sx + 1, g - 12, 15, 6, ("stone1", "stone3", "stone4"))
    cv.text("FREE", sx + 1, g - 11, "coral1", None)
    DOORS["the-blocks"] = L + 9
    ground_shadow(cv, L, R - L, g)


# ---------------------------------------------------------------- 7 Gig-O-Matic HQ
def rain_cloud(cv, x, y, frame=0):
    """Its own personal rain cloud. frame 0-2 scroll the rain down."""
    for k in range(9):
        rx = x - 12 + k * 3
        for j in range(2):
            yy = y + 8 + ((j * 6 + frame * 4 + k * 5) % 12)
            cv.vline(rx, yy, 3, "cyan4" if k % 2 else "stone2")
    cv.ellipse(x - 6, y + 3, 7, 4.5, "ink0"); cv.ellipse(x + 4, y + 2, 9, 5.5, "ink0"); cv.ellipse(x + 13, y + 4, 5, 3.5, "ink0")
    cv.ellipse(x - 6, y + 3, 6, 3.5, "stone0"); cv.ellipse(x + 4, y + 2, 8, 4.5, "stone0"); cv.ellipse(x + 13, y + 4, 4, 2.5, "stone0")
    cv.ellipse(x - 7, y + 2, 4, 2, "stone1"); cv.ellipse(x + 2, y + 0, 5, 2.4, "stone1")
    cv.hline(x - 10, y + 6, 26, "ink3")


def b_gig(cv, x, w, mild, rain_frame=0):
    g = BG
    L, R = x + 2, x + w - 2
    top = 122
    cx = x + w // 2
    # glass curtain wall
    cv.rect(L, top, R - L, g - top, "cyan1")
    for j in range(top, g):
        for i in range(L, R):
            d = (i - L) + (j - top) // 2
            if d % 23 in (3, 4, 5):
                cv.px(i, j, "cyan2")
    for i in range(L, R, 6):
        cv.vline(i, top, g - top, "ink1")
    for j in range(top, g, 7):
        cv.hline(L, j, R - L, "ink1")
    cv.vline(L, top, g - top, "cyan3"); cv.shade(R - 4, top, 4, g - top, -1)
    cv.box(L - 1, top - 1, R - L + 2, g - top + 1, "ink0")
    cv.rect(L - 1, top - 3, R - L + 2, 3, "stone1"); cv.hline(L - 1, top - 3, R - L + 2, "stone2"); cv.box(L - 2, top - 4, R - L + 4, 5, "ink0")
    # a few lit desks (someone is always on shift)
    for (i, j) in ((L + 1, top + 22), (L + 31, top + 29), (L + 13, top + 36)):
        cv.rect(i, j, 5, 6, "gold5"); cv.hline(i, j, 5, "gold4")
    # name across the top
    panel(cv, L + 2, top + 3, R - L - 4, 7, ("neon1", "neon2", "neon3"))
    cv.text_c("GIG-O-MATIC", cx, top + 4, "stone4", "neon0")
    # app logo: a grinning pin, and its own one-star rating
    lx, ly = cx - 8, top + 13
    panel(cv, lx, ly, 16, 14, ("neon2", "neon3", "neon4"))
    cv.ellipse(cx, ly + 6, 4.5, 4.5, "stone4"); cv.stamp(cx - 1, ly + 10, ["###", ".#."], {"#": "stone4"})
    cv.px(cx - 2, ly + 5, "neon0"); cv.px(cx + 1, ly + 5, "neon0"); cv.hline(cx - 2, ly + 7, 4, "neon0")
    for k in range(5):
        sx = cx - 14 + k * 6
        if k == 0:
            cv.stamp(sx, ly + 17, STAR5, {"#": "gold6"})
        else:
            cv.stamp(sx, ly + 17, STAR5, {"#": "ink3"})
    # courier mopeds with mint delivery boxes
    for mx in (L + 1, R - 13):
        cv.stamp(mx, g - 11, [
            "...bbbb.....",
            "...bBBb.....",
            "...bbbb..k..",
            "....k...kk..",
            ".kkkkkkkk...",
            "kkoook.kook.",
            "k.oo.k.k.o.k",
            ".kkk...kkk..",
        ], {"b": "green2", "B": "green3", "k": "ink0", "o": "coral2"})
    door(cv, cx - 5, g - 12, 10, 12, ("ink2", "cyan1", "cyan3"), panels=False, glass=True)
    rain_cloud(cv, cx + 2, top - 14, F["rain"])
    DOORS["gig-o-matic-hq"] = cx
    ground_shadow(cv, L, R - L, g)


def compose(mild=False, frames=None) -> tuple[Canvas, list]:
    F.update({k: 0 for k in F})
    F.update(frames or {})
    cv = Canvas(W, H, "ink0")
    sky(cv)
    skyline(cv)
    streets(cv)
    painters = {"moms-basement": b_moms, "burger-bunker": b_bunker, "megamart": b_megamart,
                "pawn-and-prosper": b_pawn, "crypto-kiosk": b_crypto, "bank-of-mild-regret": b_bank,
                "polytechnic": b_poly}
    for bid, x, w in TOP:
        painters[bid](cv, x, w, mild)
    laundry(cv, TOP[0][1], mild)
    gardens(cv)
    painters_b = {"content-house": b_content, "club-velvet-hangover": b_club, "swole-gym": b_gym,
                  "kombucha-loft": b_kombucha, "rent-a-hovel": b_hovel, "the-blocks": b_blocks,
                  "gig-o-matic-hq": b_gig}
    for bid, x, w in BOTTOM:
        painters_b[bid](cv, x, w, mild)
    toilet_board(cv, 229, BG - 19)
    runaway_trolley(cv, 172, TROAD[1] - 2)
    lamps(cv)
    foreground(cv, mild)
    road_marks(cv)
    st = stops(cv)
    return cv, st


def main():
    from export import export_scene
    rep = export_scene(compose, LOOPS, OUT, stem="board")
    stops_ = rep["meta"]
    path = [{"x": s["x"], "y": s["y"]} for s in stops_]
    (OUT / "stops.json").write_text(json.dumps({
        "note": "Board spaces in ring order (clockwise). Tokens walk the street between them: top street y=%d, "
                "bottom street y=%d, side streets x=%d and x=%d." % (stops_[0]["y"], stops_[-1]["y"], SIDE // 2, W - SIDE // 2),
        "stops": stops_,
        "corners": [{"x": SIDE // 2, "y": stops_[0]["y"]}, {"x": W - SIDE // 2, "y": stops_[0]["y"]},
                    {"x": W - SIDE // 2, "y": stops_[-1]["y"]}, {"x": SIDE // 2, "y": stops_[-1]["y"]}],
    }, indent=1) + "\n")
    print(json.dumps({k: v for k, v in rep.items() if k != "meta"}, indent=1))


if __name__ == "__main__":
    main()
