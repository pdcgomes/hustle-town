#!/usr/bin/env python3
"""board_ring_q.py: layout Q, the board ring in the board-map (3/4 top-down) projection.

One fixed high camera for the whole board: every building is a box facing south, drawn as its roof at
full plan depth plus a squashed south facade (QMOD in blockout.py: 15 px ground storey, 6 px per upper
storey). No side walls, no vanishing point; ground (roads, pavements, plaza, grass) in plan, 1:1, the
same as layout B. Props on roofs and lots use the same angle: top face plus front sliver; signs are
frontal planes. Shadows fall 3 px down-right, one step darker, solid.

Rendered through board_ring.py (staging, sheet): python3 tools/art/board_ring.py
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import blockout as bo  # noqa: E402
import fonts  # noqa: E402
from board_ring import (W, H, bouncer, bus_never, cat, commit, gap_x, grass, layer, rate_board,  # noqa: E402
                        sign5, trolley)
from scene import Canvas, ci, shift  # noqa: E402

Q = bo.QMOD


# ============================================================================== kit
def roof_flat(L, b, base, rim, rim_hi, rim_lo, inner=1):
    """Flat roof with a parapet rim (lit top/left, shaded bottom/right)."""
    x0, x1, y0, y1 = b["x0"], b["x1"], b["roof_top"], b["face_top"] - 1
    L.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, rim)
    L.rect(x0 + 1 + inner, y0 + 1 + inner, x1 - x0 - 1 - 2 * inner, y1 - y0 - 1 - 2 * inner, base)
    L.hline(x0, y0, x1 - x0 + 1, rim_hi); L.vline(x0, y0, y1 - y0 + 1, rim_hi)
    L.vline(x1, y0, y1 - y0 + 1, rim_lo); L.hline(x0, y1, x1 - x0 + 1, rim_lo)
    # inner lip: shade the parapet's inner face on the top/left (cast inward)
    L.hline(x0 + 1 + inner, y0 + 1 + inner, x1 - x0 - 1 - 2 * inner, shift(ci(base), -1))
    L.vline(x0 + 1 + inner, y0 + 1 + inner, y1 - y0 - 1 - 2 * inner, shift(ci(base), -1))


def roof_gable(L, b, tones_, over=2, ridge_at=0.42, shingle=True):
    """Ridge east-west: north slope (lit) above the ridge, south slope (base) below it, eaves overhang."""
    sh, base, li = tones_
    x0, x1, y0, y1 = b["x0"] - over, b["x1"] + over, b["roof_top"], b["face_top"] - 1
    ry = y0 + int((y1 - y0) * ridge_at)
    L.rect(x0, y0, x1 - x0 + 1, ry - y0, li)
    L.rect(x0, ry, x1 - x0 + 1, y1 - ry + 1, base)
    L.hline(x0, ry, x1 - x0 + 1, shift(ci(li), 1))
    if shingle:
        for y in range(ry + 2, y1, 3):
            L.hline(x0, y, x1 - x0 + 1, sh)
            for x in range(x0 + (y % 2) * 2, x1, 5):
                L.px(x, y - 1, sh)
        for y in range(y0 + 2, ry, 3):
            L.hline(x0, y, x1 - x0 + 1, base)
    L.hline(x0, y1, x1 - x0 + 1, sh)
    L.vline(x1, y0, y1 - y0 + 1, sh)


def roof_hip(L, b, tones_, over=1):
    """Hip roof: like the gable, plus a lit hip on the left and a shaded hip on the right."""
    roof_gable(L, b, tones_, over, ridge_at=0.45)
    sh, base, li = tones_
    x0, x1, y0, y1 = b["x0"] - over, b["x1"] + over, b["roof_top"], b["face_top"] - 1
    d = y1 - y0
    L.poly([(x0, y0), (x0 + d, y0 + d // 2), (x0, y1)], li)
    L.poly([(x1, y0), (x1 - d, y0 + d // 2), (x1, y1)], sh)
    L.line(x0, y0, x0 + d, y0 + d // 2, shift(ci(li), 1)); L.line(x0 + d, y0 + d // 2, x0, y1, shift(ci(li), 1))


def face(L, b, mat, tones_, seed=1):
    """South facade sliver: material, lit top under the eave line, shaded right column."""
    sh, base, li = tones_
    x0, x1, y0, g = b["x0"], b["x1"], b["face_top"], b["g"]
    w, h = x1 - x0 + 1, g - y0
    if mat == "brick":
        ak.bricks(L, x0, y0, w, h, base, sh, li, bw=6, bh=3, seed=seed)
    elif mat == "clap":
        ak.clapboard(L, x0, y0, w, h, base, sh, li, step=3)
    elif mat == "conc":
        ak.concrete(L, x0, y0, w, h, base, sh, li, pw=11, ph=6, seed=seed)
    elif mat == "corr":
        L.rect(x0, y0, w, h, base)
        for i in range(x0, x1 + 1, 3):
            L.vline(i, y0, h, sh)
    elif mat == "plank":
        L.rect(x0, y0, w, h, base)
        for i in range(x0, x1 + 1, 4):
            L.vline(i, y0, h, sh); L.vline(i + 1, y0, h, li)
    else:
        L.rect(x0, y0, w, h, base)
    L.hline(x0, y0, w, "ink0")              # eave line: roof edge over the facade
    L.hline(x0, y0 + 1, w, sh)              # shadow under the eave
    L.vline(x1, y0 + 1, h - 1, sh)


def qwin(L, x, y, kind="lit", w=3, h=3, frame="ink1"):
    L.rect(x - 1, y - 1, w + 2, h + 2, frame)
    if kind == "lit":
        L.rect(x, y, w, h, "gold6"); L.hline(x, y, w, "gold5")
    elif kind == "tv":
        L.rect(x, y, w, h, "cyan3"); L.hline(x, y, w, "cyan2")
    elif kind == "neon":
        L.rect(x, y, w, h, "neon3"); L.hline(x, y, w, "neon2")
    elif kind == "blind":
        L.rect(x, y, w, h, "gold4"); L.hline(x, y + 1, w, "gold3")
    else:
        L.rect(x, y, w, h, "cyan1"); L.px(x, y, "cyan2")


def win_row(L, b, k, kinds, w=3, h=3, frame="ink1", xs=None):
    """Windows on upper storey k (0 = top storey shown on the sliver)."""
    y = b["face_top"] + 2 + Q["storey"] * k
    x0, x1 = b["x0"], b["x1"]
    if xs is None:
        n = len(kinds)
        gap = (x1 - x0 + 1 - n * w) / (n + 1)
        xs = [round(x0 + gap * (i + 1) + w * i) for i in range(n)]
    for x, kd in zip(xs, kinds):
        qwin(L, x, y, kd, w, h, frame)
    return y


def sign_y(b):
    return b["g"] - Q["door"][1] - Q["sign_h"]


def qsign(L, b, txt, bg, col, cx=None, w=None):
    """The building's one sign, on the sign band right above the door."""
    cx = b["door_x"] if cx is None else cx
    return sign5(L, cx, sign_y(b), txt, bg, col, w=w, outline=False)


def qdoor(L, x, g, tones_=("gold1", "gold2", "gold3"), w=5, h=7, glass=False):
    sh, base, li = tones_
    L.rect(x - 1, g - h - 1, w + 2, h + 1, "ink0")
    L.rect(x, g - h, w, h, base); L.vline(x, g - h, h, li); L.vline(x + w - 1, g - h, h, sh)
    if glass:
        L.rect(x + 1, g - h + 1, w - 2, 3, "gold6")
    else:
        L.px(x + w - 2, g - h // 2 - 1, "gold6")


def shopwin(L, x0, x1, g, kind="lit"):
    if x1 - x0 < 3:
        return
    L.rect(x0 - 1, g - 7, x1 - x0 + 3, 6, "ink0")
    if kind == "lit":
        L.rect(x0, g - 6, x1 - x0 + 1, 4, "gold6"); L.hline(x0, g - 6, x1 - x0 + 1, "gold5")
    else:
        L.rect(x0, g - 6, x1 - x0 + 1, 4, "cyan1"); L.hline(x0, g - 6, x1 - x0 + 1, "cyan2")


def ground_floor(L, b, kinds=("lit", "lit"), door=("gold1", "gold2", "gold3"), glass=False):
    dx = b["door_x"] - 2
    g = b["g"]
    qdoor(L, dx, g, door, glass=glass)
    shopwin(L, b["x0"] + 3, dx - 4, g, kinds[0])
    shopwin(L, dx + 8, b["x1"] - 3, g, kinds[1])


def box_prop(cv, x, y, w, d, h, top, front, outline=True):
    """A small box prop on a roof or lot at the board-map angle: top face (d rows) over a front face
    (h rows), feet on row y + d + h - 1. Lit top edge, shaded right column, ink0 outline."""
    if outline:
        cv.rect(x - 1, y - 1, w + 2, d + h + 2, "ink0")
    cv.rect(x, y, w, d, top); cv.hline(x, y, w, shift(ci(top), 1))
    cv.rect(x, y + d, w, h, front); cv.vline(x + w - 1, y, d + h, shift(ci(front), -1))


def cast(cv, b, extra_top=0):
    """Building shadow on the ground: down-right, 3 px, one step darker."""
    s = Q["shadow"]
    m = np.zeros((H, W), bool)
    m[b["roof_top"] - extra_top + s:b["g"] + s, b["x0"] + s:b["x1"] + 1 + s] = True
    m[b["roof_top"] - extra_top:b["g"], b["x0"] - 2:b["x1"] + 3] = False
    ys, xs = np.nonzero(m)
    for y, x in zip(ys.tolist(), xs.tolist()):
        c = cv.get(x, y)
        if c >= 0:
            cv.b[y, x] = shift(c, -1)


def ellipse_shadow(cv, cx, cy, rx, ry):
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            if ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1:
                c = cv.get(x, y)
                if c >= 0:
                    cv.b[y, x] = shift(c, -1)


# ============================================================================== buildings
def q_moms(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    roof_gable(L, b, ("coral0", "coral1", "coral2"))
    face(L, b, "clap", ("cyan1", "cyan2", "cyan3"))
    # upstairs: Mum waiting up behind lace curtains; TV glow
    L.rect(x0 + 3, ft + 2, 9, 5, "ink1"); L.rect(x0 + 4, ft + 3, 7, 3, "gold6"); L.hline(x0 + 4, ft + 3, 7, "stone3")
    L.rect(x0 + 6, ft + 4, 3, 2, "gold3"); L.px(x0 + 7, ft + 3, "gold3")
    qwin(L, x1 - 8, ft + 3, "tv", w=4)
    qsign(L, b, "MUM'S", "stone3", "ink1", cx=x0 + 11, w=21)
    qdoor(L, x1 - 9, g, ("coral0", "coral1", "coral2"))
    L.px(x1 - 11, g - 5, "gold7")
    # THE BASEMENT: half window at the foot, RGB glow + CEO card
    L.rect(x0 + 1, g - 7, 20, 7, "ink0")
    L.rect(x0 + 2, g - 6, 4, 5, "neon3"); L.vline(x0 + 2, g - 6, 5, "cyan4"); L.vline(x0 + 5, g - 6, 5, "green2")
    L.rect(x0 + 6, g - 6, 14, 5, "stone3")
    L.text("CEO", x0 + 8, g - 6, "coral1", None)
    # chimney on the roof (top + front sliver)
    L.rect(x1 - 9, rt - 3, 5, 3, "coral0"); L.hline(x1 - 9, rt - 3, 5, "stone2")
    L.rect(x1 - 9, rt, 5, 4, "coral1"); L.vline(x1 - 5, rt, 4, "coral0"); L.rect(x1 - 8, rt - 3, 3, 1, "ink1")
    commit(cv, L)
    cv.pool(x0 + 5, g + 1, 8, 2, "neon", 1, core=0.3)
    # satellite dish on the roof
    cv.stamp(x0 + 4, rt + 2, [".KKK.", "KsssK", "KsssK", ".KKk."], {"K": "ink0", "s": "stone3", "k": "ink2"})
    for (sx, sy, c) in ((x1 - 7, rt - 6, "ink5"), (x1 - 6, rt - 7, "ink5"), (x1 - 8, rt - 10, "ink6"), (x1 - 7, rt - 11, "ink6")):
        cv.px(sx, sy, c)
    # pizza boxes by the basement window
    for k in range(3):
        cv.rect(x1 + 3, g - 2 - 2 * k, 6, 2, "tan4" if k % 2 else "tan3"); cv.hline(x1 + 3, g - 1 - 2 * k, 6, "tan1")
    cv.box(x1 + 2, g - 7, 8, 7, "ink0")
    # washing line across the side yard: heart boxers and a bra (batch 1)
    px0, px1, ly = x0 - 22, x0 - 3, rt + 8
    for px_ in (px0, px1):
        cv.vline(px_, ly, 12, "gold2"); cv.px(px_, ly - 1, "gold4")
        ellipse_shadow(cv, px_ + 2, ly + 12, 2, 1)
    cv.hline(px0, ly + 1, px1 - px0, "stone1")
    cv.stamp(px0 + 2, ly + 2, ["KKKKKKK", "KppppPK", "KphpppK", "KpppppK", "KppKppK", "KKK.KKK"],
             {"K": "ink0", "p": "neon3", "P": "neon5", "h": "stone4"})
    cv.stamp(px0 + 10, ly + 2, ["K.....K", "KK...KK", "KwK.KwK", "KwwKwwK", ".KK.KK."], {"K": "ink0", "w": "stone3"})


def burger_q(cv, cx, bottom):
    import town
    ellipse_shadow(cv, cx + 3, bottom - 1, 15, 4)
    town.burger(cv, cx, bottom - 24)


def q_bunker(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    # thick concrete slab, camo-painted
    L.rect(x0, rt, x1 - x0 + 1, ft - rt, "green0")
    for y in range(rt, ft):
        for x in range(x0, x1 + 1):
            h = ak.h32(x // 4, y // 3, 11) % 7
            if h == 0:
                L.px(x, y, "green1")
            elif h == 1:
                L.px(x, y, "ink3")
    L.hline(x0, rt, x1 - x0 + 1, "stone2"); L.vline(x0, rt, ft - rt, "stone2")
    L.vline(x1, rt, ft - rt, "stone0"); L.hline(x0, ft - 1, x1 - x0 + 1, "stone0")
    # vent periscope
    L.rect(x0 + 4, rt + 3, 3, 3, "stone1"); L.hline(x0 + 4, rt + 3, 3, "stone3")
    face(L, b, "conc", ("ink3", "green0", "green1"), seed=4)
    qsign(L, b, "BUNKER", "stone3", "ink1")
    # firing slit = drive-thru, fryer glow
    L.rect(x0 + 3, g - 6, 13, 3, "ink0"); L.hline(x0 + 4, g - 5, 11, "gold5"); L.px(x0 + 6, g - 5, "gold7")
    L.rect(x1 - 15, g - 6, 13, 3, "ink0"); L.hline(x1 - 14, g - 5, 11, "gold4")
    qdoor(L, b["door_x"] - 2, g, ("ink2", "ink3", "ink4"))
    commit(cv, L)
    burger_q(cv, (x0 + x1) // 2, rt + 17)
    # sandbags on the pavement: two short walls
    for sx0 in (x0 + 1, x1 - 12):
        for k in range(3):
            bx = sx0 + k * 4
            cv.rect(bx, g + 0, 5, 3, "ink0"); cv.rect(bx + 1, g + 0, 3, 2, "tan3"); cv.hline(bx + 1, g, 3, "tan4")


def q_megamart(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    roof_flat(L, b, "stone1", "coral1", "coral2", "coral0")
    for y in range(rt + 3, ft - 2, 2):   # membrane seams
        L.hline(x0 + 3, y, x1 - x0 - 5, "stone0")
    # skylight strip
    L.rect(x0 + 4, rt + 4, 16, 3, "cyan2"); L.hline(x0 + 4, rt + 4, 16, "cyan4"); L.box(x0 + 3, rt + 3, 18, 5, "ink1")
    face(L, b, "corr", ("stone0", "stone1", "stone2"))
    # 25 HRS across the upper storey (batch 1: open 25 hours a day)
    L.rect(x0 + 10, ft + 1, 25, 6, "gold6"); L.hline(x0 + 10, ft + 1, 25, "gold7"); L.hline(x0 + 10, ft + 6, 25, "gold4")
    L.text_c("25 HRS", (x0 + x1) // 2 + 1, ft + 1, "ink1", None, "F5")
    qsign(L, b, "MEGAMART", "coral1", "stone4")
    # glass sliding doors: fluorescent aisles
    cx = b["door_x"]
    L.rect(cx - 6, g - 8, 13, 8, "ink0"); L.rect(cx - 5, g - 7, 11, 7, "stone3")
    for k, sx in enumerate(range(cx - 4, cx + 6, 3)):
        L.rect(sx, g - 5, 2, 5, ("coral2", "green1", "cyan3", "gold5")[k % 4])
    L.vline(cx, g - 7, 7, "ink1")
    shopwin(L, x0 + 3, cx - 10, g, "dark")
    L.rect(x1 - 12, g - 7, 9, 6, "ink0"); L.rect(x1 - 11, g - 6, 7, 4, "coral3")
    L.text_c("%", x1 - 7, g - 6, "stone4", None, "F5")
    for i in range(x0 + 5, cx - 10, 2):
        L.rect(i, g - 4, 1, 2, "stone4")
    commit(cv, L)
    # AC units on the roof
    for ax in (x0 + 25, x0 + 34):
        box_prop(cv, ax, rt + 4, 6, 3, 3, "stone2", "stone1")
        cv.rect(ax + 1, rt + 4, 4, 2, "ink3")
    # pylon sign with the logo, standing at the front-right corner
    cv.rect(x1 + 1, ft - 12, 2, 12 + (g - ft), "stone0")
    ak.panel(cv, x1 - 4, ft - 22, 10, 9, ("coral1", "coral2", "coral3"))
    cv.text_c("M", x1 + 1, ft - 20, "stone4", "coral0", "F5")
    # trolley corral on the pavement
    cv.hline(x0 + 2, g + 1, 8, "stone2"); cv.vline(x0 + 2, g - 1, 3, "stone2"); cv.vline(x0 + 9, g - 1, 3, "stone2")


def q_pawn(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    roof_flat(L, b, "ink4", "gold3", "gold4", "gold1")
    L.rect(x0 + 5, rt + 4, 5, 4, "ink3"); L.hline(x0 + 5, rt + 4, 5, "ink5")    # roof hatch
    face(L, b, "brick", ("gold1", "gold2", "gold3"), seed=31)
    # cornice under the eave
    L.hline(x0, ft + 1, x1 - x0 + 1, "stone2")
    # floor 3: sash windows, one with a green neon $
    win_row(L, b, 0, ["blind", "lit", "dark"], w=4)
    y3 = b["face_top"] + 2
    L.rect(x1 - 9, y3 - 1, 6, 5, "ink0"); L.rect(x1 - 8, y3, 4, 3, "ink1")
    L.px(x1 - 7, y3, "green2"); L.px(x1 - 6, y3 + 1, "green2"); L.px(x1 - 5, y3 + 2, "green2"); L.vline(x1 - 6, y3 - 1, 5, "green3")
    # floor 2: stacked TVs
    y2 = b["face_top"] + 2 + Q["storey"]
    L.rect(x0 + 3, y2 - 1, x1 - x0 - 5, 5, "ink0")
    for k in range(5):
        L.rect(x0 + 4 + k * 6, y2, 5, 3, "cyan2" if k % 2 else "cyan3")
    qsign(L, b, "PAWN", "green1", "gold7", w=x1 - x0 - 6)
    # barred shop window: guitar with a $40 tag; door
    L.rect(x0 + 2, g - 7, 17, 7, "ink0"); L.rect(x0 + 3, g - 6, 15, 5, "gold5")
    L.ellipse(x0 + 7.5, g - 2.5, 2.4, 1.8, "gold2"); L.vline(x0 + 8, g - 6, 3, "gold1")
    L.rect(x0 + 12, g - 5, 4, 2, "stone4")
    for i in range(x0 + 4, x0 + 18, 3):
        L.vline(i, g - 6, 5, "ink2")
    qdoor(L, x1 - 9, g, ("gold0", "gold1", "gold3"))
    commit(cv, L)
    # three gold balls on a bracket off the right corner
    cv.hline(x1 + 1, ft + 4, 5, "ink0"); cv.vline(x1 + 5, ft + 4, 3, "ink0")
    for (dx, dy) in ((5, 8), (3, 11), (7, 11)):
        cv.ellipse(x1 + dx + .5, ft + dy + .5, 1.8, 1.8, "ink0")
    for (dx, dy) in ((5, 8), (3, 11), (7, 11)):
        cv.ellipse(x1 + dx + .5, ft + dy + .5, 1.1, 1.1, "gold6"); cv.px(x1 + dx, ft + dy, "gold7")
    # rooftop water tank (round thing = ellipse top + front sliver)
    tx = x1 - 10
    cv.ellipse(tx + .5, rt + 4, 5, 2.6, "ink0"); cv.rect(tx - 4, rt + 4, 10, 5, "ink0")
    cv.rect(tx - 3, rt + 4, 8, 4, "gold1"); cv.ellipse(tx + .5, rt + 4, 4, 1.8, "gold3"); cv.vline(tx + 4, rt + 4, 4, "gold0")


def q_crypto(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    # striped awning roof (stripes run down-slope, north to south)
    for i in range(x0 - 2, x1 + 3):
        L.vline(i, rt, ft - rt + 2, "cyan3" if ((i - x0) // 3) % 2 else "stone3")
    L.hline(x0 - 2, rt, x1 - x0 + 5, "cyan4")
    L.hline(x0 - 2, ft + 1, x1 - x0 + 5, "cyan1")
    face(L, b, "plain", ("ink3", "ink4", "ink5"))
    L.hline(x0, ft + 2, x1 - x0 + 1, "ink3")
    qsign(L, b, "CRYPTO", "ink1", "cyan4")
    # ticker and hatch
    L.rect(x0 + 1, g - 7, 15, 7, "ink0"); L.rect(x0 + 2, g - 6, 13, 5, "ink1")
    L.text("-99%", x0 + 2, g - 6, "coral3", None, "F5")
    L.rect(x1 - 7, g - 7, 6, 6, "gold5"); L.hline(x1 - 6, g - 5, 4, "ink0"); L.px(x1 - 4, g - 5, "cyan4")
    commit(cv, L)
    # the chart sign: green climb off the roof into the air, coral crash into the bin
    pts = [(x1 - 3, rt + 2), (x1 + 1, rt - 7), (x1 + 4, rt - 4), (x1 + 8, rt - 22)]
    for a, c in zip(pts, pts[1:]):
        cv.line(*a, *c, "green2"); cv.line(a[0] + 1, a[1], c[0] + 1, c[1], "green1")
    crash = [(x1 + 8, rt - 22), (x1 + 10, g - 14), (x1 + 10, g - 7)]
    for a, c in zip(crash, crash[1:]):
        cv.line(*a, *c, "coral3"); cv.line(a[0] + 1, a[1], c[0] + 1, c[1], "coral1")
    # bin: open top (ellipse) + front sliver
    bx = x1 + 6
    ellipse_shadow(cv, bx + 7, g + 1, 4, 1.5)
    cv.rect(bx, g - 6, 9, 6, "ink0"); cv.rect(bx + 1, g - 5, 7, 5, "stone0"); cv.vline(bx + 1, g - 5, 5, "stone1")
    cv.ellipse(bx + 4.5, g - 6, 5, 2, "ink0"); cv.ellipse(bx + 4.5, g - 6, 3.6, 1.2, "ink2")
    cv.stamp(bx + 3, g - 8, [".c.", "ccc"], {"c": "coral3"})


def q_bank(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    cx = (x0 + x1) // 2
    # temple roof, ridge north-south: lit west slope, shaded east slope
    L.rect(x0 - 2, rt, cx - x0 + 2, ft - rt, "stone3"); L.rect(cx, rt, x1 - cx + 3, ft - rt, "stone2")
    L.vline(cx, rt, ft - rt, "stone4")
    for y in range(rt + 2, ft, 3):
        L.hline(x0 - 2, y, cx - x0 + 2, "stone2"); L.hline(cx + 1, y, x1 - cx + 2, "stone1")
    L.vline(x1 + 2, rt, ft - rt, "stone1")
    # pediment: frontal triangle on the front edge, frowning coin in the tympanum
    L.poly([(x0 - 2, ft), (x1 + 2, ft), (cx, ft - 8)], "stone3")
    L.line(x0 - 2, ft, cx, ft - 8, "stone4"); L.line(cx + 1, ft - 7, x1 + 2, ft, "stone2")
    L.ellipse(cx + .5, ft - 2.5, 2.8, 2.4, "gold4"); L.ellipse(cx + .5, ft - 2.5, 2, 1.6, "gold6")
    L.px(cx - 1, ft - 2, "gold2"); L.px(cx + 2, ft - 2, "gold2"); L.hline(cx, ft - 1, 2, "gold2")
    # entablature (the sign) + columns + bronze doors + steps
    L.rect(x0 - 1, ft, x1 - x0 + 3, 8, "stone3"); L.hline(x0 - 1, ft, x1 - x0 + 3, "ink0")
    L.hline(x0 - 1, ft + 1, x1 - x0 + 3, "stone4"); L.hline(x0 - 1, ft + 7, x1 - x0 + 3, "stone1")
    L.text_c("BANK", cx + 1, ft + 2, "ink2", None, "F5")
    L.rect(x0, ft + 8, x1 - x0 + 1, g - ft - 10, "ink4")
    for colx in range(x0 + 1, x1 - 1, 7):
        L.rect(colx, ft + 8, 4, g - ft - 10, "stone3"); L.vline(colx, ft + 8, g - ft - 10, "stone4")
        L.vline(colx + 3, ft + 8, g - ft - 10, "stone2")
    qdoor(L, cx - 2, g - 2, ("gold2", "gold3", "gold4"), w=6, h=8)
    L.rect(x0 - 2, g - 2, x1 - x0 + 5, 2, "stone2"); L.hline(x0 - 2, g - 2, x1 - x0 + 5, "stone3")
    commit(cv, L)
    # a small gold dome on the roof
    cv.ellipse(cx + 6.5, rt + 6, 4, 3, "ink0"); cv.ellipse(cx + 6.5, rt + 6, 3, 2, "gold5"); cv.px(cx + 5, rt + 5, "gold7")


def q_poly(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    cx = (x0 + x1) // 2
    roof_hip(L, b, ("ink2", "ink3", "ink4"))
    face(L, b, "brick", ("coral0", "coral1", "coral2"), seed=7)
    # arched windows, warm
    for wx in (x0 + 3, x0 + 10, x1 - 13, x1 - 6):
        L.rect(wx - 1, ft + 2, 5, 5, "ink0"); L.rect(wx, ft + 3, 3, 3, "gold6"); L.px(wx - 1, ft + 2, "coral1"); L.px(wx + 3, ft + 2, "coral1")
    qsign(L, b, "POLYTECH*", "ink2", "stone4", cx=cx + 1)
    qdoor(L, cx - 2, g, ("ink2", "ink3", "ink4"))
    shopwin(L, x0 + 3, cx - 6, g); shopwin(L, cx + 6, x1 - 3, g)
    # clock tower at the front: pyramid roof seen from above + front face with the clock
    tx0, tx1, ty = cx - 5, cx + 5, ft - 14
    L.rect(tx0, ty + 6, 11, 8, "coral1"); L.vline(tx0, ty + 6, 8, "coral2"); L.vline(tx1, ty + 6, 8, "coral0")
    L.hline(tx0, ty + 6, 11, "ink0")
    L.poly([(tx0 - 1, ty + 6), (tx1 + 1, ty + 6), (cx, ty)], "ink3")
    L.poly([(tx0 - 1, ty + 6), (cx, ty), (cx, ty + 6)], "ink4")
    L.ellipse(cx + .5, ty + 10.5, 2.8, 2.8, "ink0"); L.ellipse(cx + .5, ty + 10.5, 2, 2, "stone4")
    L.hline(cx - 1, ty + 12, 3, "ink1")   # the hands have fallen to the bottom of the face
    L.vline(cx, ty - 4, 4, "ink1"); L.stamp(cx + 1, ty - 4, ["cc.", "ccc", "c.."], {"c": "neon3"})
    commit(cv, L)


def rain_q(cv, x, y, roof_y):
    """The HQ's own rain cloud, hovering: shadow on the roof, rain only on the HQ (batch 1)."""
    ellipse_shadow(cv, x + 4, roof_y + 2, 12, 2.5)
    for k in range(8):
        rx = x - 9 + k * 3
        for j in range(2):
            yy = y + 5 + ((j * 5 + k * 3) % 7)
            if yy + 1 <= roof_y:
                cv.vline(rx, yy, 2, "cyan4" if k % 2 else "stone2")
    cv.ellipse(x - 5, y + 2, 5.5, 3.5, "ink0"); cv.ellipse(x + 3, y + 1, 7, 4.5, "ink0"); cv.ellipse(x + 10, y + 3, 4, 3, "ink0")
    cv.ellipse(x - 5, y + 2, 4.5, 2.5, "stone0"); cv.ellipse(x + 3, y + 1, 6, 3.5, "stone0"); cv.ellipse(x + 10, y + 3, 3, 2, "stone0")
    cv.ellipse(x - 5, y + 1, 3, 1.5, "stone1"); cv.ellipse(x + 2, y, 4, 1.8, "stone1")


def q_gig(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    # glass roof: panes in a grid
    L.rect(x0, rt, x1 - x0 + 1, ft - rt, "ink2")
    for y in range(rt + 1, ft - 1, 4):
        for x in range(x0 + 1, x1 - 1, 5):
            L.rect(x, y, 4, 3, "cyan1"); L.px(x, y, "cyan2")
    L.hline(x0, rt, x1 - x0 + 1, "cyan3"); L.vline(x1, rt, ft - rt, "ink1")
    face(L, b, "plain", ("ink1", "ink2", "ink3"))
    for k, gx in enumerate(range(x0 + 1, x1 - 2, 5)):   # curtain wall: lit desks
        lit = k % 3 == 1
        L.rect(gx, ft + 2, 4, 4, "gold5" if lit else "cyan1")
        if not lit:
            L.px(gx, ft + 2, "cyan2")
    # app logo with one star
    L.rect(x1 - 11, ft + 1, 9, 6, "ink0"); L.rect(x1 - 10, ft + 2, 7, 4, "neon3")
    L.stamp(x1 - 9, ft + 2, [".s.s.", "sssss", ".sss."], {"s": "stone4"})
    qsign(L, b, "GIG-O-MAT", "neon3", "stone4")
    ground_floor(L, b, ("dark", "lit"), ("ink1", "ink2", "ink3"), glass=True)
    commit(cv, L)
    cv.hline(x0 + 4, g, 9, "cyan1")   # puddle
    # rating plaque at the door: one star of five
    sx = x0 + 3
    for k in range(5):
        cv.px(sx + 2 * k, g - 9, "gold6" if k == 0 else "ink4")
    rain_q(cv, (x0 + x1) // 2 + 2, rt + 1, rt + 12)


def q_blocks(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    roof_flat(L, b, "stone0", "stone1", "stone2", "ink4")
    face(L, b, "conc", ("ink4", "stone0", "stone1"), seed=5)
    # every window tells on its flat
    win_row(L, b, 0, ["neon", "tv", "blind", "lit"], w=4)
    win_row(L, b, 1, ["lit", "dark", "tv", "lit"], w=4)
    y2 = b["face_top"] + 2 + Q["storey"]
    L.hline(x1 - 12, y2 + 3, 10, "stone2")   # balcony rail with washing
    L.stamp(x1 - 11, y2, ["nn.cc", "n..c."], {"n": "neon4", "c": "cyan4"})
    qsign(L, b, "BLOCKS", "ink2", "stone3")
    ground_floor(L, b, ("lit", "dark"), ("ink2", "ink3", "ink4"), glass=True)
    commit(cv, L)
    # satellite dishes on the roof, facing each other
    cv.stamp(x0 + 4, rt + 4, ["KKK.", "Kss.", "Kss.", "KKk."], {"K": "stone3", "s": "stone2", "k": "ink3"})
    cv.stamp(x1 - 7, rt + 4, [".KKK", ".ssK", ".ssK", ".kKK"], {"K": "stone3", "s": "stone2", "k": "ink3"})
    box_prop(cv, x0 + 15, rt + 3, 8, 3, 4, "stone1", "stone0")   # stair head
    # roof washing line
    cv.hline(x0 + 4, rt + 11, 20, "stone2")
    cv.stamp(x0 + 6, rt + 12, ["cc.nn.gg", "c..n..g."], {"c": "cyan3", "n": "neon4", "g": "gold6"})
    # dumped sofa with a FREE sign, on the pavement
    sx = x0 - 3
    box_prop(cv, sx, g - 1, 13, 2, 3, "coral1", "coral2")
    ak.panel(cv, sx + 1, g - 6, 17, 6, ("stone2", "stone3", "stone4"))
    cv.text("FREE", sx + 2, g - 5, "coral1", None)


def q_hovel(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    # mono-pitch corrugated roof falling to the front, ribs run down-slope; tarp and bricks
    for x in range(x0 - 2, x1 + 3):
        L.vline(x, rt + (x - x0) // 8, ft - rt - (x - x0) // 8 + 1, "stone1" if x % 2 else "stone0")
    L.hline(x0 - 2, ft + 1, x1 - x0 + 5, "stone0")
    L.rect(x0 + 8, rt + 3, 12, 8, "cyan2"); L.hline(x0 + 8, rt + 3, 12, "cyan3"); L.vline(x0 + 19, rt + 3, 8, "cyan1")
    for (bx, by) in ((x0 + 9, rt + 3), (x0 + 17, rt + 9), (x0 + 9, rt + 9)):
        L.rect(bx, by, 3, 2, "coral0"); L.px(bx, by, "coral2")
    face(L, b, "plank", ("gold0", "gold1", "gold2"))
    # crooked sign: the halves a pixel apart
    sw = fonts.text_width("HOVELS", "F5", 1) + 4
    sx, sy = x0 + 2, sign_y(b)
    L.rect(sx, sy, sw // 2, 7, "stone3"); L.hline(sx, sy, sw // 2, "stone4")
    L.rect(sx + sw // 2, sy - 1, sw - sw // 2, 7, "stone3"); L.hline(sx + sw // 2, sy - 1, sw - sw // 2, "stone4")
    L.text("HOV", sx + 2, sy + 1, "ink1", None); L.text("ELS", sx + 14, sy, "ink1", None)
    qdoor(L, x1 - 7, g, ("gold0", "gold1", "gold2"))
    # TOILET board on a post in the back yard, showing over the roof (batch 1)
    bx, by = x1 - 6, rt - 5
    cv.vline(bx + 13, by + 6, 6, "gold1"); cv.vline(bx + 14, by + 6, 6, "gold2")
    ak.panel(cv, bx, by, 26, 7, ("stone1", "stone3", "stone4"))
    e = cv.text("TO", bx + 2, by + 1, "coral1", None)
    cv.vline(e - 1, by + 1, 5, "cyan2")
    cv.text("LET", e + 1, by + 1, "coral1", None)
    commit(cv, L)
    cv.rect(x0 + 3, g - 3, 5, 3, "ink0"); cv.rect(x0 + 4, g - 3, 3, 2, "stone2"); cv.px(x0 + 5, g - 5, "cyan4")


def q_kombucha(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    # saw-tooth roof seen from above: bands of sloped roof (lit to the north) and glazed north lights
    L.rect(x0, rt, x1 - x0 + 1, ft - rt, "green1")
    for y in range(rt, ft, 6):
        L.hline(x0, y, x1 - x0 + 1, "cyan3"); L.hline(x0, y + 1, x1 - x0 + 1, "cyan2")
        L.hline(x0, y + 2, x1 - x0 + 1, "green2")
        L.hline(x0, y + 5, x1 - x0 + 1, "green0")
    L.vline(x1, rt, ft - rt, "green0")
    face(L, b, "brick", ("gold2", "gold3", "gold4"), seed=17)
    L.text("PIVOT", x0 + 2, ft + 2, "gold4", None, "F5")    # ghost sign
    L.rect(x0 + 24, ft + 2, 17, 5, "ink0"); L.rect(x0 + 25, ft + 3, 15, 3, "gold6")
    for k in range(3):
        L.vline(x0 + 29 + 5 * k, ft + 3, 3, "ink1")
    L.px(x0 + 26, ft + 4, "green1"); L.px(x0 + 27, ft + 3, "green1"); L.px(x0 + 27, ft + 4, "green1")
    qsign(L, b, "KOMBUCHA", "green2", "ink1")
    L.rect(x0 + 3, g - 7, 11, 7, "ink0"); L.rect(x0 + 4, g - 6, 9, 6, "gold5")
    for j in range(g - 6, g, 2):
        L.hline(x0 + 4, j, 9, "gold4")
    qdoor(L, x1 - 9, g, ("gold1", "gold2", "gold3"), glass=True)
    commit(cv, L)
    # string lights along the eave
    for k, sx in enumerate(range(x0 + 1, x1, 3)):
        cv.px(sx, ft + 1, ("gold7", "neon4", "cyan4")[k % 3])
    # PIVOT weathervane on the roof
    vx, vy = x1 - 8, rt - 1
    cv.vline(vx, vy, 10, "ink0"); cv.px(vx, vy - 1, "gold6")
    cv.stamp(vx - 6, vy + 1, ["..#..........", ".##..........", "#############", ".##.........."], {"#": "gold5"})
    ellipse_shadow(cv, vx + 2, vy + 10, 2, 1)
    # fixie without wheels
    fx = x1 - 2
    cv.line(fx - 1, g - 3, fx + 3, g - 3, "neon4"); cv.line(fx - 1, g - 3, fx + 1, g, "neon4"); cv.line(fx + 3, g - 3, fx + 1, g, "neon4")


def q_swole(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    cx = (x0 + x1) // 2
    roof_flat(L, b, "tan2", "tan3", "tan4", "tan1")
    cy = (rt + ft) // 2
    L.ellipse(cx + .5, cy + .5, 12, 5, "tan1")           # the sag
    L.ellipse(cx + .5, cy + .5, 8, 3, "ink3")
    for (a, c) in (((cx - 12, cy), (cx - 17, cy - 4)), ((cx + 12, cy), (cx + 18, cy + 3)), ((cx - 4, cy - 5), (cx - 7, cy - 8))):
        L.line(*a, *c, "tan1")
    face(L, b, "conc", ("tan2", "tan3", "tan4"), seed=9)
    L.rect(x0 + 3, ft + 2, 15, 5, "ink0"); L.rect(x0 + 4, ft + 3, 13, 3, "cyan1"); L.hline(x0 + 4, ft + 3, 13, "cyan2")
    L.rect(x1 - 17, ft + 2, 15, 5, "ink0"); L.rect(x1 - 16, ft + 3, 13, 3, "cyan1"); L.hline(x1 - 16, ft + 3, 13, "cyan2")
    L.stamp(x0 + 8, ft + 3, ["k.k", "kkk", ".k."], {"k": "brad2"}); L.stamp(x1 - 12, ft + 3, ["k.k", "kkk", ".k."], {"k": "cyan3"})
    _, _, tx = qsign(L, b, "SW LE", "ink1", "tan4")
    oy, ox = sign_y(b) + 3, gap_x(tx, "SW LE", "SW")
    L.ellipse(ox + .5, oy + .5, 2.4, 2.4, "stone2"); L.px(ox, oy, "ink1"); L.px(ox + 1, oy, "ink1")
    ground_floor(L, b, ("dark", "dark"), ("ink1", "ink2", "ink3"), glass=True)
    commit(cv, L)
    # the dumbbell, lying in the sag: bar plus two plates on edge (ellipses at the board angle)
    ellipse_shadow(cv, cx + 3, cy + 3, 15, 3)
    cv.rect(cx - 12, cy - 2, 25, 3, "ink0"); cv.rect(cx - 11, cy - 1, 23, 1, "stone2")
    for px_ in (cx - 15, cx + 11):
        cv.rect(px_, cy - 7, 6, 10, "ink0"); cv.rect(px_ + 1, cy - 6, 4, 8, "ink2"); cv.vline(px_ + 1, cy - 6, 8, "ink4")
        cv.rect(px_ + 1, cy - 7, 4, 1, "ink3")
    # protein shaker the size of a bin
    sx = x1 - 6
    cv.ellipse(sx + 3.5, g - 9, 3.5, 1.5, "ink0")
    cv.rect(sx, g - 9, 7, 9, "ink0"); cv.rect(sx + 1, g - 8, 5, 8, "stone3"); cv.rect(sx + 1, g - 4, 5, 4, "tan3")
    cv.ellipse(sx + 3.5, g - 9, 2.6, 0.9, "neon3"); cv.vline(sx + 1, g - 8, 8, "stone4")


def q_club(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    cx = (x0 + x1) // 2
    roof_flat(L, b, "ink1", "ink3", "ink4", "ink2")
    # skylight with dance-floor light leaking up
    L.rect(x0 + 6, rt + 5, 12, 6, "ink0"); L.rect(x0 + 7, rt + 6, 10, 4, "neon2")
    L.rect(x0 + 7, rt + 6, 5, 2, "cyan3"); L.rect(x0 + 12, rt + 8, 5, 2, "neon4")
    face(L, b, "brick", ("ink1", "ink2", "ink3"), seed=13)
    qsign(L, b, "HANGOVER", "ink1", "cyan4")
    L.rect(cx - 5, g - 7, 11, 7, "neon1"); L.hline(cx - 5, g - 7, 11, "neon2")
    qdoor(L, cx - 3, g, ("neon0", "neon1", "neon2"), w=7, h=6)
    L.vline(cx, g - 6, 6, "neon0")
    commit(cv, L)
    # neon VELVET along the upper storey
    pts = Canvas.glyph_pts("VELVET", cx - 11, ft + 1, "F5", 1)
    cv.neon(pts, "neon5", None, "neon", radius=1)
    # rope post, rope to nowhere; bouncer on the forecourt
    cv.vline(cx + 9, g - 4, 5, "gold6"); cv.px(cx + 9, g - 5, "gold7")
    cv.line(cx + 10, g - 3, cx + 13, g + 1, "coral2"); cv.hline(cx + 13, g + 2, 6, "coral2")
    bouncer(cv, cx - 15, g - 7)


def q_content(cv, b):
    L = layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    roof_flat(L, b, "stone3", "neon4", "neon5", "neon3")
    # rooftop plunge pool for the content
    L.rect(x1 - 15, rt + 4, 11, 7, "stone4"); L.rect(x1 - 14, rt + 5, 9, 5, "cyan3"); L.hline(x1 - 14, rt + 5, 9, "cyan2")
    L.px(x1 - 11, rt + 7, "cyan5"); L.px(x1 - 8, rt + 8, "cyan5")
    face(L, b, "plain", ("stone2", "stone3", "stone4"))
    L.rect(x0 + 2, ft + 2, x1 - x0 - 3, 5, "ink0"); L.rect(x0 + 3, ft + 3, x1 - x0 - 5, 3, "neon5")
    L.ellipse(x0 + 12.5, ft + 4.5, 2.6, 2.2, "stone4"); L.px(x0 + 12, ft + 4, "neon5"); L.px(x0 + 13, ft + 4, "neon5")
    L.stamp(x0 + 16, ft + 2, [".k.", "kkk", "k.k", "k.k"], {"k": "neon0"})
    qsign(L, b, "CONTENT", "neon3", "stone4")
    ground_floor(L, b, ("lit", "lit"), ("stone1", "stone2", "stone3"), glass=True)
    commit(cv, L)
    # LIVE sign on stilts on the roof (frontal)
    lx, ly = x0 + 4, rt - 6
    cv.vline(lx + 3, ly + 6, 5, "ink3"); cv.vline(lx + 15, ly + 6, 5, "ink3")
    ak.panel(cv, lx, ly - 1, 20, 7, ("coral1", "coral2", "coral3"))
    cv.px(lx + 2, ly + 2, "stone4"); cv.px(lx + 2, ly + 1, "stone4")
    cv.text("LIVE", lx + 4, ly, "stone4", None)
    # ring light on a stand by the pool
    rx, ry = x1 - 20, rt + 2
    cv.ellipse(rx + .5, ry + .5, 3.5, 3.5, "ink0"); cv.ellipse(rx + .5, ry + .5, 2.6, 2.6, "stone4"); cv.ellipse(rx + .5, ry + .5, 1.4, 1.4, "ink3")
    cv.vline(rx, ry + 4, 5, "ink1")
    # merch boxes on the forecourt
    for (bx, by) in ((x0 + 3, g + 1), (x0 + 8, g + 1), (x0 + 5, g - 3)):
        box_prop(cv, bx, by - 2, 4, 2, 3, "gold6", "gold5")


Q_PAINTERS = {
    "moms-basement": q_moms, "burger-bunker": q_bunker, "megamart": q_megamart, "pawn-and-prosper": q_pawn,
    "crypto-kiosk": q_crypto, "bank-of-mild-regret": q_bank, "polytechnic": q_poly, "gig-o-matic-hq": q_gig,
    "the-blocks": q_blocks, "rent-a-hovel": q_hovel, "kombucha-loft": q_kombucha, "swole-gym": q_swole,
    "club-velvet-hangover": q_club, "content-house": q_content,
}


# ============================================================================== ground + landmarks
def lot(cv, x0, y0, x1, y1):
    """Paved plot in plan: flags, lit top/left kerb, shaded kerb + drop on the bottom/right."""
    cv.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, "ink4")
    for j in range(y0 + 3, y1 - 1, 4):
        for i in range(x0 + ((j // 4) % 2) * 3 + 1, x1, 6):
            cv.px(i, j, "ink3")
    cv.hline(x0, y0, x1 - x0 + 1, "ink5"); cv.vline(x0, y0, y1 - y0 + 1, "ink5")
    cv.hline(x0, y1, x1 - x0 + 1, "ink3"); cv.hline(x0, y1 + 1, x1 - x0 + 1, "ink1")


def town_sign_q(cv, x, y):
    """HUSTLE TOWN letters standing on the lawn (frontal), the W fallen flat on the grass (seen from above)."""
    lx = x
    for i, ch in enumerate("HUSTLE TOWN"):
        if ch == " ":
            lx += 3
            continue
        if ch == "W":
            ellipse_shadow(cv, lx + 4, y + 10, 3, 1)
            gw = fonts.glyph("F5", "W")
            rot = ["".join(gw[4 - j][i] for j in range(5)) for i in range(5)]   # fell over: lies on its side
            for j, row in enumerate(rot):
                for k, bb in enumerate(row):
                    if bb == "#":
                        cv.px(lx + 4 + k, y + 6 + j, "stone2")
            cv.vline(lx + 1, y + 5, 2, "ink5")   # the empty post
            lx += 6
            continue
        cv.hline(lx + 1, y + 6, fonts.text_width(ch, "F5"), "ink2")   # cast shadow strip
        cv.text(ch, lx, y, "stone3", "ink1", font="F5")
        lx += fonts.text_width(ch, "F5") + 1


def water_tower_q(cv, x, y):
    """RENT water tower at the board angle: conical lid (ellipse) + tank front + legs."""
    ellipse_shadow(cv, x + 16, y + 34, 12, 3)
    for lx in (x + 3, x + 21):
        cv.vline(lx, y + 16, 18, "ink1")
    cv.line(x + 3, y + 20, x + 21, y + 30, "ink1"); cv.line(x + 21, y + 20, x + 3, y + 30, "ink1")
    cv.rect(x - 1, y + 3, 27, 15, "ink0")
    cv.rect(x, y + 4, 25, 13, "stone0"); cv.vline(x, y + 4, 13, "stone1"); cv.vline(x + 24, y + 4, 13, "ink4")
    cv.ellipse(x + 12.5, y + 4, 13.5, 4.6, "ink0"); cv.ellipse(x + 12.5, y + 4, 12.5, 3.8, "stone1")
    cv.ellipse(x + 10.5, y + 3, 7, 2, "stone2"); cv.px(x + 12, y + 3, "stone3")
    cv.text_c("RENT", x + 13, y + 9, "stone3", None, "F5")


def ground_q(cv, L):
    cv.rect(0, 0, W, H, "green0")
    grass(cv, 0, 11, W - 1, H - 1)
    # back fence along the top edge, gardens behind the top row
    cv.rect(0, 11, W, 4, "gold1"); cv.hline(0, 11, W, "gold2"); cv.hline(0, 15, W, "ink1")
    for i in range(0, W, 4):
        cv.vline(i, 11, 4, "gold0")
    # plaza flagstones
    cv.rect(70, 76, 244, 124, "ink3")
    for y in range(76, 200, 8):
        cv.hline(70, y, 244, "ink2")
        for xx in range(70 + (4 if (y // 8) % 2 else 0), 314, 12):
            cv.vline(xx, y, 8, "ink2")
    # side lots: each side building on its own paved plot running out to the side road
    for ring, (x, g, side) in enumerate(L["slots"]):
        if side in ("left", "right"):
            b = bo.q_box(bo.BUILDINGS[ring][0], x, g)
            if side == "left":
                lot(cv, 2, b["roof_top"] - 3, 57, g + 7)
            else:
                lot(cv, 326, b["roof_top"] - 3, 381, g + 7)
    # road loop + pavements
    x0, x1 = L["side"][0][0] - 4, L["side"][1][1] + 4
    for y0, y1 in L["roads"].values():
        cv.rect(x0, y0 - 4, x1 - x0 + 1, 4, "ink4"); cv.hline(x0, y0 - 4, x1 - x0 + 1, "ink5"); cv.hline(x0, y0 - 1, x1 - x0 + 1, "ink3")
        cv.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, "ink2")
        cv.rect(x0, y1 + 1, x1 - x0 + 1, 2, "ink4"); cv.hline(x0, y1 + 2, x1 - x0 + 1, "ink3")
    for sx0, sx1 in L["side"]:
        cv.rect(sx0, L["roads"]["top"][0], sx1 - sx0 + 1, L["roads"]["bottom"][1] - L["roads"]["top"][0] + 1, "ink2")
        pv = sx0 - 4 if sx0 < W // 2 else sx1 + 1
        cv.rect(pv, 76, 4, 124, "ink4"); cv.vline(pv if sx0 < W // 2 else pv + 3, 76, 124, "ink5")
        cv.vline(sx1 + 1 if sx0 < W // 2 else sx0 - 1, 76, 124, "ink3")
    for y0, y1 in L["roads"].values():
        for xx in range(x0 + 6, x1 - 4, 8):
            if not (L["side"][0][0] - 2 <= xx <= L["side"][0][1] + 2 or L["side"][1][0] - 2 <= xx <= L["side"][1][1] + 2):
                cv.hline(xx, (y0 + y1) // 2, 3, "ink4")
    for sx0, sx1 in L["side"]:
        for y in range(82, 196, 8):
            cv.vline((sx0 + sx1) // 2, y, 3, "ink4")


def tree_q(cv, x, ground, r=6, seed=0):
    ellipse_shadow(cv, x + 4, ground, r + 1, r * .45)
    ak.tree(cv, x, ground, r=r, trunk=3, seed=seed)


def render_q():
    L = bo.layout_q()
    cv = Canvas(W, H, "green0")
    ground_q(cv, L)
    town_sign_q(cv, 4, 22)
    tree_q(cv, 20, 52, 6, 1); tree_q(cv, 44, 46, 5, 2)
    boxes = {}
    for ring, (x, g, side) in enumerate(L["slots"]):
        boxes[ring] = bo.q_box(bo.BUILDINGS[ring][0], x, g)
        cast(cv, boxes[ring])
    order = sorted(range(14), key=lambda r: L["slots"][r][1])   # back to front
    for ring in order:
        Q_PAINTERS[bo.BUILDINGS[ring][0]](cv, boxes[ring])
    stops = []
    for ring, (x, g, side) in enumerate(L["slots"]):
        if side in ("top", "bottom"):
            sx, sy = boxes[ring]["door_x"], L["stop_y"][side]
        else:
            sx = sum(L["side"][0]) // 2 if side == "left" else sum(L["side"][1]) // 2
            sy = g + 2
        stops.append({"ring": ring, "id": bo.BUILDINGS[ring][0], "x": sx, "y": sy})
    water_tower_q(cv, 344, 20)
    tree_q(cv, 334, 52, 5, 4)
    for (x, g, side) in L["slots"]:
        if side == "left":
            ak.hedge(cv, 3, g - 4, 4, 4)
        elif side == "right":
            ak.hedge(cv, 376, g - 4, 4, 4)
    rate_board(cv, 356, 132)
    bus_never(cv, 356, 207)
    tree_q(cv, 24, 210, 7, 24)
    cat(cv, 44, 198)
    trolley(cv, 214, 74)
    ak.deorphan(cv)
    return cv, stops, L
