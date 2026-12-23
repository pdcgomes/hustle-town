#!/usr/bin/env python3
"""board_v2b.py: board v2 option B "River Split": THE LIVE BOARD (adopted 2026-12-21, replacing v1).

The Director picked composition B from the three v2 blockouts (board_v2.py) and asked for a finished
painting to judge it properly. This is that painting, built the same way as the live board
(board_town.py): one board-map 3/4 camera (roof in plan + squashed south facade, QMOD storeys), the
board_ring_q kit (roofs, faces, windows, signs, doors, commit outline), shadows 3 px down-right.

The town: a river enters under the HUD in the north-east, runs under the town square (a paved deck the
idle panel sits on) and leaves through the harbour in the south-west. Uptown on the north-west bank
(Mum's, the Bunker, the high street with Megamart, Pawn, Crypto and the Bank on the quay; Content and
the Club down the west lane), Downtown on the south-east bank (Polytechnic campus, Gig-O-Matic, the
Blocks tower, Hovels, the Kombucha loft, Swole). The loop crosses the river twice: Regret Bridge (stone,
by the Bank and the week clock) and the harbour lift bridge (iron, by the Club).

Every building is drawn for its B footprint here; identities and gags are the live board's.

Outputs, live (art/board/): board.png, board-mild.png, board.json, clock/week-NN.png, staged-idle@3x.png,
staged-bunker(-mild)@3x.png, staged-{club-velvet-hangover,gig-o-matic-hq,megamart}@3x.png, guides@3x.png.
Source history (art/board/v2/b/): the same plates, board.json and clock, staged-idle@3x.png,
staged-window@3x.png, guides@3x.png; art/sheets/board-v2b-refined@3x.png (retired v1 beside it).

  python3 tools/art/board_v2b.py
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import board_organic as bo2  # noqa: E402
import board_ring as br  # noqa: E402
import board_ring_q as bq  # noqa: E402
import fonts  # noqa: E402
from scene import C, HOME, RAMPS, Canvas, chk, ci, shift, tint, upscale  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/board/v2/b"
LIVE = ROOT / "art/board"        # adopted 2026-12-21: this script also writes the live board
SHEETS = ROOT / "art/sheets"
W, H, HUD = 384, 216, 11
Q = bq.Q

IDS = ["moms-basement", "burger-bunker", "megamart", "pawn-and-prosper", "crypto-kiosk", "bank-of-mild-regret",
       "polytechnic", "gig-o-matic-hq", "the-blocks", "rent-a-hovel", "kombucha-loft", "swole-gym",
       "club-velvet-hangover", "content-house"]

WIN = (57, 61, 270, 106)
IDLE = (92, 75, 200, 76)

# ============================================================================== layout
# ring -> facade left x0, facade width w, ground line g (facade's last row is g - 1), storeys, roof depth,
# door x (default: facade centre). Face height = 15 + 6 * (storeys - 1).
SPEC = {
    0:  dict(x0=4, w=36, g=100, st=2, depth=11, door=31),        # Mum's: west lane, under the yard
    1:  dict(x0=6, w=40, g=50, st=1, depth=12, door=30),        # Burger Bunker: NW corner
    2:  dict(x0=68, w=62, g=48, st=2, depth=13),                # Megamart: the big box
    3:  dict(x0=148, w=30, g=48, st=3, depth=8),                # Pawn & Prosper
    4:  dict(x0=200, w=26, g=49, st=1, depth=12),               # Crypto kiosk
    5:  dict(x0=240, w=44, g=47, st=2, depth=10),               # Bank of Mild Regret, on the quay
    6:  dict(x0=350, w=33, g=50, st=2, depth=12, door=358),     # Polytechnic: NE corner
    7:  dict(x0=346, w=37, g=123, st=4, depth=8, door=354),     # Gig-O-Matic HQ: east side
    8:  dict(x0=346, w=37, g=200, st=7, depth=8, door=354),     # The Blocks: SE corner tower
    9:  dict(x0=256, w=30, g=203, st=2, depth=10),              # Rent-a-Hovel
    10: dict(x0=176, w=46, g=203, st=2, depth=10),              # Kombucha loft
    11: dict(x0=110, w=40, g=203, st=2, depth=11, door=123),    # Swole gym: door left of centre (shorter walk to the Club)
    12: dict(x0=3, w=37, g=202, st=3, depth=10, door=31),       # Club Velvet Hangover: SW corner
    13: dict(x0=3, w=37, g=147, st=2, depth=11, door=31),       # Content House: west lane
}

# The loop, clockwise from the NW turn: control points of a closed Catmull-Rom spline. The two bridge
# spans are kept level (Regret Bridge y 54, x 292..326; harbour bridge y 207, x 52..108).
LOOP = [
    (47, 66), (50, 58), (60, 55), (80, 55), (100, 55), (122, 54), (142, 55), (163, 55), (184, 54),
    (204, 55), (224, 55), (246, 54), (266, 55), (282, 54), (293, 51), (305, 49), (317, 51), (328, 55), (337, 61),
    (339, 76), (338, 96), (339, 116), (338, 136), (339, 156), (338, 176), (337, 194), (330, 205),
    (314, 207), (294, 208), (274, 207), (254, 208), (234, 207), (214, 208), (194, 207), (174, 208),
    (154, 207), (134, 207), (116, 207), (102, 204), (90, 202), (78, 201), (66, 202), (56, 204), (48, 202), (45, 192),
    (46, 176), (45, 158), (46, 140), (45, 122), (46, 104), (45, 86),
]
FORK = {0: (45, 104), 1: (49, 58), 6: (338, 60), 7: (338, 127), 8: (336, 200), 12: (46, 199), 13: (45, 151)}
PATH_R, SPUR_R = 4.0, 2.5

# The river: centreline with half-widths, north (under the HUD) to south (off the bottom edge).
RIVER = [(305, 4, 12), (305, 30, 12.5), (304, 48, 11), (299, 60, 11), (304, 70, 12), (309, 82, 12.5),
         (308, 94, 12.5), (298, 104, 12), (276, 112, 12), (240, 124, 12), (190, 138, 12), (150, 146, 12),
         (122, 152, 12.5), (104, 166, 13.5), (90, 181, 14.5), (81, 196, 15.5), (78, 212, 16), (77, 226, 16)]
PLAZA = (86, 69, 212, 88)        # the square: a paved deck over the river, the idle panel sits on it
CLOCK_TOWER = (322, 48)          # facade left x, ground line


# ============================================================================== colour helpers
def _dark_map():
    m = {}
    special = {"green0": "cyan1", "stone0": "ink3", "cyan0": "ink1", "gold0": "ink0", "coral0": "ink2",
               "neon0": "ink1", "ink0": "ink0", "brad0": "ink0", "skin0": "gold0", "tan0": "gold0"}
    for r, lst in RAMPS.items():
        for i in range(len(lst)):
            k = C[f"{r}{i}"]
            if HOME[k] != (r, i):
                continue
            m[k] = C[special[f"{r}{i}"]] if f"{r}{i}" in special else shift(k, -1)
    return m


DARK = _dark_map()


def darken(cv, mask):
    """Cast shadow: one step darker, grass and stone drop into the night blues."""
    ys, xs = np.nonzero(mask & (cv.b >= 0))
    for y, x in zip(ys.tolist(), xs.tolist()):
        cv.b[y, x] = DARK[int(cv.b[y, x])]


def shadow_ellipse(cv, cx, cy, rx, ry):
    darken(cv, bo2.ellipse_mask(cx, cy, rx, ry))


def cast(cv, b, extra_top=0, s=3):
    m = np.zeros((H, W), bool)
    m[max(HUD, b["roof_top"] - extra_top + s):b["g"] + s, b["x0"] + s:b["x1"] + 1 + s] = True
    m[b["roof_top"] - extra_top:b["g"], b["x0"] - 2:b["x1"] + 3] = False
    darken(cv, m)


# ============================================================================== geometry
def box(ring):
    s = SPEC[ring]
    face = 15 + 6 * (s["st"] - 1)
    x0, g = s["x0"], s["g"]
    return {"x0": x0, "x1": x0 + s["w"] - 1, "g": g, "face_top": g - face, "roof_top": g - face - s["depth"],
            "storeys": s["st"], "depth": s["depth"], "door_x": s.get("door", x0 + s["w"] // 2), "ring": ring}


def geometry():
    B = {r: box(r) for r in range(14)}
    loop, total = bo2.catmull(LOOP)
    stops, spurs = [], []
    for ring in range(14):
        b = B[ring]
        door = (b["door_x"], b["g"])
        tgt = FORK.get(ring, (door[0], door[1] + 6))
        d = np.hypot(loop[:, 0] - tgt[0], loop[:, 1] - tgt[1])
        if ring not in FORK:
            d[loop[:, 1] < door[1] + 3] = 1e9
        i = int(np.argmin(d))
        sx, sy = int(round(loop[i, 0])), int(round(loop[i, 1]))
        stops.append({"ring": ring, "id": IDS[ring], "x": sx, "y": sy, "i": i, "door": {"x": door[0], "y": door[1]}})
        start = (door[0] + .5, door[1] + 1.5)
        end = (sx + .5, sy + .5)
        spurs.append(bo2.bezier(start, (door[0] + .5, end[1]), end))
    return B, loop, total, stops, spurs


def river_pts():
    """Dense centreline (x, y, half-width, tx, ty), tangent pointing downstream."""
    pts = []
    for (a, b) in zip(RIVER, RIVER[1:]):
        n = int(math.hypot(b[0] - a[0], b[1] - a[1]) * 2) + 2
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        for t in np.linspace(0, 1, n, endpoint=False):
            pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t,
                        (b[0] - a[0]) / L, (b[1] - a[1]) / L))
    return np.array(pts)


def flow_field(wm):
    """Per water pixel: the downstream unit tangent of the nearest centreline point (smoothed)."""
    P = river_pts()
    ys, xs = np.nonzero(wm)
    tx = np.zeros(wm.shape); ty = np.zeros(wm.shape)
    for k in range(0, len(ys), 2000):
        y, x = ys[k:k + 2000, None] + .5, xs[k:k + 2000, None] + .5
        d = (P[None, :, 0] - x) ** 2 + (P[None, :, 1] - y) ** 2
        w = np.exp(-(d - d.min(1, keepdims=True)) / 60.0)
        vx = (w * P[None, :, 3]).sum(1); vy = (w * P[None, :, 4]).sum(1)
        n = np.hypot(vx, vy) + 1e-9
        tx[ys[k:k + 2000], xs[k:k + 2000]] = vx / n
        ty[ys[k:k + 2000], xs[k:k + 2000]] = vy / n
    return tx, ty


def river_mask():
    pts = []
    for (a, b) in zip(RIVER, RIVER[1:]):
        n = int(math.hypot(b[0] - a[0], b[1] - a[1]) * 2) + 2
        for t in np.linspace(0, 1, n, endpoint=False):
            pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t))
    m = np.zeros((H, W), bool)
    yy, xx = np.mgrid[0:H, 0:W]
    for (x, y, r) in pts:
        x0, x1 = int(max(0, x - r - 1)), int(min(W, x + r + 2))
        y0, y1 = int(max(0, y - r - 1)), int(min(H, y + r + 2))
        m[y0:y1, x0:x1] |= (xx[y0:y1, x0:x1] + .5 - x) ** 2 + (yy[y0:y1, x0:x1] + .5 - y) ** 2 <= r * r
    return m


# ============================================================================== ground
def grass(cv):
    """Night lawn: green0 base, tufts, clover patches, a few flowers. Deterministic hashes only."""
    cv.rect(0, 0, W, H, "green0")
    # clover / meadow patches: soft green1 blobs with a lit rim on top
    for (cx, cy, rx, ry) in ((20, 112, 10, 4), (372, 70, 9, 3), (238, 30, 8, 3), (140, 24, 7, 3), (150, 190, 6, 2),
                             (300, 190, 9, 3), (60, 30, 6, 2), (368, 214, 10, 3), (24, 156, 7, 2), (318, 104, 6, 2),
                             (70, 172, 5, 2), (320, 150, 6, 2), (198, 16, 6, 2), (12, 60, 6, 2)):
        m = bo2.ellipse_mask(cx, cy, rx, ry)
        for k in range(3):
            m |= bo2.ellipse_mask(cx + (k - 1) * rx * .6, cy + (k % 2) * 1.5 - .5, rx * .55, ry * .9)
        ys, xs = np.nonzero(m)
        for y, x in zip(ys.tolist(), xs.tolist()):
            if chk(x, y) or bo2.ellipse_mask(cx, cy, rx * .7, ry * .7)[y, x]:
                cv.b[y, x] = ci("green1")
    for i in range(0, W, 5):
        for j in range(HUD + 1, H, 6):
            h = ak.h32(i, j, 7)
            x, y = i + (h % 4), j + ((h >> 3) % 3)
            if cv.get(x, y) != ci("green0"):
                continue
            k = h % 9
            if k in (0, 1):
                cv.hline(x, y, 2, "green1")
            elif k == 2:
                cv.px(x, y, "green1"); cv.px(x + 2, y, "green1"); cv.px(x + 1, y - 1, "green1")
            elif k == 3 and (h >> 6) % 7 == 0:
                cv.px(x, y, ("gold6", "neon4", "stone3", "cyan4")[(h >> 9) % 4]); cv.px(x, y + 1, "green1")


def rrect(x, y, w, h, r):
    yy, xx = np.mgrid[0:H, 0:W]
    m = (xx >= x) & (xx < x + w) & (yy >= y) & (yy < y + h)
    for (cx, cy) in ((x + r, y + r), (x + w - 1 - r, y + r), (x + r, y + h - 1 - r), (x + w - 1 - r, y + h - 1 - r)):
        q = (np.abs(xx - cx) <= r) & (np.abs(yy - cy) <= r)
        out = (((xx < x + r) & (cx == x + r)) | ((xx > x + w - 1 - r) & (cx != x + r))) & \
              (((yy < y + r) & (cy == y + r)) | ((yy > y + h - 1 - r) & (cy != y + r)))
        m &= ~(q & out & ((xx - cx) ** 2 + (yy - cy) ** 2 > r * r + r))
    return m


def paint_mask(cv, m, base, lit, dark, drop=None):
    bo2.paint_mask(cv, m, base, lit, dark, drop=drop)


def plaza_mask():
    x, y, w, h = PLAZA
    m = rrect(x, y, w, h, 5)
    m |= bo2.ellipse_mask(x + 1, y + 44, 8, 15)               # west lobe: the founder's statue
    m |= bo2.ellipse_mask(x + w // 2 + 12, y + h, 22, 7)      # south lobe: the fountain
    m |= bo2.ellipse_mask(x + w - 1, y + 62, 8, 11)           # east lobe: a bench under a lamp
    return m


def plaza(cv, wm):
    """The square: a paved deck over the river. Flagstones in running bond, a lit kerb, a 4 px
    retaining face along the south edge with the culvert where the river comes out, and a glazed
    grate over the river's course so the water shows where it runs under."""
    m = plaza_mask()
    x, y, w, h = PLAZA
    paint_mask(cv, m, "ink3", "ink5", "ink2")
    ys, xs = np.nonzero(m)
    for yy, xx in zip(ys.tolist(), xs.tolist()):
        if cv.b[yy, xx] != ci("ink3"):
            continue
        r = (yy - y) % 5
        if r == 0 or (xx + ((yy - y) // 5) * 4) % 8 == 0:
            cv.b[yy, xx] = ci("ink2")
        elif ak.h32(xx // 8, (yy - y) // 5, 21) % 9 == 0:
            cv.b[yy, xx] = ci("ink4")
    # inner border: a band of pale flags 2 px inside the kerb
    inner = m.copy()
    for k in (1, 2):
        inner &= np.roll(m, k, 0) & np.roll(m, -k, 0) & np.roll(m, k, 1) & np.roll(m, -k, 1)
    inner2 = inner.copy()
    for k in (1, 2):
        inner2 &= np.roll(inner, k, 0) & np.roll(inner, -k, 0) & np.roll(inner, k, 1) & np.roll(inner, -k, 1)
    band = inner & ~inner2
    ys, xs = np.nonzero(band)
    for yy, xx in zip(ys.tolist(), xs.tolist()):
        cv.b[yy, xx] = ci("ink4") if (xx + yy) % 6 else ci("ink5")
    # the grate over the river's course
    g = m & wm
    gi = g & np.roll(g, 1, 0) & np.roll(g, -1, 0) & np.roll(g, 1, 1) & np.roll(g, -1, 1)
    ys, xs = np.nonzero(g)
    for yy, xx in zip(ys.tolist(), xs.tolist()):
        if not gi[yy, xx]:
            cv.b[yy, xx] = ci("stone1")
        elif xx % 4 == 0 or yy % 4 == 0:
            cv.b[yy, xx] = ci("ink2")
        else:
            cv.b[yy, xx] = ci("cyan2") if (xx + yy) % 9 == 0 else ci("cyan1")
    # south retaining face, 4 rows, with the culvert mouth over the water
    face = np.zeros_like(m)
    for k in range(1, 5):
        sh = np.zeros_like(m); sh[k:] = m[:-k]
        face |= sh & ~m
    ys, xs = np.nonzero(face)
    for yy, xx in zip(ys.tolist(), xs.tolist()):
        k = 1
        while k < 5 and not m[yy - k, xx]:
            k += 1
        if wm[yy, xx] and k >= 2:
            cv.b[yy, xx] = ci("ink1") if k >= 3 else ci("ink0")
            continue
        if k == 1:
            cv.b[yy, xx] = ci("stone2")
        elif (xx + (3 if k % 2 else 0)) % 6 == 0:
            cv.b[yy, xx] = ci("ink4")
        else:
            cv.b[yy, xx] = ci("stone1") if k == 2 else ci("stone0")
    under = np.zeros_like(m); under[5:] = m[:-5]
    under &= ~m & ~face
    cv.b[under & ~wm] = ci("ink1")
    cv.b[under & wm] = ci("cyan0")
    # where the river dives under the deck (upstream side): the water darkens into the culvert
    def grow(a, k):
        o = a.copy()
        for _ in range(k):
            o = o | np.roll(o, 1, 0) | np.roll(o, -1, 0) | np.roll(o, 1, 1) | np.roll(o, -1, 1)
        return o
    free = wm & ~m & ~face & ~under
    d1, d2, d3 = free & grow(m, 1), free & grow(m, 2), free & grow(m, 3)
    for y, x in zip(*[a.tolist() for a in np.nonzero(d3)]):
        if d1[y, x]:
            cv.b[y, x] = ci("ink1")
        elif d2[y, x] or chk(x, y):
            cv.b[y, x] = ci("cyan0")
    # where it comes out (the culvert in the south face): white water tumbling out, then trailing off
    src = under & wm
    dist = np.zeros(m.shape, int)
    for k in range(8, 0, -1):
        sh = np.zeros_like(m); sh[k:] = src[:-k]
        dist[sh] = k
    dist[~(wm & ~m & ~face & ~under)] = 0
    for y, x in zip(*[a.tolist() for a in np.nonzero(dist)]):
        k, h = dist[y, x], ak.h32(x, y, 23) % 8
        if (k <= 2 and h < 4) or (k <= 5 and h < 2) or h == 0:
            cv.b[y, x] = ci("stone3") if (h == 0 and k <= 2) else ci("cyan3") if k <= 4 else ci("cyan2")
    return m


def statue(cv, x, g):
    """The founder of Hustle Town on a plinth, pointing at the job centre. Someone gave it a cone."""
    shadow_ellipse(cv, x + 5, g + 1, 5, 1.5)
    cv.rect(x - 1, g - 6, 11, 7, "ink0"); cv.rect(x, g - 5, 9, 5, "stone1"); cv.hline(x, g - 5, 9, "stone2")
    cv.vline(x + 8, g - 5, 5, "stone0"); cv.hline(x + 2, g - 3, 5, "gold4")
    cv.stamp(x + 1, g - 19, [
        "...cc....",
        "..cCCc...",
        "..KKK....",
        "..KbbK...",
        "..KbK....",
        ".KbbbKKKK",
        "KbbbbbbbK",
        "KbbbbKKK.",
        ".KbbbK...",
        ".KbbbK...",
        ".KbKbK...",
        ".KbKbK...",
        ".KK.KK...",
    ], {"K": "ink0", "b": "cyan2", "c": "tan3", "C": "stone4"})
    cv.px(x + 3, g - 15, "cyan3"); cv.px(x + 3, g - 13, "cyan3")


def water(cv, wm):
    """River surface. Quay walls show their faces wherever land lies north of the water (the camera
    looks south), the far bank is a grass lip with reeds; then the ripples."""
    face = np.zeros_like(wm)
    for k in (1, 2, 3):
        dn = np.zeros_like(wm); dn[k:] = ~wm[:-k]
        face |= wm & dn
    lip = (np.roll(wm, 1, 0) | np.roll(wm, -1, 0) | np.roll(wm, 1, 1) | np.roll(wm, -1, 1)) & ~wm
    lip[:HUD] = False
    # uptown (west) bank: a dressed-stone quay coping, 2 px; downtown (east) bank: a grass lip
    west = lip & (np.roll(wm, -1, 1) | np.roll(wm, -1, 0))
    east = lip & ~west
    cv.b[east] = ci("green1")
    lip2 = (np.roll(west, -1, 1) | np.roll(west, 1, 0)) & ~wm & ~lip
    cv.b[lip2] = ci("stone2")
    cv.b[west] = ci("stone1")
    cv.b[wm] = ci("cyan1")
    cv.b[face] = ci("stone0")
    top = face & ~np.roll(face, 1, 0)
    cv.b[top] = ci("stone1")
    ys, xs = np.nonzero(face)
    for y, x in zip(ys.tolist(), xs.tolist()):
        if (x + (y % 2) * 3) % 6 == 0 and not top[y, x]:
            cv.b[y, x] = ci("ink4")
    shadow = wm & ~face & np.roll(face, 1, 0)
    cv.b[shadow] = ci("cyan0")
    sh2 = wm & ~face & ~shadow & np.roll(shadow, 1, 0)
    for y, x in zip(*[a.tolist() for a in np.nonzero(sh2)]):
        if chk(x, y):
            cv.b[y, x] = ci("cyan0")
    # downstream bank: a grass lip with a lit edge, and pale shallows along it
    east2 = (np.roll(east, 1, 1) | np.roll(east, -1, 1) | np.roll(east, 1, 0) | np.roll(east, -1, 0)) & ~wm & ~lip & ~lip2
    east2[:HUD] = False
    cv.b[east2] = ci("green1")
    cv.b[east] = ci("green2")
    shal = wm & ~face & ~shadow & (np.roll(east, 1, 1) | np.roll(east, -1, 1) | np.roll(east, -1, 0))
    for y, x in zip(*[a.tolist() for a in np.nonzero(shal)]):
        if (x + y) % 3:
            cv.b[y, x] = ci("cyan2")
    # current: 3-5 px streaks along the flow, the downstream end lit, so the water reads as running
    tx, ty = flow_field(wm)
    surf = wm & ~face & ~shadow & ~shal
    for y in range(HUD, H):
        for x in range(0, W):
            if not surf[y, x] or cv.b[y, x] != ci("cyan1"):
                continue
            h = ak.h32(x, y, 17)
            if h % 19:
                continue
            n = 3 + h % 3
            ps = [(int(round(x + tx[y, x] * i)), int(round(y + ty[y, x] * i))) for i in range(n)]
            if not all(0 <= px_ < W and 0 <= py < H and surf[py, px_] and cv.b[py, px_] == ci("cyan1") for px_, py in ps):
                continue
            for i, (px_, py) in enumerate(ps):
                cv.px(px_, py, "cyan3" if i == n - 1 and h % 2 else "cyan2")
    return face


def reeds(cv, pts):
    for (x, y) in pts:
        cv.vline(x, y - 3, 3, "green2"); cv.px(x, y - 4, "gold3"); cv.px(x + 1, y - 1, "green1")


def path_surface(cv, loop, spurs):
    m = bo2.stroke_mask(loop, PATH_R)
    for s in spurs:
        m |= bo2.stroke_mask(s, SPUR_R)
    m[:HUD + 2] = False
    paint_mask(cv, m, "stone0", "stone1", "ink3", drop="ink1")
    # setts: staggered joints, a few lighter stones
    ys, xs = np.nonzero(m)
    for y, x in zip(ys.tolist(), xs.tolist()):
        if cv.b[y, x] != ci("stone0"):
            continue
        h = ak.h32(x // 3, y // 3, 4)
        if (x + (y // 3) * 2) % 6 == 0 and y % 3 != 0 and h % 3 == 0:
            cv.b[y, x] = ci("ink4")
        elif h % 17 == 0 and x % 3 == 1:
            cv.b[y, x] = ci("stone1")
    return m


# ============================================================================== bridges
def span_of(pm, wm, xa, xb, ya, yb_):
    """Deck rows (path rows over this x range) and the water's extent under them."""
    cols = range(xa, xb + 1)
    rows = sorted({y for x in cols for y in np.nonzero(pm[ya:yb_, x])[0].tolist()})
    rows = [y + ya for y in rows]
    yt, yb = rows[0], rows[-1]
    wx = [x for x in cols if wm[yt:yb + 1, x].any()]
    return yt, yb, min(wx), max(wx)


def deck_cols(pm, xa, xb, ya, yb_):
    """Per column: (top row, bottom row) of the path inside the y window."""
    out = {}
    for x in range(xa, xb + 1):
        rows = np.nonzero(pm[ya:yb_, x])[0]
        if len(rows):
            out[x] = (ya + int(rows.min()), ya + int(rows.max()))
    return out


def regret_bridge(cv, pm, wm):
    """Regret Bridge (NE): a stone humpback over the river by the Bank. Flagged deck, balustraded
    parapets, the spandrel face with one arch, its reflection, lamps on the end piers."""
    wx = [x for x in range(280, 330) if wm[44:60, x].any()]
    wx0, wx1 = min(wx), max(wx)
    x0, x1 = wx0 - 4, wx1 + 4
    D = deck_cols(pm, x0, x1, 38, 64)
    wl = max(bt for _, bt in D.values()) + 6          # waterline under the face
    cx = (wx0 + wx1) / 2 + .5
    ar = (wx1 - wx0) / 2 - 1.5
    ah = wl - min(bt for _, bt in D.values()) - 3
    # spandrel face (stone blocks), the arch cut out of it
    for x, (tp, bt) in D.items():
        for y in range(bt + 1, wl + 1):
            k = y - bt - 1
            c = "stone1"
            if (y % 3 == 0) or ((x + (2 if (y // 3) % 2 else 0)) % 6 == 0):
                c = "stone0"
            if k == 0:
                c = "stone2"
            cv.px(x, y, c)
        cv.px(x, wl + 1, "ink1" if wm[wl + 1, x] else "ink3")
    for y in range(wl - int(ah) - 1, wl + 2):
        for x in range(x0, x1 + 1):
            e = ((x + .5 - cx) / ar) ** 2 + ((y + .5 - wl - 1) / ah) ** 2
            if e <= 1:
                cv.px(x, y, "ink1" if y < wl - 1 else "cyan0")
            elif e <= 1.35 and y <= wl and cv.get(x, y) in (ci("stone0"), ci("stone1")):
                cv.px(x, y, "stone3" if x < cx else "stone2")      # voussoirs, lit on the left
    cv.px(int(cx), wl - int(ah) - 2, "stone4"); cv.px(int(cx) - 1, wl - int(ah) - 2, "stone3")
    for x in (x0, x1):
        tp, bt = D[x]
        cv.vline(x, bt + 1, wl - bt, "stone0")
    # reflection of the arch and the face in the water
    for y in range(wl + 2, wl + 9):
        for x in range(wx0, wx1 + 1):
            if not wm[y, x]:
                continue
            e = ((x + .5 - cx) / ar) ** 2 + ((y + .5 - wl - 1) / ah) ** 2
            if e > 1.35 and y < wl + 5:
                cv.px(x, y, "cyan0")
            elif e > 1 and y < wl + 7 and chk(x, y):
                cv.px(x, y, "cyan2")
    # deck: pale flags, worn crown
    for x, (tp, bt) in D.items():
        for y in range(tp, bt + 1):
            cv.px(x, y, "stone2" if (x // 4 + (y - tp) // 3) % 2 else "stone1")
        cv.px(x, tp, "stone3")
    # parapets with balusters (north: top + 2 px face; south: top + 2 px face, over the deck's edge)
    for x, (tp, bt) in D.items():
        for (py, fh) in ((tp - 3, 2), (bt - 1, 2)):
            cv.px(x, py - 1, "ink0"); cv.px(x, py, "stone3")
            for j in range(fh):
                cv.px(x, py + 1 + j, "stone2" if (x - x0) % 3 == 1 else "stone1")
            cv.px(x, py + fh + 1, "ink0")
    for x in (x0 - 1, x1 + 1):
        tp, bt = D[x - 1 if x > x0 else x + 1]
        cv.vline(x, tp - 4, bt - tp + 5, "ink0")
    # end piers with lamps
    for px_ in (x0 - 2, x1 - 2):
        tp, bt = D[max(x0, min(x1, px_ + 1))]
        cv.rect(px_ - 1, tp - 6, 6, bt - tp + 9, "ink0")
        cv.rect(px_, tp - 5, 4, bt - tp + 7, "stone1"); cv.hline(px_, tp - 5, 4, "stone3"); cv.vline(px_ + 3, tp - 4, bt - tp + 6, "stone0")
        cv.vline(px_ + 1, tp - 15, 10, "ink0"); cv.vline(px_ + 2, tp - 15, 10, "ink3")
        cv.rect(px_, tp - 19, 4, 4, "ink0"); cv.rect(px_ + 1, tp - 18, 2, 2, "gold7"); cv.px(px_ + 1, tp - 18, "gold8")
        cv.hline(px_, tp - 20, 4, "ink2")
        # lamp reflections, broken, in the water under the face
        for k in range(0, 6, 2):
            yy = wl + 3 + k
            if wm[yy, px_ + 2]:
                cv.hline(px_ + 1 + (k % 4) // 2, yy, 2, "gold5")
    # plaque on the south parapet: REGRET
    tp, bt = D[int(cx)]
    cv.rect(int(cx) - 4, bt - 1, 9, 3, "ink0"); cv.hline(int(cx) - 3, bt, 7, "gold5"); cv.px(int(cx) - 3, bt, "gold6")
    return (x0, x1, wl)


def harbour_bridge(cv, pm, wm):
    """Harbour bridge (SW): an iron bowstring on stone abutments. Plank deck between two riveted
    rust-red trusses (the far one above the deck, the near one in front of it), hangers, a lamp."""
    wx = [x for x in range(40, 130) if wm[194:206, x].any()]
    wx0, wx1 = min(wx), max(wx)
    x0, x1 = wx0 - 3, wx1 + 3
    D = deck_cols(pm, x0, x1, 190, 216)
    wl = max(bt for _, bt in D.values()) + 4
    # abutments and the deck's underside girder
    for x, (tp, bt) in D.items():
        for y in range(bt + 1, min(H, wl + 1)):
            if wm[y, x] and x0 + 3 < x < x1 - 3:
                cv.px(x, y, "ink1" if y > bt + 2 else ("coral0" if y == bt + 2 else "coral1"))
            else:
                cv.px(x, y, "stone0" if (x + y) % 4 else "ink4")
    for x in range(wx0, wx1 + 1):
        for y in range(wl + 1, min(H, wl + 4)):
            if wm[y, x]:
                cv.px(x, y, "cyan0" if y < wl + 3 or chk(x, y) else cv.get(x, y))
    # deck planks
    for x, (tp, bt) in D.items():
        for y in range(tp, bt + 1):
            cv.px(x, y, "gold2" if x % 3 else "gold1")
        cv.px(x, tp, "gold3")
    sx0, sx1 = wx0 - 1, wx1 + 1
    span = sx1 - sx0

    def chord(x, rise):
        t = (x - sx0) / span
        return rise * 4 * t * (1 - t)
    # far truss (north): a thin arch above the deck's top edge, hangers down to the deck
    for x in range(sx0, sx1 + 1):
        tp, bt = D[x]
        a = int(round(tp - 1 - chord(x, 7)))
        cv.px(x, a - 1, "ink0"); cv.px(x, a, "coral1"); cv.px(x, tp - 1, "coral0")
        if (x - sx0) % 6 == 0 and a + 1 < tp - 1:
            cv.vline(x, a + 1, tp - 2 - a, "coral0")
    # near truss (south): a 2 px arch from the deck's bottom edge, hangers, riveted bottom chord
    for x in range(sx0, sx1 + 1):
        tp, bt = D[x]
        a = int(round(bt - 2 - chord(x, 8)))
        cv.px(x, a - 1, "ink0"); cv.px(x, a, "coral3" if x < (sx0 + sx1) // 2 else "coral2"); cv.px(x, a + 1, "coral1")
        if (x - sx0) % 6 == 3 and a + 2 < bt - 1:
            cv.vline(x, a + 2, bt - 3 - a, "coral1")
        cv.px(x, bt - 1, "coral2"); cv.px(x, bt, "coral1"); cv.px(x, bt + 1, "ink0")
        if (x - sx0) % 4 == 1:
            cv.px(x, bt, "coral3")
    for x in (sx0, sx1):
        tp, bt = D[x]
        cv.rect(x - 1, tp - 2, 3, bt - tp + 4, "ink0"); cv.vline(x, tp - 1, bt - tp + 2, "coral1")
        cv.px(x, tp - 1, "coral3")
    # a lamp on the west abutment
    tp, bt = D[x0]
    cv.vline(x0 - 1, tp - 12, 10, "ink0"); cv.vline(x0, tp - 12, 10, "ink3")
    cv.rect(x0 - 2, tp - 16, 4, 4, "ink0"); cv.rect(x0 - 1, tp - 15, 2, 2, "gold7")
    # reflection of the near truss
    for x in range(sx0, sx1 + 1):
        tp, bt = D[x]
        r = int(round(wl + 2 + chord(x, 7)))
        if r < H and wm[r, x] and x % 2 == 0:
            cv.px(x, r, "coral1")
    return (x0, x1, wl)


# ============================================================================== building kit
L_ = bq.layer
commit = bq.commit
qwin, qdoor, qsign, shopwin, face, roof_flat = bq.qwin, bq.qdoor, bq.qsign, bq.shopwin, bq.face, bq.roof_flat
box_prop = bq.box_prop


def spill(cv, x, g, rx=6, ramp=None):
    """Light from an open door / shop window on the ground in front of it: the ground one step up its
    own ramp (a coloured ramp only for neon and screens)."""
    cv.pool(x + .5, g + 2.5, rx, 2.6, ramp, 1, core=0.3)


def roof_texture(L, b, base, fleck, seed=1, step=(5, 3), inset=2):
    """Sparse 2 px weathering flecks on a flat roof (tar patches, gravel)."""
    x0, x1, y0, y1 = b["x0"] + inset, b["x1"] - inset, b["roof_top"] + inset, b["face_top"] - inset
    for y in range(y0, y1):
        for x in range(x0, x1 - 1):
            if L.get(x, y) == ci(base) and L.get(x + 1, y) == ci(base) and ak.h32(x // step[0], y // step[1], seed) % 6 == 0 \
                    and x % step[0] == 0:
                L.px(x, y, fleck); L.px(x + 1, y, fleck)


def storey_y(b, k):
    """Top row of the window band on upper storey k (0 = the topmost storey)."""
    return b["face_top"] + 2 + Q["storey"] * k


def lamp(cv, x, g):
    bo2.lamp(cv, x, g, pool=False)


def lamp_pool(cv, x, g):
    cv.pool(x + 1.5, g + 1, 8, 3.2, "gold", 1, core=0.3)


# ---------------------------------------------------------------- 0 Mum's
def p_moms(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    bq.roof_gable(L, b, ("coral0", "coral1", "coral2"))
    # moss on the north slope, a skylight
    for (mx, my) in ((x0 + 3, rt + 1), (x0 + 22, rt + 2), (x1 - 4, rt + 1)):
        L.hline(mx, my, 3, "green1"); L.px(mx + 1, my + 1, "green1")
    face(L, b, "clap", ("cyan1", "cyan2", "cyan3"))
    # upstairs: Mum waiting up behind lace curtains (lamp on), the landing light, the TV room
    y = storey_y(b, 0)
    L.rect(x0 + 2, y - 1, 9, 5, "ink1"); L.rect(x0 + 3, y, 7, 3, "gold6"); L.hline(x0 + 3, y, 7, "stone3")
    L.rect(x0 + 5, y + 1, 3, 2, "gold3"); L.px(x0 + 6, y, "gold3")
    qwin(L, x0 + 15, y, "blind", w=4)
    qwin(L, x1 - 8, y, "tv", w=5)
    bq.qsign(L, b, "MUM'S", "stone3", "ink1", cx=x0 + 12, w=23)
    qdoor(L, b["door_x"] - 2, g, ("coral0", "coral1", "coral2"))
    L.px(b["door_x"] - 4, g - 5, "gold7")
    # THE BASEMENT: half window at the foot, RGB glow + a CEO card
    L.rect(x0 + 1, g - 7, 21, 7, "ink0")
    L.rect(x0 + 2, g - 6, 4, 5, "neon3"); L.vline(x0 + 2, g - 6, 5, "cyan4"); L.vline(x0 + 5, g - 6, 5, "green2")
    L.text("CEO", x0 + 8, g - 6, "gold7", None)         # lit letters: a card has no room for a margin here
    # chimney
    L.rect(x1 - 10, rt - 3, 5, 3, "coral0"); L.hline(x1 - 10, rt - 3, 5, "stone2")
    L.rect(x1 - 10, rt, 5, 4, "coral1"); L.vline(x1 - 6, rt, 4, "coral0"); L.rect(x1 - 9, rt - 3, 3, 1, "ink1")
    commit(cv, L)
    cv.pool(x0 + 6, g + 1, 9, 2.2, "neon", 1, core=0.3)
    spill(cv, b["door_x"], g, 5)
    cv.stamp(x0 + 5, rt + 2, [".KKK.", "KsssK", "KsssK", ".KKk."], {"K": "ink0", "s": "stone3", "k": "ink2"})
    for (sx, sy, c) in ((x1 - 8, rt - 6, "ink5"), (x1 - 7, rt - 7, "ink5"), (x1 - 9, rt - 10, "ink6"), (x1 - 8, rt - 11, "ink6")):
        cv.px(sx, sy, c)


def yard(cv, x, y, w, h):
    """Mum's back yard: a mown square inside a low picket fence."""
    for i in range(x, x + w, 3):
        cv.vline(i, y + h - 3, 3, "stone2"); cv.px(i, y + h - 4, "stone3"); cv.px(i + 1, y + h, "cyan1")
    cv.hline(x, y + h - 2, w, "stone1")


def pizza_boxes(cv, x, g, n=3):
    for k in range(n):
        cv.rect(x, g - 2 - 2 * k, 7, 2, "tan4" if k % 2 else "tan3"); cv.hline(x, g - 1 - 2 * k, 7, "tan1")
    cv.box(x - 1, g - 1 - 2 * n, 9, 2 * n + 1, "ink0")


def washing_line(cv, px0, px1, ly, mild=False):
    """Two posts and a line across Mum's yard. Spicy: heart boxers and a bra (batch 1, as the live
    board). Mild: a pair of socks and Mum's cardigan. Same footprint, so only this patch differs."""
    for px_ in (px0, px1):
        shadow_ellipse(cv, px_ + 2, ly + 12, 2, 1)
        cv.rect(px_ - 1, ly - 1, 3, 14, "ink0"); cv.vline(px_, ly, 12, "stone2"); cv.px(px_, ly, "stone3")
    cv.hline(px0 + 1, ly + 1, px1 - px0 - 1, "stone3")
    if not mild:
        cv.stamp(px0 + 2, ly + 2, ["KKKKKKK", "KppppPK", "KphpppK", "KpppppK", "KppKppK", "KKK.KKK"],
                 {"K": "ink0", "p": "neon3", "P": "neon5", "h": "stone4"})
        cv.stamp(px0 + 10, ly + 2, ["K.....K", "KK...KK", "KwK.KwK", "KwwKwwK", ".KK.KK."], {"K": "ink0", "w": "stone3"})
    else:
        cv.stamp(px0 + 2, ly + 2, ["KKK.KKK", "KsK.KsK", "KsK.KsK", "KsKKKsK", "KssKssK", "KKKKKKK"],
                 {"K": "ink0", "s": "stone3"})
        cv.stamp(px0 + 9, ly + 2, ["KKKKKKKK", "KccKKccK", "KccbccKK", "KcccbcKc", "KcccccKK", "KKKKKKK."],
                 {"K": "ink0", "c": "green1", "b": "gold6"})


# ---------------------------------------------------------------- 1 Burger Bunker
def p_bunker(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    L.rect(x0, rt, x1 - x0 + 1, ft - rt, "green0")
    for y in range(rt, ft):
        for x in range(x0, x1 + 1):
            h = ak.h32(x // 4, y // 3, 11) % 7
            if h == 0:
                L.px(x, y, "green1")
            elif h == 1:
                L.px(x, y, "ink3")
            elif h == 2:
                L.px(x, y, "gold1")
    L.hline(x0, rt, x1 - x0 + 1, "stone2"); L.vline(x0, rt, ft - rt, "stone2")
    L.vline(x1, rt, ft - rt, "stone0"); L.hline(x0, ft - 1, x1 - x0 + 1, "stone0")
    L.rect(x0 + 3, rt + 3, 3, 3, "stone1"); L.hline(x0 + 3, rt + 3, 3, "stone3")      # periscope vent
    face(L, b, "conc", ("ink3", "green0", "green1"), seed=4)
    # drive-thru firing slit with the fryer glow; a menu slit on the right
    L.rect(x0 + 2, g - 6, 9, 3, "ink0"); L.hline(x0 + 3, g - 5, 7, "gold5"); L.px(x0 + 5, g - 5, "gold7")
    qdoor(L, b["door_x"] - 2, g, ("ink2", "ink3", "ink4"))
    L.rect(x1 - 7, g - 12, 6, 8, "ink0"); L.rect(x1 - 6, g - 11, 4, 6, "stone3")
    for k in range(3):
        L.hline(x1 - 6, g - 10 + 2 * k, 3, "ink2")
    bq.qsign(L, b, "BUNKER", "gold6", "ink1", cx=x0 + 15)      # after the door, whose lintel would cut its lower edge
    commit(cv, L)
    import town
    bx = (x0 + x1) // 2 - 3
    shadow_ellipse(cv, bx + 4, ft - 2, 15, 3)
    town.burger(cv, bx, ft - 23)
    spill(cv, b["door_x"], g, 5)
    for sx0 in (x0 - 2, x0 + 10):
        for k in range(2):
            bx_ = sx0 + k * 4
            cv.rect(bx_, g, 5, 3, "ink0"); cv.rect(bx_ + 1, g, 3, 2, "tan3"); cv.hline(bx_ + 1, g, 3, "tan4")


# ---------------------------------------------------------------- 2 Megamart
def p_megamart(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    roof_flat(L, b, "stone1", "coral1", "coral2", "coral0")
    for y in range(rt + 3, ft - 2, 2):
        L.hline(x0 + 3, y, x1 - x0 - 5, "stone0")
    roof_texture(L, b, "stone1", "stone2", seed=2, step=(7, 4))
    for sx in (x0 + 32,):                 # skylight strip
        L.rect(sx - 1, rt + 3, 14, 5, "ink1"); L.rect(sx, rt + 4, 12, 3, "cyan2"); L.hline(sx, rt + 4, 12, "cyan4")
        L.px(sx + 3, rt + 5, "cyan5")
    face(L, b, "corr", ("stone0", "stone1", "stone2"))
    # the red fascia band with the sign, 25 HRS over it on the upper storey
    yb = ft + 2
    for k in range(8):                     # office windows upstairs
        qwin(L, x0 + 4 + k * 7, yb + 1, ("lit", "blind", "lit", "dark", "lit", "lit", "blind", "dark")[k], w=4, h=2)
    # OPEN 25 HRS: a lit box sign standing on the roof's front edge
    sx0, sy0 = x0 + 3, ft - 8
    L.rect(sx0, sy0, 26, 7, "gold6"); L.hline(sx0, sy0, 26, "gold7"); L.hline(sx0, sy0 + 6, 26, "gold4")
    L.vline(sx0 + 25, sy0, 7, "gold4")
    L.text_c("25 HRS", sx0 + 13, sy0 + 1, "ink1", None)
    sy = bq.sign_y(b)
    L.rect(x0, sy - 1, x1 - x0 + 1, 9, "coral1"); L.hline(x0, sy - 1, x1 - x0 + 1, "coral2"); L.hline(x0, sy + 7, x1 - x0 + 1, "coral0")
    bq.qsign(L, b, "MEGAMART", "coral1", "stone4", cx=x0 + 24)
    L.px(x0 + 3, sy + 3, "gold7"); L.px(x1 - 3, sy + 3, "gold7")
    # glass sliding doors: fluorescent aisles
    cx = b["door_x"]
    L.rect(cx - 6, g - 7, 13, 7, "ink0"); L.rect(cx - 5, g - 6, 11, 6, "stone3")
    for k, sx in enumerate(range(cx - 4, cx + 6, 3)):
        L.rect(sx, g - 4, 2, 4, ("coral2", "green1", "cyan3", "gold5")[k % 4])
    L.vline(cx, g - 6, 6, "ink1")
    shopwin(L, x0 + 3, cx - 10, g, "lit")
    for i in range(x0 + 5, cx - 10, 3):
        L.rect(i, g - 4, 2, 2, ("coral2", "cyan3", "gold3")[i % 3])
    L.rect(x1 - 21, g - 7, 21, 7, "ink0"); L.rect(x1 - 20, g - 7, 19, 7, "gold6")
    L.text("-50%", x1 - 19, g - 6, "ink1", None)
    commit(cv, L)
    for ax in (x0 + 48, x0 + 55):          # AC units
        box_prop(cv, ax, rt + 3, 6, 3, 3, "stone2", "stone1")
        cv.rect(ax + 1, rt + 3, 4, 2, "ink3")
    spill(cv, cx, g, 8); spill(cv, x0 + 12, g, 6)
    # trolley corral on the forecourt
    cv.hline(x0 + 1, g + 1, 9, "stone2"); cv.vline(x0 + 1, g - 1, 3, "stone2"); cv.vline(x0 + 9, g - 1, 3, "stone2")


def pylon(cv, x, g):
    """Megamart's pylon sign in the lot: two posts, the M logo box, OPEN 25 HRS strip."""
    shadow_ellipse(cv, x + 6, g + 1, 6, 1.5)
    for px_ in (x + 2, x + 8):
        cv.rect(px_ - 1, g - 18, 3, 18, "ink0"); cv.vline(px_, g - 18, 18, "stone1")
    ak.panel(cv, x - 1, g - 30, 13, 11, ("coral0", "coral1", "coral2"))
    cv.text_c("M", x + 5, g - 27, "stone4", "coral0")
    cv.hline(x, g - 29, 11, "coral3")
    ak.panel(cv, x, g - 18, 11, 5, ("gold4", "gold5", "gold6"))
    cv.hline(x + 2, g - 16, 7, "ink2")


# ---------------------------------------------------------------- 3 Pawn & Prosper
def p_pawn(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    roof_flat(L, b, "ink4", "gold3", "gold4", "gold1")
    roof_texture(L, b, "ink4", "ink3", seed=5, step=(5, 3))
    L.rect(x0 + 4, rt + 3, 5, 3, "ink3"); L.hline(x0 + 4, rt + 3, 5, "ink5")
    face(L, b, "brick", ("gold1", "gold2", "gold3"), seed=31)
    L.hline(x0, ft + 1, x1 - x0 + 1, "stone2")
    y0 = storey_y(b, 0)
    for k, kd in enumerate(("blind", "lit", "dark")):
        qwin(L, x0 + 3 + k * 7, y0, kd, w=4)
    L.rect(x1 - 6, y0 - 1, 5, 5, "ink0"); L.rect(x1 - 5, y0, 3, 3, "ink1")
    L.px(x1 - 5, y0, "green2"); L.px(x1 - 4, y0 + 1, "green2"); L.px(x1 - 3, y0 + 2, "green2"); L.vline(x1 - 4, y0 - 1, 5, "green3")
    y1 = storey_y(b, 1)
    L.rect(x0 + 2, y1 - 1, x1 - x0 - 3, 5, "ink0")
    for k in range(4):                      # stacked TVs in the window
        L.rect(x0 + 3 + k * 6, y1, 5, 3, ("cyan2", "cyan3", "neon3", "cyan3")[k])
        L.px(x0 + 3 + k * 6, y1, "stone4")
    bq.qsign(L, b, "PAWN", "green0", "gold7", w=x1 - x0 - 6)
    L.rect(x0 + 2, g - 7, 15, 7, "ink0"); L.rect(x0 + 3, g - 6, 13, 5, "gold5")
    L.ellipse(x0 + 7.5, g - 2.5, 2.4, 1.8, "gold2"); L.vline(x0 + 8, g - 6, 3, "gold1")
    L.rect(x0 + 11, g - 5, 4, 2, "stone4")
    for i in range(x0 + 4, x0 + 16, 3):
        L.vline(i, g - 6, 5, "ink2")
    qdoor(L, x1 - 8, g, ("gold0", "gold1", "gold3"))
    commit(cv, L)
    # three gold balls on a bracket off the right corner
    cv.hline(x1 + 1, ft + 4, 5, "ink0"); cv.vline(x1 + 5, ft + 4, 3, "ink0")
    for (dx, dy) in ((5, 8), (3, 11), (7, 11)):
        cv.ellipse(x1 + dx + .5, ft + dy + .5, 1.8, 1.8, "ink0")
    for (dx, dy) in ((5, 8), (3, 11), (7, 11)):
        cv.ellipse(x1 + dx + .5, ft + dy + .5, 1.1, 1.1, "gold6"); cv.px(x1 + dx, ft + dy, "gold7")
    tx = x1 - 9
    cv.ellipse(tx + .5, rt + 3, 5, 2.6, "ink0"); cv.rect(tx - 4, rt + 3, 10, 5, "ink0")
    cv.rect(tx - 3, rt + 3, 8, 4, "gold1"); cv.ellipse(tx + .5, rt + 3, 4, 1.8, "gold3"); cv.vline(tx + 4, rt + 3, 4, "gold0")
    spill(cv, x1 - 6, g, 5); spill(cv, x0 + 9, g, 6)


# ---------------------------------------------------------------- 4 Crypto kiosk
def p_crypto(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    for i in range(x0 - 2, x1 + 3):
        L.vline(i, rt, ft - rt + 2, "cyan3" if ((i - x0) // 3) % 2 else "stone3")
    for y in range(rt + 3, ft, 4):          # the awning's canvas sags between its ribs
        for i in range(x0 - 2, x1 + 3):
            if ((i - x0) // 3) % 2:
                L.px(i, y, "cyan2")
            else:
                L.px(i, y, "stone2")
    L.hline(x0 - 2, rt, x1 - x0 + 5, "cyan4")
    for i in range(x0 - 2, x1 + 3, 3):      # scalloped lip
        L.px(i + 1, ft + 2, "cyan1")
    L.hline(x0 - 2, ft + 1, x1 - x0 + 5, "cyan1")
    face(L, b, "plain", ("ink3", "ink4", "ink5"))
    L.hline(x0, ft + 2, x1 - x0 + 1, "ink3")
    bq.qsign(L, b, "CRYPTO", "ink1", "cyan4")
    L.rect(x0, g - 7, 19, 7, "ink0")
    L.text("-99%", x0 + 1, g - 6, "coral3", None)
    L.rect(x1 - 5, g - 7, 5, 6, "gold5"); L.hline(x1 - 5, g - 5, 4, "ink0"); L.px(x1 - 3, g - 5, "cyan4")
    commit(cv, L)
    spill(cv, x0 + 9, g, 7)
    # the chart sign: green climb off the roof into the air, coral crash into the bin
    pts = [(x1 - 3, rt + 2), (x1 + 1, rt - 3), (x1 + 4, rt), (x1 + 8, rt - 9)]
    for a, c in zip(pts, pts[1:]):
        cv.line(*a, *c, "green2"); cv.line(a[0] + 1, a[1], c[0] + 1, c[1], "green1")
    crash = [(x1 + 8, rt - 9), (x1 + 11, g - 14), (x1 + 11, g - 8)]
    for a, c in zip(crash, crash[1:]):
        cv.line(*a, *c, "coral3"); cv.line(a[0] + 1, a[1], c[0] + 1, c[1], "coral1")
    cv.px(x1 + 8, rt - 10, "stone4")
    bx = x1 + 7
    shadow_ellipse(cv, bx + 7, g + 1, 4, 1.5)
    cv.rect(bx, g - 6, 9, 6, "ink0"); cv.rect(bx + 1, g - 5, 7, 5, "stone0"); cv.vline(bx + 1, g - 5, 5, "stone1")
    cv.ellipse(bx + 4.5, g - 6, 5, 2, "ink0"); cv.ellipse(bx + 4.5, g - 6, 3.6, 1.2, "ink2")
    cv.stamp(bx + 3, g - 8, [".c.", "ccc"], {"c": "coral3"})


# ---------------------------------------------------------------- 5 Bank of Mild Regret
def p_bank(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    cx = (x0 + x1) // 2
    L.rect(x0 - 2, rt, cx - x0 + 2, ft - rt, "stone3"); L.rect(cx, rt, x1 - cx + 3, ft - rt, "stone2")
    L.vline(cx, rt, ft - rt, "stone4")
    for y in range(rt + 2, ft, 3):
        L.hline(x0 - 2, y, cx - x0 + 2, "stone2"); L.hline(cx + 1, y, x1 - cx + 2, "stone1")
    L.vline(x1 + 2, rt, ft - rt, "stone1")
    L.poly([(x0 - 2, ft), (x1 + 2, ft), (cx, ft - 8)], "stone3")
    L.line(x0 - 2, ft, cx, ft - 8, "stone4"); L.line(cx + 1, ft - 7, x1 + 2, ft, "stone2")
    L.ellipse(cx + .5, ft - 2.5, 2.8, 2.4, "gold4"); L.ellipse(cx + .5, ft - 2.5, 2, 1.6, "gold6")
    L.px(cx - 1, ft - 2, "gold2"); L.px(cx + 2, ft - 2, "gold2"); L.hline(cx, ft - 1, 2, "gold2")
    L.rect(x0 - 1, ft, x1 - x0 + 3, 8, "stone3"); L.hline(x0 - 1, ft, x1 - x0 + 3, "ink0")
    L.hline(x0 - 1, ft + 1, x1 - x0 + 3, "stone4"); L.hline(x0 - 1, ft + 7, x1 - x0 + 3, "stone1")
    L.text_c("BANK", cx + 1, ft + 2, "ink2", None)
    L.rect(x0, ft + 8, x1 - x0 + 1, g - ft - 10, "ink4")
    for k, colx in enumerate(range(x0 + 1, x1 - 1, 7)):
        L.rect(colx, ft + 8, 4, g - ft - 10, "stone3"); L.vline(colx, ft + 8, g - ft - 10, "stone4")
        L.vline(colx + 3, ft + 8, g - ft - 10, "stone2")
        if colx + 7 < x1 - 2 and k % 2 == 0 and abs(colx + 5 - cx) > 5:
            L.rect(colx + 5, ft + 11, 1, 3, "gold5")       # lamplit gaps between the columns
    qdoor(L, cx - 2, g - 2, ("gold2", "gold3", "gold4"), w=6, h=8)
    L.rect(x0 - 2, g - 2, x1 - x0 + 5, 2, "stone2"); L.hline(x0 - 2, g - 2, x1 - x0 + 5, "stone3")
    commit(cv, L)
    cv.ellipse(cx + 8.5, rt + 5, 4, 3, "ink0"); cv.ellipse(cx + 8.5, rt + 5, 3, 2, "gold5"); cv.px(cx + 7, rt + 4, "gold7")
    spill(cv, cx + 1, g, 6)


# ---------------------------------------------------------------- week clock tower (overlay geometry = live)
def disc(L, cx, cy, r, col):
    """A round of odd width on a whole pixel: no flat-topped sides, no single-pixel spikes."""
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy <= r * r + .6 * r:
                L.px(cx + dx, cy + dy, col)


def clock_tower(cv, x, g):
    w = 25                                             # odd, so the dial has a middle pixel
    face_top = g - 33
    rt = face_top - 4
    b = {"x0": x, "x1": x + w - 1, "g": g, "face_top": face_top, "roof_top": rt, "depth": 4}
    cast(cv, b)
    L = L_()
    for j in range(face_top - rt):
        L.hline(x - 1, rt + j, w + 2, ("ink5", "ink4", "ink3", "ink3")[j])
    for xx in range(x + 2, x + w - 1, 4):
        L.vline(xx, rt + 1, face_top - rt - 1, "ink2")
    L.rect(x, face_top, w, g - face_top, "stone2")
    L.vline(x, face_top, g - face_top, "stone3"); L.vline(x + w - 1, face_top, g - face_top, "stone1")
    L.hline(x - 1, face_top, w + 2, "stone4"); L.hline(x, face_top + 1, w, "stone1")
    cx, cy = x + w // 2, face_top + 11
    disc(L, cx, cy, 9, "ink0"); disc(L, cx, cy, 8, "gold5"); disc(L, cx, cy, 7, "stone4")
    for k in (6, 7):
        for dx, dy in ((k, 0), (-k, 0), (0, k), (0, -k)):
            L.px(cx + dx, cy + dy, "ink2")
    L.px(cx, cy, "ink0")
    py = g - 11                                        # the week board; the number is part of the overlay
    L.rect(x, py, w, 11, "ink0"); L.rect(x + 1, py + 1, w - 2, 9, "ink1")
    L.stamp(x + 2, py + 3, ["w...w.w..w", "w...w.w.w.", "w.w.w.ww..", "w.w.w.w.w.", ".w.w..w..w"], {"w": "gold5"})
    commit(cv, L)
    return {"x": x, "y": face_top + 2, "w": w, "h": g - face_top - 2, "dial": (cx, cy), "num": (x + 13, py + 2, 11, 7)}


# ---------------------------------------------------------------- 6 Polytechnic
def p_poly(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    cx = (x0 + x1) // 2
    bq.roof_hip(L, b, ("ink2", "ink3", "ink4"))
    face(L, b, "brick", ("coral0", "coral1", "coral2"), seed=7)
    y = storey_y(b, 0)
    for wx in (x0 + 3, x0 + 9, x1 - 12, x1 - 6):
        L.rect(wx - 1, y - 1, 5, 5, "ink0"); L.rect(wx, y, 3, 3, "gold6"); L.hline(wx, y, 3, "gold5")
        L.px(wx - 1, y - 1, "coral1"); L.px(wx + 3, y - 1, "coral1")
    bq.qsign(L, b, "POLYTECH", "ink2", "stone4", cx=cx, w=x1 - x0 + 1)
    qdoor(L, b["door_x"] - 2, g, ("ink2", "ink3", "ink4"))
    shopwin(L, b["door_x"] + 6, x1 - 3, g)
    # bell cupola over the entrance with the college pennant
    tx0, ty = cx - 4, ft - 12
    L.rect(tx0, ty + 4, 9, 8, "stone2"); L.vline(tx0, ty + 4, 8, "stone3"); L.vline(tx0 + 8, ty + 4, 8, "stone1")
    L.rect(tx0 + 2, ty + 6, 5, 5, "ink1"); L.px(tx0 + 4, ty + 7, "gold5"); L.px(tx0 + 4, ty + 8, "gold6")
    L.poly([(tx0 - 1, ty + 4), (tx0 + 9, ty + 4), (tx0 + 4, ty)], "ink3")
    L.poly([(tx0 - 1, ty + 4), (tx0 + 4, ty), (tx0 + 4, ty + 4)], "ink4")
    L.vline(tx0 + 4, ty - 4, 4, "ink1"); L.stamp(tx0 + 5, ty - 4, ["cc.", "ccc", "c.."], {"c": "neon3"})
    commit(cv, L)
    spill(cv, b["door_x"], g, 5)


# ---------------------------------------------------------------- 7 Gig-O-Matic HQ
def p_gig(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    L.rect(x0, rt, x1 - x0 + 1, ft - rt, "ink2")
    for y in range(rt + 1, ft - 1, 3):
        for x in range(x0 + 1, x1 - 1, 5):
            L.rect(x, y, 4, 2, "cyan1"); L.px(x, y, "cyan2")
    L.hline(x0, rt, x1 - x0 + 1, "cyan3"); L.vline(x1, rt, ft - rt, "ink1")
    face(L, b, "plain", ("ink1", "ink2", "ink3"))
    # curtain wall: one sheet of dark glass, mullions every 5 px, floor slabs, a diagonal sky glint;
    # a few hot-desks still lit on the night shift
    fy0, fy1 = ft + 2, bq.sign_y(b) - 2
    L.rect(x0 + 1, fy0, x1 - x0 - 1, fy1 - fy0, "cyan1")
    for y in range(fy0, fy1):
        for x in range(x0 + 1, x1):
            d = (x - x0 + (y - fy0)) % 17
            if d in (0, 1) or d == 9:
                L.px(x, y, "cyan2")
    for x in range(x0 + 5, x1, 6):
        L.vline(x, fy0, fy1 - fy0, "ink2")
    for k in range(b["storeys"] - 1):
        y = storey_y(b, k) + 4
        if y < fy1:
            L.hline(x0 + 1, y, x1 - x0 - 1, "ink2")
    for (dx, k) in ((7, 0), (25, 1), (13, 2), (31, 2)):
        y = storey_y(b, k)
        L.rect(x0 + dx - 1, y, 4, 3, "gold5"); L.hline(x0 + dx - 1, y, 4, "gold6"); L.px(x0 + dx, y + 2, "ink1")
    # app logo, one star of five
    y = storey_y(b, 0)
    L.rect(x1 - 11, y - 2, 11, 8, "ink0"); L.rect(x1 - 9, y - 1, 7, 4, "neon3")
    for k in range(5):
        L.px(x1 - 10 + 2 * k, y + 4, "gold6" if k == 0 else "ink5")
    L.stamp(x1 - 8, y - 1, [".s.s.", "sssss", ".sss."], {"s": "stone4"})
    # the whole front is the sign; its hyphens are 2 px so the name fits inside it
    sy = bq.sign_y(b)
    br.sign5(L, (x0 + x1) // 2, sy, "", "neon3", "stone4", w=x1 - x0 + 1, outline=False)
    tx = x0 + 1
    for part in ("GIG", "-", "O", "-", "MAT"):
        if part == "-":
            L.hline(tx, sy + 3, 2, "stone4"); tx += 3
        else:
            tx = L.text(part, tx, sy + 1, "stone4", None)
    qdoor(L, b["door_x"] - 2, g, ("ink1", "ink2", "ink3"), glass=True)
    shopwin(L, b["door_x"] + 6, x1 - 3, g, "lit")
    commit(cv, L)
    cv.hline(x0 + 2, g, 8, "cyan2"); cv.hline(x0 + 4, g + 1, 5, "cyan1")      # its own puddle
    spill(cv, b["door_x"], g, 5, "cyan")
    bq.rain_q(cv, (x0 + x1) // 2 + 1, rt - 9, rt + 4)


# ---------------------------------------------------------------- 8 The Blocks
def p_blocks(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    roof_flat(L, b, "stone0", "stone1", "stone2", "ink4")
    roof_texture(L, b, "stone0", "ink4", seed=8, step=(4, 3))
    face(L, b, "conc", ("ink4", "stone0", "stone1"), seed=5)
    # every window tells on its flat
    kinds = ["lit", "dark", "lit", "dark", "blind", "lit", "tv", "dark", "lit", "dark", "neon", "lit"]
    for k in range(b["storeys"] - 1):
        y = storey_y(b, k)
        for j in range(4):
            wx = x0 + 4 + j * 9
            kd = kinds[(ak.h32(j, k, 4)) % len(kinds)]
            qwin(L, wx, y, kd, w=5, h=3, frame="ink2")
        if k in (1, 4):                    # balcony rails with washing
            L.hline(x0 + 2, y + 3, 15, "stone2"); L.hline(x0 + 2, y + 4, 15, "ink3")
            L.stamp(x0 + 4, y + 1, ["nn.cc.g", "n..c..g"], {"n": "neon4", "c": "cyan4", "g": "gold6"})
        if k == 3:
            L.rect(x1 - 9, y - 1, 7, 5, "ink0"); L.rect(x1 - 8, y, 5, 3, "coral2"); L.hline(x1 - 8, y, 5, "coral3")  # red curtains
    bq.qsign(L, b, "BLOCKS", "ink2", "stone4", cx=x0 + 14)
    qdoor(L, b["door_x"] - 2, g, ("ink2", "ink3", "ink4"), glass=True)
    shopwin(L, b["door_x"] + 6, x1 - 3, g, "lit")
    commit(cv, L)
    # satellite dishes clinging to the facade
    cv.stamp(x1 + 1, storey_y(b, 2) - 1, ["KK.", "ssK", "ssK", "KK."], {"K": "ink0", "s": "stone2"})
    cv.stamp(x0 - 3, storey_y(b, 4), [".KK", "Kss", "Kss", ".KK"], {"K": "ink0", "s": "stone2"})
    box_prop(cv, x0 + 3, rt + 2, 7, 2, 3, "stone1", "stone0")        # stair head
    spill(cv, b["door_x"], g, 5)


def rent_tower(cv, x, y):
    bq.water_tower_q(cv, x, y)


# ---------------------------------------------------------------- 9 Rent-a-Hovel
def p_hovel(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    for x in range(x0 - 2, x1 + 3):
        L.vline(x, rt + (x - x0) // 9, ft - rt - (x - x0) // 9 + 1, "stone1" if x % 2 else "stone0")
    L.hline(x0 - 2, ft + 1, x1 - x0 + 5, "stone0")
    L.rect(x0 + 6, rt + 2, 11, 7, "cyan2"); L.hline(x0 + 6, rt + 2, 11, "cyan3"); L.vline(x0 + 16, rt + 2, 7, "cyan1")
    for (bx, by) in ((x0 + 7, rt + 2), (x0 + 14, rt + 7), (x0 + 7, rt + 7)):
        L.rect(bx, by, 3, 2, "coral0"); L.px(bx, by, "coral2")
    L.rect(x1 - 7, rt + 4, 4, 3, "gold2"); L.px(x1 - 6, rt + 4, "gold3")       # rust patch
    face(L, b, "plank", ("gold0", "gold1", "gold2"))
    y = storey_y(b, 0)
    qwin(L, x0 + 3, y, "lit", w=4); L.hline(x0 + 2, y + 1, 6, "ink1")        # boarded across
    qwin(L, x1 - 8, y, "dark", w=4)
    qdoor(L, x1 - 7, g, ("gold0", "gold1", "gold2"))
    bq.qsign(L, b, "HOVELS", "stone3", "ink1", cx=x0 + 15)
    commit(cv, L)
    # TO LET board on a post in the side yard; somebody has painted an I in the gap
    bx, by = SPEC[b["ring"]].get("sign_x", x1 - 10), max(WIN[1] + WIN[3], rt - 6)
    cv.vline(bx + 13, by + 7, rt - by - 6, "gold1"); cv.vline(bx + 14, by + 7, rt - by - 6, "gold2")
    ak.panel(cv, bx, by, 29, 7, ("stone2", "stone3", "stone4"))
    e = cv.text("TO", bx + 2, by + 1, "coral1", None)
    e = cv.text("I", e + 1, by + 1, "cyan2", None)
    cv.text("LET", e + 1, by + 1, "coral1", None)
    cv.rect(x0 + 3, g - 3, 5, 3, "ink0"); cv.rect(x0 + 4, g - 3, 3, 2, "stone2"); cv.px(x0 + 5, g - 5, "cyan4")
    spill(cv, x1 - 5, g, 4)


# ---------------------------------------------------------------- 10 Kombucha loft
def p_kombucha(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    L.rect(x0, rt, x1 - x0 + 1, ft - rt, "green1")
    for y in range(rt, ft - 1, 5):
        L.hline(x0, y, x1 - x0 + 1, "cyan3"); L.hline(x0, y + 1, x1 - x0 + 1, "cyan2")
        for x in range(x0 + 3, x1, 6):
            L.px(x, y + 1, "cyan4")
        L.hline(x0, y + 2, x1 - x0 + 1, "green2")
        L.hline(x0, y + 4, x1 - x0 + 1, "green0")
    L.vline(x1, rt, ft - rt, "green0")
    face(L, b, "brick", ("gold2", "gold3", "gold4"), seed=17)
    y = storey_y(b, 0)
    for wx, kd in ((3, "dark"), (9, "blind"), (26, "lit"), (32, "lit"), (38, "lit")):
        qwin(L, x0 + wx, y, kd, w=4)
    L.rect(x0 + 2, g - 7, 11, 7, "ink0"); L.rect(x0 + 3, g - 6, 9, 6, "gold5")
    for j in range(g - 6, g, 2):
        L.hline(x0 + 3, j, 9, "gold4")
    for k in range(3):                     # SCOBY jars in the window
        L.rect(x0 + 4 + k * 3, g - 4, 2, 3, ("tan3", "gold6", "tan4")[k])
    qdoor(L, x1 - 9, g, ("gold1", "gold2", "gold3"), glass=True)
    bq.qsign(L, b, "KOMBUCHA", "green2", "ink1")
    commit(cv, L)
    for k, sx in enumerate(range(x0 + 1, x1, 3)):
        cv.px(sx, ft + 1, ("gold7", "neon4", "cyan4")[k % 3])
    vx, vy = x1 - 8, rt - 2
    cv.vline(vx, vy, 8, "ink0"); cv.px(vx, vy - 1, "gold6")
    cv.stamp(vx - 6, vy + 1, ["..#..........", ".##..........", "#############", ".##.........."], {"#": "gold5"})
    shadow_ellipse(cv, vx + 2, vy + 9, 2, 1)
    fx = x1 + 2
    cv.line(fx - 1, g - 3, fx + 3, g - 3, "neon4"); cv.line(fx - 1, g - 3, fx + 1, g, "neon4"); cv.line(fx + 3, g - 3, fx + 1, g, "neon4")
    spill(cv, x1 - 7, g, 5); spill(cv, x0 + 7, g, 5)


# ---------------------------------------------------------------- 11 Swole gym
def p_swole(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    cx = (x0 + x1) // 2
    roof_flat(L, b, "tan2", "tan3", "tan4", "tan1")
    cy = (rt + ft) // 2
    L.ellipse(cx + .5, cy + .5, 12, 4, "tan1")
    L.ellipse(cx + .5, cy + .5, 8, 2.5, "ink3")
    for (a, c) in (((cx - 12, cy), (cx - 16, cy - 3)), ((cx + 12, cy), (cx + 17, cy + 2)), ((cx - 4, cy - 4), (cx - 7, cy - 5))):
        L.line(*a, *c, "tan1")
    face(L, b, "conc", ("tan2", "tan3", "tan4"), seed=9)
    y = storey_y(b, 0)
    L.rect(x0 + 2, y - 1, 15, 5, "ink0"); L.rect(x0 + 3, y, 13, 3, "cyan1"); L.hline(x0 + 3, y, 13, "cyan2")
    L.rect(x1 - 16, y - 1, 15, 5, "ink0"); L.rect(x1 - 15, y, 13, 3, "cyan1"); L.hline(x1 - 15, y, 13, "cyan2")
    L.stamp(x0 + 7, y, ["k.k", "kkk", ".k."], {"k": "brad2"}); L.stamp(x1 - 11, y, ["k.k", "kkk", ".k."], {"k": "cyan3"})
    bq.qsign(L, b, "SWOLE", "ink1", "tan5")
    bq.ground_floor(L, b, ("lit", "dark"), ("ink1", "ink2", "ink3"), glass=True)
    commit(cv, L)
    shadow_ellipse(cv, cx + 3, cy + 3, 15, 2.5)
    cv.rect(cx - 12, cy - 2, 25, 3, "ink0"); cv.rect(cx - 11, cy - 1, 23, 1, "stone2")
    for px_ in (cx - 15, cx + 11):
        cv.rect(px_, cy - 6, 6, 9, "ink0"); cv.rect(px_ + 1, cy - 5, 4, 7, "ink2"); cv.vline(px_ + 1, cy - 5, 7, "ink4")
        cv.rect(px_ + 1, cy - 6, 4, 1, "ink3")
    sx = x1 + 2
    cv.ellipse(sx + 3.5, g - 9, 3.5, 1.5, "ink0")
    cv.rect(sx, g - 9, 7, 9, "ink0"); cv.rect(sx + 1, g - 8, 5, 8, "stone3"); cv.rect(sx + 1, g - 4, 5, 4, "tan3")
    cv.ellipse(sx + 3.5, g - 9, 2.6, 0.9, "neon3"); cv.vline(sx + 1, g - 8, 8, "stone4")
    spill(cv, b["door_x"], g, 5); spill(cv, x0 + 8, g, 5)


# ---------------------------------------------------------------- 12 Club Velvet Hangover
def p_club(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    cx = (x0 + x1) // 2
    roof_flat(L, b, "ink1", "ink3", "ink4", "ink2")
    L.rect(x0 + 5, rt + 3, 12, 5, "ink0"); L.rect(x0 + 6, rt + 4, 10, 3, "neon2")
    L.rect(x0 + 6, rt + 4, 5, 1, "cyan3"); L.rect(x0 + 11, rt + 6, 5, 1, "neon4")
    face(L, b, "brick", ("ink1", "ink2", "ink3"), seed=13)
    y = storey_y(b, 1)
    for wx in (x0 + 3, x0 + 10, x1 - 6):
        qwin(L, wx, y, "neon", w=3)
    door_x = b["door_x"]
    bq.qsign(L, b, "HANGOVER", "ink1", "cyan4", cx=cx + 1)
    L.rect(door_x - 4, g - 7, 9, 7, "neon1"); L.hline(door_x - 4, g - 7, 9, "neon2")
    qdoor(L, door_x - 2, g, ("neon0", "neon1", "neon2"), w=5, h=6)
    commit(cv, L)
    pts = Canvas.glyph_pts("VELVET", cx - 13, ft + 2, "F5P", 1)
    cv.neon(pts, "neon5", "neon1", "neon", radius=1)
    cv.pool(door_x + .5, g + 2.5, 8, 2.8, "neon", 1, core=0.35)
    cv.vline(door_x + 6, g - 4, 5, "gold6"); cv.px(door_x + 6, g - 5, "gold7")
    br.bouncer(cv, x0 + 8, g - 7)


# ---------------------------------------------------------------- 13 Content House
def p_content(cv, b, mild=False):
    L = L_()
    x0, x1, g, ft, rt = b["x0"], b["x1"], b["g"], b["face_top"], b["roof_top"]
    roof_flat(L, b, "stone3", "neon4", "neon5", "neon3")
    L.rect(x1 - 15, rt + 3, 11, 6, "stone4"); L.rect(x1 - 14, rt + 4, 9, 4, "cyan3"); L.hline(x1 - 14, rt + 4, 9, "cyan2")
    L.px(x1 - 11, rt + 6, "cyan5"); L.px(x1 - 8, rt + 6, "cyan5")
    face(L, b, "plain", ("stone2", "stone3", "stone4"))
    y = storey_y(b, 0)
    L.rect(x0 + 2, y - 1, x1 - x0 - 3, 5, "ink0"); L.rect(x0 + 3, y, x1 - x0 - 5, 3, "neon5")
    L.ellipse(x0 + 12.5, y + 1.5, 2.6, 2.2, "stone4"); L.px(x0 + 12, y + 1, "neon5"); L.px(x0 + 13, y + 1, "neon5")
    L.stamp(x0 + 16, y - 1, [".k.", "kkk", "k.k", "k.k"], {"k": "neon0"})
    bq.qsign(L, b, "CONTENT", "neon3", "stone4", cx=(x0 + x1) // 2 - 2)
    qdoor(L, b["door_x"] - 2, g, ("stone1", "stone2", "stone3"), glass=True)
    shopwin(L, x0 + 3, b["door_x"] - 6, g, "lit")
    commit(cv, L)
    lx, ly = x0 + 3, rt - 6
    cv.vline(lx + 3, ly + 6, 4, "ink3"); cv.vline(lx + 15, ly + 6, 4, "ink3")
    ak.panel(cv, lx, ly - 1, 25, 7, ("coral0", "coral1", "coral2"))
    cv.rect(lx + 2, ly + 1, 2, 2, "stone4")
    cv.text("LIVE", lx + 6, ly, "stone4", None)
    rx, ry = x1 - 19, rt + 5
    cv.ellipse(rx + .5, ry + .5, 3.5, 3.5, "ink0"); cv.ellipse(rx + .5, ry + .5, 2.6, 2.6, "stone4"); cv.ellipse(rx + .5, ry + .5, 1.4, 1.4, "ink3")
    cv.vline(rx, ry + 4, 4, "ink1")
    spill(cv, b["door_x"], g, 6)
    for (bx, by) in ((x0 + 3, g + 1), (x0 + 8, g + 1), (x0 + 5, g - 3)):
        box_prop(cv, bx - 2, by - 2, 4, 2, 3, "gold6", "gold5")


PAINTERS = {
    "moms-basement": p_moms, "burger-bunker": p_bunker, "megamart": p_megamart, "pawn-and-prosper": p_pawn,
    "crypto-kiosk": p_crypto, "bank-of-mild-regret": p_bank, "polytechnic": p_poly, "gig-o-matic-hq": p_gig,
    "the-blocks": p_blocks, "rent-a-hovel": p_hovel, "kombucha-loft": p_kombucha, "swole-gym": p_swole,
    "club-velvet-hangover": p_club, "content-house": p_content,
}


# ============================================================================== props and life
def tree(cv, x, g, r=6, seed=0, ramp="green"):
    shadow_ellipse(cv, x + 4, g, r + 1.5, r * .5)
    ak.tree(cv, x, g, r=r, trunk=3, seed=seed, ramp=ramp)


def bush(cv, x, g, w=7):
    shadow_ellipse(cv, x + w / 2 + 2, g, w / 2 + 1, 1.6)
    cv.ellipse(x + w / 2, g - 2.5, w / 2 + 1, 3.5, "ink0")
    cv.ellipse(x + w / 2, g - 2.5, w / 2, 2.7, "green1")
    cv.ellipse(x + w / 2 - 1, g - 3.5, w / 2 - 1.5, 1.4, "green2")
    for k in range(int(x) + 1, int(x + w), 3):
        cv.px(k, g - 1, "green0")


def hedge_run(cv, x, g, w):
    """A clipped hedge at the board angle: top face 3 rows, front face 3 rows."""
    shadow_ellipse(cv, x + w / 2 + 3, g + 1, w / 2 + 1, 1.5)
    cv.rect(x - 1, g - 7, w + 2, 8, "ink0")
    cv.rect(x, g - 6, w, 3, "green1"); cv.hline(x, g - 6, w, "green2")
    cv.rect(x, g - 3, w, 3, "green0")
    for i in range(x + 1, x + w - 1, 3):
        cv.px(i, g - 5, "green2" if (i // 3) % 2 else "green0")
        cv.px(i + 1, g - 2, "cyan1")


def flowerbed(cv, x, y, w, cols=("neon4", "gold6", "stone3")):
    cv.rect(x - 1, y - 1, w + 2, 5, "ink0")
    cv.rect(x, y, w, 3, "gold1"); cv.hline(x, y, w, "gold2")
    for i in range(w):
        if i % 2 == 0:
            cv.px(x + i, y + (i // 2) % 2, cols[(i // 2) % len(cols)])
            cv.px(x + i + 1, y + 1 + (i // 2) % 2, "green1")


def bench(cv, x, g):
    shadow_ellipse(cv, x + 7, g + 1, 5, 1.3)
    cv.rect(x - 1, g - 6, 11, 6, "ink0")
    cv.rect(x, g - 5, 9, 1, "gold4")
    cv.rect(x, g - 4, 9, 2, "gold3"); cv.hline(x, g - 3, 9, "gold2")
    cv.rect(x, g - 2, 9, 1, "gold1")
    cv.px(x + 1, g - 1, "ink2"); cv.px(x + 7, g - 1, "ink2")


def bin_(cv, x, g, lid="green1"):
    shadow_ellipse(cv, x + 5, g + 1, 3, 1.2)
    cv.rect(x - 1, g - 7, 7, 7, "ink0")
    cv.rect(x, g - 6, 5, 2, lid); cv.hline(x, g - 6, 5, shift(ci(lid), 1))
    cv.rect(x, g - 4, 5, 4, "ink3"); cv.vline(x, g - 4, 4, "ink4"); cv.vline(x + 4, g - 4, 4, "ink2")


def dumpster(cv, x, g):
    shadow_ellipse(cv, x + 8, g + 1, 6, 1.5)
    box_prop(cv, x, g - 8, 12, 3, 5, "green1", "green0")
    cv.hline(x + 1, g - 6, 10, "green2"); cv.px(x + 2, g - 2, "ink2"); cv.px(x + 9, g - 2, "ink2")
    cv.stamp(x + 3, g - 10, ["..kk", "kkk."], {"k": "ink2"})


def bin_bags(cv, x, g):
    bo2.bin_bags(cv, x, g)


def goose(cv, x, y, flip=False):
    """The town goose, neck up, honking at whoever is next."""
    shadow_ellipse(cv, x + 4, y + 1, 4, 1.2)
    cv.stamp(x, y - 9, [
        "...KK..",
        "..KwgK.",
        "..KwKK.",
        "..KwK..",
        "..KwK..",
        ".KKwwK.",
        "KwwwwwK",
        "KswwwwK",
        ".KKgKK.",
    ], {"K": "ink0", "w": "stone4", "s": "stone2", "g": "gold5"}, flip=flip)


def duck(cv, x, y, flip=False):
    cv.stamp(x, y, [".kk..", "kwwg.", "kwwwk", ".kkk."], {"k": "ink0", "w": "stone4", "g": "gold6"}, flip=flip)
    cv.hline(x - 2 if not flip else x + 4, y + 4, 3, "cyan2")


def duckling(cv, x, y):
    cv.stamp(x, y, ["kk.", "gyk"], {"k": "ink0", "g": "gold6", "y": "gold5"})


def cat(cv, x, y):
    br.cat(cv, x, y)


def boat(cv, x, y):
    """A rowing boat moored at the pier: hull in plan + a sliver of its side, oars shipped."""
    shadow_ellipse(cv, x + 9, y + 5, 9, 1.4)
    cv.ellipse(x + 8, y + 2, 9, 3.4, "ink0")
    cv.ellipse(x + 8, y + 2, 8, 2.5, "coral1")
    cv.ellipse(x + 8, y + 1.6, 6.5, 1.6, "gold2")
    cv.hline(x + 4, y + 1, 9, "gold3")
    cv.vline(x + 6, y, 3, "gold1"); cv.vline(x + 10, y, 3, "gold1")
    cv.hline(x + 2, y + 4, 13, "coral0")
    cv.line(x + 3, y - 2, x + 14, y + 4, "gold4")


def pier(cv, x, y, w, h):
    """Timber jetty in plan, planks across, posts down into the water on the near side."""
    cv.rect(x - 1, y - 1, w + 2, h + 2, "ink0")
    for i in range(x, x + w):
        cv.vline(i, y, h, "gold3" if (i - x) % 3 else "gold2")
    cv.hline(x, y, w, "gold4")
    for i in range(x + 1, x + w, 5):
        cv.vline(i, y + h + 1, 3, "gold1"); cv.px(i, y + h + 4, "cyan2")


def angler(cv, x, y):
    """Someone fishing off the pier at night, rod out over the water, a bucket."""
    cv.stamp(x, y - 8, [
        ".KK.",
        "KssK",
        ".KK.",
        "KbbK",
        "KbbK",
        "KbbK",
        ".KK.",
    ], {"K": "ink0", "s": "skin1", "b": "cyan2"})
    cv.line(x + 3, y - 6, x + 12, y - 12, "stone2")
    cv.line(x + 12, y - 12, x + 13, y - 2, "stone1")
    cv.px(x + 13, y - 1, "coral3")
    cv.rect(x - 4, y - 4, 4, 4, "ink0"); cv.rect(x - 3, y - 3, 2, 2, "stone1")


def lamp_post(cv, x, g):
    cv.pool(x + 1.5, g + 1, 7, 2.6, None, 1, core=0.3)
    bo2.lamp(cv, x, g, pool=False)


def bus_stop(cv, bx, g):
    """BUS / NEVER (batch 1): the stop the bus never serves; a cobweb, a shelter bench, nobody."""
    shadow_ellipse(cv, bx + 3, g + 1, 4, 1.2)
    br.bus_never(cv, bx, g)
    cv.px(bx + 9, g - 15, "stone2"); cv.px(bx + 10, g - 16, "stone2"); cv.px(bx + 11, g - 17, "stone2")
    cv.px(bx + 10, g - 14, "stone1"); cv.px(bx + 12, g - 15, "stone1")


def rate_board(cv, x, g):
    shadow_ellipse(cv, x + 12, g + 1, 9, 1.4)
    br.rate_board(cv, x, g)


def sofa_free(cv, x, g):
    """The Blocks' dumped sofa with a FREE sign (batch 1)."""
    shadow_ellipse(cv, x + 9, g + 1, 8, 1.5)
    cv.rect(x - 1, g - 9, 18, 10, "ink0")
    cv.rect(x, g - 8, 16, 3, "coral1"); cv.hline(x, g - 8, 16, "coral2")          # back cushions (top)
    cv.rect(x, g - 5, 16, 2, "coral2"); cv.hline(x, g - 5, 16, "coral3")          # seat
    cv.rect(x, g - 3, 16, 3, "coral1"); cv.vline(x + 15, g - 8, 8, "coral0")      # front
    cv.vline(x + 5, g - 8, 3, "coral0"); cv.vline(x + 10, g - 8, 3, "coral0")
    cv.px(x + 12, g - 4, "gold5"); cv.px(x + 3, g - 2, "coral0")
    ak.panel(cv, x + 2, g - 14, 18, 7, ("stone2", "stone3", "stone4"))
    cv.text("FREE", x + 3, g - 13, "coral1", None)


def rent_tower(cv, x, y):
    """RENT water tank on the Blocks roof: conical lid, banded tank, short legs to the roof."""
    shadow_ellipse(cv, x + 12, y + 18, 9, 2)
    for lx in (x + 2, x + 13):
        cv.vline(lx, y + 11, 7, "ink0"); cv.vline(lx + 1, y + 11, 7, "ink2")
    cv.line(x + 3, y + 12, x + 13, y + 17, "ink1"); cv.line(x + 13, y + 12, x + 3, y + 17, "ink1")
    cv.rect(x - 2, y - 1, 21, 14, "ink0")
    cv.rect(x - 1, y, 19, 12, "ink3"); cv.vline(x - 1, y, 12, "ink4"); cv.vline(x + 17, y, 12, "ink2")
    cv.hline(x - 1, y + 11, 19, "ink2")
    cv.ellipse(x + 8.5, y, 10.5, 3.4, "ink0"); cv.ellipse(x + 8.5, y, 9.5, 2.6, "stone1")     # lid, clear of the name
    cv.ellipse(x + 7.5, y - .5, 4.5, 1.2, "stone2"); cv.px(x + 8, y - 3, "stone3")
    cv.text("RENT", x, y + 5, "stone4", None, "F5")


def town_letters(cv, x, y):
    bq.town_sign_q(cv, x, y)


def town_sign(cv, x, y):
    """HUSTLE TOWN letters standing on the lawn in two staggered rows (HUSTLE behind, TOWN in front),
    every letter upright. The gag: a pigeon has claimed the H."""
    def row(word, lx, ly):
        for ch in word:
            w = fonts.text_width(ch, "F5")
            cv.hline(lx, ly + 5, w, "ink2"); cv.hline(lx + 1, ly + 6, w, "ink2")      # foot + cast shadow
            cv.text(ch, lx, ly, "stone4", None, font="F5")
            lx += w + 1
        return lx
    shadow_ellipse(cv, x + 15, y + 15, 12, 1.2)
    wa = fonts.text_width("HUSTLE", "F5")
    cv.swap(x - 2, y - 1, wa + 4, 16, {"green1": "green0", "green2": "green0"})      # mown: no tufts behind the letters
    wb = fonts.text_width("TOWN", "F5")
    row("HUSTLE", x, y)
    row("TOWN", x + (wa - wb) // 2, y + 8)
    px_ = x + wa - 4                                   # perched on the E
    cv.stamp(px_, y - 4, [".kk....", "kwgk...", ".kwwwkk", "..kkkk."],
             {"k": "ink0", "g": "cyan3", "w": "stone3"})
    cv.px(px_ - 1, y - 3, "gold5")


def trolley(cv, x, y):
    br.trolley(cv, x, y)


def wake(cv, x, y, w=6):
    cv.hline(x, y, 2, "cyan2"); cv.hline(x + w - 2, y + 1, 2, "cyan2"); cv.px(x + 2, y + 1, "cyan3")


# ============================================================================== render


CLOCK = {}


def render(mild=False, draft=False):
    B, loop, total, stops, spurs = geometry()
    cv = Canvas(W, H, "green0")
    grass(cv)
    wm = river_mask()
    wm[:HUD] = False
    water(cv, wm)
    plaza(cv, wm)
    pm = path_surface(cv, loop, spurs)
    regret_bridge(cv, pm, wm)
    harbour_bridge(cv, pm, wm)
    ground_details(cv, wm, pm)
    for r in range(14):
        cast(cv, B[r])
    sprites = []
    for r in range(14):
        fn = PAINTERS[IDS[r]]
        sprites.append((B[r]["g"], 0, lambda b=B[r], fn=fn: fn(cv, b, mild)))

    def add(g, fn):
        sprites.append((g, 1, fn))

    def _clock():
        CLOCK.update(clock_tower(cv, *CLOCK_TOWER))
    add(CLOCK_TOWER[1], _clock)
    for g, fn in props_list(B, mild):
        add(g, lambda fn=fn: fn(cv))
    for _, _, fn in sorted(sprites, key=lambda s: (s[0], s[1])):
        fn()
    cv.rect(0, 0, W, HUD, "ink0"); cv.hline(0, HUD - 1, W, "gold2")
    ak.deorphan(cv)
    return cv, loop, total, stops, spurs, B


def ground_details(cv, wm, pm):
    """Things painted flat on the ground before anything stands on it."""
    # reeds along the downtown (south-east) bank, lily pads in the slack water
    reeds(cv, [(319, 30), (320, 40), (322, 78), (323, 92), (130, 152), (106, 178), (98, 190), (64, 184), (61, 192)])
    for (x, y) in ((300, 26), (296, 40)):
        if wm[y, x]:
            cv.ellipse(x + .5, y + .5, 2.2, 1.2, "green1"); cv.px(x, y, "green2")


def props_list(B, mild):
    P = []

    def a(g, fn):
        P.append((g, fn))
    # ---- NW corner: Mum's yard (washing line, pizza boxes), a tree between the Bunker and Megamart
    a(53, lambda cv: yard(cv, 2, 53, 34, 14))
    a(66, lambda cv: washing_line(cv, 7, 24, 53, mild))
    a(63, lambda cv: pizza_boxes(cv, 28, 63))
    a(46, lambda cv: tree(cv, 57, 44, 6, 3))
    a(51, lambda cv: lamp_post(cv, 62, 50))
    # ---- high street
    a(50, lambda cv: pylon(cv, 134, 50))
    a(58, lambda cv: trolley(cv, 186, 58))
    a(50, lambda cv: lamp_post(cv, 191, 50))
    a(48, lambda cv: bin_(cv, 194, 48, "coral1"))
    a(26, lambda cv: tree(cv, 238, 24, 4, 5))
    # ---- the quay and Regret Bridge: the goose holds the bridge
    a(57, lambda cv: goose(cv, 280, 57))
    a(34, lambda cv: duck(cv, 300, 30)); a(36, lambda cv: duckling(cv, 307, 34)); a(37, lambda cv: duckling(cv, 311, 35))
    # ---- the Bank's rate board on the quay at the bridge foot (the bank's side of the river)
    a(72, lambda cv: rate_board(cv, 262, 72))         # wholly under the window when one is open, never half-cut
    # ---- NE: lawn past the bridge
    a(68, lambda cv: bush(cv, 352, 68, 6))
    a(70, lambda cv: bush(cv, 374, 70, 7))
    # ---- east side: between Gig and the Blocks
    a(138, lambda cv: bush(cv, 368, 138, 8))
    a(201, lambda cv: rent_tower(cv, 362, B[8]["roof_top"] - 12))
    # ---- SE corner: the FREE sofa by the Blocks door, a skip
    a(209, lambda cv: sofa_free(cv, 362, 209))
    a(212, lambda cv: tree(cv, 376, 214, 5, 9))
    # ---- bottom row
    a(201, lambda cv: town_sign(cv, 291, 183))
    a(203, lambda cv: bus_stop(cv, 236, 203))
    a(200, lambda cv: bench(cv, 244, 200))
    a(181, lambda cv: tree(cv, 230, 181, 5, 6))
    a(203, lambda cv: dumpster(cv, 155, 203))
    a(193, lambda cv: cat(cv, 158, 186))
    a(203, lambda cv: bin_bags(cv, 168, 203))
    a(203, lambda cv: lamp_post(cv, 172, 203))
    # ---- SW: the harbour
    a(190, lambda cv: pier(cv, 96, 186, 12, 4))
    a(176, lambda cv: boat(cv, 76, 172))
    a(186, lambda cv: angler(cv, 101, 186))
    a(186, lambda cv: duck(cv, 70, 184, flip=True))
    a(182, lambda cv: duck(cv, 92, 178))
    # ---- lamps on the inside of the loop
    for (lx, ly) in ((52, 96), (52, 172), (328, 108), (328, 178)):
        a(ly, lambda cv, lx=lx, ly=ly: lamp_post(cv, lx, ly))
    # ---- the square (seen around the idle panel)
    px_, py_, pw, ph = PLAZA
    a(py_ + 50, lambda cv: statue(cv, px_ - 5, py_ + 50))
    a(py_ + ph + 4, lambda cv: bo2.fountain(cv, px_ + pw // 2 + 12, py_ + ph + 3))
    a(py_ + 68, lambda cv: bench(cv, px_ + pw - 4, py_ + 68))
    a(py_ + 56, lambda cv: lamp_post(cv, px_ + pw + 2, py_ + 56))
    for (lx, ly) in ((px_ - 6, py_ + 4), (px_ + pw + 3, py_ + ph - 4)):
        a(ly, lambda cv, lx=lx, ly=ly: lamp_post(cv, lx, ly))
    a(py_ + 30, lambda cv: tree(cv, 70, py_ + 30, 6, 12))
    a(py_ + 70, lambda cv: tree(cv, 66, py_ + 72, 5, 13))
    a(py_ + 72, lambda cv: tree(cv, 312, py_ + 72, 6, 14))
    a(py_ + 48, lambda cv: bush(cv, 314, py_ + 48, 8))
    # ---- west lane
    a(106, lambda cv: bush(cv, 6, 106, 6))              # low: the CEO sign is right behind it
    a(104, lambda cv: bush(cv, 28, 106, 6))
    a(160, lambda cv: tree(cv, 12, 160, 5, 11))
    a(158, lambda cv: bench(cv, 24, 158))
    return P


def guides(cv, stops, B, path):
    from PIL import ImageDraw
    im = upscale(cv.image(), 3).convert("RGB")
    d = ImageDraw.Draw(im)

    def R(x, y, w, h, col, wd=1):
        d.rectangle([x * 3, y * 3, (x + w) * 3 - 1, (y + h) * 3 - 1], outline=col, width=wd)
    R(*WIN, (255, 80, 80), 2)
    R(*IDLE, (80, 255, 120), 2)
    for s in stops:
        b = B[s["ring"]]
        top = b["roof_top"] - 2
        R(b["x0"] - 1, top, b["x1"] - b["x0"] + 3, b["g"] - top + 1, (0, 220, 255))
        d.ellipse([s["x"] * 3 - 4, s["y"] * 3 - 4, s["x"] * 3 + 4, s["y"] * 3 + 4], fill=(255, 0, 200))
        d.text((s["x"] * 3 + 6, s["y"] * 3 - 14), str(s["ring"]), fill=(255, 255, 255))
    im.save(path)


# ============================================================================== contract, clock, staging
import ui_window as ui  # noqa: E402


def rect(x, y, w, h):
    return {"x": int(x), "y": int(y), "w": int(w), "h": int(h)}


def abs_rects(origin, rel):
    ox, oy = origin
    return {k: rect(ox + v[0], oy + v[1], v[2], v[3]) for k, v in rel.items()}


HIT_TOP = {1: 11}          # the Bunker's roof burger is part of the building


def hit_of(b):
    top = HIT_TOP.get(b["ring"], b["roof_top"] - 2)
    return rect(b["x0"] - 1, top, b["x1"] - b["x0"] + 3, b["g"] - top + 1)


def contract(loop, total, stops, B):
    n = len(loop)
    i0 = stops[0]["i"]
    step = 8
    idx = [(i0 + k) % n for k in range(n)][::step]
    pts = [[int(round(loop[i][0])), int(round(loop[i][1]))] for i in idx]
    out_stops = []
    for s_ in stops:
        k = ((s_["i"] - i0) % n) // step
        pts[k] = [s_["x"], s_["y"]]
        out_stops.append({"ring": s_["ring"], "id": s_["id"], "x": s_["x"], "y": s_["y"],
                          "door": dict(s_["door"]), "hit": hit_of(B[s_["ring"]])})
    wx, wy, ww, wh = WIN
    ix, iy, iw, ih = IDLE
    return {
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


def validate(doc):
    errs = []
    hits = [s_["hit"] for s_ in doc["stops"]]

    def ov(a, b):
        return a["x"] < b["x"] + b["w"] and b["x"] < a["x"] + a["w"] and a["y"] < b["y"] + b["h"] and b["y"] < a["y"] + a["h"]
    for i, h in enumerate(hits):
        if h["w"] < 28 or h["h"] < 28:
            errs.append(f"hit {i} too small {h}")
        if ov(h, doc["window"]):
            errs.append(f"hit {i} overlaps the window")
        if h["y"] < HUD:
            errs.append(f"hit {i} under the HUD")
        for j in range(i + 1, len(hits)):
            if ov(h, hits[j]):
                errs.append(f"hits {i} and {j} overlap")
    if [s_["ring"] for s_ in doc["stops"]] != list(range(14)):
        errs.append("ring order")
    win = doc["window"]
    for (x, y) in doc["path"]["points"]:
        if win["x"] - 2 <= x < win["x"] + win["w"] + 2 and win["y"] - 2 <= y < win["y"] + win["h"] + 2:
            errs.append(f"path point {x},{y} inside the window")
        if y < HUD + 2:
            errs.append(f"path point {x},{y} under the HUD")
    return errs


HOUR = {1: [(0, -1), (1, -2), (1, -3), (2, -4)], 2: [(1, 0), (2, -1), (3, -1), (4, -2)], 3: [(1, 0), (2, 0), (3, 0), (4, 0)]}


def clock_overlay(week, weeks=12):
    """The hands and the number, pasted at clock.x, clock.y. The short hand points at the week as if it were the hour."""
    c = CLOCK
    ov = Canvas(c["w"], c["h"], None)
    cx, cy = c["dial"][0] - c["x"], c["dial"][1] - c["y"]
    for dx, dy in ((3, 5), (5, 3)):                    # a dot for each hour between the dashes (the plate's clean-up drops lone pixels, so they live here)
        for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            ov.px(cx + sx * dx, cy + sy * dy, "stone1")
    for r in range(1, 6):
        ov.px(cx, cy - r, "ink0")
    turn, h = divmod((week - 1) % 12, 3)               # one quarter is drawn, the others are it turned round
    for dx, dy in HOUR[h + 1]:
        for _ in range(turn):
            dx, dy = -dy, dx
        ov.px(cx + dx, cy + dy, "coral2")
    ov.px(cx, cy, "ink0")
    from fonts import text_width
    nx, ny, nw, _nh = c["num"]
    s = str(week)
    ov.text(s, nx - c["x"] + (nw - text_width(s, "F7")) // 2, ny - c["y"], "gold7", None, "F7")
    return ov


def stage_idle(plate, stops, loop, week=3):
    import board_town as bt
    bt.IDLE = IDLE
    bt.CLOCK.clear(); bt.CLOCK.update(CLOCK)
    bt.clock_overlay = clock_overlay
    return bt.stage_idle(plate, stops, loop, week)


def stage_visit(plate, stops, loop, mild=False, mouth="mouth1"):
    import board_town as bt
    bt.WIN = WIN
    bt.CLOCK.clear(); bt.CLOCK.update(CLOCK)
    bt.clock_overlay = clock_overlay
    return bt.stage_visit(plate, stops, loop, mild=mild, mouth=mouth)


def write_live(cv, cm, doc, stops, loop):
    """The live board (art/board/): plates, contract, clock frames, and the review stagings the art
    README lists for it (idle, the bunker window spicy/mild, three more location windows, guides)."""
    import board_town as bt
    import loc_sheets
    LIVE.mkdir(parents=True, exist_ok=True)
    (LIVE / "clock").mkdir(exist_ok=True)
    cv.save(LIVE / "board.png")
    cm.save(LIVE / "board-mild.png")
    (LIVE / "board.json").write_text(json.dumps(doc, indent=1) + "\n")
    for wk in range(1, 25):  # Long games run to week 24; the hand takes a second lap
        clock_overlay(wk).save(LIVE / "clock" / f"week-{wk:02d}.png")
    upscale(stage_idle(cv, stops, loop).image(), 3).save(LIVE / "staged-idle@3x.png")
    upscale(stage_visit(cv, stops, loop).image(), 3).save(LIVE / "staged-bunker@3x.png")
    upscale(stage_visit(cm, stops, loop, mild=True, mouth="mouth2").image(), 3).save(LIVE / "staged-bunker-mild@3x.png")
    bt.WIN = WIN
    bt.CLOCK.clear(); bt.CLOCK.update(CLOCK)
    for lid in loc_sheets.STAGED:
        loc_sheets.staged(lid, (cv, loop, stops))
    bt.guides(cv, doc, LIVE / "guides@3x.png")


def sheet(live, new):
    """Side by side at 3x: retired v1 and the live board (v2 B), both staged idle, plates underneath."""
    from PIL import Image, ImageDraw
    pad, lab = 24, 40
    w3, h3 = W * 3, H * 3
    im = Image.new("RGB", (pad * 3 + w3 * 2, pad * 3 + lab * 2 + h3 * 2), (11, 7, 22))
    d = ImageDraw.Draw(im)
    cols = [("BOARD V1, RETIRED (board_town.py)", live), ("LIVE BOARD: V2 B RIVER SPLIT (art/board/board.png)", new)]
    for k, (title, (plate, staged)) in enumerate(cols):
        x = pad + k * (w3 + pad)
        t = Canvas(w3 // 3, 12, None)
        t.text(title, 0, 2, "gold6", "ink0", "F7")
        im.paste(upscale(t.image(), 3), (x, pad - 6), upscale(t.image(), 3))
        im.paste(upscale(staged.image(), 3).convert("RGB"), (x, pad + lab))
        im.paste(upscale(plate.image(), 3).convert("RGB"), (x, pad * 2 + lab + h3))
    return im


def main():
    import board_town as bt
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "clock").mkdir(exist_ok=True)
    cv, loop, total, stops, spurs, B = render(False)
    cm, *_ = render(True)
    diff = np.argwhere(cv.b != cm.b)
    print("spicy/mild differ in", len(diff), "px, bbox",
          (diff.min(0).tolist(), diff.max(0).tolist()) if len(diff) else None)
    doc = contract(loop, total, stops, B)
    errs = validate(doc)
    if errs:
        raise SystemExit("contract errors: " + "; ".join(errs))
    cv.save(OUT / "board.png")
    cm.save(OUT / "board-mild.png")
    (OUT / "board.json").write_text(json.dumps(doc, indent=1) + "\n")
    for wk in range(1, 25):  # Long games run to week 24; the hand takes a second lap
        clock_overlay(wk).save(OUT / "clock" / f"week-{wk:02d}.png")
    st_idle = stage_idle(cv, stops, loop)
    upscale(st_idle.image(), 3).save(OUT / "staged-idle@3x.png")
    upscale(stage_visit(cv, stops, loop).image(), 3).save(OUT / "staged-window@3x.png")
    guides(cv, stops, B, OUT / "guides@3x.png")
    write_live(cv, cm, doc, stops, loop)
    # board v1 (retired), staged the same way, for the comparison sheet
    import importlib
    importlib.reload(bt)
    live, lloop, _, lstops, _, _ = bt.render(False)
    lst = bt.stage_idle(live, lstops, lloop)
    nst = stage_idle(cv, stops, loop)
    SHEETS.mkdir(parents=True, exist_ok=True)
    sheet((live, lst), (cv, nst)).save(SHEETS / "board-v2b-refined@3x.png", optimize=True)
    gaps = [((stops[(r + 1) % 14]["i"] - stops[r]["i"]) % len(loop)) * 0.5 for r in range(14)]
    print("board v2b ok; loop %.0f px; stop gaps %s; clock %s" % (total, [int(g) for g in gaps], doc["clock"]))


if __name__ == "__main__":
    import board_paint               # the painted board: same layout, richer art, and the moving layer
    board_paint.main()
