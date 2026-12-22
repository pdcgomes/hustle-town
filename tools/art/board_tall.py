#!/usr/bin/env python3
"""board_tall.py: the town for a phone held upright. Same buildings, order, paths and jokes as board_v2b.py /
board_paint.py, arranged round a park that fits a tall screen. The room opens over the park (see `room`).

Coordinates below are in the "safe" frame (234 px wide: what every phone shows); the plate adds a grass bleed of
DX px left and right and some below, so screens of other shapes never see an edge.

  python3 -c "import board_tall; board_tall.main()"       (run from tools/art; board_v2b.py does it for you)
  -> art/board/tall/{board,board-mild}.png, board.json, anim/
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import board_organic as bo2  # noqa: E402
import board_ring as br  # noqa: E402
import board_ring_q as bq  # noqa: E402
import board_v2b as v  # noqa: E402
import board_paint as bp  # noqa: E402
from scene import Canvas, chk, ci  # noqa: E402

DX, SAFE_W, SAFE_H, HUD = 24, 234, 256, 11
W, H = SAFE_W + 2 * DX, HUD + SAFE_H + 80
OUT = v.ROOT / "art/board/tall"
for _m in (br, bo2, bq, v, bp):
    _m.W, _m.H = W, H

# ring: facade left, ground line, door x (default: centre)
PLOTS = {0: (4, 122, 34), 1: (3, 50, 33), 2: (47, 50, None), 3: (113, 50, None), 4: (147, 50, None), 5: (188, 49, None),
         6: (198, 104, 205), 7: (194, 176, 203), 8: (194, 257, 203), 9: (153, 257, None), 10: (99, 257, None),
         11: (51, 257, None), 12: (3, 257, 31), 13: (3, 184, 31)}
for _r, (_x, _g, _d) in PLOTS.items():
    v.SPEC[_r].update(x0=_x + DX, g=_g); v.SPEC[_r].pop("door", None)
    if _d:
        v.SPEC[_r]["door"] = _d + DX

v.SPEC[9]["sign_x"] = 149 + DX                    # TOILET, clear of the path


def at(pts):
    return [(p[0] + DX, *p[1:]) for p in pts]


v.LOOP = at([(46, 70), (50, 60), (62, 57), (90, 57), (120, 57), (150, 57), (172, 57), (183, 62), (187, 74), (186, 100),
             (187, 130), (186, 160), (187, 190), (186, 225), (184, 252), (176, 261), (150, 262), (120, 262), (90, 262),
             (62, 262), (50, 258), (46, 245), (47, 215), (46, 185), (47, 150), (46, 120), (46, 95)])
v.FORK = {k: (x + DX, y) for k, (x, y) in {0: (46, 126), 1: (50, 60), 5: (184, 63), 6: (187, 108), 7: (187, 180),
                                           8: (185, 250), 12: (47, 250), 13: (46, 188)}.items()}
v.RIVER = at([(262, 121, 9), (240, 122, 9), (212, 124, 9), (190, 127, 9), (165, 136, 10), (140, 150, 11), (115, 165, 11),
              (90, 182, 10), (66, 198, 9), (46, 208, 9), (20, 213, 9), (-6, 214, 9), (-28, 214, 9)])
ROOM = (57, 65, 120, 113)              # the room window, safe frame: it covers the square and stops short of the paths
CLOCK_AT = (106, 104)                  # clock tower: left, ground line
bp._flow.clear()
bp.BREEZES.clear()
bp.BREEZES.update({
    "breeze-north": ((60, 78), (112, 90), 18, 149),
    "breeze-park": ((196, 78), (176, 118), 18, 191),
    "breeze-bank": ((78, 132), (104, 172), 18, 173),
    "breeze-south": ((196, 178), (146, 212), 18, 211),
})
EVENTS = {k: bp.EVENTS[k] for k in ("bank-light", "kiosk-screen", "kiosk-eyes", "fish", "ducks", "club-neon", "club-dancers", "blocks-lights",
                                      "blocks-neighbour", "mum-telly", "mum-curtain")}
EVENTS |= {"lamps": (1, [0] * 117 + [1] + [0] * 2 + [1], 110)}
EVENTS |= {k: (bp.PUFF, [0] * rest + list(range(1, bp.PUFF + 1)), 190) for k, (_, _, _, rest) in bp.BREEZES.items()}


# ============================================================================== the square and the bridges
def square(cv):
    m = bo2.ellipse_mask(117 + DX, 100, 37, 25)
    v.paint_mask(cv, m, "ink4", "ink5", "ink2", drop="ink1")
    ring = bo2.ellipse_mask(117 + DX, 100, 33, 21.5) & ~bo2.ellipse_mask(117 + DX, 100, 31, 20)
    for y, x in zip(*[a.tolist() for a in np.nonzero(m)]):
        if cv.b[y, x] == ci("ink4") and (y % 5 == 0 or (x + (y // 5 % 2) * 4) % 8 == 0):
            cv.b[y, x] = ci("ink3")
        if ring[y, x]:
            cv.b[y, x] = ci("stone0" if (x + y) % 5 else "ink5")


def bridge(cv, pm, wm, x0, x1, kind):
    """A bridge on a north-south path, seen from above: deck, two parapets, end posts, its shadow on the water."""
    rail, lit, dark, deck, joint = {"stone": ("stone0", "stone2", "ink4", "stone1", "stone0"),
                                    "iron": ("coral2", "coral3", "coral1", "gold2", "gold1"),
                                    "wood": ("gold3", "gold4", "gold1", "gold2", "gold1")}[kind]
    m = pm & wm
    m[:, :x0] = False; m[:, x1:] = False
    ys, xs = np.nonzero(m)
    y0, y1, a, b = ys.min() - 2, ys.max() + 2, xs.min() - 1, xs.max() + 1
    for y in range(y0 + 2, y1 + 3):                       # shadow falls on the water, down-right
        for x in range(b + 2, b + 5):
            if wm[y, x]:
                cv.b[y, x] = ci("cyan0")
    for y in range(y0, y1 + 1):
        for x in range(a, b + 1):
            if kind == "stone":
                cv.b[y, x] = ci("stone2" if (x // 3 + y // 3) % 2 else deck)
            else:
                cv.b[y, x] = ci(joint if y % 3 == 2 else deck)
    for x, l in ((a - 1, True), (b + 1, False)):
        cv.vline(x - 1, y0, y1 - y0 + 1, "ink0"); cv.vline(x + 1, y0, y1 - y0 + 1, "ink0")
        cv.vline(x, y0, y1 - y0 + 1, lit if l else rail)
        for y in range(y0 + 2, y1, 4):
            cv.px(x, y, dark)
        for y in (y0 - 1, y1 - 1):
            cv.rect(x - 1, y - 2, 3, 5, "ink0"); cv.px(x, y - 1, lit); cv.vline(x, y, 2, rail)
    return y0, y1, a, b


def plaza_lamp(cv, x, g):
    v.lamp_post(cv, x, g)


def props(cv, sprites, mild):
    def a(g, fn):
        sprites.append((g, 1, fn))
    T = lambda n: n + DX
    # the square: week clock, fountain, the founder
    def clock():
        v.CLOCK.update(v.clock_tower(cv, T(CLOCK_AT[0]), CLOCK_AT[1]))
    a(CLOCK_AT[1], clock)
    a(119, lambda: bo2.fountain(cv, T(117), 116))
    a(113, lambda: v.statue(cv, T(84), 113))
    a(112, lambda: v.bench(cv, T(138), 112))
    for x, g in ((94, 121), (146, 108)):
        a(g, lambda x=x, g=g: plaza_lamp(cv, T(x), g))
    # the park above the river
    for x, g, r in ((68, 94, 6), (170, 114, 6), (97, 148, 5), (65, 180, 5)):
        a(g, lambda x=x, g=g, r=r: bp.tree(cv, T(x), g, r, 1))
    for x, g in ((60, 108), (156, 126), (76, 166)):
        a(g, lambda x=x, g=g: v.bush(cv, T(x), g, 8))
    a(80, lambda: v.rate_board(cv, T(150), 80))
    a(142, lambda: v.bus_stop(cv, T(59), 142))
    # the bank below it
    for x, g, r in ((172, 172, 6), (130, 222, 5), (76, 221, 6), (171, 218, 5)):
        a(g, lambda x=x, g=g, r=r: bp.tree(cv, T(x), g, r, 1))
    for x, g in ((94, 215), (150, 222), (126, 187)):
        a(g, lambda x=x, g=g: v.bush(cv, T(x), g, 8))
    def sign():
        cv.swap(T(134), 187, 34, 18, {c: "green0" for c in ("gold5", "gold6", "gold7", "neon4", "neon5", "stone3", "stone4")})   # no flowers among the letters
        v.town_sign(cv, T(136), 188)
    a(196, sign)
    a(219, lambda: v.sofa_free(cv, T(101), 217))
    a(181, lambda: v.bench(cv, T(150), 181))
    for x, g in ((54, 116), (178, 88), (54, 158), (178, 192), (123, 212), (110, 146)):
        a(g, lambda x=x, g=g: plaza_lamp(cv, T(x), g))
    # on and by the water
    a(150, lambda: v.boat(cv, T(136), 146))
    a(187, lambda: v.duck(cv, T(86), 180)); a(142, lambda: v.duck(cv, T(160), 133)); a(143, lambda: v.duckling(cv, T(167), 137))
    a(200, lambda: v.goose(cv, T(58), 188))
    # by the paths and the doors
    # the bleed: a tree line, so other screen shapes see woods and not an edge
    for x, g, r in ((-10, 84, 6), (-9, 150, 6), (-12, 182, 5), (-9, 240, 6), (245, 60, 6), (246, 92, 5), (245, 152, 6),
                    (247, 200, 6), (245, 244, 5), (6, 296, 6), (34, 290, 5), (70, 298, 6), (108, 291, 5), (140, 299, 6),
                    (178, 291, 6), (214, 298, 5), (236, 292, 6), (-12, 290, 5), (-8, 326, 6), (26, 330, 5), (52, 322, 6), (90, 332, 6), (124, 326, 5),
                    (160, 334, 6), (196, 324, 6), (230, 330, 5), (250, 318, 6)):
        a(g, lambda x=x, g=g, r=r: bp.tree(cv, T(x) if T(x) not in (12, 376) else T(x) + 1, g, r, 1))


def fish(cv):
    e = bp.STATE.get("fish", 0)
    x, y = 104 + DX, 173
    if e == 1:
        cv.px(x, y, "cyan4")
    if e == 2:
        cv.hline(x, y - 3, 3, "stone2"); cv.px(x + 3, y - 4, "stone1"); cv.px(x, y, "cyan5"); cv.px(x + 2, y, "cyan4")
    if e == 3:
        cv.hline(x - 1, y, 5, "cyan4"); cv.px(x + 1, y - 1, "cyan5")
    if e == 4:
        cv.hline(x - 2, y, 2, "cyan3"); cv.hline(x + 3, y, 2, "cyan3")


def render(mild=False):
    B, loop, total, stops, spurs = v.geometry()
    cv = Canvas(W, H, "green0")
    bp.grass(cv)
    wm = v.river_mask()
    wm[:HUD] = False
    bp.water(cv, wm)
    walk = [np.array([[117.5 + DX, y + .5] for y in np.arange(a, b, .5)]) for a, b in ((57, 80), (122, 262))]
    pm = bp.path_surface(cv, loop, spurs + walk)
    square(cv)
    bridge(cv, pm, wm, 174 + DX, 200 + DX, "stone")
    bridge(cv, pm, wm, 108 + DX, 127 + DX, "wood")
    bridge(cv, pm, wm, 36 + DX, 58 + DX, "iron")
    fish(cv)
    for r in range(14):
        v.cast(cv, B[r])
    sprites = []
    for r in range(14):
        sprites.append((B[r]["g"], 0, lambda r=r: v.PAINTERS[v.IDS[r]](cv, B[r], mild)))
    props(cv, sprites, mild)
    for _, _, fn in sorted(sprites, key=lambda s: (s[0], s[1])):
        fn()
    if bp.STATE.get("lamps"):
        m = cv.b[88:112, 146 + DX - 2:146 + DX + 6]
        m[(m == ci("gold7")) | (m == ci("gold8"))] = ci("gold3")
    cv.b[:, :3] = cv.b[:, 3:6]; cv.b[:, -3:] = cv.b[:, -6:-3]          # the banks are found by wrapping round the edge
    cv.rect(0, 0, W, HUD, "ink0")
    ak.deorphan(cv)
    return cv, loop, total, stops, spurs, B


def draw(job):
    bp.STATE.clear(); bp.STATE["t"] = 0
    bp.STATE.update(job)
    return render(False)[0].b.copy()


def contract(loop, total, stops, B):
    n, i0, step = len(loop), stops[0]["i"], 8
    pts = [[int(round(loop[i][0])), int(round(loop[i][1]))] for i in [(i0 + k) % n for k in range(n)][::step]]
    out = []
    for s_ in stops:
        pts[((s_["i"] - i0) % n) // step] = [s_["x"], s_["y"]]
        hit = v.hit_of(B[s_["ring"]])
        hit["y"] = max(hit["y"], HUD)
        out.append({"ring": s_["ring"], "id": s_["id"], "x": s_["x"], "y": s_["y"], "door": dict(s_["door"]), "hit": hit})
    c = v.CLOCK
    x, y, w, h = ROOM
    doc = {"size": [W, H], "image": "tall/board.png", "imageMild": "tall/board-mild.png", "safe": v.rect(DX, HUD, SAFE_W, SAFE_H),
           "clock": v.rect(c["x"], c["y"], c["w"], c["h"]), "room": v.rect(x + DX, y, w, h),
           "path": {"closed": True, "points": pts}, "stops": out}
    errs = []
    hits = [s_["hit"] for s_ in out]
    ov = lambda a, b: a["x"] < b["x"] + b["w"] and b["x"] < a["x"] + a["w"] and a["y"] < b["y"] + b["h"] and b["y"] < a["y"] + a["h"]
    for i, h_ in enumerate(hits):
        if min(h_["w"], h_["h"]) < 28:
            errs.append(f"hit {i} too small {h_}")
        if ov(h_, doc["room"]):
            errs.append(f"hit {i} under the room")
        if h_["x"] < DX or h_["x"] + h_["w"] > DX + SAFE_W or h_["y"] + h_["h"] > HUD + SAFE_H:
            errs.append(f"hit {i} off the safe frame {h_}")
        errs += [f"hits {i} and {j} overlap" for j in range(i + 1, len(hits)) if ov(h_, hits[j])]
    if [s_["ring"] for s_ in out] != list(range(14)):
        errs.append("ring order")
    for p in pts:
        if doc["room"]["x"] - 5 < p[0] < doc["room"]["x"] + w + 5 and doc["room"]["y"] - 5 < p[1] < doc["room"]["y"] + h + 5:
            errs.append(f"path {p} under the room")
    if errs:
        raise SystemExit("tall board: " + "; ".join(errs))
    return doc


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    bp.STATE.clear(); bp.STATE["t"] = 0
    cm = render(True)[0]
    cv, loop, total, stops, spurs, B = render(False)
    doc = contract(loop, total, stops, B)
    cv.save(OUT / "board.png"); cm.save(OUT / "board-mild.png")
    (OUT / "board.json").write_text(json.dumps(doc, indent=1) + "\n")
    print("tall board ok", doc["size"], "clock", doc["clock"], "loop", round(total))
    bp.export(OUT / "anim", draw, EVENTS)
