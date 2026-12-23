#!/usr/bin/env python3
"""board_town.py: board v1 (organic ring O, tightened) + the shared board chrome.

RETIRED as the live plate 2026-12-21: board v2 option B (board_v2b.py) is the live board. This script
still owns the window chrome (art/board/window/), the keepers and the bunker vignette, and its staging
helpers are reused by board_v2b.py; its own plate, board.json, clock, stagings and guides now go to
art/board/v1/ so running it never overwrites the live board.

Director decision 2026-12-19: board O is the direction. Locations open as a window in the centre of the
board with the town visible around it; when nothing is open the centre shows the idle panel (week, hours,
turn order, headline, Chip). So this board is O pulled outwards: the 14 buildings hug the screen edges in
the same ring order, the footpath runs right at their doors, and the middle of the board is a park that
the window sits over. Rebalanced 2026-12-20 (Director: no dead corners): 6 along the top, 1 per side,
6 along the bottom, a building at each turn of the loop, stops ~50-75 px apart. A week clock tower stands
in the top-right corner beside the Bank; its dial and number are a separate overlay
(art/board/clock/week-NN.png).

Projection, kit and painters are board Q's (board_ring_q.py), reused unchanged except Mum's house, whose
washing line now has a mild variant (socks and a cardigan instead of heart boxers and a bra).

Outputs (shipping, art/board/):
  board.png, board-mild.png       the plate (HUD strip blank), spicy / mild washing line
  board.json                      the contract: hud, window + sub-regions, idle regions, clock, path, stops
  clock/week-01..16.png           week clock overlay (dial hand + number), pasted at clock.x, clock.y
  window/*, staged@3x previews    see ui_window.py and stage below
Review (not shipped): art/board/staged-idle@3x.png, staged-bunker@3x.png, art/board/guides@3x.png

  python3 tools/art/board_town.py
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import blockout as bo  # noqa: E402
import board_organic as bo2  # noqa: E402
import board_ring as br  # noqa: E402
import board_ring_q as bq  # noqa: E402
from scene import Canvas, ci, shift, upscale  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/board"
PLATE = OUT / "v1"          # v1 plate outputs (retired); the live plate is board_v2b.py's
W, H = 384, 216
HUD = 11

# ============================================================================== UI rects (native px)
# The location window and the idle panel sit over the park inside the ring. Every rect is x, y, w, h.
WIN = (57, 61, 270, 106)            # x 57..326, y 61..166: inside the path, above the bottom roofs
IDLE = (92, 75, 200, 76)            # smaller, so the park (pond, fountain) shows around it when idle
CLOCK_TOWER = (357, 62)             # facade left x, ground line: top-right corner, beside the Bank

# ============================================================================== layout
# Rebalanced 2026-12-20: the ring fills the whole frame. Six buildings along the top and six along the
# bottom, spread edge to edge, one in the middle of each side, and a building at each of the four turns
# of the loop (Mum's and the Bank sit right over the top turns; the Club and Gig-O-Matic stand in the
# bottom corners with a fork round to the turn). The RENT water tower and the week clock take the two
# top corners. Stops are spaced roughly evenly along the loop (about 50-75 px apart).
# ring -> (facade left x, ground line g, roof depth). Widths and storeys come from bo.QSHAPE.
PLACE = {
    0:  (34, 50, 12),     # moms-basement      top-left turn; washing line in the yard to its right
    1:  (89, 48, 16),     # burger-bunker
    2:  (150, 50, 14),    # megamart
    3:  (213, 49, 10),    # pawn-and-prosper
    4:  (266, 50, 13),    # crypto-kiosk
    5:  (312, 50, 14),    # bank-of-mild-regret  top-right turn, the clock tower beside it
    6:  (339, 129, 14),   # polytechnic        right side, middle
    7:  (341, 204, 12),   # gig-o-matic-hq     bottom-right corner
    8:  (258, 205, 10),   # the-blocks         bottom row, read right to left
    9:  (207, 204, 12),   # rent-a-hovel
    10: (143, 204, 14),   # kombucha-loft
    11: (84, 203, 13),    # swole-gym
    12: (2, 204, 14),     # club-velvet-hangover  bottom-left corner
    13: (3, 129, 14),     # content-house      left side, middle
}

# The loop, clockwise from the top-left turn, control points of a closed Catmull-Rom spline.
LOOP = [
    (50, 62), (57, 57), (72, 55), (90, 56), (110, 55), (130, 53), (150, 55), (172, 56), (192, 54),
    (212, 53), (230, 56), (249, 54), (266, 55), (281, 56), (298, 53), (316, 55), (329, 57), (334, 65),
    (333, 84), (335, 106), (334, 132), (332, 150), (335, 170), (334, 190), (330, 203), (318, 209),
    (300, 210), (280, 208), (262, 210), (242, 211), (223, 209), (204, 210), (184, 208), (163, 209),
    (142, 211), (120, 208), (100, 209), (80, 211), (63, 209), (53, 203), (49, 190), (50, 170),
    (48, 157), (50, 140), (49, 120), (51, 100), (48, 84), (49, 70),
]
FORK = {6: (334, 132), 7: (332, 205), 12: (52, 206), 13: (49, 132)}
STREAM = [(-4, 157), (10, 160), (24, 157), (38, 160), (52, 158), (64, 156), (72, 152)]
POND = (76, 140, 13, 9)          # cx, cy, rx, ry: inside the ring, west of the idle panel


def boxes():
    out = {}
    for ring, (x0, g, depth) in PLACE.items():
        bid = bo.BUILDINGS[ring][0]
        inset = bo.QSHAPE[bid][0]
        b = bo.q_box(bid, x0 - inset, g)
        b["depth"] = depth
        b["roof_top"] = b["face_top"] - depth
        out[ring] = b
    return out


def geometry():
    B = boxes()
    loop, total = bo2.catmull(LOOP)
    stops, spurs = [], []
    for ring in range(14):
        b = B[ring]
        door = (b["door_x"], b["g"])
        tgt = FORK.get(ring, (door[0], door[1] + 6))
        d = np.hypot(loop[:, 0] - tgt[0], loop[:, 1] - tgt[1])
        d[loop[:, 1] < door[1] + 3] = 1e9
        i = int(np.argmin(d))
        sx, sy = int(round(loop[i, 0])), int(round(loop[i, 1]))
        stops.append({"ring": ring, "id": bo.BUILDINGS[ring][0], "x": sx, "y": sy, "i": i,
                      "door": {"x": door[0], "y": door[1]}})
        start = (door[0] + .5, door[1] + 1.5)
        end = (sx + .5, sy + .5)
        spurs.append(bo2.bezier(start, (door[0] + .5, end[1]), end))
    return B, loop, total, stops, spurs


# ============================================================================== Mum's house (mild washing line)
def q_moms(cv, b, mild=False):
    """board_ring_q.q_moms with the washing line split out so the mild plate can swap the laundry."""
    L = bq.layer()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    bq.roof_gable(L, b, ("coral0", "coral1", "coral2"))
    bq.face(L, b, "clap", ("cyan1", "cyan2", "cyan3"))
    L.rect(x0 + 3, ft + 2, 9, 5, "ink1"); L.rect(x0 + 4, ft + 3, 7, 3, "gold6"); L.hline(x0 + 4, ft + 3, 7, "stone3")
    L.rect(x0 + 6, ft + 4, 3, 2, "gold3"); L.px(x0 + 7, ft + 3, "gold3")
    bq.qwin(L, x1 - 8, ft + 3, "tv", w=4)
    bq.qsign(L, b, "MUM'S", "stone3", "ink1", cx=x0 + 11, w=21)
    bq.qdoor(L, x1 - 9, g, ("coral0", "coral1", "coral2"))
    L.px(x1 - 11, g - 5, "gold7")
    L.rect(x0 + 1, g - 7, 20, 7, "ink0")
    L.rect(x0 + 2, g - 6, 4, 5, "neon3"); L.vline(x0 + 2, g - 6, 5, "cyan4"); L.vline(x0 + 5, g - 6, 5, "green2")
    L.rect(x0 + 6, g - 6, 14, 5, "stone3")
    L.text("CEO", x0 + 8, g - 6, "coral1", None)
    L.rect(x1 - 9, rt - 3, 5, 3, "coral0"); L.hline(x1 - 9, rt - 3, 5, "stone2")
    L.rect(x1 - 9, rt, 5, 4, "coral1"); L.vline(x1 - 5, rt, 4, "coral0"); L.rect(x1 - 8, rt - 3, 3, 1, "ink1")
    bq.commit(cv, L)
    cv.pool(x0 + 5, g + 1, 8, 2, "neon", 1, core=0.3)
    cv.stamp(x0 + 4, rt + 2, [".KKK.", "KsssK", "KsssK", ".KKk."], {"K": "ink0", "s": "stone3", "k": "ink2"})
    # pizza boxes stacked against the gable end (left, by the washing line: the right side is the Bunker)
    for k in range(3):
        cv.rect(x0 - 8, g - 2 - 2 * k, 6, 2, "tan4" if k % 2 else "tan3"); cv.hline(x0 - 8, g - 1 - 2 * k, 6, "tan1")
    cv.box(x0 - 9, g - 7, 8, 7, "ink0")


def washing_line(cv, px0, px1, ly, mild=False):
    """Two gold poles and a line across Mum's side yard. Spicy: heart boxers and a bra (batch 1).
    Mild: a pair of socks and Mum's cardigan. Same footprint, so only this patch differs."""
    for px_ in (px0, px1):
        cv.vline(px_, ly, 12, "gold2"); cv.px(px_, ly - 1, "gold4")
        bq.ellipse_shadow(cv, px_ + 2, ly + 12, 2, 1)
    cv.hline(px0, ly + 1, px1 - px0, "stone1")
    if not mild:
        cv.stamp(px0 + 2, ly + 2, ["KKKKKKK", "KppppPK", "KphpppK", "KpppppK", "KppKppK", "KKK.KKK"],
                 {"K": "ink0", "p": "neon3", "P": "neon5", "h": "stone4"})
        cv.stamp(px0 + 10, ly + 2, ["K.....K", "KK...KK", "KwK.KwK", "KwwKwwK", ".KK.KK."], {"K": "ink0", "w": "stone3"})
    else:
        # socks: two hanging tubes with heels; a cardigan with buttons, sleeves down
        cv.stamp(px0 + 2, ly + 2, ["KKK.KKK", "KsK.KsK", "KsK.KsK", "KsKKKsK", "KssKssK", "KKKKKKK"],
                 {"K": "ink0", "s": "stone3"})
        cv.stamp(px0 + 9, ly + 2, ["KKKKKKKK", "KccKKccK", "KccbccKK", "KcccbcKc", "KcccccKK", "KKKKKKK."],
                 {"K": "ink0", "c": "green1", "b": "gold6"})


# ============================================================================== week clock tower
def clock_tower(cv, x, g):
    """Town clock in the bottom-right corner, board-map angle: hip roof in plan + a tall frontal facade
    with a 16-week dial and a WEEK plate. The hand and the number are NOT drawn here (overlay layer)."""
    w = 24
    face_top = g - 40
    rt = face_top - 9
    b = {"x0": x, "x1": x + w - 1, "g": g, "face_top": face_top, "roof_top": rt, "depth": 9}
    bq.cast(cv, b)
    L = bq.layer()
    # hip roof in plan: slate, ridge to a point, weathervane coin
    L.rect(x - 1, rt - 1, w + 2, face_top - rt + 1, "ink0")
    for j in range(face_top - rt):
        L.hline(x, rt + j, w, "ink3" if j < (face_top - rt) // 2 else "ink2")
    L.line(x, rt, x + w // 2 - 1, rt + 4, "ink4"); L.line(x + w - 1, rt, x + w // 2, rt + 4, "ink1")
    L.line(x, face_top - 1, x + w // 2 - 1, rt + 4, "ink4"); L.line(x + w - 1, face_top - 1, x + w // 2, rt + 4, "ink1")
    L.hline(x, rt, w, "ink5")
    # facade: stone, lit left edge, shaded right edge, a cornice
    L.rect(x - 1, face_top, w + 2, g - face_top, "ink0")
    L.rect(x, face_top, w, g - face_top, "stone2")
    for yy in range(face_top + 3, g, 4):
        L.hline(x + 1, yy, w - 2, "stone1")
        for xx in range(x + 2 + (2 if (yy // 4) % 2 else 0), x + w - 1, 5):
            L.px(xx, yy + 1, "stone1")
    L.vline(x, face_top, g - face_top, "stone3"); L.vline(x + w - 1, face_top, g - face_top, "stone1")
    L.hline(x - 1, face_top, w + 2, "stone4"); L.hline(x - 1, face_top + 1, w + 2, "stone1")
    # dial: 17 px round face, gold rim, 16 week ticks (every 4th long)
    cx, cy = x + w // 2 - .5, face_top + 11.5
    L.ellipse(cx, cy, 9, 9, "ink0"); L.ellipse(cx, cy, 8, 8, "gold5"); L.ellipse(cx, cy, 7, 7, "stone4")
    L.ellipse(cx - .5, cy - .5, 6.6, 6.6, "stone4")
    for k in range(16):
        a = -math.pi / 2 + k * math.tau / 16
        r0 = 5.2 if k % 4 == 0 else 6.0
        for r in np.arange(r0, 6.9, .5):
            L.px(int(math.floor(cx + .5 + r * math.cos(a))), int(math.floor(cy + .5 + r * math.sin(a))), "ink2" if k % 4 else "coral1")
    L.px(int(cx), int(cy), "ink0"); L.px(int(cx) + 1, int(cy), "ink0")
    # WEEK plate with an empty number window (the number is the overlay, Velvet 7 digits)
    py = face_top + 22
    L.rect(x + 1, py, w - 2, 9, "ink0"); L.rect(x + 2, py + 1, w - 4, 7, "gold6"); L.hline(x + 2, py + 1, w - 4, "gold7")
    L.text("WK", x + 3, py + 2, "ink1", None)
    L.rect(x + 12, py + 1, 10, 7, "ink1")
    # door + a NO REFUNDS notice on the base (time, specifically)
    bq.qdoor(L, x + w // 2 - 3, g, ("gold1", "gold2", "gold3"))
    bq.commit(cv, L)
    cv.stamp(x - 7, g - 9, ["KKKKKKK", "KwwwwwK", "KwkwkwK", "KwwwwwK", "KKKKKKK", "..K.K..", "..K.K.."],
             {"K": "ink0", "w": "stone4", "k": "coral1"})
    return {"x": x + 3, "y": face_top + 2, "w": 19, "h": py + 8 - face_top - 2,
            "dial": (cx, cy), "num": (x + 12, py + 1, 10, 7)}


CLOCK = {}


def clock_overlay(week: int, weeks: int = 16) -> Canvas:
    """Week clock overlay patch (transparent), pasted at clock.x, clock.y: the hand and the number."""
    c = CLOCK
    ov = Canvas(c["w"], c["h"], None)
    cx, cy = c["dial"][0] - c["x"], c["dial"][1] - c["y"]
    a = -math.pi / 2 + (week - 1) * math.tau / weeks
    for r in np.arange(0, 5.3, .35):
        px_, py_ = int(math.floor(cx + .5 + r * math.cos(a))), int(math.floor(cy + .5 + r * math.sin(a)))
        ov.px(px_, py_, "coral2" if r > 3.6 else "ink0")
    nx, ny, nw, nh = c["num"]
    nx -= c["x"]; ny -= c["y"]
    s = str(week)
    from fonts import text_width
    tw = text_width(s, "F7")
    ov.text(s, nx + (nw - tw + 1) // 2, ny, "gold7", None, "F7")
    return ov


# ============================================================================== render
def render(mild=False):
    B, loop, total, stops, spurs = geometry()
    cv = Canvas(W, H, "green0")
    bo2.grass_o(cv)
    # park under the window/idle panel: a plaza slab around the idle panel
    plaza_m = park_plaza(cv)
    wm = water(cv)
    bo2.alley(cv, 127, 176, 141, 203)
    bo2.alley(cv, 239, 180, 256, 205)
    pm = path_surface(cv, loop, spurs, [])
    bo2.bridge(cv, loop, wm, pm)
    # stepping stones from the loop into the park (no plates: not ring spaces)
    for (sx, sy) in ((59, 98), (65, 96), (323, 116), (317, 118)):
        cv.ellipse(sx + .5, sy + .5, 2.2, 1.4, "ink0"); cv.ellipse(sx + .5, sy, 1.6, .9, "stone1")
    bo2.fountain(cv, 192, 160)

    for ring in range(14):
        bq.cast(cv, B[ring])
    sprites = []
    for ring in range(14):
        bid = bo.BUILDINGS[ring][0]
        if ring == 0:
            sprites.append((B[ring]["g"], 0, lambda b=B[ring]: q_moms(cv, b)))
        else:
            sprites.append((B[ring]["g"], 0, lambda b=B[ring], bid=bid: bq.Q_PAINTERS[bid](cv, b)))

    def add(g, fn):
        sprites.append((g, 1, fn))

    # ---- top-left corner: RENT water tower; Mum's washing line in the yard between her and the Bunker
    add(46, lambda: bq.water_tower_q(cv, 2, 13))
    add(44, lambda: washing_line(cv, 71, 86, 25, mild))
    # ---- top row gaps
    add(51, lambda: bo2.lamp(cv, 136, 52, pool=False))
    add(53, lambda: br.trolley(cv, 196, 60))
    add(50, lambda: bo2.lamp(cv, 252, 52, pool=False))
    add(50, lambda: bo2.bush(cv, 296, 50, 5))
    # ---- top-right corner: the week clock beside the Bank
    def _clock():
        CLOCK.update(clock_tower(cv, *CLOCK_TOWER))
    add(62, _clock)
    # ---- right side: the bank's rate board, poly, BUS NEVER, a bench
    add(88, lambda: br.rate_board(cv, 344, 88))
    add(84, lambda: bo2.tree(cv, 373, 86, 5, 4))
    add(162, lambda: br.bus_never(cv, 357, 162))
    add(166, lambda: bo2.bush(cv, 374, 166, 5))
    # ---- bottom row: alleys, bins, the cat, lamps
    add(204, lambda: bo2.dumpster(cv, 242, 204))
    add(204, lambda: bo2.bin_bags(cv, 129, 203))
    add(199, lambda: br.cat(cv, 133, 194))
    add(206, lambda: bo2.lamp(cv, 194, 206, pool=False))
    add(196, lambda: bo2.bench(cv, 61, 196))
    add(206, lambda: bo2.lamp(cv, 74, 206, pool=False))
    add(206, lambda: bo2.lamp(cv, 316, 206, pool=False))
    # ---- left side: the town letters, a lamp, trees round the stream
    add(78, lambda: bq.town_sign_q(cv, 1, 70))
    add(62, lambda: bo2.lamp(cv, 40, 62, pool=False))
    add(92, lambda: bo2.tree(cv, 8, 92, 5, 1))
    add(146, lambda: bo2.tree(cv, 6, 146, 5, 22))
    add(150, lambda: bo2.bush(cv, 28, 150, 6))
    add(168, lambda: bo2.tree(cv, 36, 168, 4, 24))
    # ---- the park (under the window; seen when idle)
    add(136, lambda: bo2.duck(cv, 72, 137))
    add(141, lambda: bo2.duck(cv, 82, 141))
    add(80, lambda: bo2.tree(cv, 70, 82, 6, 12))
    add(110, lambda: bo2.tree(cv, 64, 112, 5, 13))
    add(90, lambda: bo2.tree(cv, 308, 90, 6, 14))
    add(150, lambda: bo2.tree(cv, 310, 150, 5, 15))
    add(160, lambda: bo2.bench(cv, 140, 162))
    add(160, lambda: bo2.bench(cv, 234, 162))
    for _, _, fn in sorted(sprites, key=lambda s: (s[0], s[1])):
        fn()
    bo2.doorsteps(cv, B, pm)
    # HUD strip: blank (the client draws its text)
    cv.rect(0, 0, W, HUD, "ink0"); cv.hline(0, HUD - 1, W, "gold2")
    ak.deorphan(cv)
    return cv, loop, total, stops, spurs, B


def park_plaza(cv):
    x, y, w, h = IDLE
    m = np.zeros((H, W), bool)
    yy, xx = np.mgrid[0:H, 0:W]
    m |= (xx >= x - 6) & (xx < x + w + 6) & (yy >= y - 5) & (yy < y + h + 6)
    for (cx, cy, rx, ry) in ((x + 30, y - 5, 16, 4), (x + w - 40, y - 5, 20, 5), (x + w + 6, y + 30, 6, 16),
                             (x - 6, y + 20, 6, 12), (x + w // 2, y + h + 7, 22, 7), (x + 40, y + h + 5, 16, 4)):
        m |= bo2.ellipse_mask(cx, cy, rx, ry)
    bo2.paint_mask(cv, m, "ink3", "ink4", "ink2", drop="ink1")
    for yy_ in range(y - 8, y + h + 12, 6):
        for xx_ in range(x - 12, x + w + 14):
            if 0 <= yy_ < H and m[yy_, xx_] and m[yy_ - 1, xx_] and cv.b[yy_, xx_] == ci("ink3"):
                cv.b[yy_, xx_] = ci("ink2")
    return m


def water(cv):
    pts = np.array(bo2.bezier_chain(STREAM))
    sm = bo2.stroke_mask(pts, 3.2)
    pm = bo2.ellipse_mask(*POND) | bo2.ellipse_mask(POND[0] - 4, POND[1] + 7, 8, 5)
    m = sm | pm
    bank = (np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)) & ~m
    cv.b[bank] = ci("green1")
    cv.b[m] = ci("cyan1")
    up2 = np.zeros_like(m); up2[2:] = m[:-2]
    cv.b[m & ~up2] = ci("cyan0")
    ys, xs = np.nonzero(m)
    for yy, xx in zip(ys.tolist(), xs.tolist()):
        if up2[yy, xx] and ak.h32(xx // 3, yy, 5) % 9 == 0 and xx + 2 < W and m[yy, xx + 2]:
            cv.b[yy, xx] = ci("cyan2"); cv.px(xx + 1, yy, "cyan2")
    for (rx, ry) in ((66, 146), (68, 145), (88, 134), (89, 147)):
        cv.vline(rx, ry - 3, 3, "green2"); cv.px(rx, ry - 4, "gold3")
    return m


def path_surface(cv, loop, spurs, extra):
    m = bo2.stroke_mask(loop, bo2.PATH_R)
    for s in spurs:
        m |= bo2.stroke_mask(s, bo2.SPUR_R)
    for e in extra:
        m |= e
    m[:HUD + 2] = False
    bo2.paint_mask(cv, m, "stone0", "stone1", "ink3", drop="ink1", fleck="ink4", fleck_seed=4)
    return m


# ============================================================================== contract + staging
import ui_window as ui  # noqa: E402


def rect(x, y, w, h):
    return {"x": int(x), "y": int(y), "w": int(w), "h": int(h)}


def abs_rects(origin, rel):
    ox, oy = origin
    return {k: rect(ox + v[0], oy + v[1], v[2], v[3]) for k, v in rel.items()}


def save_contract(loop, total, stops, B):
    n = len(loop)
    i0 = stops[0]["i"]
    step = 8                                    # loop samples are 0.5 px apart -> a vertex every 4 px
    idx = [(i0 + k) % n for k in range(n)][::step]
    pts = [[int(round(loop[i][0])), int(round(loop[i][1]))] for i in idx]
    out_stops = []
    for s in stops:
        k = ((s["i"] - i0) % n) // step
        pts[k] = [s["x"], s["y"]]
        b = B[s["ring"]]
        top = b["roof_top"] - 2
        out_stops.append({"ring": s["ring"], "id": s["id"], "x": s["x"], "y": s["y"],
                          "door": {"x": s["door"]["x"], "y": s["door"]["y"]},
                          "hit": rect(b["x0"] - 1, top, b["x1"] - b["x0"] + 3, b["g"] - top + 1)})
    wx, wy, ww, wh = WIN
    ix, iy, iw, ih = IDLE
    doc = {
        "size": [W, H],
        "image": "board.png",
        "imageMild": "board-mild.png",
        "hud": rect(0, 0, W, HUD),
        "window": dict(rect(wx, wy, ww, wh), **abs_rects((wx, wy), ui.WIN_REL)),
        "idle": dict(rect(ix, iy, iw, ih), **abs_rects((ix, iy), ui.IDLE_REL)),
        "clock": rect(CLOCK["x"], CLOCK["y"], CLOCK["w"], CLOCK["h"]),
        "path": {"closed": True, "points": pts},
        "stops": out_stops,
    }
    (PLATE / "board.json").write_text(json.dumps(doc, indent=1) + "\n")
    return doc


def hud_text(cv):
    cv.text("PLAYER 2", 3, 2, "neon4", "ink1", "F7")
    cv.text("$420", 222, 2, "green2", "ink1", "F7")
    cv.text("14 HRS", 262, 2, "cyan4", "ink1", "F7")
    cv.text("VIBES OK", 318, 2, "stone3", "ink1", "F7")


def tokens(cv, stops, loop, visiting=None):
    for s in stops:
        br.plate_px(cv, s["x"], s["y"])
    i6, i7 = stops[6]["i"], stops[7]["i"]
    mid = loop[(i6 + i7) // 2]
    spots = [(stops[0]["x"], stops[0]["y"]), (stops[1]["x"], stops[1]["y"]), (stops[3]["x"] + 4, stops[3]["y"]),
             (stops[9]["x"], stops[9]["y"]), (stops[12]["x"], stops[12]["y"]), (int(mid[0]), int(mid[1]))]
    if visiting is None:
        spots[1] = (stops[3]["x"] - 4, stops[3]["y"])
    for (x, y), (hi, lo) in zip(spots, br.TOKEN_COLS):
        br.token_px(cv, x, y + 1, hi, lo)


def stage_idle(plate, stops, loop, week=3):
    cv = plate.copy()
    tokens(cv, stops, loop)
    ui.paste(cv, clock_overlay(week), CLOCK["x"], CLOCK["y"])
    ix, iy, iw, ih = IDLE
    ui.paste(cv, ui.idle_chrome(), ix, iy)
    ak.deorphan(cv)
    hud_text(cv)
    R = {k: (ix + v[0], iy + v[1], v[2], v[3]) for k, v in ui.IDLE_REL.items()}
    cv.text("GOALS 1 OF 3", R["week"][0] + 3, R["week"][1] + 1, "gold6", "ink0", "F7")
    t = "PLAYER 2 PLANS"
    from fonts import text_width
    cv.text(t, R["player"][0] + R["player"][2] - text_width(t, "F7") - 3, R["player"][1] + 1, "neon4", "ink0", "F7")
    hx, hy, hw, hh = R["bar"]
    for i in range(3):
        cv.rect(hx - 1, hy - 1 + 9 * i, hw + 2, hh + 2, "ink0"); cv.rect(hx, hy + 9 * i, hw, hh, "ink2")
    for i, (name, part) in enumerate((("Corner Office", .6), ("Renaissance Slacker", 1), ("Rainy Day Fund", .25))):
        cv.text(name, R["goals"][0] + 2, R["goals"][1] + 9 * i, "green2" if part == 1 else "stone3", "ink0", "F7")
        f = round(hw * part)
        cv.rect(hx, hy + 9 * i, f, hh, "green2" if part == 1 else "cyan2"); cv.hline(hx, hy + 9 * i, f, "cyan4" if part < 1 else "green2")
    tx, ty, _, _ = R["turns"]
    for i, (hi, lo) in enumerate(br.TOKEN_COLS):
        sx, sy = tx + i % 3 * 14, ty + i // 3 * 14
        ui.turn_slot(cv, sx, sy, active=(i == 1))
        br.token_px(cv, sx + 6, sy + 10, hi, lo)
    hx, hy, _, _ = R["headline"]
    cv.text("NEWS", hx + 2, hy + 2, "coral3", "ink0", "F5")
    cv.text("Rent up 9 percent. Again.", hx + 25, hy, "stone4", "ink0", "F7")
    cx, cy, _, _ = R["chip"]
    cv.text("CHIP", cx + 2, cy + 2, "neon4", "ink0", "F5")
    cv.text("Walk fast, hustler. Rent walks faster.", cx + 25, cy, "neon5", "ink0", "F7")
    return cv


BUNKER_MENU = [
    # label, metas, enabled. Real burger-bunker content (packages/content/data):
    ("Scarf a Triple Regret", [("$15", "cyan4"), ("1h", "stone3")], True),        # action scarf-staff-meal
    ("Food Safety class", [("$40", "cyan4"), ("4h", "stone3")], True),            # course food-safety
    ("Patty Placement Assoc.", [("$10/h", "green2")], True),                     # job fry-cook (apply 1h)
    ("Senior Bun Strategist", [("$18/h", "green2")], False),                     # job shift-supervisor (locked)
    ("Deliver Cold Fries", [("+$18", "green2"), ("2h", "stone3")], True),        # gig cold-fry-courier
]
BUBBLE = {"spicy": "Welcome to the Bunker. Everyone here handles meat for minimum wage.",
          "mild": "Welcome to the Bunker. Our burgers survived inspection. Barely."}


def stage_visit(plate, stops, loop, mild=False, week=3, mouth="mouth1"):
    from PIL import Image
    cv = plate.copy()
    tokens(cv, stops, loop, visiting=1)
    ui.paste(cv, clock_overlay(week), CLOCK["x"], CLOCK["y"])
    wx, wy, ww, wh = WIN
    # window drop shadow on the board (down-right, one step)
    cv.shade(wx + 3, wy + wh, ww - 1, 2, -1); cv.shade(wx + ww, wy + 3, 2, wh - 1, -1)
    ui.paste(cv, ui.window_chrome(), wx, wy)
    R = {k: (wx + v[0], wy + v[1], v[2], v[3]) for k, v in ui.WIN_REL.items()}
    cv.text("Burger Bunker", R["title"][0] + 4, R["title"][1] + 1, "gold6", "ink0", "F7")
    from fonts import text_width
    k = "SGT. GRISTLE"
    cv.text(k, R["title"][0] + R["title"][2] - text_width(k, "F5") - 5, R["title"][1] + 3, "stone2", "ink0", "F5")
    vig = from_png(ROOT / "art/locations/burger-bunker/vignette.png")
    ui.paste(cv, vig, R["vignette"][0], R["vignette"][1])
    por = from_png(ROOT / f"art/keepers/burger-bunker/{mouth}.png")
    ui.paste(cv, por, R["portrait"][0], R["portrait"][1])
    bx, by, bw, bh = R["bubble"]
    ui.paste(cv, bubble_patch(), bx, by)
    ui.button(cv, *R["done"])
    ak.deorphan(cv)
    hud_text(cv)
    ui.bubble_text(cv, bx, by, bw, bh, ui.wrap(BUBBLE["mild" if mild else "spicy"]))
    mx, my, mw, mh = R["menu"]
    ui.menu_rows(cv, mx, my, mw, BUNKER_MENU, hover=0)
    return cv


def bubble_patch():
    _, _, bw, bh = ui.WIN_REL["bubble"]
    c = Canvas(bw, bh, None)
    px_, _, pw, _ = ui.WIN_REL["portrait"]
    ui.bubble(c, 0, 0, bw, bh, tail_x=px_ + 24 - ui.WIN_REL["bubble"][0])
    return c


def from_png(path):
    from scene import from_image
    from PIL import Image
    return from_image(Image.open(path))


def guides(plate, doc, path=None):
    from PIL import Image, ImageDraw
    im = upscale(plate.image(), 3).convert("RGB")
    d = ImageDraw.Draw(im)

    def R(r, col, wd=2):
        d.rectangle([r["x"] * 3, r["y"] * 3, (r["x"] + r["w"]) * 3 - 1, (r["y"] + r["h"]) * 3 - 1], outline=col, width=wd)
    R(doc["hud"], (255, 255, 255))
    R(doc["window"], (255, 80, 80), 3)
    for k in ("title", "vignette", "portrait", "bubble", "menu", "done"):
        R(doc["window"][k], (255, 160, 160))
    R(doc["idle"], (80, 255, 120), 3)
    R(doc["clock"], (80, 200, 255))
    pts = doc["path"]["points"]
    d.line([(x * 3 + 1, y * 3 + 1) for x, y in pts + pts[:1]], fill=(255, 230, 0), width=2)
    for s in doc["stops"]:
        R(s["hit"], (0, 220, 255), 1)
        d.ellipse([s["x"] * 3 - 4, s["y"] * 3 - 4, s["x"] * 3 + 4, s["y"] * 3 + 4], fill=(255, 0, 200))
        d.text((s["x"] * 3 + 6, s["y"] * 3 - 14), str(s["ring"]), fill=(255, 255, 255))
        d.line([(s["x"] * 3, s["y"] * 3), (s["door"]["x"] * 3, s["door"]["y"] * 3)], fill=(255, 0, 200), width=1)
    im.save(path or PLATE / "guides@3x.png")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "window").mkdir(exist_ok=True)
    (PLATE / "clock").mkdir(parents=True, exist_ok=True)
    cv, loop, total, stops, spurs, B = render(False)
    cm, *_ = render(True)
    diff = np.argwhere(cv.b != cm.b)
    print("spicy/mild differ in", len(diff), "px, bbox", diff.min(0).tolist() if len(diff) else None, diff.max(0).tolist() if len(diff) else None)
    cv.save(PLATE / "board.png")
    cm.save(PLATE / "board-mild.png")
    doc = save_contract(loop, total, stops, B)
    for wk in range(1, 17):
        clock_overlay(wk).save(PLATE / "clock" / f"week-{wk:02d}.png")
    # window assets
    _, _, mw, _ = ui.WIN_REL["menu"]
    _, _, dw, dh = ui.WIN_REL["done"]
    assets = {"frame": ui.window_chrome(), "idle": ui.idle_chrome(), "nine": ui.nine_slice(), "bubble": bubble_patch()}
    c = Canvas(dw, dh, None); ui.button(c, 0, 0, dw, dh, None); assets["done"] = c
    c = Canvas(dw, dh, None); ui.button(c, 0, 0, dw, dh, None, pressed=True); assets["done-down"] = c
    c = Canvas(mw, ui.MENU_ROW, None); ui.menu_row_hover(c, 0, 0, mw); assets["row-hover"] = c
    c = Canvas(13, 13, None); ui.turn_slot(c, 0, 0); assets["turn-slot"] = c
    c = Canvas(13, 13, None); ui.turn_slot(c, 0, 0, True); assets["turn-slot-active"] = c
    for name, c in assets.items():
        ak.deorphan(c)
        c.save(OUT / "window" / f"{name}.png")
    # review stagings (not shipped)
    st = stage_idle(cv, stops, loop)
    upscale(st.image(), 3).save(PLATE / "staged-idle@3x.png")
    st = stage_visit(cv, stops, loop)
    upscale(st.image(), 3).save(PLATE / "staged-bunker@3x.png")
    st = stage_visit(cm, stops, loop, mild=True, mouth="mouth2")
    upscale(st.image(), 3).save(PLATE / "staged-bunker-mild@3x.png")
    guides(cv, doc)
    upscale(ROOT / "art/locations/burger-bunker/vignette.png", 6, ROOT / "art/locations/burger-bunker/vignette@6x.png")
    gaps = [((stops[(r + 1) % 14]["i"] - stops[r]["i"]) % len(loop)) * 0.5 for r in range(14)]
    print("board ok; loop %.0f px; stop gaps %s" % (total, [int(g) for g in gaps]))


if __name__ == "__main__":
    main()
