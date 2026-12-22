#!/usr/bin/env python3
"""board_lot.py: the town's edge as a tired strip mall. Inside the loop stays a park; outside it is lot, kerbs and parked wrecks.

Works on both maps (board_paint.py's wide one, board_tall.py's tall one).
  python3 -c "import board_lot as l; l.draft('wide', 'concrete', 'out.png')"        (run from tools/art; also 'tall', 'tarmac')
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

LOOKS = {   # ground: base, darker patch, fleck, crack, line; road: base, fleck, kerb lit, kerb dark (None: keep the cobbled path)
    "concrete": dict(base="stone0", patch="ink4", fleck="stone1", crack="ink3", line="stone2", solid=False, lamp=("ink5", "stone1"), road=("ink2", "ink3", "stone1", "ink0")),
    "tarmac": dict(base="ink2", patch="ink1", fleck="ink3", crack="ink0", line="stone1", solid=True, lamp=("ink3", "ink4"), road=None),
}
LOOK = LOOKS["concrete"]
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
            m[y + int(round(bump * np.sin(x / 17))):, x] = False
        _m[key] = m
    return _m[key]


def lot(cv):
    out = ~park(); out[:v.HUD] = False
    L = LOOK
    for y, x in zip(*[a.tolist() for a in np.nonzero(out)]):
        n = bp.noise(x, y * 1.6, 24, 61) * .7 + bp.noise(x, y * 1.6, 8, 62) * .3
        c = L["base"]
        if n < .30 and L["solid"] or n < .37 and chk(x, y):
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
    """A lamp's circle on the ground: solid heart, broken rim."""
    rim, heart = LOOK["lamp"]
    base = {ci(LOOK["base"]), ci(LOOK["patch"]), ci(LOOK["fleck"])}
    for yy in range(int(y - rx * .45), int(y + rx * .45) + 1):
        for xx in range(int(x - rx), int(x + rx) + 1):
            d = ((xx - x) / rx) ** 2 + ((yy - y) / (rx * .42)) ** 2
            if 0 <= xx < v.W and v.HUD <= yy < v.H and int(cv.b[yy, xx]) in base and d < 1:
                if LOOK["base"] == "ink2":
                    if d < .4 or chk(xx, yy):
                        cv.b[yy, xx] = ci(heart if d < .4 else rim)
                elif d < .35 and chk(xx, yy):
                    cv.b[yy, xx] = ci(heart)


def bays(cv, x, y, n, w=30, h=20):
    """Parking bays: worn paint, some of it gone."""
    for k in range(n + 1):
        for j in range(h):
            if ak.h32(k, j // 2, x + y) % 6:
                cv.px(x + k * w, y + j, LOOK["line"])


def oil(cv, x, y, rx=5):
    for yy, xx in zip(*[a.tolist() for a in np.nonzero(bo2.ellipse_mask(x, y, rx, rx * .4))]):
        cv.b[yy, xx] = ci("ink1" if LOOK["base"] == "stone0" else "ink0")


def puddle(cv, x, y, rx=7, glow="neon3"):
    """Rain that never quite dries, with somebody's neon in it."""
    m = bo2.ellipse_mask(x, y, rx, rx * .36) | bo2.ellipse_mask(x + rx * .6, y + 1, rx * .6, rx * .25)
    for yy, xx in zip(*[a.tolist() for a in np.nonzero(m)]):
        cv.b[yy, xx] = ci("cyan1")
    cv.hline(int(x - rx * .4), int(y - 1), int(rx * .7), "cyan2")
    cv.hline(int(x), int(y + 1), int(rx * .6), glow); cv.px(int(x + rx * .7), int(y), "cyan3")


def ground(cv):
    lawn(cv)
    lot(cv)
    for fn, *a in FLAT.get(v.W, ()):
        globals()[fn](cv, *a)


def road(cv, loop, spurs):
    out = ~park()
    if not LOOK["road"]:
        return path(cv, loop, spurs)
    base, fleck, kerb, dark = LOOK["road"]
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


def fence(cv, x, g, w):
    """Chain link, sagging."""
    for i in range(w):
        for j in range(7):
            if (i + j) % 4 == 0 or (i - j) % 4 == 0:
                cv.px(x + i, g - 1 - j, "stone1" if LOOK["base"] != "stone0" else "ink5")
    for i in range(0, w + 1, 12):
        cv.vline(x + i, g - 9, 10, "ink0"); cv.vline(x + i + 1, g - 9, 9, "stone2")
    cv.hline(x, g - 8, w, "stone2")


# flat things (paint, oil, puddles) and standing things, per map width
FLAT = {
    384: [("bays", 345, 54, 1, 36, 22), ("oil", 366, 77, 6), ("puddle", 16, 158, 7, "neon3"), ("puddle", 236, 49, 5, "gold6"), ("puddle", 356, 133, 7, "neon4"),
          ("puddle", 294, 199, 6, "cyan4"), ("puddle", 136, 26, 5, "coral3"),
          ("lamplight", 64, 51, 14), ("lamplight", 192, 51, 14), ("lamplight", 172, 203, 13), ("lamplight", 240, 203, 15), ("lamplight", 24, 160, 16), ("lamplight", 304, 203, 15)],
    282: [("bays", 25, 58, 1, 34, 22), ("oil", 46, 80, 6), ("puddle", 226, 60, 7, "gold6"), ("puddle", 40, 134, 7, "neon3"), ("puddle", 238, 188, 7, "neon4"),
          ("bays", 8, 282, 9, 32, 24), ("oil", 60, 304, 7), ("oil", 196, 303, 6), ("puddle", 128, 322, 9, "neon3"), ("puddle", 232, 318, 7, "cyan4"),
          ("bays", 8, 326, 9, 32, 20), ("lamplight", 44, 72, 20), ("lamplight", 232, 58, 15), ("lamplight", 108, 299, 26), ("lamplight", 44, 140, 14),
          ("lamplight", 238, 186, 14), ("lamplight", 220, 340, 26)],
}
PROPS = {
    384: [(76, "stand", "car_2", 351, 76), (167, "stand", "car_1", 1, 167), (49, "stand", "pole_1", 49, 49, ((0, 20, 9),)), (204, "stand", "skip_1", 152, 204)],
    282: [(79, "stand", "car_1", 31, 79), (303, "stand", "car_2", 43, 303), (302, "stand", "car_1", 170, 302), (300, "stand", "skip_1", 244, 300),
          (299, "stand", "pole_1", 104, 299), (345, "stand", "car_1", 76, 345), (344, "stand", "car_2", 203, 344)],
}
GONE = {(384, 203), (384, 193)}


def things(P):
    return [p for p in P] + [(g, lambda cv, fn=fn, a=a: globals()[fn](cv, *a)) for g, fn, *a in PROPS.get(v.W, ())]


def props_wide(B, mild):
    P = [p for p in old_props(B, mild)]
    return things(P)


old_bench = v.bench
lawn, path, water, old_tree, old_bush, old_props = bp.grass, bp.path_surface, bp.water, bp.tree, bp.bush, bp.props_list


def on(look):
    global LOOK
    LOOK = LOOKS[look]
    for n, fn in (("grass", ground), ("path_surface", road), ("water", river), ("tree", tree), ("bush", bush), ("props_list", props_wide)):
        setattr(bp, n, fn); setattr(v, n, fn)
    v.dumpster = lambda *a: None
    v.bench = lambda cv, x, g: None if is_lot(x, g) and x == 24 else old_bench(cv, x, g)


def draft(which, look, out):
    if which == "tall":
        import board_tall as t
        p0 = t.props

        def props(cv, sprites, mild):
            p0(cv, sprites, mild)
            for g, fn in things([]):
                sprites.append((g, 1, lambda fn=fn: fn(cv)))
        t.props = props
        on(look); bp.STATE.clear(); bp.STATE["t"] = 0
        t.render()[0].save(out)
    else:
        on(look); bp.STATE.clear(); bp.STATE["t"] = 0
        v.render(False)[0].save(out)
