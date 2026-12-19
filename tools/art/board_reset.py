#!/usr/bin/env python3
"""board_reset.py: town board layout B rendered from the camera bible with one shared building kit.

Geometry (plots, ground lines, storeys, rooflines, sign bands, stops, UI zones) comes from
tools/art/blockout.py; this script only adds surface. Every building uses the same module, outline,
window, door, sign and light rules, so variety comes from silhouette and colour, not from projection.

  python3 tools/art/board_reset.py                  # art/reset/board-b-scripted.png (+ staged)
  python3 tools/art/board_reset.py --base art/reset/snapped/<job>.png   # composite a generator pass

Outputs (art/reset/):
  board-b-scripted.png          plate, no UI (also the generator init image)
  board-b-final.png             plate after compositing (scripted, or generator pass + locked layers)
  board-b-staged@3x.png         plate + stop plates + 6 tokens + HUD + plaza panel, 3x review copy
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import blockout as bo  # noqa: E402
import fonts  # noqa: E402
from scene import Canvas, ci, from_image, shift, tint, upscale  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/reset"
M = bo.MODULE

# facade material and 3 tones (shadow, base, light) per building; trim = roof / prop tones
LOOK = {
    "moms-basement":        ("clap",   ("cyan1", "cyan2", "cyan3"),   ("coral0", "coral1", "coral2")),
    "burger-bunker":        ("conc",   ("ink3", "green0", "green1"),  ("gold3", "gold5", "gold6")),
    "megamart":             ("conc",   ("stone0", "stone1", "stone2"), ("coral1", "coral2", "coral3")),
    "pawn-and-prosper":     ("brick",  ("gold1", "gold2", "gold3"),   ("gold0", "gold1", "gold2")),
    "crypto-kiosk":         ("panel",  ("ink3", "ink4", "ink5"),      ("cyan2", "cyan3", "cyan4")),
    "bank-of-mild-regret":  ("plaster", ("stone2", "stone3", "stone4"), ("stone1", "stone2", "stone3")),
    "polytechnic":          ("brick",  ("coral0", "coral1", "coral2"), ("ink2", "ink3", "ink4")),
    "gig-o-matic-hq":       ("glass",  ("ink2", "ink3", "ink4"),      ("cyan1", "cyan2", "cyan3")),
    "the-blocks":           ("conc",   ("ink4", "stone0", "stone1"),  ("ink3", "ink4", "stone0")),
    "rent-a-hovel":         ("plank",  ("gold0", "gold1", "gold2"),   ("stone0", "stone1", "stone2")),
    "kombucha-loft":        ("brick",  ("gold2", "gold3", "gold4"),   ("green0", "green1", "green2")),
    "swole-gym":            ("conc",   ("tan2", "tan3", "tan4"),      ("ink1", "ink2", "ink4")),
    "club-velvet-hangover": ("brick",  ("ink2", "ink3", "ink4"),      ("neon2", "neon3", "neon4")),
    "content-house":        ("plaster", ("neon4", "neon5", "neon6"),  ("stone2", "stone3", "stone4")),
}


def roof_shapes(sil, x0, x1, top, fw):
    """Roof / prop silhouettes in elevation: list of (polygon, tone index 0-2 or colour name)."""
    cx = (x0 + x1) // 2
    S = []
    if sil == "gable":
        S += [([(x0 - 2, top), (x1 + 2, top), (cx, top - 10)], 1),
              ([(x1 - 9, top - 4), (x1 - 5, top - 4), (x1 - 5, top - 12), (x1 - 9, top - 12)], 0)]
    elif sil == "burger":
        S += [([(cx - 14, top - 1), (cx + 14, top - 1), (cx + 14, top - 4), (cx - 14, top - 4)], "gold4"),
              ([(cx - 15, top - 5), (cx + 15, top - 5), (cx + 15, top - 6), (cx - 15, top - 6)], "green2"),
              ([(cx - 14, top - 7), (cx + 14, top - 7), (cx + 14, top - 9), (cx - 14, top - 9)], "gold1"),
              ([(cx - 13, top - 10), (cx + 13, top - 10), (cx + 10, top - 16), (cx - 10, top - 16)], "gold5")]
    elif sil == "billboard":
        S += [([(x0 + 1, top - 3), (x1 - 1, top - 3), (x1 - 1, top - 10), (x0 + 1, top - 10)], 1)]
    elif sil == "step":
        S += [([(x0 + fw // 4, top), (x1 - fw // 4, top), (x1 - fw // 4, top - 5), (x0 + fw // 4, top - 5)], 1)]
    elif sil == "pediment":
        S += [([(x0 - 2, top), (x1 + 2, top), (cx, top - 8)], 2)]
    elif sil == "tower":
        S += [([(cx - 6, top), (cx + 6, top), (cx + 6, top - 12), (cx - 6, top - 12)], "coral1"),
              ([(cx - 7, top - 12), (cx + 7, top - 12), (cx, top - 19)], 1)]
    elif sil == "glass":
        pass   # the rain cloud prop is drawn in building()
    elif sil == "block":
        S += [([(x1 - 14, top), (x1 - 4, top), (x1 - 4, top - 7), (x1 - 14, top - 7)], 1)]
    elif sil == "shack":
        S += [([(x0 - 2, top), (x1 + 2, top), (x1 + 2, top + 2), (x0 - 2, top - 6)], 1)]
    elif sil == "sawtooth":
        tw = fw // 3
        for i in range(3):
            a = x0 + i * tw
            S += [([(a, top), (a + tw, top), (a + tw, top - 7)], 1)]
    elif sil == "dumbbell":
        S += [([(cx - 12, top - 4), (cx + 12, top - 4), (cx + 12, top - 6), (cx - 12, top - 6)], "stone1"),
              ([(cx - 15, top - 1), (cx - 10, top - 1), (cx - 10, top - 9), (cx - 15, top - 9)], 1),
              ([(cx + 10, top - 1), (cx + 15, top - 1), (cx + 15, top - 9), (cx + 10, top - 9)], 1)]
    return S


def building(cv: Canvas, spec, x, ground, plot):
    bid, sil, st, *_r, sgn, name = spec
    mat, F, T = LOOK[bid]
    fw = plot - 4
    x0, x1 = x + 2, x + 2 + fw - 1
    h = bo.building_height(st)
    top = ground - h
    body = (x0, top, x1, ground - 1)
    if sil == "kiosk":
        kw, kh = 26, 22
        k0 = x + (plot - kw) // 2
        body = (k0, ground - kh, k0 + kw - 1, ground - 1)
        top = ground - kh
    bx0, by0, bx1, by1 = body
    shapes = roof_shapes(sil, bx0, bx1, top, bx1 - bx0 + 1)
    if sil == "kiosk":
        mx = bx1 - 5
        shapes = [([(bx0 - 3, top), (bx1 + 3, top), (bx1 + 1, top - 4), (bx0 - 1, top - 4)], 1),
                  ([(mx, top - 4), (mx + 2, top - 4), (mx + 2, top - 22), (mx, top - 22)], "ink2")]
    # 1 px ink0 silhouette: dilate the union of body + roof shapes
    mask = np.zeros((cv.h, cv.w), bool)
    mask[by0:by1 + 1, bx0:bx1 + 1] = True
    for pts, _ in shapes:
        mask |= cv.poly_mask(pts)
    dil = mask.copy()
    dil[1:, :] |= mask[:-1, :]; dil[:-1, :] |= mask[1:, :]
    dil[:, 1:] |= mask[:, :-1]; dil[:, :-1] |= mask[:, 1:]
    dil[ground:, :] = False
    cv.b[dil & ~mask] = ci("ink0")
    # roof shapes: base fill, lit left/top edge, shaded right edge
    for pts, tone in shapes:
        c = T[tone] if isinstance(tone, int) else tone
        m = cv.poly_mask(pts)
        cv.b[m] = ci(c)
        ys, xs = np.nonzero(m)
        for yy, xx in zip(ys.tolist(), xs.tolist()):
            if not m[yy - 1, xx] or not m[yy, xx - 1]:
                cv.px(xx, yy, shift(ci(c), 1))
            elif xx + 1 < cv.w and not m[yy, xx + 1]:
                cv.px(xx, yy, shift(ci(c), -1))
    if sil in ("gable",):   # shingle courses on the gable
        ak.shingles(cv, cv.poly_mask(shapes[0][0]) & ~cv.poly_mask([(bx0 - 2, top), (bx0 + 2, top), (bx0 - 2, top - 2)]),
                    T[1], T[0], T[2], top - 10, rows=3)
    # facade material
    w_, h_ = bx1 - bx0 + 1, by1 - by0 + 1
    sh, base, li = F
    if mat == "brick":
        ak.bricks(cv, bx0, by0, w_, h_, base, sh, li, shift(ci(sh), -1), bw=6, bh=3, seed=len(bid))
    elif mat == "clap":
        ak.clapboard(cv, bx0, by0, w_, h_, base, sh, li, step=3)
    elif mat == "conc":
        ak.concrete(cv, bx0, by0, w_, h_, base, sh, li, pw=12, ph=10, seed=len(bid))
    elif mat == "plank":
        cv.rect(bx0, by0, w_, h_, base)
        for i in range(0, w_, 4):
            cv.vline(bx0 + i, by0, h_, sh)
            cv.vline(bx0 + i + 1, by0, h_, li)
    else:   # plaster, panel, glass
        cv.rect(bx0, by0, w_, h_, base)
    # light from the upper left: lit top row, shaded right column
    cv.hline(bx0, by0, w_, li)
    cv.vline(bx1, by0, h_, sh)
    # ---- upper storeys
    for k in range(st - 1):
        y0 = ground - M["ground"] - M["storey"] * (k + 1)
        cv.hline(bx0, y0 + M["storey"] - 1, w_ - 1, sh)          # storey line
        wy = y0 + 2
        if sil == "glass":
            cv.rect(bx0 + 2, wy - 1, w_ - 4, 8, "ink0")
            for gx in range(bx0 + 3, bx1 - 2, 6):
                ak.window(cv, gx, wy, 5, 6, kind="dark" if (gx // 6 + k) % 3 else "tv", frame=F, cross=False,
                          sill=False, glass_ramp="cyan")
            continue
        if sil == "ring" and k == 0:
            cx = (bx0 + bx1) // 2
            cv.ellipse(cx + .5, wy + 3, 8, 5.5, "ink0")
            cv.ellipse(cx + .5, wy + 3, 7, 4.5, "stone4")
            cv.ellipse(cx + .5, wy + 3, 5, 3, "neon1")
            cv.ellipse(cx + .5, wy + 3.5, 3, 1.6, "neon2")
            continue
        n = max(2, w_ // 11)
        gap = (w_ - n * 5) / (n + 1)
        for i in range(n):
            wx = round(bx0 + gap * (i + 1) + 5 * i)
            kind = "lit" if (i * 7 + k * 3 + len(bid)) % 4 else "blind"
            if bid == "the-blocks":
                kind = "tv" if (i + k) % 3 == 0 else kind
            ak.window(cv, wx, wy, 5, 6, kind=kind, frame=("ink1", sh, li), cross=False, sill=False)
            cv.hline(wx - 1, wy + 7, 7, li)
    # ---- ground floor: sign band, door, shop windows
    dw, dh = M["door"]
    door_x = (bx0 + bx1) // 2 - dw // 2 if sil not in ("gable", "shack") else bx0 + 5
    if sil == "kiosk":
        door_x = bx0 + 3
    ak.door(cv, door_x, ground - dh, dw, dh, tones=("gold1", "gold2", "gold3") if mat != "glass" else ("ink1", "ink2", "ink3"),
            glass=sil in ("glass", "ring", "billboard"))
    if sil != "kiosk":
        for wx0, wx1 in ((bx0 + 3, door_x - 3), (door_x + dw + 3, bx1 - 3)):
            if wx1 - wx0 >= 4:
                ak.window(cv, wx0, ground - 9, wx1 - wx0 + 1, 6, kind="lit", frame=("ink1", sh, li), cross=False, sill=False)
    else:
        ak.window(cv, door_x + dw + 3, ground - 12, bx1 - door_x - dw - 5, 7, kind="tv", frame=("ink1", sh, li),
                  cross=False, sill=False)
    sign_w = min(w_ - 3, max(fonts.text_width(name, "F5", 1) + 4, 18))
    sx0 = (bx0 + bx1) // 2 - sign_w // 2 + (1 if sil == "kiosk" else 0)
    sy = ground - M["ground"] + 1 if sil != "kiosk" else top + 2
    bg = sgn[0]
    ak.sign(cv, sx0, sy, sign_w, M["sign_h"] - 1, bg=(shift(ci(bg), -1), bg, shift(ci(bg), 1)), txt=name, col=sgn[1],
            shadow=None, bolts=False)
    cv.hline(sx0 - 1, sy + M["sign_h"], sign_w + 2, shift(ci(sh), -1))   # sign casts a 1 px shadow
    # ---- props that carry the gag (flat elevation, same light)
    cx = (bx0 + bx1) // 2
    if sil == "tower":
        cv.ellipse(cx + .5, top - 6.5, 3.2, 3.2, "ink0"); cv.ellipse(cx + .5, top - 6.5, 2.4, 2.4, "stone4")
        cv.px(cx, top - 8, "ink1"); cv.px(cx, top - 7, "ink1"); cv.px(cx + 1, top - 7, "ink1")
    if sil == "kiosk":   # crypto chart arrow, green up then coral crash
        pts = [(bx1 - 10, top - 10), (bx1 - 7, top - 14), (bx1 - 4, top - 12), (bx1 - 1, top - 20), (bx1 + 2, top - 8)]
        for a, b in zip(pts, pts[1:]):
            cv.line(*a, *b, "green2" if b[1] < a[1] else "coral3")
    if bid == "pawn-and-prosper":   # three balls on a bracket
        cv.hline(bx1 - 1, top + 6, 4, "ink1")
        for i, (dx, dy) in enumerate(((3, 8), (1, 11), (5, 11))):
            cv.ellipse(bx1 + dx - 1 + .5, top + dy + .5, 1.6, 1.6, "gold6")
    if bid == "club-velvet-hangover":   # velvet rope and neon edge
        cv.hline(bx0, by0 + 1, w_, "neon3")
        cv.hline(door_x - 5, ground - 4, 4, "coral2"); cv.vline(door_x - 6, ground - 6, 6, "gold6")
    if bid == "megamart":
        cv.text_c("SALE", cx, top - 9, "stone4", None, "F5")
    if bid == "gig-o-matic-hq":   # rain cloud parked on the HQ roof (gig economy forecast), within the 8 px cap
        cl = [(cx - 5, top - 4, 3), (cx + 1, top - 5, 4), (cx + 6, top - 4, 3)]
        for (ex, ey, r) in cl:
            cv.ellipse(ex, ey, r + 1, r * .75 + 1, "ink0")
        for (ex, ey, r) in cl:
            cv.ellipse(ex, ey, r, r * .75, "stone0")
        cv.hline(cx - 2, top - 8, 5, "stone1")
    return door_x + dw // 2


def ground_layers(cv: Canvas, L):
    """Sky, landmarks, grass, roads (plan), pavements, plaza. Shared by every board render."""
    cv.rect(0, 0, 384, 216, "ink1")
    for y0, c in ((11, "ink1"), (26, "ink2"), (44, "ink3")):
        cv.rect(0, y0, 384, 60 - y0, c)
    for (sx, sy) in ((30, 16), (120, 14), (205, 18), (300, 15), (372, 30), (12, 44), (250, 30)):
        cv.px(sx, sy, "stone3")
    cv.star(160, 17); cv.star(330, 44, big=False)
    # moon
    cv.ellipse(318, 22, 6, 6, "stone3"); cv.ellipse(316, 21, 5, 5, "stone4"); cv.px(318, 24, "stone2")
    # hill with the town sign (top-left corner)
    cv.poly([(0, 60), (0, 32), (22, 25), (46, 34), (64, 60)], "ink4")
    cv.poly([(0, 60), (0, 40), (18, 36), (40, 44), (52, 60)], "ink3")
    for lx in (11, 47):
        cv.vline(lx, 30, 8, "ink1")
    ak.sign(cv, 6, 23, 46, 7, bg=("stone1", "stone3", "stone4"), txt="HUSTLE TOWN", col="ink2", shadow=None, bolts=False)
    # water tower (top-right corner)
    cv.rect(339, 19, 25, 19, "ink0"); cv.rect(340, 20, 23, 17, "stone0"); cv.vline(340, 20, 17, "stone1")
    cv.vline(362, 20, 17, "ink4"); cv.hline(340, 27, 23, "ink4")
    cv.poly([(337, 20), (365, 20), (351, 12)], "ink0"); cv.poly([(339, 19), (363, 19), (351, 13)], "stone1")
    for lx in (342, 360):
        cv.vline(lx, 38, 22, "ink1")
    cv.line(342, 45, 360, 55, "ink1"); cv.line(360, 45, 342, 55, "ink1")
    cv.text_c("RENT", 351, 29, "stone3", None, "F5")
    # grass below the skyline
    cv.rect(0, 60, 384, 156, "green0")
    for i in range(0, 384, 7):
        for j in range(64, 216, 9):
            if ak.h32(i, j) % 3 == 0:
                cv.hline(i + (j % 4), j, 2, "green1")
    # plaza paving (plan): big flagstones
    cv.rect(70, 76, 244, 124, "ink3")
    for y in range(76, 200, 8):
        cv.hline(70, y, 244, "ink2")
        for x in range(70 + (4 if (y // 8) % 2 else 0), 314, 12):
            cv.vline(x, y, 8, "ink2")
    # roads and pavements (plan)
    for y0, y1 in L["roads"].values():
        cv.rect(54, y0 - 4, 276, 4, "ink4"); cv.hline(54, y0 - 4, 276, "ink5"); cv.hline(54, y0 - 1, 276, "ink3")
        cv.rect(54, y0, 276, y1 - y0 + 1, "ink2")
        for x in range(60, 326, 8):
            cv.hline(x, (y0 + y1) // 2, 3, "ink4")
    for x0, x1 in L["side"]:
        cv.rect(x0, 64, x1 - x0 + 1, 148, "ink2")
        for y in range(80, 196, 8):
            cv.vline((x0 + x1) // 2, y, 3, "ink4")
        # pavements along the side roads
        cv.rect(x0 - 4 if x0 < 192 else x1 + 1, 76, 4, 124, "ink4")
    cv.rect(70, 76, 1, 124, "ink3")
    # crosswalk-free corners stay plain road; pavement spurs to the column buildings
    for (x, g, side) in L["slots"]:
        if side in ("left", "right"):
            sx0, sx1 = (x, 57) if side == "left" else (326, x + L["plot"] - 1)
            cv.rect(sx0, g, sx1 - sx0 + 1, 4, "ink4"); cv.hline(sx0, g, sx1 - sx0 + 1, "ink5")
    # trees and lamps in the grass margins
    for (tx, tg) in ((28, 212), (356, 212)):
        ak.tree(cv, tx, tg, r=7, trunk=6, seed=tx)
    for (lx, lg) in ((62, 74), (318, 74)):
        pass


def plate_px(cv: Canvas, x, y):
    cv.ellipse(x + .5, y + .5, 5.5, 2.6, "ink0")
    cv.ellipse(x + .5, y + .5, 4.6, 1.8, "gold5")
    cv.hline(x - 3, y - 1, 7, "gold7"); cv.px(x, y, "gold6")


def token_px(cv: Canvas, x, y, ramp_hi, ramp_lo):
    """5x9 pawn, feet on (x, y), ink0 outline, lit upper left."""
    rows = [".ooo.", "oaao o", "oabo", ".ob o", ".oaao.", "oaabo", "oaaabo", "ooooooo"]
    shape = ["..ooo..", ".oaabo.", ".oabbo.", "..obo..", ".oaabo.", "oaaabbo", "oaabbbo", "ooooooo"]
    for j, row in enumerate(shape):
        for i, ch in enumerate(row):
            if ch == ".":
                continue
            cv.px(x - 3 + i, y - 7 + j, {"o": "ink0", "a": ramp_hi, "b": ramp_lo}[ch])
    del rows


TOKEN_COLS = [("neon4", "neon2"), ("cyan4", "cyan2"), ("gold6", "gold4"), ("green2", "green1"),
              ("coral3", "coral1"), ("stone4", "stone2")]


def stage(plate_cv: Canvas, L, stops) -> Canvas:
    cv = plate_cv.copy()
    for s in stops:
        plate_px(cv, s["x"], s["y"])
    # tokens: 6 players; two share stop 4 (offset), one mid-move on the right side road
    spots = [(stops[0]["x"], stops[0]["y"]), (stops[3]["x"] - 4, stops[3]["y"]), (stops[3]["x"] + 4, stops[3]["y"]),
             (stops[9]["x"], stops[9]["y"]), (stops[12]["x"], stops[12]["y"]), (319, 150)]
    for (x, y), (hi, lo) in zip(spots, TOKEN_COLS):
        token_px(cv, x, y + 1, hi, lo)
    # HUD (11 px): Velvet 7 values, Sign 5 labels
    cv.rect(0, 0, 384, 11, "ink0"); cv.hline(0, 10, 384, "gold2")
    cv.text("PLAYER 2", 3, 2, "neon4", "ink1", "F7")
    cv.text("$420", 222, 2, "green2", "ink1", "F7")
    cv.text("14 HRS", 262, 2, "cyan4", "ink1", "F7")
    cv.text("VIBES OK", 318, 2, "stone3", "ink1", "F7")
    # plaza panel: turn, timer, turn order, headline + Chip line
    x0, y0, x1, y1 = L["panel"]
    cv.rect(x0 - 1, y0 - 1, x1 - x0 + 3, y1 - y0 + 3, "ink0")
    cv.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, "ink1")
    cv.box(x0, y0, x1 - x0 + 1, y1 - y0 + 1, "gold4")
    cv.box(x0 + 1, y0 + 1, x1 - x0 - 1, y1 - y0 - 1, "gold1")
    for (cx, cy) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
        cv.rect(cx - 1, cy - 1, 3, 3, "gold6")
    cv.text("WEEK 3 OF 16", x0 + 6, y0 + 5, "gold6", "ink0", "F7")
    cv.text("PLAYER 2 PLANS", x0 + 120, y0 + 5, "neon4", "ink0", "F7")
    # hours bar: 14 of 60 left (cyan = cost)
    cv.text("HOURS", x0 + 6, y0 + 19, "stone3", "ink0", "F5")
    bx = x0 + 30
    cv.rect(bx, y0 + 18, 150, 7, "ink0")
    cv.rect(bx + 1, y0 + 19, 148, 5, "ink2")
    cv.rect(bx + 1, y0 + 19, 112, 5, "cyan2"); cv.hline(bx + 1, y0 + 19, 112, "cyan4")
    cv.text("46/60", bx + 156, y0 + 19, "cyan4", "ink0", "F5")
    # turn order: 6 token chips
    cv.text("TURN", x0 + 6, y0 + 33, "stone3", "ink0", "F5")
    for i, (hi, lo) in enumerate(TOKEN_COLS):
        tx = x0 + 34 + i * 16
        cv.rect(tx - 5, y0 + 29, 13, 13, "gold4" if i == 1 else "ink2")
        cv.rect(tx - 4, y0 + 30, 11, 11, "ink1")
        token_px(cv, tx + 1, y0 + 39, hi, lo)
    cv.text("GOALS 2/3", x0 + 140, y0 + 33, "green2", "ink0", "F5")
    # headline + Chip
    cv.hline(x0 + 4, y0 + 46, x1 - x0 - 7, "gold1")
    cv.text("HEADLINE", x0 + 6, y0 + 50, "coral3", "ink0", "F5")
    cv.text("RENT UP 9 PERCENT. AGAIN.", x0 + 42, y0 + 50, "stone4", "ink0", "F5")
    cv.text("CHIP: WALK FAST, HUSTLER.", x0 + 6, y0 + 58, "neon5", "ink0", "F5")
    return cv


def render_scripted(L):
    cv = Canvas(384, 216, "ink1")
    ground_layers(cv, L)
    stops = []
    for ring, (x, g, side) in enumerate(L["slots"]):
        spec = bo.BUILDINGS[ring]
        door = building(cv, spec, x, g, L["plot"])
        if side in ("top", "bottom"):
            sx, sy = door, L["stop_y"][side]
        else:
            sx = sum(L["side"][0]) // 2 if side == "left" else sum(L["side"][1]) // 2
            sy = g + 2
        stops.append({"ring": ring, "id": spec[0], "x": sx, "y": sy})
    ak.deorphan(cv)
    return cv, stops


def composite(gen_path: Path, scripted: Canvas, L) -> Canvas:
    """Generator pass + locked layers. Generated pixels are kept only inside each facade body (minus
    its 1 px edge); everything that carries geometry or identity is re-stamped from the scripted
    render: ground, roads, roof silhouettes and props, outline and the whole ground floor."""
    gen = from_image(Image.open(gen_path).convert("RGB"))
    base = scripted.copy()
    for ring, (x, g, side) in enumerate(L["slots"]):
        spec = bo.BUILDINGS[ring]
        if spec[1] == "kiosk":
            continue
        h = bo.building_height(spec[2])
        x0, x1, top = x + 2, x + L["plot"] - 3, g - h
        keep = np.zeros((216, 384), bool)
        keep[top + 1:g - 1, x0 + 1:x1] = True
        # lock: sign band (+ shadow row) and door
        keep[g - M["ground"]:g, :] = False   # ground floor (sign band, door, shop windows) is kit, locked
        if spec[1] == "ring":   # the ring-light window is the gag: locked
            keep[g - M["ground"] - M["storey"]:g - M["ground"], x0 + 8:x1 - 7] = False
        keep &= gen.b >= 0
        # identity re-tint: generated texture is re-expressed in the building's own facade ramp;
        # lights (gold), cyan glass and the two darkest inks pass through unchanged
        ramp = LOOK[spec[0]][1][1].rstrip("0123456789")
        passthru = {ci(f"gold{i}") for i in range(4, 9)} | {ci(f"cyan{i}") for i in range(6)} | {ci("ink0"), ci("ink1")}
        ys, xs = np.nonzero(keep)
        for yy, xx in zip(ys.tolist(), xs.tolist()):
            c = int(gen.b[yy, xx])
            base.b[yy, xx] = c if c in passthru else tint(c, ramp)
    ak.deorphan(base)
    return base


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", type=Path, help="snapped generator pass to composite (default: scripted only)")
    a = ap.parse_args()
    L = bo.layout_b()
    plate, stops = render_scripted(L)
    plate.save(OUT / "board-b-scripted.png")
    final = composite(a.base, plate, L) if a.base else plate
    final.save(OUT / "board-b-final.png")
    st = stage(final, L, stops)
    ak.deorphan(st)
    st.save(OUT / "board-b-staged.png")
    upscale(OUT / "board-b-staged.png", 3, OUT / "board-b-staged@3x.png")
    upscale(OUT / "board-b-final.png", 3, OUT / "board-b-final@3x.png")
    print("ok", "composite" if a.base else "scripted")


if __name__ == "__main__":
    main()
