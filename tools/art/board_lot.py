#!/usr/bin/env python3
"""board_lot.py: the town's edge as a tired strip mall. Inside the loop stays a park; outside it is lot, kerbs and parked wrecks.

Works on both maps (board_paint.py's wide one, board_tall.py's tall one).
  python3 -c "import board_lot as l; l.draft('wide', 'out.png')"        (just the plate; run from tools/art; also 'tall')
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import board_organic as bo2  # noqa: E402
import board_v2b as v  # noqa: E402
import board_paint as bp  # noqa: E402
from scene import chk, ci  # noqa: E402

LOOK = dict(base="stone0", patch="ink4", fleck="stone1", crack="ink3", line="stone2", road=("ink2", "ink3", "stone1"), lamp="stone1")
_m: dict = {}


SHOPS = {384: (187, 1.2), 282: (238, 1.2)}                       # where the park ends above the bottom row


def park():
    """True on the green in the middle of town."""
    key = (v.W, v.H)
    if key not in _m:
        loop = v.geometry()[1]
        im = Image.new("1", key, 0)
        ImageDraw.Draw(im).polygon([(float(x), float(y)) for x, y in loop], fill=1)
        m = np.array(im)
        y, bump = SHOPS[v.W]                                      # the bottom row of shops stands on its own forecourt
        for x in range(v.W):
            m[y + int(round(bump * np.sin(x / 17))) + (6 if v.W == 384 and x > 286 else 0):, x] = False   # more lawn under HUSTLE TOWN
        _m[key] = m
    return _m[key]


def lot(cv):
    out = ~park(); out[:v.HUD] = False
    L = LOOK
    for y, x in zip(*[a.tolist() for a in np.nonzero(out)]):
        n = bp.noise(x, y * 1.6, 24, 61) * .7 + bp.noise(x, y * 1.6, 8, 62) * .3
        c = L["base"]
        if n < .31 and chk(x, y):
            c = L["patch"]                                        # old repairs, damp
        elif ak.h32(x, y, 63) % 61 == 0:
            c = L["fleck"]
        cv.b[y, x] = ci(c)
    for i in range(6, v.W, 29):                                   # cracks, with a weed that found one
        for j in range(v.HUD + 8, v.H, 23):
            h = ak.h32(i, j, 64)
            x, y = i + h % 13, j + (h >> 4) % 9
            for k in range(5 + h % 5):
                if 0 <= x < v.W and 0 <= y < v.H and out[y, x]:
                    cv.b[y, x] = ci(L["crack"])
                x += 1; y += ((h >> (k + 5)) % 3) - 1
            if h % 3 == 0 and 1 < x < v.W - 1 and y < v.H and out[min(v.H - 1, max(0, y)), x]:
                cv.px(x, y, "green0"); cv.px(x - 1, y - 1, "green1"); cv.px(x + 1, y - 1, "green0")


    p = park()
    edge = p & ~np.roll(p, -1, 0)                                 # kerb where the park meets the forecourt
    cv.b[edge] = ci("stone1"); cv.b[np.roll(edge, 1, 0) & ~p] = ci("ink1")


def lamplight(cv, x, y, rx=13):
    """A lamp's circle on the ground: warm slabs, broken rim. Paint and puddles keep their colour."""
    base = {ci(LOOK["base"]), ci(LOOK["patch"]), ci(LOOK["fleck"])}
    for yy in range(max(v.HUD, int(y - rx * .45)), min(v.H, int(y + rx * .45) + 1)):
        for xx in range(max(0, int(x - rx)), min(v.W, int(x + rx) + 1)):
            d = ((xx - x) / rx) ** 2 + ((yy - y) / (rx * .42)) ** 2
            if d < 1 and int(cv.b[yy, xx]) in base:
                if d < .42:
                    cv.b[yy, xx] = ci("stone2" if d < .16 and chk(xx, yy) else "stone1")
                elif chk(xx, yy):
                    cv.b[yy, xx] = ci("stone1")


def bays(cv, x, y, n, w=30, h=20):
    """Parking bays: worn paint, some of it gone."""
    for k in range(n + 1):
        for j in range(h):
            if ak.h32(k, j // 2, x + y) % 6:
                cv.px(x + k * w, y + j, LOOK["line"])


def oil(cv, x, y, rx=5):
    for yy, xx in zip(*[a.tolist() for a in np.nonzero(bo2.ellipse_mask(x, y, rx, rx * .4))]):
        cv.b[yy, xx] = ci("ink1" if chk(xx, yy) or yy > y else "ink3")


def puddle(cv, x, y, rx=7, glow="neon3"):
    """Rain that never quite dries, with somebody's neon in it."""
    m = bo2.ellipse_mask(x, y, rx, rx * .36) | bo2.ellipse_mask(x + rx * .6, y + 1, rx * .6, rx * .25)
    for yy, xx in zip(*[a.tolist() for a in np.nonzero(m)]):
        cv.b[yy, xx] = ci("cyan1")
    cv.hline(int(x - rx * .4), int(y - 1), int(rx * .7), "cyan2")
    cv.hline(int(x), int(y + 1), int(rx * .6), glow); cv.px(int(x + rx * .7), int(y), "cyan3")


_g: dict = {}


def ground(cv):
    """Lawn, then lot, then what is painted on it. Kept per breath of wind: nothing else here ever changes."""
    key = (v.W, *(bp.STATE.get(k, 0) for k in bp.BREEZES))
    if key not in _g:
        lawn(cv)
        lot(cv)
        for fn, *a in FLAT[v.W]:
            globals()[fn](cv, *a)
        _g[key] = cv.b.copy()
    cv.b[:] = _g[key]


def road(cv, loop, spurs):
    out = ~park()
    base, fleck, kerb = LOOK["road"]
    m = path(cv, loop, spurs)                                     # cobbles stay for the spurs and the park walks
    r = bo2.stroke_mask(loop, v.PATH_R); r[:v.HUD + 2] = False
    v.paint_mask(cv, r, base, kerb, kerb, drop="ink0")
    for y, x in zip(*[a.tolist() for a in np.nonzero(r)]):
        if cv.b[y, x] == ci(base) and ak.h32(x // 2, y, 71) % 13 == 0:
            cv.b[y, x] = ci(fleck)
    sp = np.zeros_like(m)
    for s in spurs:
        sp |= bo2.stroke_mask(s, v.SPUR_R)
    for y, x in zip(*[a.tolist() for a in np.nonzero(sp & out & ~r)]):       # doorsteps: a strip of paler slabs
        cv.b[y, x] = ci("stone1" if (x + y) % 4 else "stone0")
    n, k = len(loop), 0
    while k < n:                                                  # worn centre line
        for i in range(k, min(n, k + 9)):
            x, y = int(loop[i][0]), int(loop[i][1])
            if r[y, x] and ak.h32(i // 2, 0, 72) % 7:
                cv.b[y, x] = ci("stone0")
        k += 26
    for x0, y0, w, h in ZEBRA[v.W]:                               # crossings: bars along the traffic, across the walk
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                if r[y, x] and cv.b[y, x] != ci(kerb):
                    cv.b[y, x] = ci("stone2" if (y if (x0, y0) not in UPRIGHT else x) % 2 else base)
    for x, y in HOLES[v.W]:                                       # manhole covers
        cv.ellipse(x, y, 2.5, 1.6, "ink0"); cv.hline(int(x) - 1, int(y), 3, "stone0")
    return m


def river(cv, wm):
    f = water(cv, wm)
    out = ~park()
    for a, b in (("green1", "stone0"), ("green2", "stone1")):     # outside the park the far bank is a concrete channel
        near = np.zeros_like(wm)
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                near |= np.roll(np.roll(wm, dy, 0), dx, 1)
        cv.b[near & ~wm & out & (cv.b == ci(a))] = ci(b)
    return f


def is_lot(x, g):
    p = park()
    return not p[min(v.H - 1, max(0, int(g) - 1)), min(v.W - 1, max(0, int(x)))]


def tree(cv, x, g, r=6, seed=0, ramp="green"):
    if not is_lot(x, g):
        old_tree(cv, x, g, r, seed, ramp)


def bush(cv, x, g, w=7):
    if not is_lot(x + w / 2, g):
        old_bush(cv, x, g, w)


def stand(cv, name, x, g, cut=()):
    """A painted thing on the ground: left edge x, ground line g. `cut`: (axis, at, n) rows or columns to drop."""
    s = bp.solid(bp.spr(name))
    for c in cut:
        s = bp.drop(s, *c)
    h, w = s.b.shape
    v.shadow_ellipse(cv, x + w / 2 + 2, g, w / 2 + 1, 2.2)
    cv.blit(s, x, g - h + 1)


# flat things (paint, oil, puddles) and standing things, per map width
FLAT = {
    384: [("bays", 345, 54, 1, 36, 22), ("oil", 366, 77, 6), ("puddle", 236, 49, 5, "gold6"), ("puddle", 356, 133, 7, "neon4"),
          ("oil", 164, 206, 5), ("puddle", 136, 26, 5, "coral3"), ("lamplight", 58, 51, 14), ("lamplight", 192, 51, 14),
          ("lamplight", 172, 203, 13), ("lamplight", 230, 203, 14), ("lamplight", 24, 158, 16), ("lamplight", 320, 203, 14), ("oil", 298, 204, 5)],
    282: [("bays", 25, 58, 1, 34, 22), ("oil", 44, 78, 7), ("oil", 234, 65, 6), ("puddle", 50, 133, 6, "neon3"), ("puddle", 222, 190, 6, "neon4"),
          ("bays", 8, 284, 9, 32, 24), ("oil", 60, 306, 7), ("oil", 190, 306, 6), ("puddle", 150, 322, 9, "neon3"), ("puddle", 246, 318, 7, "cyan4"),
          ("bays", 8, 328, 9, 32, 18), ("lamplight", 58, 82, 13), ("lamplight", 232, 60, 15), ("lamplight", 36, 142, 14), ("lamplight", 40, 200, 15),
          ("lamplight", 236, 194, 14), ("lamplight", 104, 303, 24), ("lamplight", 218, 303, 24), ("lamplight", 34, 286, 13), ("lamplight", 160, 343, 24)],
}
ZEBRA = {384: [(150, 48, 9, 14), (232, 200, 9, 14), (330, 118, 16, 8)], 282: [(137, 50, 9, 14), (137, 255, 9, 14), (62, 158, 16, 8)]}
UPRIGHT = {(330, 118), (62, 158)}                                # crossings on a road that runs up the map
HOLES = {384: [(96, 55), (270, 207), (339, 88)], 282: [(100, 57), (212, 224), (98, 262)]}
LOW = ((0, 9, 18),)                                              # a car park lamp for tight spots
PROPS = {
    384: [(72, "stand", "car_2", 351, 72), (167, "stand", "car_1", 1, 167), (49, "stand", "pole_1", 49, 49, ((0, 20, 9),)),
          (204, "stand", "skip_1", 152, 204)],
    282: [(77, "stand", "car_1", 25, 77), (80, "stand", "lamp_1", 47, 82, LOW), (64, "stand", "trolley_1", 236, 65), (141, "stand", "tyres_1", 26, 142),
          (203, "stand", "cones_1", 26, 203), (197, "stand", "meter_1", 236, 198), (279, "stand", "vend_1", 26, 294), (294, "stand", "phone_1", 46, 295),
          (303, "stand", "lamp_1", 94, 303), (305, "stand", "car_2", 107, 305), (296, "bail", 143, 300), (305, "stand", "car_1", 172, 305),
          (303, "stand", "lamp_1", 208, 303), (300, "stand", "skip_1", 232, 302), (299, "stand", "pole_1", 262, 300, ((0, 20, 6),)),
          (343, "stand", "lamp_1", 150, 343), (345, "stand", "car_1", 76, 345), (344, "stand", "car_2", 203, 344), (330, "stand", "tyres_1", 30, 332),
          (338, "stand", "trolley_1", 176, 340)],
}


def bail(cv, x, g):
    """The motel arrow, pointing at the Club."""
    stand(cv, "arrow_1", x, g)
    s = bp.spr("arrow_1").b.shape
    cv.rect(x + 7, g - s[0] + 11, 18, 7, "stone3"); cv.text_c("BAIL", x + 16, g - s[0] + 12, "coral1", None)


def things(P):
    return [p for p in P] + [(g, lambda cv, fn=fn, a=a: globals()[fn](cv, *a)) for g, fn, *a in PROPS.get(v.W, ())]


def props_wide(B, mild):
    P = [(g, fn) for g, fn in old_props(B, mild) if g != 193]        # the cat sat on the old skip
    return things(P)


old_bench, old_sign = v.bench, bp.town_sign
lawn, path, water, old_tree, old_bush, old_props = bp.grass, bp.path_surface, bp.water, bp.tree, bp.bush, bp.props_list


def sign_wide(cv, x, y):
    old_sign(cv, *((296, 176) if v.W == 384 else (x, y)))                    # on the grass, clear of the kerb


def on():
    import board_shops
    board_shops.on()
    bp.EVENTS.update(board_shops.EVENTS)
    for n, fn in (("grass", ground), ("path_surface", road), ("water", river), ("tree", tree), ("bush", bush), ("props_list", props_wide), ("town_sign", sign_wide)):
        setattr(bp, n, fn); setattr(v, n, fn)
    v.dumpster = lambda *a: None
    v.bench = lambda cv, x, g: None if is_lot(x, g) and x == 24 else old_bench(cv, x, g)
    v.bin_bags = lambda cv, x, g: None


def draft(which, out):
    bp.STATE.clear(); bp.STATE["t"] = 0
    if which == "tall":
        import board_tall as t
        t.render()[0].save(out)
    else:
        on()
        v.render(False)[0].save(out)
