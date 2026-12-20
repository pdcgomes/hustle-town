#!/usr/bin/env python3
"""board_v2.py: the town board from scratch, composition first (review drafts, not wired into the game).

Three genuinely different compositions of the same game board, as flat-colour blockouts at 384x216:
building masses (roof plane + front face, the 3/4 board-map camera), the road loop, spurs to each door,
terrain, the reserved window rect, the week-clock overlay and the HUD strip. Plus a rough painted
colour key for the favourite.

Hard constraints (checked here, the script fails if one breaks):
  * 14 stops in ring order along one closed road (direction free); door -> spur -> stop on the road
  * every stop's hit rect >= 28x28 native px, no hit rect overlaps another, the window or the HUD
  * the road keeps out of the window rect (2 px margin) and the HUD strip
  * every pixel is on the 54-colour master palette and the art passes tools/art/check.py

Outputs:
  art/board/v2/blockout-{a,b,c}.png      flat blockouts, native
  art/board/v2/stops-{a,b,c}.json        draft board.json fragment: window, clock, path, stops (door, hit)
  art/board/v2/key-<fav>.png             painted colour key of the favourite
  art/sheets/board-v2-options@3x.png     contact sheet A/B/C + the key, labelled, with rationale

  python3 tools/art/board_v2.py
"""
from __future__ import annotations

import json
import math
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fonts  # noqa: E402
from check import orphans  # noqa: E402
from scene import LUM, C, Canvas, chk, ci, shift, tint, upscale  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/board/v2"
SHEETS = ROOT / "art/sheets"
W, H, HUD = 384, 216, 11
IDS = ["moms-basement", "burger-bunker", "megamart", "pawn-and-prosper", "crypto-kiosk", "bank-of-mild-regret",
       "polytechnic", "gig-o-matic-hq", "the-blocks", "rent-a-hovel", "kombucha-loft", "swole-gym",
       "club-velvet-hangover", "content-house"]
LABEL = ["MUM", "BURG", "MART", "PAWN", "CRYPT", "BANK", "POLY", "GIG", "BLOCK", "HOVEL", "KOMB", "SWOLE", "CLUB", "CONT"]
# identity colours carried over from the vignettes / v1 board: (roof, face, sign/accent)
LOOK = {
    0: ("coral1", "cyan2", "coral3"),     # Mum's: red roof, teal weatherboard
    1: ("green1", "gold3", "gold6"),      # Burger Bunker: army-green helmet roof, fried-orange bunker
    2: ("stone1", "stone0", "coral2"),    # Megamart: grey big box, red fascia
    3: ("gold2", "gold1", "gold6"),       # Pawn + Prosper: dark wood, brass
    4: ("cyan4", "cyan2", "green2"),      # Crypto kiosk: teal awning, green ticker
    5: ("stone2", "stone3", "gold6"),     # Bank: cream portico
    6: ("ink4", "ink5", "gold6"),         # Polytechnic: purple academe, gold crest
    7: ("ink2", "cyan1", "neon4"),        # Gig-O-Matic: dark glass, magenta neon
    8: ("ink3", "stone1", "tan4"),        # The Blocks: grey concrete
    9: ("brad2", "brad3", "stone2"),      # Rent-a-Hovel: brown shack
    10: ("green0", "tan1", "cyan4"),      # Kombucha loft: brick + green
    11: ("ink3", "tan3", "stone3"),       # Swole gym: orange + dark
    12: ("ink1", "ink3", "neon3"),        # Club Velvet Hangover: velvet dark, magenta neon
    13: ("stone4", "neon5", "neon3"),     # Content House: white + pink
}

# window sub-layout relative to its top-left (from board.json, unchanged in size)
WIN_SUB = {"title": (4, 4, 262, 11), "vignette": (4, 16, 112, 51), "portrait": (68, 16, 48, 51),
           "bubble": (4, 67, 112, 35), "menu": (120, 16, 146, 60), "done": (120, 82, 146, 20)}


# ============================================================================== layouts
# building: ring -> dict(x, y, w, rd, fh, door=dx, parts=[dict(x, y, w, rd, fh)], tall=(x, y, w, h) prop,
#   plinth=steps px, cap="gable"|"pediment"|"saw"). (x, y) = top-left of the roof plane; roof depth rd
#   (plan), then the front face fh tall; the door sits on the face's foot.
# filler: unlabelled background houses (no stop) that make a street read as a street.
# road: closed control points, clockwise from the TL turn. mode "spline" (Catmull-Rom) or "streets"
#   (straight runs, corners cut once).
OPTIONS = {}

# ---------------------------------------------------------------- A: Hillside Terraces
OPTIONS["a"] = dict(
    title="A  HILLSIDE TERRACES",
    window=(57, 67, 270, 106),
    clock=(354, 14, 19, 28),
    clock_tower=(352, 12, 23, 36),
    ground="green0",
    lines=[
        "The town climbs a hill to the north. The top lane zig-zags between a",
        "low terrace (big Megamart, Bunker, kiosk at the window's lip) and an",
        "upper one (Mum's, Pawn, the Bank on the crest, small = far), leaving",
        "garden pockets under each climb. The east side is a stack of tall",
        "slabs, the south one low lane with a duck pond. Window 6 px lower.",
    ],
    terrain=[
        ("hill", [(0, 11), (383, 11), (383, 112), (330, 70), (0, 70)], "green1"),
        ("hill", [(150, 11), (383, 11), (383, 34), (344, 36), (300, 30), (262, 30), (226, 22), (150, 22)], "green2"),
        ("hill", [(0, 11), (60, 11), (56, 22), (0, 26)], "green2"),
        ("wall", [(170, 64), (176, 50), (222, 50), (230, 64)]),
        ("wall", [(268, 64), (280, 56), (330, 56)]),
        ("wall", [(0, 50), (30, 52)]),
        ("hedge", (2, 12, 48, 34)),
        ("plaza", [(178, 52), (222, 52), (228, 64), (172, 64)]),
        ("steps", (192, 50, 16, 4)),
        ("lawn", [(276, 58), (326, 58), (326, 64), (272, 64)], "green2"),
        ("water", [(246, 190), (256, 184), (274, 184), (282, 190), (274, 198), (252, 198)]),
        ("grove", [(14, 132, 12), (74, 188, 10), (160, 192, 6), (370, 46, 8), (236, 28, 8), (98, 30, 6)]),
        ("trees", [(54, 34), (172, 26), (280, 54), (322, 60), (240, 192), (286, 186), (8, 52), (186, 60),
                   (210, 60), (12, 152), (30, 150), (370, 104), (62, 188), (174, 186)]),
        ("bench", [(198, 58), (182, 58)]),
    ],
    road=[(44, 70), (40, 56), (34, 47), (46, 52), (70, 60), (110, 61), (150, 61), (172, 56), (188, 43),
          (206, 42), (222, 48), (236, 60), (262, 60), (288, 52), (312, 48), (334, 52), (338, 70),
          (337, 100), (338, 150), (336, 190), (326, 206), (290, 207), (240, 206), (200, 207), (150, 207),
          (100, 207), (60, 206), (46, 196), (45, 160), (46, 120), (46, 90)],
    buildings={
        0: dict(x=8, y=15, w=34, rd=9, fh=16, cap="gable"),
        1: dict(x=58, y=34, w=36, rd=8, fh=15),
        2: dict(x=104, y=16, w=62, rd=14, fh=27, tall=(150, 10, 10, 8)),
        3: dict(x=184, y=13, w=28, rd=8, fh=16),
        4: dict(x=236, y=34, w=26, rd=7, fh=15, tall=(240, 20, 18, 13)),
        5: dict(x=286, y=13, w=50, rd=8, fh=17, plinth=4, cap="pediment"),
        6: dict(x=344, y=60, w=38, rd=10, fh=26, parts=[dict(x=370, y=50, w=10, rd=4, fh=12)]),
        7: dict(x=346, y=106, w=34, rd=8, fh=34, cap="saw"),
        8: dict(x=342, y=156, w=40, rd=8, fh=38),
        9: dict(x=286, y=182, w=26, rd=6, fh=15, cap="gable"),
        10: dict(x=186, y=177, w=46, rd=8, fh=18, cap="saw"),
        11: dict(x=108, y=178, w=38, rd=8, fh=17),
        12: dict(x=2, y=158, w=38, rd=10, fh=35, door=30),
        13: dict(x=2, y=78, w=36, rd=10, fh=24, door=28),
    },
    filler=[],
)

# ---------------------------------------------------------------- B: River Split
OPTIONS["b"] = dict(
    title="B  RIVER SPLIT",
    window=(57, 61, 270, 106),
    clock=(329, 16, 19, 28),
    clock_tower=(327, 12, 23, 40),
    ground="green0",
    lines=[
        "A river cuts corner to corner under the square and splits the town:",
        "Uptown on the north-west bank (the high street, the Bank on the",
        "quay, Mum's and the nightlife up the west lane), Downtown on the",
        "south-east bank (campus, Gig-O-Matic, Blocks, loft, gym). The loop",
        "crosses twice: Regret Bridge under the clock gate (NE) and the",
        "harbour bridge by the club (SW). Window unchanged.",
    ],
    terrain=[
        ("hill", [(0, 11), (150, 11), (140, 20), (90, 26), (40, 24), (0, 30)], "green1"),
        ("water", [(298, 11), (324, 11), (322, 40), (322, 61), (94, 166), (96, 190), (102, 215), (50, 215),
                   (54, 190), (60, 166), (296, 61), (298, 40)]),
        ("quay", [(240, 50), (296, 50), (296, 57), (240, 57)]),
        ("plaza", [(150, 42), (198, 42), (202, 57), (146, 57)]),
        ("lawn", [(350, 58), (383, 58), (383, 72), (350, 72)], "green1"),
        ("park", [(204, 176), (248, 176), (252, 198), (200, 198)]),
        ("pier", (64, 186, 22, 4)),
        ("grove", [(2, 150, 12), (330, 100, 8), (286, 176, 10), (152, 182, 8), (370, 196, 8)]),
        ("trees", [(48, 40), (112, 24), (258, 26), (374, 116), (212, 186), (242, 192), (226, 194),
                   (22, 104), (8, 102), (30, 150), (364, 130), (60, 30), (284, 34), (8, 210)]),
        ("bench", [(160, 50), (178, 50)]),
    ],
    road=[(46, 62), (50, 54), (80, 53), (130, 53), (180, 53), (230, 53), (276, 53), (300, 51), (326, 51),
          (338, 58), (340, 80), (338, 120), (339, 160), (338, 192), (326, 205), (290, 207), (240, 207),
          (190, 207), (140, 207), (106, 207), (76, 206), (52, 205), (42, 196), (43, 170), (46, 130),
          (46, 90)],
    buildings={
        0: dict(x=2, y=66, w=36, rd=9, fh=20, cap="gable", door=28),
        1: dict(x=6, y=22, w=40, rd=9, fh=14, door=30),
        2: dict(x=64, y=13, w=66, rd=14, fh=24, tall=(116, 8, 12, 6)),
        3: dict(x=170, y=25, w=26, rd=8, fh=15, cap="gable"),
        4: dict(x=208, y=28, w=26, rd=7, fh=14, tall=(212, 14, 18, 13)),
        5: dict(x=244, y=15, w=46, rd=8, fh=18, plinth=4, cap="pediment"),
        6: dict(x=352, y=18, w=31, rd=8, fh=28, parts=[dict(x=370, y=12, w=12, rd=3, fh=8)]),
        7: dict(x=348, y=80, w=35, rd=8, fh=34, cap="saw"),
        8: dict(x=344, y=136, w=39, rd=8, fh=56, door=10),
        9: dict(x=258, y=180, w=26, rd=6, fh=17, cap="gable"),
        10: dict(x=172, y=175, w=44, rd=8, fh=20, cap="saw"),
        11: dict(x=108, y=177, w=34, rd=8, fh=18),
        12: dict(x=2, y=164, w=36, rd=10, fh=30, door=28),
        13: dict(x=2, y=112, w=36, rd=10, fh=22, door=28),
    },
    filler=[],
)


# ---------------------------------------------------------------- C: Old Town Streets
OPTIONS["c"] = dict(
    title="C  OLD TOWN STREETS",
    window=(57, 61, 270, 106),
    clock=(6, 16, 19, 28),
    clock_tower=(4, 12, 23, 40),
    ground="ink2",
    lines=[
        "No park ring: a tight night town of paved streets. The loop jogs",
        "twice, and each jog opens a square: the market (N) and the canal (S),",
        "where the Hovel is a houseboat. Unlit filler terraces pack all four",
        "corners edge to edge between the 14 lit stops. Town-hall clock in the",
        "NW corner where the loop starts. Window unchanged.",
    ],
    terrain=[
        ("square", [(152, 47), (272, 47), (272, 59), (152, 59)], "ink4"),
        ("water", [(196, 196), (296, 196), (296, 215), (196, 215)]),
        ("square", [(196, 169), (292, 169), (292, 184), (196, 184)], "ink4"),
        ("stalls", [(162, 48, "coral2"), (178, 48, "cyan3"), (246, 48, "gold5"), (260, 48, "neon3")]),
        ("fountain", (244, 176)),
        ("bins", [(206, 34), (318, 92), (60, 104), (190, 196)]),
        ("trees", [(212, 52), (196, 52), (378, 196), (32, 108)]),
    ],
    road=[(46, 53), (150, 53), (158, 42), (264, 42), (272, 53), (346, 53), (346, 110), (336, 118),
          (336, 206), (302, 206), (294, 190), (198, 190), (190, 206), (46, 206)],
    mode="streets",
    road_r=4,
    buildings={
        0: dict(x=2, y=64, w=36, rd=8, fh=24, cap="gable", door=28),
        1: dict(x=52, y=24, w=34, rd=8, fh=18),
        2: dict(x=92, y=14, w=54, rd=12, fh=24, tall=(130, 9, 12, 5)),
        3: dict(x=160, y=14, w=26, rd=7, fh=17),
        4: dict(x=228, y=18, w=26, rd=6, fh=14, tall=(232, 12, 18, 6)),
        5: dict(x=288, y=14, w=52, rd=8, fh=24, plinth=4, cap="pediment"),
        6: dict(x=352, y=60, w=31, rd=8, fh=36, cap="gable"),
        7: dict(x=344, y=116, w=39, rd=8, fh=36, cap="saw"),
        8: dict(x=342, y=166, w=41, rd=8, fh=28, door=10),
        9: dict(x=232, y=196, w=40, rd=6, fh=12, boat=True, parts=[dict(x=240, y=190, w=22, rd=4, fh=8)]),
        10: dict(x=138, y=172, w=46, rd=8, fh=22, cap="saw"),
        11: dict(x=84, y=174, w=36, rd=8, fh=20),
        12: dict(x=2, y=158, w=38, rd=10, fh=34, door=30),
        13: dict(x=2, y=110, w=36, rd=8, fh=28, door=28),
    },
    filler=[
        (30, 20, 18, 6, 24), (186, 13, 24, 6, 18, "gable"), (256, 13, 30, 4, 8),
        (344, 13, 39, 6, 24, "gable"), (356, 106, 27, 4, 4), (278, 172, 18, 6, 20, "gable"),
        (0, 12, 2, 4, 4), (122, 194, 16, 4, 8), (40, 13, 50, 4, 4), (296, 172, 34, 6, 22),
    ],
)


# ============================================================================== geometry
def catmull(pts, step=0.5):
    """Closed Catmull-Rom through pts -> dense list of float points."""
    out = []
    n = len(pts)
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        seg = math.dist(p1, p2)
        k = max(2, int(seg / step))
        for j in range(k):
            t = j / k
            t2, t3 = t * t, t * t * t
            x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                       + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                       + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            out.append((x, y))
    return out


def arclen(dense):
    s = [0.0]
    for a, b in zip(dense, dense[1:] + dense[:1]):
        s.append(s[-1] + math.dist(a, b))
    return s  # len n+1, s[-1] = total


CAP_H = {"gable": 6, "pediment": 6, "saw": 4}


def road_dense(opt):
    if opt.get("mode") == "streets":
        pts = chaikin(opt["road"], 2)
        out = []
        for a, b in zip(pts, pts[1:] + pts[:1]):
            out += seg_pts(a, b)[:-1]
        return out
    return catmull(opt["road"])


def chaikin(pts, n, cut=5.0):
    """Corner cutting with a fixed cut length (px), so long straight streets stay straight."""
    for _ in range(n):
        q = []
        for a, b in zip(pts, pts[1:] + pts[:1]):
            d = math.dist(a, b)
            f = min(0.25, cut / d) if d else 0
            q += [(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f), (b[0] - (b[0] - a[0]) * f, b[1] - (b[1] - a[1]) * f)]
        pts = q
        cut /= 2
    return pts


def bbox(b):
    boxes = [(b["x"], b["y"], b["w"], b["rd"] + b["fh"] + b.get("plinth", 0))] + \
            [(p["x"], p["y"], p["w"], p["rd"] + p["fh"]) for p in b.get("parts", [])]
    if b.get("tall"):
        boxes.append(b["tall"])
    if b.get("cap"):
        boxes.append((b["x"], b["y"] - CAP_H[b["cap"]], b["w"], CAP_H[b["cap"]]))
    x0 = min(x for x, y, w, h in boxes)
    y0 = min(y for x, y, w, h in boxes)
    x1 = max(x + w for x, y, w, h in boxes)
    y1 = max(y + h for x, y, w, h in boxes)
    return x0, y0, x1 - x0, y1 - y0


def door_of(b):
    if b.get("boat"):
        return b["x"] + b.get("door", b["w"] // 2), min(p["y"] for p in b.get("parts", [b])) - 1
    return b["x"] + b.get("door", b["w"] // 2), b["y"] + b["rd"] + b["fh"] + b.get("plinth", 0)


def hit_of(b):
    x, y, w, h = bbox(b)
    if w < 28:
        x -= (28 - w) // 2
        w = 28
    if h < 28:                 # grow up to 28 px, but not into the HUD: then grow down over the doorstep
        y = max(HUD + 1, y - (28 - h))
        h = max(h, 28)
    if y < HUD + 1:            # tall props may poke into the HUD strip; the hit rect stops under it
        h -= HUD + 1 - y
        y = HUD + 1
    return x, y, w, h


def overlap(a, b, m=0):
    return a[0] < b[0] + b[2] + m and b[0] < a[0] + a[2] + m and a[1] < b[1] + b[3] + m and b[1] < a[1] + a[3] + m


def solve(opt):
    """Dense road, stops (nearest road point to each door, or the door itself if the road passes it), checks."""
    dense = road_dense(opt)
    s = arclen(dense)
    total = s[-1]
    stops = {}
    for r, b in opt["buildings"].items():
        if b.get("skip"):
            continue
        dx, dy = door_of(b)
        i = min(range(len(dense)), key=lambda k: math.dist(dense[k], (dx, dy + (-2 if b.get("boat") else 2))))
        stops[r] = dict(i=i, t=s[i], x=round(dense[i][0]), y=round(dense[i][1]), door=(dx, dy))
    errs = []
    # ring order: the stops' positions along the loop are cyclically monotonic (either direction)
    ts = [stops[r]["t"] for r in range(14)]
    fwd = [((ts[(r + 1) % 14] - ts[r]) % total) for r in range(14)]
    if abs(sum(fwd) - total) > 1:
        bwd = [((ts[r] - ts[(r + 1) % 14]) % total) for r in range(14)]
        if abs(sum(bwd) - total) > 1:
            errs.append("stops are not in ring order along the road")
        gaps = bwd
        direction = "anticlockwise"
    else:
        gaps = fwd
        direction = "clockwise" if _clockwise(dense) else "anticlockwise"
    wx, wy, ww, wh = opt["window"]
    win = (wx - 2, wy - 2, ww + 4, wh + 4)
    rr = opt.get("road_r", 3)
    for (x, y) in dense:
        if win[0] - rr <= x < win[0] + win[2] + rr and win[1] - rr <= y < win[1] + win[3] + rr:
            errs.append(f"road enters the window at {round(x)},{round(y)}")
            break
        if y - rr < HUD:
            errs.append(f"road enters the HUD at {round(x)},{round(y)}")
            break
    hits = {r: hit_of(b) for r, b in opt["buildings"].items() if not b.get("skip")}
    for r, h in hits.items():
        if overlap(h, (wx, wy, ww, wh)):
            errs.append(f"{LABEL[r]} hit overlaps the window")
        if h[1] < HUD:
            errs.append(f"{LABEL[r]} hit enters the HUD")
        for q, g in hits.items():
            if q > r and overlap(h, g):
                errs.append(f"{LABEL[r]} and {LABEL[q]} hit rects overlap")
    return dense, stops, gaps, direction, errs


def _clockwise(dense):
    a = sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(dense, dense[1:] + dense[:1]))
    return a > 0  # screen coords (y down): positive shoelace = clockwise


# ============================================================================== painting (blockout)
def disc(cv, x, y, r, c):
    for j in range(-r, r + 1):
        for i in range(-r, r + 1):
            if i * i + j * j <= r * r + r:
                cv.px(x + i, y + j, c)


def stroke(cv, pts, r, c):
    for (x, y) in pts:
        disc(cv, round(x), round(y), r, c)


def seg_pts(a, b):
    n = max(1, int(math.dist(a, b) * 2))
    return [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]


def terrain(cv, opt, painted=False):
    water = np.zeros((H, W), dtype=bool)
    for t in opt["terrain"]:
        kind = t[0]
        if kind in ("hill", "lawn"):
            cv.poly(t[1], t[2])
        elif kind == "water":
            m = cv.poly_mask(t[1])
            water |= m
            cv.b[m] = C["cyan1"]
        elif kind == "plaza":
            cv.poly(t[1], "stone0")
        elif kind == "square":
            cv.poly(t[1], t[2] if len(t) > 2 else "ink4")
        elif kind == "park":
            cv.poly(t[1], "green1")
        elif kind == "wall":      # terrace retaining wall: a lit top course over a dark face
            for a_, b_ in zip(t[1], t[1][1:]):
                for (x, y) in seg_pts(a_, b_):
                    cv.px(round(x), round(y), "stone1")
                    cv.px(round(x), round(y) + 1, "stone0")
                    cv.px(round(x), round(y) + 2, "ink3")
        elif kind == "quay":
            cv.poly(t[1], "stone1")
        elif kind == "hedge":
            x, y, w, h = t[1]
            cv.box(x, y, w, h, "green2")
            cv.box(x + 1, y + 1, w - 2, h - 2, "green2")
    # water bank: the first row of each water run is a light edge
    ys, xs = np.nonzero(water)
    for y, x in zip(ys.tolist(), xs.tolist()):
        if y > 0 and not water[y - 1, x]:
            cv.px(x, y, "cyan2")
    return water


def free_spot(opt, x, y, dense=None):
    """A tree may stand here: clear of every building, the road, the window and the HUD."""
    if y - 5 < HUD + 1:
        return False
    wx, wy, ww, wh = opt["window"]
    if wx - 6 <= x <= wx + ww + 5 and wy - 6 <= y <= wy + wh + 3:
        return False
    for b in list(opt["buildings"].values()):
        bx, by, bw, bh = bbox(b)
        if bx - 6 <= x <= bx + bw + 5 and by - 6 <= y <= by + bh + 6:
            return False
    for f in opt.get("filler", []):
        if f[0] - 6 <= x <= f[0] + f[2] + 5 and f[1] - 6 <= y <= f[1] + f[3] + f[4] + 6:
            return False
    tx, ty, tw, th = opt["clock_tower"]
    if tx - 6 <= x <= tx + tw + 5 and ty - 6 <= y <= ty + th + 6:
        return False
    for (rx, ry) in (dense or [])[::3]:
        if abs(rx - x) < 9 and abs(ry - y) < 9:
            return False
    return True


def props(cv, opt, painted=False, dense=None):
    for t in opt["terrain"]:
        kind = t[0]
        if kind == "fountain":
            x, y = t[1]
            cv.ellipse(x, y, 7, 4, "stone1")
            cv.ellipse(x, y, 5, 3, "cyan3")
            cv.rect(x - 1, y - 5, 2, 5, "stone2")
        elif kind == "trees":
            for (x, y) in t[1]:
                if free_spot(opt, x, y, dense):
                    tree(cv, x, y, painted)
        elif kind == "grove":     # a clump: trees packed on a 7 px staggered grid inside a radius
            for (gx, gy, rad) in t[1]:
                for j, yy in enumerate(range(gy - rad, gy + rad + 1, 6)):
                    for xx in range(gx - rad + (j % 2) * 4, gx + rad + 1, 8):
                        if (xx - gx) ** 2 + (yy - gy) ** 2 <= rad * rad and free_spot(opt, xx, yy, dense):
                            tree(cv, xx, yy, painted)
        elif kind == "steps":
            x, y, w, h = t[1]
            for k in range(0, h, 2):
                cv.hline(x, y + k, w, "stone1")
        elif kind == "bench":
            for (x, y) in t[1]:
                cv.rect(x, y, 8, 2, "gold2")
        elif kind == "pier":
            x, y, w, h = t[1]
            cv.rect(x - 1, y - 1, w + 2, h + 2, "ink0")
            cv.rect(x, y, w, h, "gold3")
            for k in range(x + 2, x + w, 6):
                cv.vline(k, y + h + 1, 3, "gold1")
        elif kind == "stalls":
            for (x, y, c) in t[1]:
                cv.rect(x - 1, y - 1, 12, 9, "ink0")
                cv.rect(x, y, 10, 3, c)
                cv.rect(x, y + 3, 10, 4, "gold2")
        elif kind == "bins":
            for (x, y) in t[1]:
                cv.rect(x, y, 4, 5, "ink0")
                cv.rect(x, y, 3, 4, "green0")


def tree(cv, x, y, painted=False):
    cv.ellipse(x + 2, y + 6, 4, 2, "green0" if not painted else "ink2")   # shadow
    cv.ellipse(x, y, 5, 5, "ink0")
    cv.ellipse(x, y, 4, 4, "green1")
    if painted:
        cv.ellipse(x - 1, y - 1, 2, 2, "green2")


def mass(cv, x, y, w, rd, fh, roof, face, cap=None, outline="ink0"):
    """One box in the board-map camera: roof plane (plan depth rd) over a front face fh tall, 1 px outline."""
    ch = CAP_H.get(cap, 0)
    cv.rect(x - 1, y - 1, w + 2, rd + fh + 2, outline)
    cv.rect(x, y, w, rd, roof)
    cv.rect(x, y + rd, w, fh, face)
    cv.hline(x, y + rd, w, shift(ci(face), -1))
    if cap == "gable":       # a ridge roof seen from the south: the gable triangle stands on the roof's front edge
        for k in range(ch + 1):
            cv.hline(x + w // 2 - k * w // (2 * ch) - 1, y + rd - ch + k - 1, 2 * (k * w // (2 * ch)) + 2, outline)
        for k in range(1, ch + 1):
            cv.hline(x + w // 2 - k * w // (2 * ch), y + rd - ch + k - 1, 2 * (k * w // (2 * ch)), roof)
        cv.rect(x, y, w, rd - 1, shift(ci(roof), -1))
    elif cap == "pediment":  # classical pediment over the face
        top = y + rd - ch
        for k in range(ch):
            half = (k + 1) * w // (2 * ch)
            cv.hline(x + w // 2 - half - 1, top + k, 2 * half + 2, outline)
            cv.hline(x + w // 2 - half + 1, top + k, max(0, 2 * half - 2), "stone3")
    elif cap == "saw":       # sawtooth north lights
        for i in range(0, w - 3, 8):
            for k in range(ch):
                cv.hline(x + i, y - ch + k, k * 2 + 2, outline)
                cv.hline(x + i + 1, y - ch + k, max(0, k * 2), roof)


def building_blockout(cv, r, b):
    roof, face, acc = LOOK[r]
    boxes = [(p["x"], p["y"], p["w"], p["rd"], p["fh"]) for p in b.get("parts", [])] + [(b["x"], b["y"], b["w"], b["rd"], b["fh"])]
    pl = b.get("plinth", 0)
    for (x, y, w, rd, fh) in boxes:   # cast shadow down-right, one step darker on whatever is there
        cv.shade(x + 2, y + 2, w, rd + fh + pl, -1)
    if b.get("tall"):
        tx, ty, tw, th = b["tall"]
        cv.rect(tx - 1, ty - 1, tw + 2, th + 2, "ink0")
        cv.rect(tx, ty, tw, th, acc)
    for i, (x, y, w, rd, fh) in enumerate(boxes):
        main = i == len(boxes) - 1
        mass(cv, x, y, w, rd, fh, roof, face, b.get("cap") if main else None)
    if pl:
        y = b["y"] + b["rd"] + b["fh"]
        cv.rect(b["x"] - 3, y, b["w"] + 6, pl, "stone1")
        for k in range(y + 1, y + pl, 2):
            cv.hline(b["x"] - 3, k, b["w"] + 6, "stone0")
        cv.hline(b["x"] - 3, y + pl, b["w"] + 6, "ink0")
    x, y, w, rd, fh = boxes[-1]
    lab = LABEL[r]
    tw = fonts.text_width(lab, "F5")
    sy = y + rd + 2
    cv.rect(x + (w - tw) // 2 - 2, sy, tw + 4, 8, "ink0")
    cv.text(lab, x + (w - tw) // 2, sy + 1, "gold7" if acc == "gold6" else acc, shadow=None)
    dx, dy = door_of(b)
    if b.get("boat"):
        cv.rect(dx - 2, dy - 3, 5, 4, "gold2")
        cv.vline(dx - 3, dy - 3, 4, "ink0")
        cv.vline(dx + 3, dy - 3, 4, "ink0")
    else:
        cv.rect(dx - 2, dy - 6 - pl, 5, 6, "ink0")


def filler(cv, f):
    x, y, w, rd, fh = f[:5]
    cap = f[5] if len(f) > 5 else None
    cv.shade(x + 2, y + 2, w, rd + fh, -1)
    mass(cv, x, y, w, rd, fh, "ink4", "ink3", cap)
    for wx in range(x + 3, x + w - 3, 7):   # unlit windows, one row per storey
        for wy in range(y + rd + 3, y + rd + fh - 4, 9):
            cv.rect(wx, wy, 3, 4, "ink2")


def stop_plate(cv, x, y, r):
    s = str(r)
    tw = fonts.text_width(s, "F5")
    hw = max(4, (tw + 3) // 2 + 1)
    cv.rect(x - hw, y - 3, 2 * hw + 1, 8, "ink0")
    cv.rect(x - hw + 1, y - 2, 2 * hw - 1, 6, "gold6")
    cv.text(s, x - tw // 2, y - 2, "ink0", shadow=None)


def window_rect(cv, opt, painted=False):
    wx, wy, ww, wh = opt["window"]
    if painted:
        cv.rect(wx - 1, wy - 1, ww + 2, wh + 2, "ink3")
        cv.rect(wx + 1, wy + 1, ww - 2, wh - 2, "ink2")
        return
    # what lies under the window, two steps darker, so the town reads as one picture under the reserved rect
    cv.remap(wx, wy, ww, wh, lambda c, X, Y: C["ink2"] if LUM[c] > 70 else C["ink1"])
    cv.box(wx, wy, ww, wh, "gold6")
    for k, (x, y, w, h) in WIN_SUB.items():
        cv.box(wx + x, wy + y, w, h, "ink4")
    t = f"WINDOW {wx},{wy} {ww}X{wh}"
    tw = fonts.text_width(t, "F5")
    cv.rect(wx + ww - tw - 8, wy + wh - 12, tw + 4, 8, "ink0")
    cv.text(t, wx + ww - tw - 6, wy + wh - 11, "gold6", shadow=None)


def clock(cv, opt, painted=False):
    x, y, w, h = opt["clock"]
    tx, ty, tw, th = opt["clock_tower"]
    cv.shade(tx + 2, ty + 2, tw, th, -1)
    cv.rect(tx - 1, ty - 1, tw + 2, th + 2, "ink0")
    cv.rect(tx, ty, tw, th, "stone1")
    cv.rect(tx, ty, tw, 4, "ink4")
    cx, cy = x + w // 2, y + 10
    cv.ellipse(cx + .5, cy + .5, 8, 8, "ink0")
    cv.ellipse(cx + .5, cy + .5, 7, 7, "stone3")
    cv.vline(cx, cy - 5, 6, "ink0")
    cv.hline(cx, cy, 4, "ink0")
    cv.rect(x + 2, y + 20, w - 4, 7, "ink0")
    cv.text_c("WK", x + w // 2, y + 21, "gold6", shadow=None)
    if not painted:
        cv.box(x - 1, y - 1, w + 2, h + 2, "coral3")


def hud(cv):
    cv.rect(0, 0, W, HUD, "ink0")
    cv.hline(0, HUD - 1, W, "gold2")
    cv.text("HUD", 3, 3, "ink5", shadow=None)


def road(cv, dense, water, painted=False, r=3):
    stroke(cv, dense, r + 1, "ink3" if not painted else "ink2")
    stroke(cv, dense, r, "stone0")
    tmp = Canvas(W, H, None)
    stroke(tmp, dense, r + 1, "ink0")
    over = (tmp.b >= 0) & water
    cv.b[over] = C["gold3"]
    edge = Canvas(W, H, None)
    stroke(edge, dense, r, "ink0")
    cv.b[over & (edge.b < 0)] = C["gold1"]


def spurs(cv, stops):
    for r, st in stops.items():
        stroke(cv, seg_pts(st["door"], (st["x"], st["y"])), 2, "ink3")
    for r, st in stops.items():
        stroke(cv, seg_pts(st["door"], (st["x"], st["y"])), 1, "stone0")


def blockout(key, opt):
    dense, stops, gaps, direction, errs = solve(opt)
    cv = Canvas(W, H, opt["ground"])
    water = terrain(cv, opt)
    road(cv, dense, water, r=opt.get("road_r", 3))
    spurs(cv, stops)
    props(cv, opt, dense=dense)
    things = [("f", f) for f in opt.get("filler", [])] + [("b", (r, b)) for r, b in opt["buildings"].items()]
    things.append(("c", None))

    def foot(t):
        if t[0] == "f":
            return t[1][1] + t[1][2 + 1] + t[1][4]
        if t[0] == "c":
            tx, ty, tw, th = opt["clock_tower"]
            return ty + th
        r, b = t[1]
        x, y, w, h = bbox(b)
        return y + h
    for t in sorted(things, key=foot):
        if t[0] == "f":
            filler(cv, t[1])
        elif t[0] == "c":
            clock(cv, opt)
        else:
            building_blockout(cv, *t[1])
    window_rect(cv, opt)
    for r, st in stops.items():
        stop_plate(cv, st["x"], st["y"], r)
    hud(cv)
    return cv, dense, stops, gaps, direction, errs



# ============================================================================== output
def stops_json(key, opt, dense, stops, gaps, direction):
    # closed path, from stop 0, a vertex every ~4 px, each stop is a vertex
    s = arclen(dense)
    total = s[-1]
    i0 = stops[0]["i"]
    seq = dense[i0:] + dense[:i0]
    ring_dir = 1
    t1 = (stops[1]["t"] - stops[0]["t"]) % total
    if t1 > total / 2:
        seq = [seq[0]] + seq[1:][::-1]
        ring_dir = -1
    pts, acc, last = [], 0.0, None
    for p in seq:
        if last is not None:
            acc += math.dist(last, p)
        last = p
        if not pts or acc >= 4:
            pts.append([round(p[0]), round(p[1])])
            acc = 0.0
    out_stops = []
    for r in range(14):
        st = stops[r]
        k = min(range(len(pts)), key=lambda j: math.dist(pts[j], (st["x"], st["y"])))
        pts[k] = [st["x"], st["y"]]
        hx, hy, hw, hh = hit_of(opt["buildings"][r])
        out_stops.append({"ring": r, "id": IDS[r], "x": st["x"], "y": st["y"],
                          "door": {"x": st["door"][0], "y": st["door"][1]},
                          "hit": {"x": hx, "y": hy, "w": hw, "h": hh}})
    wx, wy, ww, wh = opt["window"]
    win = {"x": wx, "y": wy, "w": ww, "h": wh}
    for k, (x, y, w, h) in WIN_SUB.items():
        win[k] = {"x": wx + x, "y": wy + y, "w": w, "h": h}
    cx, cy, cw, ch = opt["clock"]
    return {
        "draft": f"board v2 option {key.upper()}: composition blockout, not wired into the game",
        "title": opt["title"], "rationale": " ".join(opt["lines"]),
        "size": [W, H], "image": f"blockout-{key}.png",
        "hud": {"x": 0, "y": 0, "w": W, "h": HUD}, "window": win,
        "clock": {"x": cx, "y": cy, "w": cw, "h": ch},
        "ringDirection": direction, "stopGaps": {"min": round(min(gaps)), "max": round(max(gaps)),
                                                   "each": [round(g) for g in gaps]},
        "path": {"closed": True, "points": pts},
        "stops": out_stops,
    }


def clean_orphans(cv, keep=None):
    """Replace orphan pixels (check.py's rule) by their dominant neighbour until none are left."""
    for _ in range(6):
        bad = orphans(cv.b.astype(np.int32))
        if not bad:
            return
        for x, y in bad:
            nb = [int(cv.b[y + dy, x + dx]) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dx or dy]
            cv.b[y, x] = Counter(nb).most_common(1)[0][0]


# ============================================================================== colour key (painted, rough)
SIGN = ["MUM'S", "BUNKER", "MEGAMART", "PAWN", "CRYPTO", "BANK", "POLY", "GIG-O-MAT", "BLOCKS", "HOVELS",
        "KOMBUCHA", "SWOLE", "VELVET", "CONTENT"]


def h32(x, y, k=0):
    v = (x * 73856093) ^ (y * 19349663) ^ (k * 83492791)
    return (v ^ (v >> 13)) & 0xFFFF


def ground_texture(cv, mask_colour, tuft):
    """Grass tufts: 2-3 px horizontal clusters one step lighter, on a hashed grid (no single-pixel noise)."""
    base = C[mask_colour]
    for y in range(HUD + 1, H - 1, 3):
        for x in range(1, W - 4, 5):
            hv = h32(x, y)
            if hv % 7:
                continue
            xx, yy = x + hv % 3, y + (hv >> 3) % 2
            n = 2 + (hv >> 5) % 2
            if all(cv.get(xx + i, yy) == base for i in range(-1, n + 1)):
                for i in range(n):
                    cv.px(xx + i, yy, tuft)


def water_texture(cv, water):
    ys, xs = np.nonzero(water)
    for y, x in zip(ys.tolist(), xs.tolist()):
        if y % 4 == 0 and h32(x // 4, y) % 5 == 0 and cv.get(x, y) == C["cyan1"]:
            for i in range(3):
                if 0 <= x + i < W and water[y, x + i] and cv.get(x + i, y) == C["cyan1"]:
                    cv.px(x + i, y, "cyan2")
        elif (x + 2 * y) % 23 < 6 and cv.get(x, y) == C["cyan1"] and y % 2 == 0:
            cv.px(x, y, "cyan0")


def paint_mass(cv, x, y, w, rd, fh, roof, face, cap=None):
    mass(cv, x, y, w, rd, fh, roof, face, cap)
    cv.hline(x, y, w, shift(ci(roof), 1))                 # lit top edge
    cv.vline(x + w - 1, y, rd + fh, shift(ci(face), -1))  # shaded right edge
    cv.vline(x + w - 1, y, rd, shift(ci(roof), -1))


def lit_windows(cv, x, y, w, h, seed, step=7, ww=3, wh=4, lit="gold6", dark="ink1"):
    for j, wy in enumerate(range(y, y + h - wh + 1, wh + 4)):
        for i, wx in enumerate(range(x, x + w - ww + 1, step)):
            on = h32(i, j, seed) % 3 != 0
            cv.rect(wx, wy, ww, wh, lit if on else dark)
            if on:
                cv.hline(wx, wy, ww, "gold7")


def paint_building(cv, r, b):
    roof, face, acc = LOOK[r]
    boxes = [(p["x"], p["y"], p["w"], p["rd"], p["fh"]) for p in b.get("parts", [])] + [(b["x"], b["y"], b["w"], b["rd"], b["fh"])]
    pl = b.get("plinth", 0)
    for (x, y, w, rd, fh) in boxes:
        cv.shade(x + 2, y + 2, w, rd + fh + pl, -1)
    if b.get("tall"):
        tx, ty, tw, th = b["tall"]
        cv.vline(tx + tw // 2, ty + th, 4, "ink0")
        cv.rect(tx - 1, ty - 1, tw + 2, th + 2, "ink0")
        cv.rect(tx, ty, tw, th, "ink1")
        if r == 4:
            cv.text_c("-99%", tx + tw // 2, ty + (th - 5) // 2, "coral3", shadow=None)
        else:
            cv.rect(tx, ty, tw, th, acc)
    for i, (x, y, w, rd, fh) in enumerate(boxes):
        main = i == len(boxes) - 1
        paint_mass(cv, x, y, w, rd, fh, roof, face, b.get("cap") if main else None)
        if not main:
            lit_windows(cv, x + 2, y + rd + 2, w - 4, fh - 3, r * 7 + i, step=5)
    x, y, w, rd, fh = boxes[-1]
    fy = y + rd
    if b.get("boat"):
        cv.rect(x, fy + fh - 3, w, 3, "gold1")
        return
    # identity details
    if r == 5:      # bank: columns
        for cx in range(x + 3, x + w - 2, 5):
            cv.rect(cx, fy + 9, 2, fh - 9, "stone2")
            cv.vline(cx + 1, fy + 9, fh - 9, "stone1")
    elif r == 8:    # the blocks: a dense window grid
        lit_windows(cv, x + 3, fy + 10, w - 6, fh - 16, 8, step=5, ww=3, wh=3)
    elif r == 7:    # gig-o-matic glass tower: cyan glazing bands and a magenta neon line
        for gy in range(fy + 10, fy + fh - 8, 5):
            cv.hline(x + 2, gy, w - 4, "cyan2")
        cv.hline(x, fy, w, "neon4")
    elif r == 2:    # megamart: red fascia, glass doors
        cv.rect(x, fy, w, 9, "coral1")
        cv.rect(x + w // 2 - 7, fy + fh - 8, 14, 8, "cyan3")
        cv.vline(x + w // 2, fy + fh - 8, 8, "cyan1")
    elif r == 1:    # burger on the bunker roof
        cx = x + w // 2
        cv.ellipse(cx + .5, y - 1, 9, 4, "ink0")
        cv.ellipse(cx + .5, y - 2, 8, 3, "tan3")
        cv.hline(cx - 7, y, 16, "green1")
        cv.hline(cx - 6, y + 1, 14, "brad2")
    elif r == 12:   # club: velvet facade with a magenta door pool
        cv.rect(x + 3, fy + 12, w - 6, fh - 18, "ink2")
    elif r == 13:   # content house: ring light on the roof
        cv.ellipse(x + 8.5, y + 4.5, 4, 4, "neon6")
        cv.ellipse(x + 8.5, y + 4.5, 2, 2, "stone4")
    elif r == 6:    # polytechnic crest
        cv.rect(x + w // 2 - 3, fy + 11, 7, 7, "coral1")
        cv.rect(x + w // 2 - 2, fy + 12, 5, 5, "gold6")
    if r not in (5, 8, 2, 7):
        lit_windows(cv, x + 3, fy + 11, w - 6, fh - 16, r * 13, step=7)
    # sign band
    s = SIGN[r] if fonts.text_width(SIGN[r], "F5") <= w - 4 else LABEL[r]
    tw = fonts.text_width(s, "F5")
    sy = fy + 2
    cv.rect(x + (w - tw) // 2 - 2, sy, tw + 4, 8, "ink0")
    sc = {"gold6": "gold7"}.get(acc, acc)
    cv.text(s, x + (w - tw) // 2, sy + 1, sc, shadow=None)
    dx, dy = door_of(b)
    cv.rect(dx - 2, dy - 6 - pl, 5, 6, "ink0")
    cv.rect(dx - 1, dy - 5 - pl, 3, 5, "gold5" if r not in (7, 12) else "neon3")
    if pl:
        y2 = b["y"] + b["rd"] + b["fh"]
        cv.rect(b["x"] - 3, y2, b["w"] + 6, pl, "stone2")
        for k in range(y2 + 1, y2 + pl, 2):
            cv.hline(b["x"] - 3, k, b["w"] + 6, "stone1")
        cv.hline(b["x"] - 3, y2 + pl, b["w"] + 6, "ink0")


def lamps(cv, dense, opt, every=46):
    s = arclen(dense)
    out, nxt = [], 20.0
    for i, p in enumerate(dense):
        if s[i] >= nxt:
            nxt += every
            # outer side of the loop: push away from the window centre
            wx, wy, ww, wh = opt["window"]
            cx, cy = wx + ww / 2, wy + wh / 2
            vx, vy = p[0] - cx, p[1] - cy
            n = math.hypot(vx / ww, vy / wh) or 1
            lx, ly = round(p[0] + 6 * (vx / ww) / n), round(p[1] + 6 * (vy / wh) / n)
            out.append((lx, ly))
    return out


def colour_key(key, opt):
    dense, stops, gaps, direction, errs = solve(opt)
    cv = Canvas(W, H, opt["ground"])
    water = terrain(cv, opt, painted=True)
    ground_texture(cv, opt["ground"], "green1" if opt["ground"].startswith("green") else "ink3")
    if opt["ground"] == "green0":
        ground_texture(cv, "green1", "green2")
    water_texture(cv, water)
    # the square under the window: dark paving, the river still running through
    wx, wy, ww, wh = opt["window"]
    sq = np.zeros((H, W), dtype=bool)
    sq[wy - 1:wy + wh + 1, wx - 1:wx + ww + 1] = True
    cv.b[sq & ~water] = C["ink3"]
    for yy in range(wy + 3, wy + wh, 6):
        for xx in range(wx + (yy // 6 % 2) * 6, wx + ww, 12):
            if not water[yy, xx]:
                cv.hline(xx, yy, 5, "ink4")
    cv.box(wx - 2, wy - 2, ww + 4, wh + 4, "stone0")
    road(cv, dense, water, painted=True, r=opt.get("road_r", 3))
    # kerb light: road pixels whose upper neighbour is not road get the lit step
    rm = cv.b == C["stone0"]
    up = np.zeros_like(rm)
    up[1:] = rm[:-1]
    cv.b[rm & ~up] = C["stone1"]
    spurs(cv, stops)
    props(cv, opt, painted=True, dense=dense)
    things = [("b", (r, b)) for r, b in opt["buildings"].items()] + [("c", None)] + [("f", f) for f in opt.get("filler", [])]

    def foot(t):
        if t[0] == "c":
            return opt["clock_tower"][1] + opt["clock_tower"][3]
        if t[0] == "f":
            return t[1][1] + t[1][3] + t[1][4]
        x, y, w, h = bbox(t[1][1])
        return y + h
    for t in sorted(things, key=foot):
        if t[0] == "c":
            tx, ty, tw, th = opt["clock_tower"]
            cv.shade(tx + 2, ty + 2, tw, th, -1)
            paint_mass(cv, tx, ty, tw, 4, th - 4, "ink4", "stone2")
            cx, cy, cw, ch = opt["clock"]
            # the live board's clock face (art/board/board.png under its clock rect) + the week overlay
            live = json.loads((ROOT / "art/board/board.json").read_text())["clock"]
            face = Image.open(ROOT / "art/board/board.png").convert("RGBA").crop(
                (live["x"], live["y"], live["x"] + cw, live["y"] + ch))
            face.alpha_composite(Image.open(ROOT / "art/board/clock/week-03.png").convert("RGBA"))
            cv.blit(face, cx, cy)
        elif t[0] == "f":
            filler(cv, t[1])
        else:
            paint_building(cv, *t[1])
    # light: door spill, lamps, neon
    for r, st in stops.items():
        dx, dy = st["door"]
        if opt["buildings"][r].get("boat"):
            continue
        if r in (7, 12, 13):
            cv.pool(dx, dy + 2, 5, 2, ramp="neon", boost=1)
        else:
            cv.pool(dx, dy + 2, 5, 2, boost=1)
    for (lx, ly) in lamps(cv, dense, opt):
        if not free_spot(opt, lx, ly - 4):
            continue
        cv.pool(lx, ly + 1, 8, 4, boost=1)
        cv.vline(lx, ly - 7, 8, "ink0")
        cv.rect(lx - 1, ly - 9, 3, 2, "gold7")
    for r in (12,):
        b = opt["buildings"][r]
        cv.pool(b["x"] + b["w"] // 2, b["y"] + b["rd"] + 5, b["w"] // 2 + 6, 8, ramp="neon", boost=1, core=0.0)
    # neon reflections on the water under the club pier and the bridges' lamps
    ys, xs = np.nonzero(water)
    for y, x in zip(ys.tolist(), xs.tolist()):
        if y % 3 == 0 and (x + y) % 5 < 2 and cv.get(x, y) in (C["cyan1"], C["cyan0"]):
            for (lx, ly, ramp) in [(70, 196, "neon"), (310, 58, "gold"), (76, 210, "gold")]:
                if abs(x - lx) < 7 and 0 < y - ly < 16:
                    cv.px(x, y, "neon3" if ramp == "neon" else "gold5")
    # the idle panel as it sits on the square, and the HUD strip
    ix, iy = wx + 35, wy + 14
    cv.blit(Image.open(ROOT / "art/board/window/idle.png"), ix, iy)
    cv.rect(0, 0, W, HUD, "ink0")
    cv.hline(0, HUD - 1, W, "gold2")
    return cv


# ============================================================================== contact sheet
def sheet(panels, fav):
    pad, cap, txt = 8, 14, 44
    cols = 2
    rows = (len(panels) + 1) // 2
    sw = pad + cols * (W + pad)
    sh = 22 + rows * (cap + H + txt + pad)
    cv = Canvas(sw, sh, "ink0")
    cv.text("TOWN BOARD V2: THREE COMPOSITIONS FROM SCRATCH (BLOCKOUTS) + COLOUR KEY OF " + fav.upper(),
            pad, 6, "gold6", font="F5")
    for n, (title, img, lines) in enumerate(panels):
        col, row = n % cols, n // cols
        x = pad + col * (W + pad)
        y = 22 + row * (cap + H + txt + pad)
        cv.text(title, x, y + 2, "gold6" if title.startswith(fav.upper()) else "stone3", font="F7")
        cv.blit(img, x, y + cap)
        for k, ln in enumerate(lines):
            cv.text(ln.upper(), x, y + cap + H + 4 + k * 7, "stone2", shadow=None, font="F5")
    return cv


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    fav = "b"
    keys = sys.argv[1:] or list(OPTIONS)
    panels = []
    bad = 0
    for k in keys:
        opt = OPTIONS[k]
        cv, dense, stops, gaps, direction, errs = blockout(k, opt)
        clean_orphans(cv)
        cv.save(OUT / f"blockout-{k}.png")
        js = stops_json(k, opt, dense, stops, gaps, direction)
        (OUT / f"stops-{k}.json").write_text(json.dumps(js, indent=1) + "\n")
        print(f"{k}: {direction}, stop gaps {round(min(gaps))}-{round(max(gaps))} px", "; ".join(errs) or "ok")
        bad += len(errs)
        panels.append((opt["title"], cv, opt["lines"]))
    if fav in keys:
        kc = colour_key(fav, OPTIONS[fav])
        clean_orphans(kc)
        kc.save(OUT / f"key-{fav}.png")
        panels.append((f"{fav.upper()}  COLOUR KEY (ROUGH, IDLE PANEL AND WEEK CLOCK IN PLACE)", kc,
                       ["Night, gold key light, magenta and cyan only as light sources. Lamps and door",
                        "spill mark the loop; the river and the open water corners stay dark and calm,",
                        "so the lit stops and the two bridges carry the eye round the ring."]))
    if len(keys) == len(OPTIONS):
        SHEETS.mkdir(parents=True, exist_ok=True)
        upscale(sheet(panels, fav).image(), 3, SHEETS / "board-v2-options@3x.png")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
