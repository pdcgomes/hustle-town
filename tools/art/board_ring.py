#!/usr/bin/env python3
"""board_ring.py: the board ring (layout B) in two projections, for the Director to compare.

  B2  front elevation ("flats on a plan"): board B refined. Every building gets its own silhouette,
      roofline, window pattern and signature prop, and at least one batch-1 gag. Side buildings stand
      on paved lots with kerbs joined to the side roads.
  Q   board map (3/4 top-down): the same ring, plots, roads, stops and plaza panel; every building is
      a box seen from one high camera (roof at plan depth plus a squashed south facade), all at the
      same angle. Geometry: blockout.layout_q / q_box / QMOD.

Geometry comes from tools/art/blockout.py (plots, ground lines, roads, stops, panel); this script adds
surface. No generator is used. Shared rules: 1 px ink0 silhouette per building (props included), Sign 5
on one sign per building, gold key light from the upper left, master palette only.

  python3 tools/art/blockout.py q         # layout Q greybox, guides@3x, stops (geometry)
  python3 tools/art/board_ring.py         # art/reset/board-{b2,q}-{final,staged,staged@3x}.png, -stops.json
                                          # art/sheets/board-ring@3x.png
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import blockout as bo  # noqa: E402
import fonts  # noqa: E402
from scene import Canvas, ci, shift, upscale  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/reset"
SHEETS = ROOT / "art/sheets"
W, H = 384, 216
M = bo.MODULE


# ============================================================================== shared helpers
def layer() -> Canvas:
    return Canvas(W, H, None)


def commit(cv: Canvas, L: Canvas, clip: int | None = None):
    """Paste a building layer with its 1 px ink0 silhouette (props included). clip: no outline at or
    below this row (the building stands on the pavement, the outline does not sink into it)."""
    m = L.b >= 0
    d = m.copy()
    d[1:] |= m[:-1]; d[:-1] |= m[1:]; d[:, 1:] |= m[:, :-1]; d[:, :-1] |= m[:, 1:]
    if clip is not None:
        d[clip:] = m[clip:]
    cv.b[d & ~m] = ci("ink0")
    cv.b[m] = L.b[m]


def box3(L, x0, y0, x1, y1, tones):
    """Flat front face: base, lit top row, shaded right column (key light upper left)."""
    sh, base, li = tones
    L.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, base)
    L.hline(x0, y0, x1 - x0 + 1, li)
    L.vline(x1, y0, y1 - y0 + 1, sh)


def tones(ramp, i):
    return (f"{ramp}{i - 1}", f"{ramp}{i}", f"{ramp}{i + 1}")


def sign5(L, cx, y, txt, bg, col, w=None, outline=True):
    """One shop sign, Sign 5, centred on cx, 7 rows (text on rows 1-5). Returns (x0, x1)."""
    w = w or fonts.text_width(txt, "F5", 1) + 4
    x0 = cx - w // 2
    b = ci(bg)
    if outline:
        L.rect(x0 - 1, y - 1, w + 2, 9, "ink0")
    L.rect(x0, y, w, 7, b)
    L.hline(x0, y, w, shift(b, 1))
    L.hline(x0, y + 6, w, shift(b, -1))
    tx = x0 + (w - fonts.text_width(txt, "F5", 1) + 1) // 2
    L.text(txt, tx, y + 1, col, None, "F5")
    return x0, x0 + w - 1, tx


def gap_x(tx, txt, before):
    """Centre x of the space glyph that follows `before` in a Sign 5 string starting at tx."""
    return tx + fonts.text_width(before, "F5", 1) + 1 + len(fonts.glyph("F5", " ")[0]) // 2


def win(L, x, y, w, h, kind="lit", frame=("ink1", "ink2", "ink3"), cross=False, **k):
    ak.window(L, x, y, w, h, kind=kind, frame=frame, cross=cross, sill=False, **k)


def shadow_rect(cv, x, y, w, h, n=-1):
    """Cast shadow on the ground: one step darker, solid."""
    cv.shade(x, y, w, h, n)


def grass(cv, x0, y0, x1, y1):
    cv.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, "green0")
    for i in range(x0, x1 + 1, 7):
        for j in range(y0 + 3, y1 + 1, 9):
            if ak.h32(i, j) % 3 == 0:
                cv.hline(i + (j % 4), j, 2, "green1")


def kerb_lot(cv, x0, y0, x1, y1, paver="ink4"):
    """Paved lot in plan with a kerb: lit top edge, 2 px kerb + shadow along the bottom, flag joints."""
    cv.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, paver)
    for j in range(y0 + 3, y1 - 1, 4):
        for i in range(x0 + ((j // 4) % 2) * 3, x1, 6):
            cv.px(i, j, shift(ci(paver), -1))
    cv.hline(x0, y1 - 1, x1 - x0 + 1, "ink5")
    cv.hline(x0, y1, x1 - x0 + 1, "ink3")
    cv.hline(x0, y1 + 1, x1 - x0 + 1, "ink1")


# ============================================================================== sky and landmarks
def sky_b(cv):
    cv.rect(0, 0, W, 60, "ink1")
    for y0, c in ((11, "ink1"), (24, "ink2"), (40, "ink3"), (52, "ink4")):
        cv.rect(0, y0, W, 60 - y0, c)
        if y0 > 11:
            cv.checker(0, y0, W, 2, shift(ci(c), -1), c)
    for (sx, sy) in ((30, 15), (122, 13), (206, 17), (252, 30), (372, 33), (100, 30), (160, 22)):
        cv.px(sx, sy, "stone3")
    cv.star(186, 16); cv.star(240, 13, big=False)
    moon_to_let(cv, 328, 31)


def moon_to_let(cv, mx, my):
    """Batch 1: the moon is TO LET (Rent-a-Hovel got there first)."""
    cv.pool(mx, my, 13, 11, "ink", 1, core=0.0, edge=1.0)
    cv.ellipse(mx, my, 7, 7, "stone2")
    cv.ellipse(mx - 1, my - 1, 6, 6, "stone3")
    for cx, cy, r in ((mx - 3, my - 2, 1.4), (mx + 2, my + 3, 1.8), (mx + 3, my - 3, 1.0)):
        cv.ellipse(cx, cy, r, r, "stone2")
    cv.vline(mx + 5, my - 11, 9, "gold2"); cv.vline(mx + 6, my - 11, 9, "gold1")
    ak.panel(cv, mx - 1, my - 17, 25, 7, ("coral0", "coral1", "coral2"))
    cv.text("TO LET", mx, my - 16, "stone4", "coral0")


def town_sign(cv, x, y, fallen=True):
    """Hill letters on stilts; the W has fallen over and lies at the foot of its stilt (batch 1)."""
    lx = x
    for i, ch in enumerate("HUSTLE TOWN"):
        if ch == " ":
            lx += 3
            continue
        yy = y + (1 if i >= 7 else 0)
        if ch == "W" and fallen:
            cv.vline(lx + 1, yy + 6, 3, "ink5")   # the empty stilt
            gw = fonts.glyph("F5", "W")
            rot = ["".join(gw[4 - j][i] for j in range(5)) for i in range(5)]   # 90 deg: lies on its side
            for i, row in enumerate(rot):
                for j, b in enumerate(row):
                    if b == "#":
                        cv.px(lx + 4 + j, yy + 5 + i, "stone2")
            lx += 6
            continue
        cv.text(ch, lx, yy, "stone3", "ink1", font="F5")
        cv.vline(lx + 1, yy + 6, 3, "ink5")
        lx += fonts.text_width(ch, "F5") + 1


def water_tower(cv, x, y, ground):
    """RENT water tower (reset B landmark)."""
    cv.rect(x, y, 25, 19, "ink0"); cv.rect(x + 1, y + 1, 23, 17, "stone0"); cv.vline(x + 1, y + 1, 17, "stone1")
    cv.vline(x + 23, y + 1, 17, "ink4"); cv.hline(x + 1, y + 8, 23, "ink4")
    cv.poly([(x - 2, y + 1), (x + 26, y + 1), (x + 12, y - 7)], "ink0"); cv.poly([(x, y), (x + 24, y), (x + 12, y - 6)], "stone1")
    cv.line(x, y, x + 12, y - 6, "stone2")
    for lx in (x + 3, x + 21):
        cv.vline(lx, y + 19, ground - y - 19, "ink1")
    cv.line(x + 3, y + 26, x + 21, y + 36, "ink1"); cv.line(x + 21, y + 26, x + 3, y + 36, "ink1")
    cv.text_c("RENT", x + 12, y + 10, "stone3", None, "F5")


def bus_never(cv, bx, ground):
    """Batch 1: the bus stop that is never served."""
    cv.vline(bx, ground - 20, 20, "stone1"); cv.vline(bx + 1, ground - 20, 20, "stone0")
    ak.panel(cv, bx - 9, ground - 22, 21, 7, ("cyan1", "cyan2", "cyan3"))
    cv.text_c("BUS", bx + 1, ground - 21, "stone4", "cyan0")
    ak.panel(cv, bx - 11, ground - 13, 25, 7, ("stone1", "stone3", "stone4"))
    cv.text_c("NEVER", bx + 1, ground - 12, "coral1", None)


def cat(cv, x, y):
    cv.stamp(x, y, ["k...k...", "kk.kk...", "kkkkk...", "kckck..k", "kkkkk..k", ".kkkkkkk", ".kkkkkkk"],
             {"k": "ink0", "c": "gold6"})


def trolley(cv, x, y):
    """The runaway Megamart trolley, mid-getaway on the top road, FREEDOM pennant flying (batch 1)."""
    cv.stamp(x, y - 9, [
        "......Kf.",
        "......Kff",
        "......K..",
        "KKKKKKK..",
        "KsKsKsK..",
        "KKKKKKK..",
        ".KsKsK...",
        ".KKKKK...",
        ".K...K...",
        ".o...o...",
    ], {"K": "stone2", "s": "ink2", "f": "coral3", "o": "ink0"})
    cv.hline(x - 5, y - 5, 3, "ink5"); cv.hline(x - 7, y - 3, 4, "ink5")


# ============================================================================== B2 buildings
# Each painter draws one building in elevation on a layer (outlined on commit) and its ground props.
# x = plot left, g = ground line (the building's last row is g - 1). Returns the door centre x.

def e_moms(cv, x, g):
    L = layer()
    x0, x1 = x + 7, x + 40
    top = g - 28
    cx = (x0 + x1) // 2
    # chimney behind the roof, satellite dish on the left slope
    L.rect(x1 - 9, top - 15, 5, 12, "coral0"); L.vline(x1 - 9, top - 15, 12, "coral2")
    L.rect(x1 - 10, top - 16, 7, 2, "stone1"); L.hline(x1 - 10, top - 16, 7, "stone2")
    # gable roof (coral shingles), lit barge board on the left
    roof = [(x0 - 4, top + 1), (x1 + 4, top + 1), (cx, top - 12)]
    rm = L.poly_mask(roof)
    ak.shingles(L, rm, "coral1", "coral0", "coral2", top - 12, rows=3)
    L.line(x0 - 4, top + 1, cx, top - 12, "stone3"); L.line(cx + 1, top - 11, x1 + 4, top + 1, "stone1")
    L.hline(x0 - 4, top + 1, x1 - x0 + 9, "coral0")
    # attic round window: Mum's sewing lamp
    L.ellipse(cx + .5, top - 3.5, 3.2, 3.2, "ink0"); L.ellipse(cx + .5, top - 3.5, 2.3, 2.3, "gold6")
    L.vline(cx, top - 6, 6, "stone2"); L.hline(cx - 2, top - 4, 5, "stone2")
    # clapboard walls
    ak.clapboard(L, x0, top + 2, x1 - x0 + 1, g - top - 7, "cyan2", "cyan1", "cyan3", step=3)
    L.vline(x1, top + 2, g - top - 7, "cyan1")
    # foundation: the basement storey pokes out of the ground
    L.rect(x0, g - 8, x1 - x0 + 1, 8, "stone0"); L.hline(x0, g - 8, x1 - x0 + 1, "stone2")
    # upstairs: lace-curtain window with Mum waiting up, arms crossed; TV-glow window
    win(L, x0 + 4, top + 3, 9, 6, "lit", frame=("stone1", "stone2", "stone3"), curtain="stone3")
    L.stamp(x0 + 7, top + 5, [".kk.", "kkkk", "kkkk"], {"k": "gold3"})
    win(L, x1 - 11, top + 3, 7, 6, "tv", frame=("stone1", "stone2", "stone3"))
    # sign plaque, porch door with hood and lamp
    sign5(L, x0 + 10, g - 17, "MUM'S", "stone3", "ink1", w=21)
    dx = x1 - 9
    ak.door(L, dx, g - 12, 7, 11, ("coral0", "coral1", "coral2"))
    L.rect(dx - 2, g - 14, 11, 2, "stone2"); L.hline(dx - 2, g - 14, 11, "stone3"); L.hline(dx - 2, g - 13, 11, "stone1")
    L.px(dx - 2, g - 10, "gold7"); L.px(dx - 2, g - 9, "gold6")
    # THE BASEMENT: half window at the foot, gamer RGB glow + hand-written CEO card
    bx = x0 + 2
    L.rect(bx - 1, g - 7, 21, 7, "ink0")
    L.rect(bx, g - 6, 6, 5, "neon3"); L.vline(bx, g - 6, 5, "cyan4"); L.vline(bx + 5, g - 6, 5, "green2")
    L.hline(bx, g - 6, 6, "neon2")
    L.rect(bx + 6, g - 6, 13, 5, "stone3"); L.hline(bx + 6, g - 2, 13, "stone2")
    L.text("CEO", bx + 7, g - 6, "coral1", None)
    commit(cv, L, g)
    cv.pool(bx + 6, g + 1, 9, 2, "neon", 1, core=0.3)
    # pizza boxes by the basement window
    for k in range(3):
        cv.rect(x1 + 2, g - 2 - 2 * k, 6, 2, "tan4" if k % 2 else "tan3"); cv.hline(x1 + 2, g - 1 - 2 * k, 6, "tan1")
    cv.box(x1 + 1, g - 7, 8, 7, "ink0")
    # the washing line (batch 1): pole on the corner, line to the gable, heart boxers and a bra
    px_ = x - 16
    cv.vline(px_, g - 22, 22, "gold2"); cv.vline(px_ + 1, g - 22, 22, "gold1"); cv.px(px_, g - 23, "gold4")
    cv.line(px_ + 1, g - 21, x0 - 1, g - 19, "stone1")
    cv.stamp(px_ + 5, g - 20, ["KKKKKKK", "KppppPK", "KphpppK", "KpppppK", "KppKppK", "KKK.KKK"],
             {"K": "ink0", "p": "neon3", "P": "neon5", "h": "stone4"})
    cv.stamp(px_ + 14, g - 20, ["K.....K", "KK...KK", "KwK.KwK", "KwwKwwK", ".KK.KK."], {"K": "ink0", "w": "stone3"})
    # smoke
    for (sx, sy, c) in ((x1 - 7, top - 19, "ink5"), (x1 - 6, top - 20, "ink5"), (x1 - 8, top - 23, "ink6"), (x1 - 7, top - 24, "ink6")):
        cv.px(sx, sy, c)
    # satellite dish on the roof slope
    cv.stamp(x0 + 2, top - 6, [".KK.", "KssK", "Kss.", ".Kk."], {"K": "ink0", "s": "stone3", "k": "ink2"})
    return dx + 3


def burger_prop(cv, cx, bottom):
    """The batch-1 roof burger in an army helmet (reused as is)."""
    import town
    town.burger(cv, cx, bottom - 24)


def e_bunker(cv, x, g):
    L = layer()
    top = g - 22
    body = [(x + 3, g - 1), (x + 7, top + 3), (x + 40, top + 3), (x + 44, g - 1)]
    m = L.poly_mask(body)
    L.b[m] = ci("green0")
    ys, xs = np.nonzero(m)
    for X, Y in zip(xs.tolist(), ys.tolist()):   # camo blotches, 2-4 px, three tones
        h = ak.h32(X // 4, Y // 3, 11) % 7
        if h == 0:
            L.px(X, Y, "green1")
        elif h == 1:
            L.px(X, Y, "ink3")
        elif h == 2 and (X // 4 + Y // 3) % 2:
            L.px(X, Y, "gold1")
        if not m[Y, X + 1]:
            L.px(X, Y, "ink3")
        elif not m[Y, X - 1]:
            L.px(X, Y, "green1")
    # roof slab
    L.rect(x + 5, top, 38, 4, "stone1"); L.hline(x + 5, top, 38, "stone2"); L.hline(x + 5, top + 3, 38, "stone0")
    L.vline(x + 42, top, 4, "stone0")
    # stencil name plate under the slab
    sign5(L, x + 24, top + 5, "BUNKER", "stone3", "ink1")
    # firing slit = the drive-thru, fryer glow inside
    L.rect(x + 8, g - 9, 32, 3, "ink0"); L.rect(x + 9, g - 8, 30, 1, "gold5")
    L.px(x + 12, g - 8, "gold7"); L.px(x + 30, g - 8, "gold7")
    # steel door
    L.rect(x + 20, g - 6, 9, 6, "ink0"); L.rect(x + 21, g - 5, 7, 5, "ink3"); L.hline(x + 21, g - 5, 7, "ink4")
    L.px(x + 26, g - 3, "stone3")
    commit(cv, L, g)
    # sandbag wall either side of the door, 2 courses
    for (sx0, n) in ((x + 3, 4), (x + 29, 4)):
        for row in range(2):
            for k in range(n - row):
                bx = sx0 + k * 4 + row * 2
                by = g - 3 - row * 3
                cv.rect(bx, by - 1, 5, 4, "ink0"); cv.rect(bx + 1, by, 3, 2, "tan3"); cv.hline(bx + 1, by, 3, "tan4")
    burger_prop(cv, x + 24, top)
    return x + 24


def e_megamart(cv, x, g):
    L = layer()
    x0, x1 = x + 2, x + 45
    top = g - 30
    # pylon sign with the logo, rising over the right corner
    L.rect(x1 - 7, top - 13, 2, 13, "stone0")
    L.rect(x1 - 11, top - 21, 10, 9, "coral2"); L.hline(x1 - 11, top - 21, 10, "coral3"); L.vline(x1 - 2, top - 21, 9, "coral1")
    L.text_c("M", x1 - 6, top - 19, "stone4", "coral0", "F5")
    # AC units on the parapet
    for ax in (x0 + 4, x0 + 13):
        L.rect(ax, top - 4, 7, 4, "stone1"); L.hline(ax, top - 4, 7, "stone2"); L.vline(ax + 6, top - 4, 4, "stone0")
        L.rect(ax + 2, top - 3, 3, 2, "ink3")
    # corrugated big box
    L.rect(x0, top, x1 - x0 + 1, g - top, "stone1")
    for i in range(x0, x1 + 1, 3):
        L.vline(i, top + 9, g - top - 9, "stone0")
    L.hline(x0, top, x1 - x0 + 1, "stone2")
    L.vline(x1, top, g - top, "stone0")
    # coral brand band = the sign
    L.rect(x0, top + 1, x1 - x0 + 1, 8, "coral1"); L.hline(x0, top + 1, x1 - x0 + 1, "coral2"); L.hline(x0, top + 8, x1 - x0 + 1, "coral0")
    L.text_c("MEGAMART", (x0 + x1) // 2 + 1, top + 3, "stone4", "coral0", "F5")
    # 25 HRS banner over the doors (batch 1: open 25 hours a day)
    cx = (x0 + x1) // 2
    sign5(L, cx, g - 19, "25 HRS", "gold6", "ink1")
    # glass entrance: fluorescent aisles
    L.rect(cx - 8, g - 11, 17, 11, "ink0")
    L.rect(cx - 7, g - 10, 15, 10, "stone3")
    for k, sx in enumerate(range(cx - 6, cx + 8, 4)):
        L.rect(sx, g - 8, 2, 8, ("coral2", "green1", "cyan3", "gold5")[k % 4])
    L.hline(cx - 7, g - 10, 15, "stone4"); L.vline(cx, g - 10, 10, "ink1")
    # left window: toilet-roll pyramid; right: SALE poster
    win(L, x0 + 3, g - 12, 9, 8, "dark", frame=("stone0", "stone1", "stone2"))
    for r, n in ((0, 1), (1, 2), (2, 3)):
        for k in range(n):
            L.rect(x0 + 6 - r + k * 2 + (0 if r else 1), g - 10 + r * 2, 2, 2, "stone4")
    L.rect(x1 - 12, g - 13, 10, 9, "ink0"); L.rect(x1 - 11, g - 12, 8, 7, "coral3")
    L.text_c("%", x1 - 7, g - 11, "stone4", None, "F5")
    commit(cv, L, g)
    # trolley corral
    cv.hline(x0 + 1, g - 4, 7, "stone2"); cv.vline(x0 + 1, g - 4, 4, "stone2"); cv.vline(x0 + 7, g - 4, 4, "stone2")
    return cx


def e_pawn(cv, x, g):
    L = layer()
    x0, x1 = x + 6, x + 39
    top = g - 38
    cx = (x0 + x1) // 2
    # stepped false front (parapet) with a cornice
    L.rect(cx - 9, top - 6, 19, 6, "gold2"); L.hline(cx - 9, top - 6, 19, "gold4")
    L.rect(cx - 4, top - 9, 9, 3, "gold2"); L.hline(cx - 4, top - 9, 9, "gold4")
    L.text_c("$", cx + 1, top - 6, "gold6", None, "F5")
    ak.bricks(L, x0, top, x1 - x0 + 1, g - top, "gold2", "gold1", light="gold3", bw=6, bh=3, seed=31)
    L.rect(x0 - 1, top, x1 - x0 + 3, 2, "stone2"); L.hline(x0 - 1, top, x1 - x0 + 3, "stone3")
    for i in range(x0, x1 + 1, 3):
        L.px(i, top + 2, "gold0")
    L.vline(x1, top, g - top, "gold1")
    # floor 3: tall sash windows, one with a green neon $
    win(L, x0 + 4, top + 5, 6, 8, "blind", frame=("gold0", "gold1", "gold3"))
    win(L, x1 - 9, top + 5, 6, 8, "dark", frame=("gold0", "gold1", "gold3"))
    L.text("$", x1 - 8, top + 7, "green2", None, "F5")
    # floor 2: one wide window: a stack of TVs
    win(L, x0 + 4, top + 17, x1 - x0 - 8, 6, "dark", frame=("gold0", "gold1", "gold3"))
    for k in range(4):
        L.rect(x0 + 6 + k * 6, top + 19, 4, 3, "cyan2" if k % 2 else "cyan3")
    # sign: green money board
    sign5(L, cx, g - 18, "PAWN", "green1", "gold7", w=x1 - x0 - 6)
    # barred shop window: guitar with a $40 tag
    L.rect(x0 + 2, g - 9, 18, 8, "ink0"); L.rect(x0 + 3, g - 8, 16, 7, "gold5")
    L.ellipse(x0 + 7.5, g - 3.5, 2.6, 2.2, "gold2"); L.vline(x0 + 8, g - 8, 4, "gold1")
    L.rect(x0 + 12, g - 7, 5, 3, "stone4")   # price tag
    L.hline(x0 + 13, g - 6, 3, "green0")
    for i in range(x0 + 4, x0 + 20, 3):
        L.vline(i, g - 8, 7, "ink2")
    ak.door(L, x1 - 10, g - 11, 7, 11, ("gold0", "gold1", "gold3"))
    commit(cv, L, g)
    # three gold balls on a bracket
    cv.hline(x1 + 1, top + 10, 5, "ink0"); cv.vline(x1 + 5, top + 10, 3, "ink0")
    for (dx, dy) in ((5, 14), (3, 17), (7, 17)):
        cv.ellipse(x1 + dx + .5, top + dy + .5, 1.8, 1.8, "ink0")
    for (dx, dy) in ((5, 14), (3, 17), (7, 17)):
        cv.ellipse(x1 + dx + .5, top + dy + .5, 1.1, 1.1, "gold6"); cv.px(x1 + dx, top + dy, "gold7")
    return x1 - 7


def e_crypto(cv, x, g):
    L = layer()
    kx0, kx1 = x + 9, x + 34
    top = g - 22
    # striped awning
    for i in range(kx0 - 3, kx1 + 4):
        L.vline(i, top - 4, 4, "cyan3" if ((i - kx0) // 3) % 2 else "stone4")
    L.hline(kx0 - 3, top - 4, kx1 - kx0 + 7, "cyan4"); L.hline(kx0 - 3, top - 1, kx1 - kx0 + 7, "cyan1")
    box3(L, kx0, top, kx1, g - 1, tones("ink", 4))
    sign5(L, (kx0 + kx1) // 2 + 1, top + 1, "CRYPTO", "ink1", "cyan4", outline=False)
    # the ticker: -99 %
    L.rect(kx0 + 2, top + 9, 15, 7, "ink0"); L.rect(kx0 + 3, top + 10, 13, 5, "ink1")
    L.text("-99%", kx0 + 3, top + 10, "coral3", None, "F5")
    # hatch with Blaze's shades
    L.rect(kx1 - 7, top + 9, 6, 8, "gold5"); L.hline(kx1 - 6, top + 11, 4, "ink0"); L.px(kx1 - 4, top + 11, "cyan4")
    L.hline(kx0 + 1, g - 4, kx1 - kx0 - 1, "ink3")
    commit(cv, L, g)
    # the chart: green climb up off the kiosk into the sky, then the coral crash into the bin
    pts = [(kx1 - 3, top - 5), (kx1 + 1, top - 14), (kx1 + 4, top - 11), (kx1 + 8, top - 26)]
    for a, b in zip(pts, pts[1:]):
        cv.line(*a, *b, "green2"); cv.line(a[0] + 1, a[1], b[0] + 1, b[1], "green1")
    crash = [(kx1 + 8, top - 26), (kx1 + 10, top - 6), (kx1 + 11, g - 9)]
    for a, b in zip(crash, crash[1:]):
        cv.line(*a, *b, "coral3"); cv.line(a[0] + 1, a[1], b[0] + 1, b[1], "coral1")
    cv.stamp(kx1 + 9, g - 9, [".c.", "ccc"], {"c": "coral3"})
    # bin
    bx = kx1 + 7
    cv.rect(bx, g - 7, 9, 7, "ink0"); cv.rect(bx + 1, g - 6, 7, 6, "stone0"); cv.vline(bx + 1, g - 6, 6, "stone1")
    cv.hline(bx - 1, g - 7, 11, "ink0"); cv.hline(bx, g - 8, 9, "ink0")
    cv.vline(bx + 3, g - 5, 4, "ink4"); cv.vline(bx + 6, g - 5, 4, "ink4")
    return (kx0 + kx1) // 2


def e_bank(cv, x, g):
    L = layer()
    x0, x1 = x + 5, x + 42
    top = g - 27
    cx = (x0 + x1) // 2
    # pediment + frowning coin
    L.poly([(x0 - 3, top), (x1 + 3, top), (cx, top - 10)], "stone3")
    L.line(x0 - 3, top, cx, top - 10, "stone4"); L.line(cx + 1, top - 9, x1 + 3, top, "stone2")
    L.ellipse(cx + .5, top - 3.5, 3.4, 3.4, "gold4"); L.ellipse(cx + .5, top - 3.5, 2.6, 2.6, "gold6")
    L.px(cx - 1, top - 4, "gold2"); L.px(cx + 2, top - 4, "gold2")
    L.hline(cx - 1, top - 2, 4, "gold2")
    L.px(cx - 1, top - 1, "gold4"); L.px(cx + 2, top - 1, "gold4")
    # entablature with the name
    L.rect(x0 - 2, top, x1 - x0 + 5, 9, "stone3"); L.hline(x0 - 2, top, x1 - x0 + 5, "stone4")
    L.hline(x0 - 2, top + 8, x1 - x0 + 5, "stone1")
    L.text_c("BANK", cx + 1, top + 2, "ink2", None, "F5")
    # wall in shadow, columns
    L.rect(x0, top + 9, x1 - x0 + 1, g - top - 12, "ink4")
    for k, colx in enumerate(range(x0 + 1, x1 - 1, 7)):
        L.rect(colx, top + 9, 4, g - top - 12, "stone3"); L.vline(colx, top + 9, g - top - 12, "stone4")
        L.vline(colx + 3, top + 9, g - top - 12, "stone2")
        L.hline(colx - 1, top + 9, 6, "stone2")
    # bronze doors in the middle bay
    ak.door(L, cx - 3, g - 13, 8, 10, ("gold2", "gold3", "gold4"), panels=True)
    # steps
    L.rect(x0 - 3, g - 3, x1 - x0 + 7, 3, "stone2"); L.hline(x0 - 3, g - 3, x1 - x0 + 7, "stone3")
    L.hline(x0 - 3, g - 1, x1 - x0 + 7, "stone1")
    commit(cv, L, g)
    return cx


def rate_board(cv, x, g):
    """Batch 1: the bank's savings rate on an A-frame on the pavement: 0.01%."""
    cv.line(x + 2, g - 1, x + 4, g - 9, "gold1"); cv.line(x + 18, g - 1, x + 16, g - 9, "gold1")
    ak.panel(cv, x, g - 10, 21, 7, ("stone1", "stone3", "stone4"))
    cv.text_c("0.01%", x + 11, g - 9, "green0", None, "F5")


def e_poly(cv, x, g):
    L = layer()
    x0, x1 = x + 3, x + 44
    top = g - 28
    cx = (x0 + x1) // 2
    # clock tower with pyramid cap and pennant
    L.rect(cx - 5, top - 10, 11, 10, "coral1"); L.vline(cx - 5, top - 10, 10, "coral2"); L.vline(cx + 5, top - 10, 10, "coral0")
    L.poly([(cx - 6, top - 10), (cx + 6, top - 10), (cx, top - 15)], "ink3")
    L.line(cx - 6, top - 10, cx, top - 15, "ink4")
    L.vline(cx, top - 19, 4, "ink1"); L.stamp(cx + 1, top - 19, ["cc.", "ccc", "c.."], {"c": "neon3"})
    # the clock: the hands have fallen off and lie at the bottom of the face
    L.ellipse(cx + .5, top - 5.5, 3.6, 3.6, "ink0"); L.ellipse(cx + .5, top - 5.5, 2.8, 2.8, "stone4")
    L.hline(cx - 1, top - 4, 3, "ink1"); L.px(cx + 2, top - 3, "ink1")
    # brick wings, cornice
    ak.bricks(L, x0, top, x1 - x0 + 1, g - top, "coral1", "coral0", light="coral2", bw=6, bh=3, seed=7)
    L.rect(x0 - 1, top, x1 - x0 + 3, 2, "stone2"); L.hline(x0 - 1, top, x1 - x0 + 3, "stone3")
    L.vline(x1, top, g - top, "coral0")
    # arched windows, warm
    for wx in (x0 + 3, x0 + 11, x1 - 15, x1 - 7):
        L.rect(wx, top + 5, 5, 6, "ink0"); L.rect(wx + 1, top + 4, 3, 1, "ink0")
        L.rect(wx + 1, top + 5, 3, 5, "gold6"); L.hline(wx + 1, top + 5, 3, "gold5")
        L.hline(wx, top + 11, 5, "stone2")
    L.rect(cx - 2, top + 4, 5, 7, "ink0"); L.rect(cx - 1, top + 5, 3, 5, "gold5")
    # sign: the asterisk is the joke (accreditation pending)
    sign5(L, cx + 1, g - 17, "POLYTECH*", "ink2", "stone4")
    ak.door(L, cx - 3, g - 9, 7, 9, ("ink2", "ink3", "ink4"))
    win(L, x0 + 3, g - 8, 10, 5, "lit", frame=("coral0", "coral1", "coral2"))
    win(L, x1 - 13, g - 8, 10, 5, "lit", frame=("coral0", "coral1", "coral2"))
    commit(cv, L, g)
    return cx


def rain_cloud(cv, x, y, roof):
    """Gig-O-Matic's own rain cloud: rain falls only on the HQ (batch 1)."""
    for k in range(8):
        rx = x - 10 + k * 3
        for j in range(2):
            yy = y + 5 + ((j * 5 + k * 3) % 7)
            if yy + 2 < roof:
                cv.vline(rx, yy, 2, "cyan4" if k % 2 else "stone2")
    cv.ellipse(x - 5, y + 2, 5.5, 3.5, "ink0"); cv.ellipse(x + 3, y + 1, 7, 4.5, "ink0"); cv.ellipse(x + 10, y + 3, 4, 3, "ink0")
    cv.ellipse(x - 5, y + 2, 4.5, 2.5, "stone0"); cv.ellipse(x + 3, y + 1, 6, 3.5, "stone0"); cv.ellipse(x + 10, y + 3, 3, 2, "stone0")
    cv.ellipse(x - 5, y + 1, 3, 1.5, "stone1"); cv.ellipse(x + 2, y, 4, 1.8, "stone1")


def e_gig(cv, x, g):
    rain_cloud(cv, x + 24, g - 44, g - 29)
    L = layer()
    x0, x1 = x + 3, x + 44
    top = g - 29
    # glass curtain wall: mullions, cyan glass, a few lit desks (someone is always on shift)
    L.rect(x0, top, x1 - x0 + 1, g - top, "ink2")
    L.rect(x0, top, x1 - x0 + 1, 2, "cyan2"); L.hline(x0, top, x1 - x0 + 1, "cyan3")
    for r, gy in enumerate((top + 3, top + 10)):
        for k, gx in enumerate(range(x0 + 1, x1 - 3, 5)):
            lit = (k * 3 + r * 5) % 7 == 0
            L.rect(gx, gy, 4, 6, "gold5" if lit else "cyan1")
            if not lit:
                L.px(gx + 1, gy, "cyan2"); L.px(gx, gy + 1, "cyan2")
            else:
                L.hline(gx, gy + 4, 4, "gold3")
    # app logo with its own one-star rating
    L.rect(x1 - 13, top + 3, 11, 13, "ink0")
    L.rect(x1 - 12, top + 4, 9, 7, "neon3"); L.hline(x1 - 12, top + 4, 9, "neon4")
    L.stamp(x1 - 10, top + 5, [".sss.", "s.s.s", "sssss", ".s.s."], {"s": "stone4"})
    L.px(x1 - 11, top + 13, "gold6"); L.px(x1 - 11, top + 12, "gold6")
    for k in range(1, 4):
        L.px(x1 - 11 + 2 * k, top + 13, "ink4")
    L.vline(x1, top, g - top, "ink1")
    sign5(L, (x0 + x1) // 2, g - 17, "GIG-O-MAT", "neon3", "stone4")
    ak.door(L, (x0 + x1) // 2 - 3, g - 9, 7, 9, ("ink1", "ink2", "ink3"), glass=True)
    commit(cv, L, g)
    # puddle at the door
    cv.hline(x0 + 4, g, 9, "cyan1")
    return (x0 + x1) // 2


def e_blocks(cv, x, g):
    L = layer()
    x0, x1 = x + 5, x + 42
    top = g - 38
    # satellite dishes facing each other on the roof
    L.stamp(x0 + 3, top - 6, ["Ks..", "Kss.", "Kss.", "Ks..", "kk.."], {"K": "stone3", "s": "stone2", "k": "ink3"})
    L.stamp(x1 - 6, top - 6, ["..sK", ".ssK", ".ssK", "..sK", "..kk"], {"K": "stone3", "s": "stone2", "k": "ink3"})
    L.rect(x0 + 15, top - 4, 7, 4, "stone0"); L.hline(x0 + 15, top - 4, 7, "stone1")
    ak.concrete(L, x0, top, x1 - x0 + 1, g - top, "stone0", "ink4", light="stone1", pw=9, ph=10, seed=5)
    L.hline(x0, top, x1 - x0 + 1, "stone1"); L.vline(x1, top, g - top, "ink4")
    # every window tells on its flat
    rows = [("neon", "tv", "blind"), ("lit", "dark", "tv")]
    for r, wy in enumerate((top + 3, top + 13)):
        for k, wx in enumerate((x0 + 3, x0 + 15, x0 + 27)):
            win(L, wx, wy, 7, 6, rows[r][k], frame=("ink3", "ink4", "stone0"))
    # party flat: notes flying; the neighbour bangs on the wall with a broom
    L.px(x0 + 5, top + 4, "stone4"); L.px(x0 + 8, top + 5, "stone4")
    L.line(x0 + 14, top + 5, x0 + 12, top + 1, "gold3")
    # balcony with washing (floor 2)
    L.hline(x0 + 26, top + 19, 10, "stone2"); L.hline(x0 + 26, top + 21, 10, "stone1")
    for k in range(5):
        L.vline(x0 + 26 + 2 * k, top + 19, 3, "stone2")
    L.stamp(x0 + 28, top + 15, ["nn.cc", "nn.cc", "n..c."], {"n": "neon4", "c": "cyan4"})
    sign5(L, (x0 + x1) // 2, g - 18, "BLOCKS", "ink2", "stone3")
    ak.door(L, (x0 + x1) // 2 - 3, g - 10, 7, 10, ("ink2", "ink3", "ink4"), glass=True)
    L.px((x0 + x1) // 2 + 5, g - 7, "gold6")
    commit(cv, L, g)
    # dumped sofa with a FREE sign (batch 1)
    sx = x0 - 1
    cv.rect(sx, g - 6, 13, 6, "ink0")
    cv.rect(sx + 1, g - 5, 11, 2, "coral1"); cv.rect(sx + 1, g - 3, 11, 2, "coral2"); cv.hline(sx + 1, g - 3, 11, "coral3")
    cv.vline(sx + 1, g - 5, 4, "coral0"); cv.vline(sx + 11, g - 5, 4, "coral0")
    ak.panel(cv, sx + 1, g - 10, 17, 6, ("stone2", "stone3", "stone4"))
    cv.text("FREE", sx + 2, g - 9, "coral1", None)
    return (x0 + x1) // 2


def e_hovel(cv, x, g):
    L = layer()
    x0, x1 = x + 3, x + 28
    top = g - 21
    # crooked plank shack: the right wall is shorter
    body = [(x0, g - 1), (x0, top), (x1, top + 4), (x1, g - 1)]
    m = L.poly_mask(body)
    L.b[m] = ci("gold1")
    ys, xs = np.nonzero(m)
    for X, Y in zip(xs.tolist(), ys.tolist()):
        if (X - x0) % 4 == 0:
            L.px(X, Y, "gold0")
        elif (X - x0) % 4 == 1:
            L.px(X, Y, "gold2")
        if ak.h32(X // 4, Y // 5, 3) % 9 == 0:
            L.px(X, Y, "gold0")
    # mono-pitch corrugated roof, overhanging; blue tarp weighed down with bricks
    rm = L.poly_mask([(x0 - 3, top - 2), (x1 + 4, top + 3), (x1 + 4, top + 5), (x0 - 3, top)])
    ys, xs = np.nonzero(rm)
    for X, Y in zip(xs.tolist(), ys.tolist()):
        L.px(X, Y, "stone1" if X % 2 else "stone0")
    L.line(x0 - 3, top - 2, x1 + 4, top + 3, "stone2")
    tarp = L.poly_mask([(x0 + 9, top - 1), (x0 + 19, top + 1), (x0 + 19, top + 3), (x0 + 9, top + 2)]) & rm
    L.b[tarp] = ci("cyan2")
    L.rect(x0 + 11, top - 2, 3, 2, "coral0"); L.px(x0 + 11, top - 2, "coral1")
    L.rect(x0 + 16, top - 1, 3, 2, "coral0"); L.px(x0 + 16, top - 1, "coral1")
    # crooked sign nailed over the roof edge, the halves a pixel apart
    sw = fonts.text_width("HOVELS", "F5", 1) + 4
    sxx, sy = x0 - 1, top - 10
    L.vline(sxx + 4, sy + 7, 3, "gold0"); L.vline(sxx + sw - 5, sy + 8, 3, "gold0")
    L.rect(sxx, sy, sw // 2, 7, "stone3"); L.hline(sxx, sy, sw // 2, "stone4")
    L.rect(sxx + sw // 2, sy + 1, sw - sw // 2, 7, "stone3"); L.hline(sxx + sw // 2, sy + 1, sw - sw // 2, "stone4")
    L.text("HOV", sxx + 2, sy + 1, "ink1", None); L.text("ELS", sxx + 2 + 12, sy + 2, "ink1", None)
    # window full of listing cards
    win(L, x0 + 3, g - 13, 9, 7, "lit", frame=("gold0", "gold1", "gold2"))
    for k in range(4):
        L.rect(x0 + 4 + k * 2, g - 12 + (k % 2) * 2, 2, 2, "stone4")
    ak.door(L, x0 + 15, g - 11, 6, 11, ("gold0", "gold1", "gold2"))
    commit(cv, L, g)
    # bucket under the drip
    cv.rect(x0 + 4, g - 3, 5, 3, "ink0"); cv.rect(x0 + 5, g - 3, 3, 2, "stone2"); cv.px(x0 + 6, g - 5, "cyan4")
    # TO LET board on a post; someone has squeezed an I in: TOILET (batch 1)
    bx = x1 - 5
    cv.vline(bx + 13, g - 15, 15, "gold1"); cv.vline(bx + 14, g - 15, 15, "gold2")
    ak.panel(cv, bx, g - 21, 26, 7, ("stone1", "stone3", "stone4"))
    e = cv.text("TO", bx + 2, g - 20, "coral1", None)
    cv.vline(e - 1, g - 20, 5, "cyan2")
    cv.text("LET", e + 1, g - 20, "coral1", None)
    return x0 + 18


def vane(cv, x, y):
    """Rooftop weathervane: the arrow says PIVOT (batch 1)."""
    cv.vline(x, y, 8, "ink0"); cv.px(x, y - 1, "gold6")
    cv.stamp(x - 6, y + 1, ["..#..........", ".##..........", "#############", ".##.........."], {"#": "gold5"})


def e_kombucha(cv, x, g):
    L = layer()
    x0, x1 = x + 2, x + 45
    top = g - 28
    # saw-tooth roof with north lights
    tw = (x1 - x0 + 1) // 4
    for i in range(4):
        a = x0 + i * tw
        L.poly([(a, top), (a + tw, top), (a + tw, top - 7)], "green1")
        L.line(a, top, a + tw, top - 7, "green2")
        L.vline(a + tw, top - 6, 7, "cyan2"); L.vline(a + tw - 1, top - 4, 5, "cyan3")
    ak.bricks(L, x0, top, x1 - x0 + 1, g - top, "gold3", "gold2", light="gold4", bw=6, bh=3, seed=17)
    L.vline(x1, top, g - top, "gold2")
    # ghost-sign lettering on the brick
    L.text("PIVOT", x0 + 3, top + 2, "gold4", None, "F5")
    # big factory window: plants, a laptop, string lights along the top
    L.rect(x0 + 24, top + 2, 17, 9, "ink0")
    L.rect(x0 + 25, top + 3, 15, 7, "gold6"); L.hline(x0 + 25, top + 3, 15, "gold5")
    for k in range(3):
        L.vline(x0 + 29 + 5 * k, top + 3, 7, "ink1")
    L.stamp(x0 + 26, top + 6, [".g.", "ggg", ".t."], {"g": "green1", "t": "tan2"})
    L.rect(x0 + 36, top + 8, 3, 1, "stone2"); L.px(x0 + 37, top + 7, "cyan4")
    for k, sx in enumerate(range(x0 + 1, x1, 3)):
        L.px(sx, top + 12 + (k % 2), ("gold7", "neon4", "cyan4")[k % 3])
    sign5(L, (x0 + x1) // 2, g - 17, "KOMBUCHA", "green2", "ink1")
    # glass roller door
    L.rect(x0 + 4, g - 9, 12, 9, "ink0"); L.rect(x0 + 5, g - 8, 10, 8, "gold5")
    for j in range(g - 8, g, 2):
        L.hline(x0 + 5, j, 10, "gold4")
    ak.door(L, x1 - 13, g - 9, 7, 9, ("gold1", "gold2", "gold3"), glass=True)
    commit(cv, L, g)
    vane(cv, x0 + 3 * tw + 4, top - 15)
    # fixie with no wheels, still locked to the rack
    fx = x1 - 4
    cv.line(fx - 1, g - 4, fx + 3, g - 4, "neon4"); cv.line(fx - 1, g - 4, fx + 1, g - 1, "neon4"); cv.line(fx + 3, g - 4, fx + 1, g - 1, "neon4")
    cv.px(fx + 3, g - 5, "ink0"); cv.px(fx - 1, g - 5, "ink0")
    return x1 - 10


def e_swole(cv, x, g):
    L = layer()
    x0, x1 = x + 3, x + 44
    top = g - 28
    cx = (x0 + x1) // 2
    sag = lambda X: int(round(3 * max(0.0, 1 - abs(X - cx) / 14)))  # noqa: E731
    for X in range(x0, x1 + 1):
        y0 = top + sag(X)
        L.rect(X, y0, 1, g - y0, "tan3")
        L.px(X, y0, "tan4")
    ak.concrete(L, x0, top + 4, x1 - x0 + 1, g - top - 4, "tan3", "tan2", light="tan4", pw=11, ph=8, seed=9)
    L.vline(x1, top, g - top, "tan2")
    # cracks radiating from the sag
    L.line(cx - 1, top + 4, cx - 5, top + 8, "tan1"); L.line(cx + 2, top + 4, cx + 6, top + 7, "tan1")
    # the dumbbell, sunk into the roof it is crushing
    L.rect(cx - 13, top - 3, 27, 3, "stone1"); L.hline(cx - 13, top - 3, 27, "stone2")
    for px_ in (cx - 17, cx + 12):
        L.rect(px_, top - 8, 6, 11, "ink1"); L.vline(px_, top - 8, 11, "ink3"); L.hline(px_, top - 8, 6, "ink3")
    # mirror windows: one man flexing at himself
    win(L, x0 + 3, top + 7, 15, 7, "dark", frame=("tan1", "tan2", "tan4"))
    win(L, x1 - 17, top + 7, 15, 7, "dark", frame=("tan1", "tan2", "tan4"))
    L.stamp(x0 + 8, top + 8, ["k...k", "kkkkk", ".kkk.", ".k.k."], {"k": "brad2"})
    L.stamp(x1 - 12, top + 8, ["k...k", "kkkkk", ".kkk.", ".k.k."], {"k": "cyan3"})
    # SW8LE: the O is a weight plate
    _, _, tx = sign5(L, cx, g - 17, "SW LE", "ink1", "tan4")
    ox = gap_x(tx, "SW LE", "SW")
    L.ellipse(ox + .5, g - 13.5, 2.4, 2.4, "stone2"); L.px(ox, g - 14, "ink1"); L.px(ox + 1, g - 14, "ink1")
    ak.door(L, cx - 3, g - 9, 7, 9, ("ink1", "ink2", "ink3"), glass=True)
    commit(cv, L, g)
    # protein shaker the size of a bin
    sx = x1 - 9
    cv.rect(sx, g - 11, 7, 11, "ink0"); cv.rect(sx + 1, g - 9, 5, 9, "stone3"); cv.rect(sx + 1, g - 5, 5, 5, "tan3")
    cv.rect(sx + 1, g - 10, 5, 1, "neon3"); cv.rect(sx + 2, g - 12, 3, 1, "ink0"); cv.vline(sx + 1, g - 9, 9, "stone4")
    return cx


def bouncer(cv, x, y):
    """Map-scale Brad: shades, chain, crossed arms (7x15)."""
    cv.stamp(x, y, [
        ".KKKKK.",
        ".KbbbK.",
        ".KkckK.",
        ".KbbbK.",
        "KKKgKKK",
        "KdddddK",
        "KbbbbbK",
        "KdddddK",
        "KdddddK",
        ".KdddK.",
        ".KdKdK.",
        ".KdKdK.",
        ".KdKdK.",
        ".KKKKK.",
        "KkK.KkK",
    ], {"K": "ink0", "b": "brad2", "c": "cyan4", "k": "ink0", "d": "ink2", "g": "gold6"})


def e_club(cv, x, g):
    L = layer()
    x0, x1 = x + 4, x + 43
    top = g - 28
    ak.bricks(L, x0, top, x1 - x0 + 1, g - top, "ink2", "ink1", light="ink3", bw=6, bh=3, seed=13)
    L.rect(x0 - 1, top - 2, x1 - x0 + 3, 3, "ink3"); L.hline(x0 - 1, top - 2, x1 - x0 + 3, "ink4")
    L.vline(x1, top, g - top, "ink1")
    # velvet door surround + double doors
    cx = (x0 + x1) // 2
    L.rect(cx - 6, g - 10, 13, 10, "neon1"); L.hline(cx - 6, g - 10, 13, "neon2")
    ak.door(L, cx - 4, g - 8, 9, 8, ("neon0", "neon1", "neon2"), panels=False)
    L.vline(cx, g - 8, 8, "neon0")
    sign5(L, cx, g - 19, "HANGOVER", "ink1", "cyan4")
    commit(cv, L, g)
    # neon VELVET over the marquee, glowing on the brick
    pts = Canvas.glyph_pts("VELVET", cx - 11, top + 3, "F5", 1)
    cv.neon(pts, "neon5", None, "neon", radius=1)
    # the rope: one brass post, the rope runs to nothing and lies on the pavement (batch 1)
    cv.vline(cx + 10, g - 6, 6, "gold6"); cv.px(cx + 10, g - 7, "gold7")
    cv.line(cx + 11, g - 5, cx + 15, g - 2, "coral2"); cv.hline(cx + 15, g - 1, 6, "coral2")
    bouncer(cv, cx - 15, g - 11)
    return cx


def e_content(cv, x, g):
    L = layer()
    x0, x1 = x + 4, x + 43
    top = g - 28
    # LIVE sign on stilts
    lx = x0 + 4
    L.vline(lx + 3, top - 6, 6, "ink3"); L.vline(lx + 15, top - 6, 6, "ink3")
    L.rect(lx, top - 13, 20, 7, "coral2"); L.hline(lx, top - 13, 20, "coral3"); L.hline(lx, top - 7, 20, "coral1")
    L.px(lx + 2, top - 10, "stone4"); L.px(lx + 2, top - 11, "stone4")
    L.text("LIVE", lx + 4, top - 12, "stone4", None)
    # plant with its own ring light and a verified tick
    L.ellipse(x1 - 6, top - 6, 4, 4, "stone4"); L.ellipse(x1 - 6, top - 6, 2.5, 2.5, "ink3")
    L.stamp(x1 - 8, top - 6, [".g.g.", "ggggg", ".ttt."], {"g": "green2", "t": "neon3"})
    # white modernist box with pink trim
    box3(L, x0, top, x1, g - 1, ("stone2", "stone3", "stone4"))
    L.hline(x0, top + 1, x1 - x0 + 1, "neon4")
    L.hline(x0, g - 19, x1 - x0 + 1, "neon4")
    # the big upstairs window: pink-lit room, ring light, someone posing
    L.rect(x0 + 3, top + 3, x1 - x0 - 5, 8, "ink0")
    L.rect(x0 + 4, top + 4, x1 - x0 - 7, 6, "neon5"); L.hline(x0 + 4, top + 4, x1 - x0 - 7, "neon4")
    rx = x0 + 13
    L.ellipse(rx + .5, top + 7, 3.4, 2.9, "stone4"); L.ellipse(rx + .5, top + 7, 2, 1.6, "neon5")
    L.stamp(rx + 4, top + 4, [".k.", "kkk", ".k.", "k.k", "k.k", "k.k"], {"k": "neon0"})
    L.stamp(x1 - 9, top + 5, ["kkk", "ksk", ".k.", "k.k"], {"k": "ink1", "s": "cyan4"})
    sign5(L, (x0 + x1) // 2, g - 17, "CONTENT", "neon3", "stone4")
    ak.door(L, x0 + 6, g - 9, 7, 9, ("stone1", "stone2", "stone3"), glass=True)
    commit(cv, L, g)
    # merch boxes piled up by the door
    for (bx, by) in ((x0 + 15, g - 4), (x0 + 20, g - 4), (x0 + 17, g - 8)):
        cv.rect(bx - 1, by - 1, 6, 5, "ink0"); cv.rect(bx, by, 4, 4, "gold5"); cv.hline(bx, by, 4, "gold6")
        cv.vline(bx + 2, by, 4, "gold4")
    return x0 + 9


E_PAINTERS = {
    "moms-basement": e_moms, "burger-bunker": e_bunker, "megamart": e_megamart, "pawn-and-prosper": e_pawn,
    "crypto-kiosk": e_crypto, "bank-of-mild-regret": e_bank, "polytechnic": e_poly, "gig-o-matic-hq": e_gig,
    "the-blocks": e_blocks, "rent-a-hovel": e_hovel, "kombucha-loft": e_kombucha, "swole-gym": e_swole,
    "club-velvet-hangover": e_club, "content-house": e_content,
}


def ground_b(cv, L):
    """Plan ground for layout B: grass, plaza, road loop with pavements, side lots with kerbs."""
    sky_b(cv)
    # hill + the town sign (top-left), water tower (top-right)
    cv.poly([(0, 60), (0, 30), (20, 24), (44, 31), (66, 60)], "ink3")
    cv.poly([(0, 60), (0, 42), (16, 38), (40, 45), (54, 60)], "ink2")
    town_sign(cv, 4, 23)
    water_tower(cv, 356, 22, 60)
    grass(cv, 0, 60, W - 1, H - 1)
    # plaza flagstones
    cv.rect(70, 76, 244, 124, "ink3")
    for y in range(76, 200, 8):
        cv.hline(70, y, 244, "ink2")
        for xx in range(70 + (4 if (y // 8) % 2 else 0), 314, 12):
            cv.vline(xx, y, 8, "ink2")
    # side-column lots: paved, kerbed, joined to the side-road pavement
    for (x, g, side) in L["slots"]:
        if side == "left":
            kerb_lot(cv, 2, g - 3, 57, g + 7)
        elif side == "right":
            kerb_lot(cv, 326, g - 3, 381, g + 7)
    # roads and pavements (plan)
    x0, x1 = L["side"][0][0] - 4, L["side"][1][1] + 4
    for y0, y1 in L["roads"].values():
        cv.rect(x0, y0 - 4, x1 - x0 + 1, 4, "ink4"); cv.hline(x0, y0 - 4, x1 - x0 + 1, "ink5"); cv.hline(x0, y0 - 1, x1 - x0 + 1, "ink3")
        cv.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, "ink2")
        cv.rect(x0, y1 + 1, x1 - x0 + 1, 2, "ink4"); cv.hline(x0, y1 + 2, x1 - x0 + 1, "ink3")
    for sx0, sx1 in L["side"]:
        cv.rect(sx0, L["roads"]["top"][0], sx1 - sx0 + 1, L["roads"]["bottom"][1] - L["roads"]["top"][0] + 1, "ink2")
        pv = sx0 - 4 if sx0 < W // 2 else sx1 + 1
        cv.rect(pv, 76, 4, 124, "ink4"); cv.vline(pv if sx0 < W // 2 else pv + 3, 76, 124, "ink5")
        iv = sx1 + 1 if sx0 < W // 2 else sx0 - 1
        cv.vline(iv, 76, 124, "ink3")
    # centre dashes
    for y0, y1 in L["roads"].values():
        for xx in range(x0 + 6, x1 - 4, 8):
            if not (L["side"][0][0] - 2 <= xx <= L["side"][0][1] + 2 or L["side"][1][0] - 2 <= xx <= L["side"][1][1] + 2):
                cv.hline(xx, (y0 + y1) // 2, 3, "ink4")
    for sx0, sx1 in L["side"]:
        for y in range(82, 196, 8):
            cv.vline((sx0 + sx1) // 2, y, 3, "ink4")


def render_b2():
    L = bo.layout_b()
    cv = Canvas(W, H, "ink1")
    ground_b(cv, L)
    # lot props first (behind/below buildings)
    stops = []
    doors = {}
    order = sorted(range(14), key=lambda r: L["slots"][r][1])   # back rows first
    for ring in order:
        x, g, side = L["slots"][ring]
        bid = bo.BUILDINGS[ring][0]
        if side in ("left", "right"):   # cast shadow on the lot, down-right
            shadow_rect(cv, x + 44 if side == "left" else x + 44, g - 2, 3, 8)
        doors[ring] = E_PAINTERS[bid](cv, x, g)
    for ring, (x, g, side) in enumerate(L["slots"]):
        if side in ("top", "bottom"):
            sx, sy = doors[ring], L["stop_y"][side]
        else:
            sx = sum(L["side"][0]) // 2 if side == "left" else sum(L["side"][1]) // 2
            sy = g + 2
        stops.append({"ring": ring, "id": bo.BUILDINGS[ring][0], "x": sx, "y": sy})
    # props on lots and in the corners
    for (x, g, side) in L["slots"]:   # hedges in the outer gaps of the side lots
        if side == "left":
            ak.hedge(cv, 3, g - 4, 7, 4)
        elif side == "right":
            ak.hedge(cv, 373, g - 4, 7, 4)
    rate_board(cv, 356, 132)
    bus_never(cv, 356, 207)
    ak.tree(cv, 24, 210, r=7, trunk=5, seed=24)
    cat(cv, 44, 198)
    trolley(cv, 214, 74)
    ak.deorphan(cv)
    return cv, stops, L


# ============================================================================== staging (UI)
TOKEN_COLS = [("neon4", "neon2"), ("cyan4", "cyan2"), ("gold6", "gold4"), ("green2", "green1"),
              ("coral3", "coral1"), ("stone4", "stone2")]


def plate_px(cv, x, y):
    cv.ellipse(x + .5, y + .5, 5.5, 2.6, "ink0")
    cv.ellipse(x + .5, y + .5, 4.6, 1.8, "gold5")
    cv.hline(x - 3, y - 1, 7, "gold7"); cv.px(x, y, "gold6")


def token_px(cv, x, y, hi, lo):
    shape = ["..ooo..", ".oaabo.", ".oabbo.", "..obo..", ".oaabo.", "oaaabbo", "oaabbbo", "ooooooo"]
    for j, row in enumerate(shape):
        for i, ch in enumerate(row):
            if ch != ".":
                cv.px(x - 3 + i, y - 7 + j, {"o": "ink0", "a": hi, "b": lo}[ch])


def stage(plate: Canvas, L, stops, moving=(319, 150)) -> Canvas:
    cv = plate.copy()
    for s in stops:
        plate_px(cv, s["x"], s["y"])
    spots = [(stops[0]["x"], stops[0]["y"]), (stops[3]["x"] - 4, stops[3]["y"]), (stops[3]["x"] + 4, stops[3]["y"]),
             (stops[9]["x"], stops[9]["y"]), (stops[12]["x"], stops[12]["y"]), moving]
    for (x, y), (hi, lo) in zip(spots, TOKEN_COLS):
        token_px(cv, x, y + 1, hi, lo)
    cv.rect(0, 0, W, 11, "ink0"); cv.hline(0, 10, W, "gold2")
    cv.text("PLAYER 2", 3, 2, "neon4", "ink1", "F7")
    cv.text("$420", 222, 2, "green2", "ink1", "F7")
    cv.text("14 HRS", 262, 2, "cyan4", "ink1", "F7")
    cv.text("VIBES OK", 318, 2, "stone3", "ink1", "F7")
    x0, y0, x1, y1 = L["panel"]
    cv.rect(x0 - 1, y0 - 1, x1 - x0 + 3, y1 - y0 + 3, "ink0")
    cv.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, "ink1")
    cv.box(x0, y0, x1 - x0 + 1, y1 - y0 + 1, "gold4")
    cv.box(x0 + 1, y0 + 1, x1 - x0 - 1, y1 - y0 - 1, "gold1")
    for (cx, cy) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
        cv.rect(cx - 1, cy - 1, 3, 3, "gold6")
    cv.text("WEEK 3 OF 16", x0 + 6, y0 + 5, "gold6", "ink0", "F7")
    cv.text("PLAYER 2 PLANS", x0 + 120, y0 + 5, "neon4", "ink0", "F7")
    cv.text("HOURS", x0 + 6, y0 + 19, "stone3", "ink0", "F5")
    bx = x0 + 30
    cv.rect(bx, y0 + 18, 150, 7, "ink0")
    cv.rect(bx + 1, y0 + 19, 148, 5, "ink2")
    cv.rect(bx + 1, y0 + 19, 112, 5, "cyan2"); cv.hline(bx + 1, y0 + 19, 112, "cyan4")
    cv.text("46/60", bx + 156, y0 + 19, "cyan4", "ink0", "F5")
    cv.text("TURN", x0 + 6, y0 + 33, "stone3", "ink0", "F5")
    for i, (hi, lo) in enumerate(TOKEN_COLS):
        tx = x0 + 34 + i * 16
        cv.rect(tx - 5, y0 + 29, 13, 13, "gold4" if i == 1 else "ink2")
        cv.rect(tx - 4, y0 + 30, 11, 11, "ink1")
        token_px(cv, tx + 1, y0 + 39, hi, lo)
    cv.text("GOALS 2/3", x0 + 140, y0 + 33, "green2", "ink0", "F5")
    cv.hline(x0 + 4, y0 + 46, x1 - x0 - 7, "gold1")
    cv.text("HEADLINE", x0 + 6, y0 + 50, "coral3", "ink0", "F5")
    cv.text("RENT UP 9 PERCENT. AGAIN.", x0 + 42, y0 + 50, "stone4", "ink0", "F5")
    cv.text("CHIP: WALK FAST, HUSTLER.", x0 + 6, y0 + 58, "neon5", "ink0", "F5")
    ak.deorphan(cv)
    return cv


def save_set(cv, stops, L, key):
    import json
    cv.save(OUT / f"board-{key}-final.png")
    (OUT / f"board-{key}-stops.json").write_text(json.dumps(
        {"note": f"Board {key.upper()} stops in clockwise ring order; x,y = token foot point (door of each building).",
         "stops": stops, "corners": [{"x": x, "y": y} for x, y in L["corners"]]}, indent=1) + "\n")
    st = stage(cv, L, stops)
    st.save(OUT / f"board-{key}-staged.png")
    upscale(OUT / f"board-{key}-staged.png", 3, OUT / f"board-{key}-staged@3x.png")
    return st


def main(which=("b2", "q", "sheet")):
    out = {}
    if "b2" in which:
        cv, stops, L = render_b2()
        out["b2"] = save_set(cv, stops, L, "b2")
        print("b2 ok")
    if "q" in which:
        import board_ring_q as bq
        cv, stops, L = bq.render_q()
        out["q"] = save_set(cv, stops, L, "q")
        print("q ok")
    if "sheet" in which and len(out) == 2:
        sheet(out["b2"], out["q"])
        print("sheet ok")


def sheet(b2: Canvas, q: Canvas):
    """art/sheets/board-ring@3x.png: B2 (front elevation) beside Q (board map), both staged, 3x."""
    k, pad, head = 3, 24, 36
    a, b = upscale(b2.image(), k), upscale(q.image(), k)
    bg = tuple(int(c) for c in __import__("scene").RGB[ci("ink1")])
    im = Image.new("RGB", (a.width * 2 + pad * 3, a.height + head + pad), bg)
    im.paste(a.convert("RGB"), (pad, head)); im.paste(b.convert("RGB"), (a.width + pad * 2, head))
    lab = Canvas(im.width // k + 1, head // k, None)
    lab.text("B2  FRONT ELEVATION (FLATS ON A PLAN)", pad // k, 3, "gold6", "ink0", "F7")
    lab.text("Q  BOARD MAP (3/4 TOP-DOWN, ONE ANGLE)", (a.width + pad * 2) // k, 3, "gold6", "ink0", "F7")
    li = upscale(lab.image(), k)
    im.paste(li, (0, 0), li)
    SHEETS.mkdir(parents=True, exist_ok=True)
    im.save(SHEETS / "board-ring@3x.png", optimize=True)


if __name__ == "__main__":
    main(tuple(sys.argv[1:]) or ("b2", "q", "sheet"))
