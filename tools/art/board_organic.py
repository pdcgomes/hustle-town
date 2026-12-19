#!/usr/bin/env python3
"""board_organic.py: board O, the ring as an organic town in the board-map (3/4 top-down) projection.

Same game as boards B2 and Q: 14 buildings visited in ring order (bo.BUILDINGS), travel cost by ring
distance, a central panel and the 11 px HUD. What changes is only the look of the ring:

  * the loop is a winding footpath (a closed spline), not a rectangle of roads. Every building has a
    short fork from the loop to its own doorstep; the stop plate sits on the loop at the fork.
  * buildings stand at varied ground lines, offsets and roof depths along the path.
  * filler between them: a park with a pond and a stream under a little bridge, steps, lamp posts with
    light pools, benches, a car park by the Megamart, a back alley with bins, trees, hedges, fences.
  * the centre is a plaza with an irregular edge; the panel sits over it (staging only).

Projection and kit are exactly board Q's (board_ring_q.py): one high camera, every building a box facing
south (roof at plan depth + squashed facade), ground in plan, props at the same angle, signs frontal,
shadows 3 px down-right, one step darker. Painters are reused unchanged; only placement is new.

Outputs (review only, not shipped):
  art/reset/board-o-grey.png          value greybox of the organic layout (path, plots, plaza, water)
  art/reset/board-o-final.png         the plate (spicy)
  art/reset/board-o-staged(.png,@3x)  plates, 6 tokens, HUD and the WEEK 3 OF 16 panel
  art/reset/board-o-stops.json        the path polyline (closed, clockwise) and the 14 stops on it
  art/reset/board-oe-*                variant: the same plan with B2's front-elevation flats (painters reused)
  art/sheets/board-organic@3x.png     B2 | Q over O | OE, all staged

  python3 tools/art/board_organic.py
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import blockout as bo  # noqa: E402
import board_ring as br  # noqa: E402
import board_ring_q as bq  # noqa: E402
from scene import RGB, Canvas, chk, ci, shift, upscale  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/reset"
SHEETS = ROOT / "art/sheets"
W, H = 384, 216
HUD = 11
PANEL = (89, 82, 295, 142)      # x0, y0, x1, y1 (inclusive): central info panel, staging only

# ============================================================================== layout
# ring -> (facade left x, ground line g, roof depth). Widths and storeys come from bo.QSHAPE.
PLACE = {
    0:  (62, 57, 19),     # moms-basement      top row, set back behind a picket garden
    1:  (108, 66, 22),    # burger-bunker      forward, on the path
    2:  (156, 55, 21),    # megamart           back, with its car park to the right
    3:  (240, 61, 17),    # pawn-and-prosper
    4:  (292, 70, 14),    # crypto-kiosk       a kiosk at the corner
    5:  (338, 121, 20),   # bank-of-mild-regret  set back up a flight of steps
    6:  (334, 177, 19),   # polytechnic
    7:  (270, 195, 17),   # gig-o-matic-hq     bottom row, read right to left
    8:  (219, 200, 17),   # the-blocks
    9:  (178, 192, 19),   # rent-a-hovel
    10: (120, 199, 19),   # kombucha-loft
    11: (63, 194, 20),    # swole-gym
    12: (6, 186, 20),     # club-velvet-hangover  left side, read bottom to top
    13: (4, 113, 19),     # content-house
}

# The loop, clockwise, as control points of a closed Catmull-Rom spline. It wanders between the
# buildings' doors; the stops are found on it (nearest point to each door).
LOOP = [
    (52, 86), (64, 72), (80, 68), (98, 75), (126, 74), (148, 69), (176, 71), (204, 77), (232, 73),
    (256, 70), (280, 77), (306, 78), (322, 88), (326, 106), (322, 128), (328, 148), (325, 168),
    (322, 186), (312, 202), (290, 206), (262, 207), (238, 205), (214, 206), (192, 203), (164, 207),
    (140, 206), (114, 206), (88, 205), (66, 203), (54, 196), (56, 176), (52, 156), (55, 136),
    (51, 116), (50, 100),
]
# Where the fork from a side building meets the loop (top and bottom rows: straight below the door).
FORK = {5: (323, 127), 6: (324, 183), 12: (56, 191), 13: (52, 118)}
PATH_R = 4.0          # main path half-width (9 px wide)
SPUR_R = 2.5          # fork to a doorstep (5-6 px)

STREAM = [(-4, 128), (10, 131), (24, 128), (38, 131), (50, 129), (60, 126), (68, 122)]
POND = (73, 114, 12, 9)    # cx, cy, rx, ry (inside the loop, west of the panel)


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


# ============================================================================== path geometry
def catmull(pts, closed=True, step=0.5):
    """Closed Catmull-Rom through pts, resampled to ~`step` px arc length. Returns float array (n, 2)."""
    P = np.array(pts, float)
    n = len(P)
    dense = []
    for i in range(n if closed else n - 1):
        p0, p1, p2, p3 = P[(i - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]
        for t in np.linspace(0, 1, 40, endpoint=False):
            t2, t3 = t * t, t * t * t
            dense.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                                + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    D = np.array(dense)
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(np.vstack([D, D[:1]]), axis=0).T))]
    total = seg[-1]
    s = np.arange(0, total, step)
    Dc = np.vstack([D, D[:1]])
    x = np.interp(s, seg, Dc[:, 0]); y = np.interp(s, seg, Dc[:, 1])
    return np.c_[x, y], total


def bezier(p0, c, p1, step=0.5):
    L = math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + math.hypot(c[0] - p0[0], c[1] - p0[1])
    ts = np.linspace(0, 1, max(4, int(L / step)))
    return np.array([((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0],
                      (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]) for t in ts])


def stroke_mask(pts, r):
    m = np.zeros((H, W), bool)
    yy, xx = np.mgrid[0:H, 0:W]
    for (x, y) in pts[:: max(1, int(r // 2) or 1)]:
        x0, x1 = int(max(0, x - r - 1)), int(min(W, x + r + 2))
        y0, y1 = int(max(0, y - r - 1)), int(min(H, y + r + 2))
        sub = (xx[y0:y1, x0:x1] + .5 - x) ** 2 + (yy[y0:y1, x0:x1] + .5 - y) ** 2 <= r * r
        m[y0:y1, x0:x1] |= sub
    return m


def ellipse_mask(cx, cy, rx, ry):
    yy, xx = np.mgrid[0:H, 0:W]
    return ((xx + .5 - cx) / rx) ** 2 + ((yy + .5 - cy) / ry) ** 2 <= 1


def elevation_boxes():
    """Board OE: B2's front-elevation painters on the same plots. Each 48 px plot is centred on the
    board-map footprint; the door and the facade's base extents are measured by painting the building
    once on a scratch canvas."""
    out = {}
    for ring, b in boxes().items():
        bid = bo.BUILDINGS[ring][0]
        x = max(0, min(W - 48, (b["x0"] + b["x1"]) // 2 - 24))
        sc = Canvas(W, H, None)
        door = br.E_PAINTERS[bid](sc, x, b["g"])
        cols = np.nonzero((sc.b[b["g"] - 3:b["g"]] >= 0).any(0))[0]
        cols = cols[(cols >= x) & (cols < x + 48)]
        rows = np.nonzero((sc.b[:, x:x + 48] >= 0).any(1))[0]
        out[ring] = dict(b, plot=x, door_x=int(door), x0=int(cols.min()), x1=int(cols.max()), roof_top=int(rows.min()))
    return out


def geometry(mode="q"):
    """Loop, stops, forks. Stops are the loop points nearest each door (in ring order, clockwise)."""
    B = boxes() if mode == "q" else elevation_boxes()
    loop, total = catmull(LOOP)
    stops, spurs = [], []
    for ring in range(14):
        b = B[ring]
        door = (b["door_x"], b["g"])
        tgt = FORK.get(ring, (door[0], door[1] + 6))
        d = np.hypot(loop[:, 0] - tgt[0], loop[:, 1] - tgt[1])
        d[loop[:, 1] < door[1] + 3] = 1e9          # doors face south: the fork leaves downwards
        i = int(np.argmin(d))
        sx, sy = int(round(loop[i, 0])), int(round(loop[i, 1]))
        stops.append({"ring": ring, "id": bo.BUILDINGS[ring][0], "x": sx, "y": sy, "i": i,
                      "door": {"x": door[0], "y": door[1]}})
        # fork: drop out of the door, then bend onto the loop
        start = (door[0] + .5, door[1] + 1.5)
        end = (sx + .5, sy + .5)
        spurs.append(bezier(start, (door[0] + .5, end[1]), end))
    return B, loop, total, stops, spurs


# ============================================================================== ground
def grass_o(cv):
    cv.rect(0, 0, W, H, "green0")
    for i in range(0, W, 6):
        for j in range(HUD + 2, H, 7):
            h = ak.h32(i, j, 3)
            if h % 4 == 0:
                cv.hline(i + (j % 5), j, 2, "green1")
            elif h % 23 == 1:
                cv.px(i + 2, j + 1, ("gold6", "neon4", "stone3")[h % 3])   # a flower


def paint_mask(cv, m, base, lit, dark, drop=None, fleck=None, fleck_seed=1):
    """Flat ground surface in plan: base, lit top/left boundary row, shaded bottom/right row,
    optional 1 px drop outside on the bottom/right, optional sparse 2 px flecks."""
    up = np.zeros_like(m); up[1:] = m[:-1]
    dn = np.zeros_like(m); dn[:-1] = m[1:]
    lf = np.zeros_like(m); lf[:, 1:] = m[:, :-1]
    rt = np.zeros_like(m); rt[:, :-1] = m[:, 1:]
    cv.b[m] = ci(base)
    if fleck:
        ys, xs = np.nonzero(m)
        for y, x in zip(ys.tolist(), xs.tolist()):
            if ak.h32(x // 2, y // 2, fleck_seed) % 11 == 0 and x % 2 == 0:
                cv.b[y, x] = ci(fleck)
                if x + 1 < W and m[y, x + 1]:
                    cv.b[y, x + 1] = ci(fleck)
    cv.b[m & ~up] = ci(lit)
    cv.b[m & ~lf & up] = ci(lit)
    cv.b[m & (~dn | ~rt) & up & lf] = ci(dark)
    if drop:
        dm = (np.roll(m, 1, 0) | np.roll(m, 1, 1)) & ~m
        dm[:HUD] = False
        cv.b[dm] = ci(drop)


def plaza(cv):
    """Irregular plaza under the panel: a rounded slab with scalloped lobes, flagstones, planters."""
    x0, y0, x1, y1 = PANEL
    m = np.zeros((H, W), bool)
    yy, xx = np.mgrid[0:H, 0:W]
    m |= (xx >= x0 - 4) & (xx <= x1 + 4) & (yy >= y0 - 3) & (yy <= y1 + 4)
    lobes = [(x0 + 10, y0 - 3, 9, 5), (x0 + 70, y0 - 2, 14, 4), (x1 - 30, y0 - 3, 18, 5),
             (x1 + 4, y0 + 18, 6, 12), (x1 + 6, y1 - 6, 7, 9), (x1 - 50, y1 + 4, 20, 5),
             (x0 + 40, y1 + 4, 16, 4), (x0 - 4, y1 - 12, 7, 12), (x0 - 6, y0 + 16, 6, 10),
             (x0 + 125, y1 + 3, 10, 4)]
    for (cx, cy, rx, ry) in lobes:
        m |= ellipse_mask(cx, cy, rx, ry)
    # bites: flower beds cut into the slab edge
    for (cx, cy, rx, ry) in ((x0 - 2, y0 - 2, 6, 4), (x1 + 2, y1 + 2, 6, 4), (x1 + 1, y0 - 1, 5, 3)):
        m &= ~ellipse_mask(cx, cy, rx, ry)
    paint_mask(cv, m, "ink3", "ink4", "ink2", drop="ink1")
    for y in range(y0 - 8, y1 + 10, 6):
        for x in range(x0 - 12, x1 + 14):
            if m[y, x] and m[y - 1, x] and cv.b[y, x] == ci("ink3"):
                cv.b[y, x] = ci("ink2")
        for x in range(x0 - 12 + (3 if (y // 6) % 2 else 0), x1 + 14, 9):
            for j in range(y + 1, y + 6):
                if 0 <= j < H and m[j, x] and m[j - 1, x] and m[j + 1, x] and cv.b[j, x] == ci("ink3"):
                    cv.b[j, x] = ci("ink2")
    return m


def fountain(cv, cx, cy):
    ellipse_shadow(cv, cx + 3, cy + 3, 13, 5)
    cv.ellipse(cx, cy, 13, 6, "ink0"); cv.ellipse(cx, cy, 12, 5, "stone2")
    cv.ellipse(cx, cy + .5, 10, 3.6, "cyan1"); cv.ellipse(cx - 1, cy, 7, 2.4, "cyan2")
    cv.rect(int(cx) - 1, int(cy) - 6, 3, 6, "ink0"); cv.vline(int(cx), int(cy) - 5, 5, "stone3")
    cv.ellipse(cx, cy - 6, 4, 1.6, "ink0"); cv.ellipse(cx, cy - 6, 3, 1, "cyan4")
    cv.px(int(cx) - 1, int(cy) - 8, "cyan5"); cv.px(int(cx) + 1, int(cy) - 9, "cyan5")


def ellipse_shadow(cv, cx, cy, rx, ry):
    bq.ellipse_shadow(cv, cx, cy, rx, ry)


def water(cv):
    """The stream comes in from the west edge, runs under the bridge and fills the park pond."""
    pts = np.array([p for p in bezier_chain(STREAM)])
    sm = stroke_mask(pts, 3.2)
    pm = ellipse_mask(*POND) | ellipse_mask(POND[0] - 6, POND[1] + 5, 7, 5)
    m = sm | pm
    bank = (np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)) & ~m
    cv.b[bank] = ci("green1")
    cv.b[m] = ci("cyan1")
    up = np.zeros_like(m); up[1:] = m[:-1]
    up2 = np.zeros_like(m); up2[2:] = m[:-2]
    cv.b[m & ~up2] = ci("cyan0")                   # the bank's shadow on the water (lit from the top)
    ys, xs = np.nonzero(m)
    for y, x in zip(ys.tolist(), xs.tolist()):
        if up2[y, x] and ak.h32(x // 3, y, 5) % 9 == 0 and x + 2 < W and m[y, x + 2]:
            cv.b[y, x] = ci("cyan2"); cv.px(x + 1, y, "cyan2")
    # reeds and a lily pad
    for (rx, ry) in ((62, 120), (64, 119), (85, 108), (84, 121)):
        cv.vline(rx, ry - 3, 3, "green2"); cv.px(rx, ry - 4, "gold3")
    cv.ellipse(78, 112, 2, 1.2, "green1"); cv.px(77, 111, "green2")
    return m


def bezier_chain(pts):
    out = []
    for a, b in zip(pts, pts[1:]):
        n = max(2, int(math.hypot(b[0] - a[0], b[1] - a[1]) * 2))
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    out.append(pts[-1])
    return out


def path_surface(cv, loop, spurs, extra):
    """The loop and its forks: cobbled footpath, lit top/left edge, shaded edge, a dark drop."""
    m = stroke_mask(loop, PATH_R)
    for s in spurs:
        m |= stroke_mask(s, SPUR_R)
    for e in extra:
        m |= e
    m[:HUD + 2] = False
    paint_mask(cv, m, "stone0", "stone1", "ink3", drop="ink1", fleck="ink4", fleck_seed=4)
    return m


def bridge(cv, loop, water_m, path_m):
    """Plank deck where the loop crosses the stream, rails on both edges."""
    cross = water_m & path_m
    ys, xs = np.nonzero(cross)
    if not len(ys):
        return
    y0, y1 = ys.min() - 2, ys.max() + 2
    rows = [y for y in range(y0, y1 + 1)]
    lo, hi = xs.min() - 8, xs.max() + 8          # only the stretch of the loop over the stream

    def span(y):
        c = np.nonzero(path_m[y, lo:hi + 1])[0]
        return (lo + c.min(), lo + c.max()) if len(c) else None
    sp = [span(y) for y in rows if span(y)]
    xl, xr = min(a for a, _ in sp), max(b for _, b in sp)
    ellipse_shadow(cv, (xl + xr) / 2 + 3, y1 + 2, (xr - xl) / 2 + 1, 1.5)
    for y in rows:
        cv.hline(xl, y, xr - xl + 1, "gold2" if y % 2 else "gold3")
    cv.hline(xl, y0, xr - xl + 1, "gold4")
    cv.hline(xl, y1, xr - xl + 1, "gold1")
    for x in (xl - 1, xr + 1):
        cv.vline(x, y0 - 2, y1 - y0 + 3, "ink0")
        cv.vline(x + (1 if x < xl else -1), y0 - 2, 2, "gold1")
    for x in (xl - 1, xr + 1):
        cv.vline(x, y0 - 2, y1 - y0 + 3, "gold1"); cv.px(x, y0 - 2, "gold4"); cv.px(x, y1 + 1, "gold0")
        cv.px(x, y0 + (y1 - y0) // 2, "gold4")


def steps(cv, loop, y_from, n=4):
    """A flight of steps across the loop where it drops down the bank by the Bank."""
    for k in range(n):
        y = y_from + 3 * k
        row = [int(round(p[0])) for p in loop if abs(p[1] - y) < .5 and p[0] > W // 2]
        if not row:
            continue
        x = int(np.median(row))
        cv.hline(x - 4, y, 9, "stone2"); cv.hline(x - 4, y + 1, 9, "stone1"); cv.hline(x - 4, y + 2, 9, "ink2")
        cv.px(x - 5, y + 2, "ink1"); cv.px(x + 5, y + 2, "ink1")


def car_park(cv, x0, y0, x1, y1, flat=False):
    m = np.zeros((H, W), bool); m[y0:y1 + 1, x0:x1 + 1] = True
    paint_mask(cv, m, "ink2", "ink3", "ink1", drop="ink1")
    for y in range(y0 + 2, y1 - 2, 12):
        cv.hline(x0 + 2, y, 7, "stone1")
    car(cv, x0 + 6, y0 + 13, ("coral0", "coral1", "coral2"), flat)
    car(cv, x0 + 8, y0 + 25, ("cyan1", "cyan2", "cyan3"), flat)


def car(cv, x, g, tones, flat=False):
    """Parked car, side on (facing south like every box): plan top (bonnet, screen, roof, boot) over a
    side sliver with windows and two wheels. flat=True: strict side elevation (board OE).
    x = rear end, g = ground line."""
    sh, base, li = tones
    bq.ellipse_shadow(cv, x + 10, g, 8, 1.5)
    if flat:
        cv.rect(x - 1, g - 6, 17, 6, "ink0"); cv.rect(x + 2, g - 10, 10, 5, "ink0")
        cv.rect(x + 3, g - 9, 8, 4, base); cv.hline(x + 3, g - 9, 8, li)
        cv.rect(x + 4, g - 8, 3, 2, "cyan2"); cv.rect(x + 8, g - 8, 2, 2, "cyan1")
        cv.rect(x, g - 5, 15, 3, base); cv.hline(x, g - 5, 15, li)
    else:
        cv.rect(x - 1, g - 10, 17, 10, "ink0"); cv.rect(x, g - 11, 15, 1, "ink0")
        cv.rect(x, g - 10, 15, 4, li)                       # top: boot | rear screen | roof | screen | bonnet
        cv.hline(x, g - 10, 15, shift(ci(li), 1))
        cv.rect(x + 3, g - 10, 1, 4, "cyan1"); cv.rect(x + 9, g - 10, 2, 4, "cyan2")
        cv.rect(x, g - 6, 15, 4, base)                      # side
        cv.rect(x + 3, g - 6, 8, 2, "cyan1"); cv.vline(x + 7, g - 6, 2, base); cv.hline(x + 3, g - 6, 8, "cyan2")
    cv.hline(x, g - 3, 15, sh); cv.px(x + 14, g - 4, "gold7"); cv.px(x, g - 4, "coral3")
    for wx in (x + 3, x + 11):
        cv.rect(wx - 1, g - 3, 3, 3, "ink0"); cv.px(wx, g - 2, "stone1")


def lamp(cv, x, g, pool=True):
    """Board-scale lamp post: ink post, gold lantern, a light pool on the ground."""
    if pool:
        cv.pool(x + 1, g + 1, 8, 3.5, None, 1, core=0.45)
    cv.vline(x, g - 10, 10, "ink0"); cv.vline(x + 1, g - 10, 10, "ink3"); cv.vline(x + 2, g - 10, 10, "ink0")
    cv.rect(x - 1, g - 1, 5, 2, "ink0")
    cv.rect(x - 1, g - 14, 5, 4, "ink0"); cv.rect(x, g - 13, 3, 2, "gold7"); cv.px(x, g - 13, "gold8")
    cv.hline(x - 1, g - 15, 5, "ink2")


def bench(cv, x, g, flip=False):
    bq.ellipse_shadow(cv, x + 6, g + 1, 5, 1.2)
    cv.rect(x - 1, g - 6, 11, 6, "ink0")
    cv.rect(x, g - 5, 9, 1, "gold4")            # backrest top
    cv.rect(x, g - 4, 9, 2, "gold3"); cv.hline(x, g - 3, 9, "gold2")
    cv.rect(x, g - 2, 9, 1, "gold1")
    cv.px(x + 1, g - 1, "ink2"); cv.px(x + 7, g - 1, "ink2")


def bin_bags(cv, x, g):
    for (dx, dy, c) in ((0, 0, "ink2"), (4, -1, "ink3"), (2, -3, "ink2")):
        cv.ellipse(x + dx + 2, g + dy - 1, 2.6, 2, "ink0"); cv.ellipse(x + dx + 2, g + dy - 1, 1.8, 1.3, c)
        cv.px(x + dx + 1, g + dy - 2, "ink4")


def dumpster(cv, x, g):
    bq.ellipse_shadow(cv, x + 7, g + 1, 6, 1.5)
    bq.box_prop(cv, x, g - 7, 11, 3, 4, "green1", "green0")
    cv.hline(x + 1, g - 5, 9, "green2"); cv.px(x + 2, g - 2, "ink2"); cv.px(x + 8, g - 2, "ink2")


def picket(cv, x0, x1, y):
    for x in range(x0, x1 + 1):
        cv.px(x, y, "stone2")
        if (x - x0) % 3 == 0:
            cv.vline(x, y - 2, 3, "stone3"); cv.px(x, y + 1, "ink1")


def tree(cv, x, g, r=6, seed=0, ramp="green"):
    bq.ellipse_shadow(cv, x + 4, g, r + 1, r * .45)
    ak.tree(cv, x, g, r=r, trunk=3, seed=seed, ramp=ramp)


def bush(cv, x, g, w=6):
    cv.ellipse(x + w / 2, g - 2, w / 2 + 1, 3, "ink0")
    cv.ellipse(x + w / 2, g - 2, w / 2, 2.2, "green1")
    cv.hline(int(x + 1), g - 4, max(1, w - 3), "green2")


def allotment(cv, x, y, w, rows):
    """Veg patch in plan: soil beds with crop rows, a scarecrow made of an old suit."""
    m = np.zeros((H, W), bool); m[y:y + rows * 4, x:x + w] = True
    paint_mask(cv, m, "gold1", "gold2", "gold0", drop="ink1")
    for k in range(rows):
        for i in range(x + 1, x + w - 1, 3):
            cv.px(i, y + 1 + 4 * k, "green2"); cv.px(i + 1, y + 1 + 4 * k, "green1"); cv.px(i, y + 2 + 4 * k, "green1")


def alley(cv, x0, y0, x1, y1):
    """Back alley between two buildings: dark setts, a gutter down the middle."""
    m = np.zeros((H, W), bool); m[y0:y1 + 1, x0:x1 + 1] = True
    paint_mask(cv, m, "ink2", "ink3", "ink1", fleck="ink1", fleck_seed=8)
    cv.vline((x0 + x1) // 2, y0 + 1, y1 - y0 - 1, "ink1")


def doorsteps(cv, B, path_m):
    """A lit stone step where each fork meets its door."""
    for b in B.values():
        x, g = b["door_x"], b["g"]
        for i in range(x - 3, x + 4):
            if path_m[g, i]:
                cv.px(i, g, "stone2")
            if path_m[g + 1, i] and cv.get(i, g + 1) in (ci("stone0"), ci("stone1"), ci("ink4")):
                cv.px(i, g + 1, "stone1")


def duck(cv, x, y):
    cv.stamp(x, y, [".kk.", "kwwy", "kww."], {"k": "ink0", "w": "stone4", "y": "gold6"})


# ============================================================================== render
def render(mode="q"):
    """mode q: board map (3/4, board_ring_q painters). mode e: front elevation flats on the same plan."""
    E = mode == "e"
    B, loop, total, stops, spurs = geometry(mode)
    cv = Canvas(W, H, "green0")
    grass_o(cv)
    # back fence along the top: gardens behind the top row
    cv.rect(0, 11, W, 4, "gold1"); cv.hline(0, 11, W, "gold2"); cv.hline(0, 15, W, "ink1")
    for i in range(0, W, 4):
        cv.vline(i, 11, 4, "gold0")
    pl = plaza(cv)
    wm = water(cv)
    # yards and lots: car park (Megamart), front walk (Bank), a forecourt (Bunker)
    car_park(cv, 205, 31, 231, 58, flat=E)
    alley(cv, 257, 160, 268, 200)                 # behind Gig-O-Matic and the Blocks
    alley(cv, 208, 168, 217, 196)                 # between the Hovels and the Blocks
    allotment(cv, 4, 20, 22, 3)
    lots = []
    m = np.zeros((H, W), bool); m[124:129, 335:380] = True; lots.append(m)            # bank forecourt
    m = np.zeros((H, W), bool); m[58:74, 211:225] = True; lots.append(m)              # car park drive
    m = np.zeros((H, W), bool); m[66:69, 104:154] = True; lots.append(m)              # bunker apron
    pm = path_surface(cv, loop, spurs, lots)
    bridge(cv, loop, wm, pm)
    steps(cv, loop, 146, 4)
    # stepping stones from the loop onto the plaza (not part of the ring: no plates on them)
    for (sx, sy) in ((60, 98), (66, 96), (311, 112), (305, 114), (316, 160), (308, 158)):
        cv.ellipse(sx + .5, sy + .5, 2.2, 1.4, "ink0"); cv.ellipse(sx + .5, sy, 1.6, .9, "stone1")
    fountain(cv, 192, 112)

    # building cast shadows, then every sprite back to front by its ground line
    for ring in range(14):
        b = B[ring]
        if E:   # a flat casts a short strip down-right of its base
            cv.shade(b["x1"] + 2, b["g"] - 5, 3, 6, -1)
        else:
            bq.cast(cv, b)
    sprites = []
    for ring in range(14):
        bid = bo.BUILDINGS[ring][0]
        if E:
            sprites.append((B[ring]["g"], 0, lambda b=B[ring], bid=bid: br.E_PAINTERS[bid](cv, b["plot"], b["g"])))
        else:
            sprites.append((B[ring]["g"], 0, lambda b=B[ring], bid=bid: bq.Q_PAINTERS[bid](cv, b)))

    def add(g, fn):
        sprites.append((g, 1, fn))

    # ---- top-left corner: town letters on the lawn, Mum's picket garden, a tree or two
    add(52, lambda: br.town_sign(cv, 3, 42) if E else bq.town_sign_q(cv, 3, 46))
    add(60, lambda: picket(cv, 60, 100, 60))
    add(40, lambda: tree(cv, 12, 40, 5, 1))
    add(62, lambda: bush(cv, 102, 62, 5))
    # ---- top row filler
    add(50, lambda: tree(cv, 146, 48, 5, 3))
    add(76, lambda: lamp(cv, 150, 76))
    add(31, lambda: bush(cv, 236, 30, 4))
    add(73, lambda: lamp(cv, 282, 72))
    # ---- top-right corner: RENT water tower, trees
    add(52, lambda: br.water_tower(cv, 346, 20, 54) if E else bq.water_tower_q(cv, 344, 16))
    add(64, lambda: tree(cv, 333, 64, 5, 4))
    add(90, lambda: tree(cv, 372, 92, 6, 7))
    # ---- right side
    add(133, lambda: br.rate_board(cv, 362 if E else 357, 136))
    add(104, lambda: lamp(cv, 314, 104))
    add(112, lambda: bench(cv, 340, 109))
    add(150, lambda: tree(cv, 360, 150, 5, 8))
    add(158, lambda: bush(cv, 337, 154, 6))
    add(160, lambda: lamp(cv, 315, 172))
    add(213, lambda: br.bus_never(cv, 360, 214))
    add(208, lambda: tree(cv, 335, 212, 5, 11))
    # ---- inner park (around the plaza): pond, ducks, benches, trees
    add(117, lambda: duck(cv, 70, 112))
    add(118, lambda: duck(cv, 79, 116))
    add(150, lambda: tree(cv, 72, 152, 6, 12))
    add(98, lambda: tree(cv, 66, 90, 5, 13))
    add(150, lambda: bench(cv, 300, 150))
    add(100, lambda: tree(cv, 310, 98, 5, 14))
    add(132, lambda: tree(cv, 312, 134, 4, 15))
    # ---- bottom row: alleys between the backs, bins, a cat
    add(196, lambda: dumpster(cv, 256, 198))
    add(198, lambda: bin_bags(cv, 210, 195))
    add(199, lambda: br.cat(cv, 212, 187))
    add(199, lambda: bench(cv, 166, 198))
    add(186, lambda: tree(cv, 112, 186, 4, 16))
    add(201, lambda: lamp(cv, 206, 201))
    add(203, lambda: lamp(cv, 112, 203))
    # ---- left side
    add(152, lambda: tree(cv, 18, 150, 6, 17))
    add(162, lambda: bush(cv, 40, 140, 6))
    add(80, lambda: lamp(cv, 41, 84))
    add(212, lambda: tree(cv, 26, 214, 6, 24))
    # ---- the runaway trolley on the top path, heading for freedom
    add(77, lambda: br.trolley(cv, 216, 79))
    # more trees breaking the rows up
    add(40, lambda: tree(cv, 40, 40, 5, 31))
    add(60, lambda: tree(cv, 102, 54, 4, 32))
    add(46, lambda: tree(cv, 290, 42, 4, 33))
    add(170, lambda: tree(cv, 168, 170, 5, 34))
    add(164, lambda: tree(cv, 110, 160, 4, 35))
    add(150, lambda: bush(cv, 262, 150, 5))
    for _, _, fn in sorted(sprites, key=lambda s: (s[0], s[1])):
        fn()
    doorsteps(cv, B, pm)
    ak.deorphan(cv)
    return cv, loop, total, stops, spurs, B


def greybox(B, loop, spurs):
    """Value greybox of the layout: grass, plaza, water, path, building footprints (roof / facade)."""
    from blockout import G
    im = Image.new("RGB", (W, H), G(64))
    a = np.asarray(im).copy()
    a[:HUD] = G(14)
    pl = Canvas(W, H, None)
    m = plaza(pl)
    a[m] = G(100)
    pts = np.array(bezier_chain(STREAM))
    wmask = stroke_mask(pts, 3.2) | ellipse_mask(*POND) | ellipse_mask(POND[0] - 6, POND[1] + 5, 7, 5)
    a[wmask] = G(40)
    pm = stroke_mask(loop, PATH_R)
    for s in spurs:
        pm |= stroke_mask(s, SPUR_R)
    a[pm] = G(124)
    for b in B.values():
        s = bo.QMOD["shadow"]
        a[b["roof_top"] + s:b["g"] + s, b["x0"] + s:b["x1"] + 1 + s] = G(40)
    for b in sorted(B.values(), key=lambda b: b["g"]):
        a[b["roof_top"] - 1:b["g"], b["x0"] - 1:b["x1"] + 2] = G(16)
        a[b["roof_top"]:b["face_top"], b["x0"]:b["x1"] + 1] = G(196)
        a[b["face_top"]:b["g"], b["x0"]:b["x1"] + 1] = G(150)
        a[b["g"] - 7:b["g"], b["door_x"] - 2:b["door_x"] + 3] = G(40)
    x0, y0, x1, y1 = PANEL
    a[y0:y1 + 1, x0:x1 + 1] = G(26)
    return Image.fromarray(a)


# ============================================================================== staging
def panel_o(cv):
    """Central panel: ink board with chamfered corners, gold bevel and studs, over the plaza."""
    x0, y0, x1, y1 = PANEL
    w, h = x1 - x0 + 1, y1 - y0 + 1
    cv.rect(x0 - 1, y0 + 2, w + 2, h - 4, "ink0"); cv.rect(x0 + 2, y0 - 1, w - 4, h + 2, "ink0")
    cv.rect(x0 + 1, y0 + 1, w - 2, h - 2, "ink0")
    cv.rect(x0, y0 + 2, w, h - 4, "ink1"); cv.rect(x0 + 2, y0, w - 4, h, "ink1"); cv.rect(x0 + 1, y0 + 1, w - 2, h - 2, "ink1")
    # bevel: outer gold4 ring following the chamfer, inner gold1 ring
    for (a, b) in (((x0 + 2, y0), (x1 - 2, y0)), ((x0 + 2, y1), (x1 - 2, y1)),
                   ((x0, y0 + 2), (x0, y1 - 2)), ((x1, y0 + 2), (x1, y1 - 2))):
        cv.line(*a, *b, "gold4")
    for (cx, cy, dx, dy) in ((x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)):
        cv.px(cx + dx, cy + dy, "gold4")
    cv.hline(x0 + 3, y0 + 1, w - 6, "gold1"); cv.hline(x0 + 3, y1 - 1, w - 6, "gold1")
    cv.vline(x0 + 1, y0 + 3, h - 6, "gold1"); cv.vline(x1 - 1, y0 + 3, h - 6, "gold1")
    for (cx, cy) in ((x0 + 1, y0 + 1), (x1 - 1, y0 + 1), (x0 + 1, y1 - 1), (x1 - 1, y1 - 1)):
        cv.rect(cx - 1, cy - 1, 3, 3, "ink0"); cv.px(cx, cy, "gold6")
    cv.text("WEEK 3 OF 16", x0 + 6, y0 + 4, "gold6", "ink0", "F7")
    cv.text("PLAYER 2 PLANS", x0 + 114, y0 + 4, "neon4", "ink0", "F7")
    cv.text("HOURS", x0 + 6, y0 + 16, "stone3", "ink0", "F5")
    bx = x0 + 30
    cv.rect(bx, y0 + 15, 140, 7, "ink0")
    cv.rect(bx + 1, y0 + 16, 138, 5, "ink2")
    cv.rect(bx + 1, y0 + 16, 105, 5, "cyan2"); cv.hline(bx + 1, y0 + 16, 105, "cyan4")
    cv.text("46/60", bx + 145, y0 + 16, "cyan4", "ink0", "F5")
    cv.text("TURN", x0 + 6, y0 + 28, "stone3", "ink0", "F5")
    for i, (hi, lo) in enumerate(br.TOKEN_COLS):
        tx = x0 + 34 + i * 15
        cv.rect(tx - 5, y0 + 24, 13, 13, "gold4" if i == 1 else "ink2")
        cv.rect(tx - 4, y0 + 25, 11, 11, "ink1")
        br.token_px(cv, tx + 1, y0 + 34, hi, lo)
    cv.text("GOALS 2/3", x0 + 134, y0 + 28, "green2", "ink0", "F5")
    cv.hline(x0 + 4, y0 + 40, w - 8, "gold1")
    cv.text("HEADLINE", x0 + 6, y0 + 44, "coral3", "ink0", "F5")
    cv.text("RENT UP 9 PERCENT. AGAIN.", x0 + 42, y0 + 44, "stone4", "ink0", "F5")
    cv.text("CHIP: WALK FAST, HUSTLER.", x0 + 6, y0 + 52, "neon5", "ink0", "F5")


def stage_o(plate: Canvas, stops, loop) -> Canvas:
    cv = plate.copy()
    for s in stops:
        br.plate_px(cv, s["x"], s["y"])
    # one token mid-walk between stops 5 and 6, on the path itself
    i6, i7 = stops[6]["i"], stops[7]["i"]
    mid = loop[(i6 + i7) // 2]
    spots = [(stops[0]["x"], stops[0]["y"]), (stops[3]["x"] - 4, stops[3]["y"]), (stops[3]["x"] + 4, stops[3]["y"]),
             (stops[9]["x"], stops[9]["y"]), (stops[12]["x"], stops[12]["y"]), (int(mid[0]), int(mid[1]))]
    for (x, y), (hi, lo) in zip(spots, br.TOKEN_COLS):
        br.token_px(cv, x, y + 1, hi, lo)
    cv.rect(0, 0, W, 11, "ink0"); cv.hline(0, 10, W, "gold2")
    cv.text("PLAYER 2", 3, 2, "neon4", "ink1", "F7")
    cv.text("$420", 222, 2, "green2", "ink1", "F7")
    cv.text("14 HRS", 262, 2, "cyan4", "ink1", "F7")
    cv.text("VIBES OK", 318, 2, "stone3", "ink1", "F7")
    panel_o(cv)
    ak.deorphan(cv)
    return cv


def save_stops(loop, total, stops, B, key="o"):
    """board-{key}-stops.json: the closed loop as a polyline (every ~4 px, clockwise from stop 0) and the stops."""
    n = len(loop)
    i0 = stops[0]["i"]
    order = [(i0 + k) % n for k in range(n)]
    step = 8                                    # loop samples are 0.5 px apart -> 4 px
    idx = order[::step]
    pts = [[int(round(loop[i][0])), int(round(loop[i][1]))] for i in idx]
    pos = {i: k for k, i in enumerate(idx)}
    out_stops = []
    for s in stops:
        k = ((s["i"] - i0) % n) // step
        pts[k] = [s["x"], s["y"]]                # snap the polyline vertex onto the plate
        out_stops.append({"ring": s["ring"], "id": s["id"], "x": s["x"], "y": s["y"], "path_index": k,
                          "arc": round(((s["i"] - i0) % n) * 0.5, 1), "door": s["door"]})
    doc = {
        "note": (f"Board {key.upper()} (organic ring, {'board-map 3/4' if key == 'o' else 'front elevation'}). path.points is the closed footpath loop, clockwise, "
                 "starting at stop 0, one vertex per ~4 px; the last vertex joins the first. Each stop's "
                 "path_index points into it and x,y is the token foot point on the path (the gold plate). "
                 "door is where the fork from the plate meets the building's door (optional walk-in). "
                 "Gameplay is unchanged: travel cost is ring distance, not pixel length. To animate a move "
                 "from stop a to stop b, walk path.points from a.path_index to b.path_index the short way "
                 "round (wrap at the end)."),
        "path": {"closed": True, "clockwise": True, "length_px": round(total, 1), "points": pts},
        "stops": out_stops,
    }
    (OUT / f"board-{key}-stops.json").write_text(json.dumps(doc, indent=1) + "\n")


def sheet(cols):
    """art/sheets/board-organic@3x.png: 2 x 2 grid (B2 | Q over O | OE), all staged, 3x, labelled."""
    k, pad, head = 3, 24, 36
    ims = [upscale(c.image(), k).convert("RGB") for _, c in cols]
    bg = tuple(int(c) for c in RGB[ci("ink1")])
    wd, ht = ims[0].width, ims[0].height
    ncol = 2
    nrow = (len(ims) + 1) // 2
    im = Image.new("RGB", (wd * ncol + pad * (ncol + 1), (ht + head) * nrow + pad), bg)
    lab = Canvas(im.width // k + 1, im.height // k + 1, None)
    for n, ((title, _), sub) in enumerate(zip(cols, ims)):
        x = pad + (n % ncol) * (wd + pad)
        y = (n // ncol) * (ht + head)
        im.paste(sub, (x, y + head))
        lab.text(title, x // k, y // k + 3, "gold6", "ink0", "F7")
    li = upscale(lab.image(), k)
    im.paste(li, (0, 0), li)
    SHEETS.mkdir(parents=True, exist_ok=True)
    im.save(SHEETS / "board-organic@3x.png", optimize=True)


def build(mode, key):
    cv, loop, total, stops, spurs, B = render(mode)
    if mode == "q":
        greybox(B, loop, spurs).save(OUT / f"board-{key}-grey.png")
    cv.save(OUT / f"board-{key}-final.png")
    st = stage_o(cv, stops, loop)
    st.save(OUT / f"board-{key}-staged.png")
    upscale(OUT / f"board-{key}-staged.png", 3, OUT / f"board-{key}-staged@3x.png")
    save_stops(loop, total, stops, B, key)
    gaps = [((stops[(r + 1) % 14]["i"] - stops[r]["i"]) % len(loop)) * 0.5 for r in range(14)]
    print("board %s ok; loop %.0f px; stop gaps along the path: %s" % (key.upper(), total, [int(g) for g in gaps]))
    return st


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    o = build("q", "o")
    oe = build("e", "oe")
    if "nosheet" not in sys.argv[1:]:
        cb, sb, Lb = br.render_b2()
        b2 = br.stage(cb, Lb, sb)
        cq, sq, Lq = bq.render_q()
        q = br.stage(cq, Lq, sq)
        sheet([("B2  FRONT ELEVATION, RECT RING", b2), ("Q  BOARD MAP, RECT RING", q),
               ("O  BOARD MAP, ORGANIC (PRIMARY)", o), ("OE  FRONT ELEVATION, ORGANIC", oe)])
        print("sheet ok")


if __name__ == "__main__":
    main()
