#!/usr/bin/env python3
"""board_paint.py: the painted board. Layout, taps and signs come from board_v2b.py; this swaps in PixelLab
sprites (docs/art/explorations/map/raw/), richer ground and water, and exports everything that moves.

  python3 tools/art/board_paint.py          -> the live board (art/board/) + art/board/anim/{ambient,<event>}.png + anim.json
  python3 tools/art/board_paint.py draft X  -> just the plate, to X

Movement: STATE["t"] is the river frame (0..N-1), the only thing that never stops; STATE[<event>] is an event frame. Each patch is the
painted board minus the still plate, so depth and shadows are always right.
"""
from __future__ import annotations

import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import board_organic as bo2  # noqa: E402
import board_v2b as v  # noqa: E402
from scene import Canvas, chk, ci, from_image  # noqa: E402

ROOT = v.ROOT
RAW = ROOT / "docs/art/explorations/map/raw"
ANIM = ROOT / "art/board/anim"
W, H, HUD = v.W, v.H, v.HUD
N, MS = 12, 170
STATE: dict = {"t": 0}
# event -> (number of frames beyond rest, order of frames with rests, ms per step). 0 = the still plate.
EVENTS = {
    "bank-light": (4, [0] * 62 + [1] * 5 + [2, 3, 4] + [1] * 8 + [4, 3, 2] + [1] * 3, 260),
    "kiosk-screen": (3, [0] * 24 + [1] * 2 + [2] * 2 + [3] * 5, 420),
    "kiosk-eyes": (2, [0] * 17 + [1] + [0] * 14 + [2] * 5 + [1], 300),
    "lamps": (1, [0] * 117 + [1] + [0] * 2 + [1], 110),
    "fish": (4, [0] * 96 + [1, 2, 3, 4], 170),
    "ducks": (1, [0] * 9 + [1] * 2, 600),
    # Club: a tube in VELVET drops out for a blink; now and then the dance floor shows in the pink windows
    "club-neon": (2, [0] * 131 + [1, 0, 1, 1, 0, 2, 0, 0, 1], 120),
    "club-dancers": (4, [0] * 84 + [1, 2, 1, 2, 3, 4, 3, 4, 1, 2, 3, 4], 380),
    # The Blocks: one flat at a time puts its light on or off; somebody comes to the balcony door
    "blocks-lights": (4, [0] * 9 + [1] * 11 + [2] * 8 + [3] * 10 + [4] * 7 + [3] * 5 + [1] * 6, 1700),
    "blocks-neighbour": (2, [0] * 71 + [1] + [2] * 9 + [1], 420),
    # Mum's: the telly changes scene; the curtain moves and there she is, waiting up
    "mum-telly": (3, [0] * 67 + [1, 1, 2, 1, 3, 3, 1, 2, 2], 460),
    "mum-curtain": (2, [0] * 58 + [1] + [2] * 6 + [1], 340),
}
# Breaths of wind: each crosses one small patch of town, (from, to, radius), then rests for a good while.
BREEZES = {
    "breeze-west": ((56, 70), (84, 128), 20, 137),
    "breeze-lawn": ((112, 64), (190, 66), 18, 179),
    "breeze-east": ((332, 92), (310, 146), 20, 157),
    "breeze-south": ((222, 172), (330, 188), 19, 193),
}
PUFF = 7
for _k, (_a, _b, _r, _rest) in BREEZES.items():
    EVENTS[_k] = (PUFF, [0] * _rest + list(range(1, PUFF + 1)), 190)
_cache: dict = {}


def spr(name):
    if name not in _cache:
        im = Image.open(RAW / f"{name}.png").convert("RGBA")
        _cache[name] = from_image(im.crop(im.getchannel("A").getbbox()))
    return _cache[name].copy()


def drop(cv, axis, a, n):
    """Remove n rows (axis 0) or columns (1) starting at a: fits a sprite to its plot without resampling."""
    out = np.delete(cv.b, slice(a, a + n), axis=axis)
    c = Canvas(out.shape[1], out.shape[0], None); c.b[:] = out
    return c


def noise(x, y, s, seed):
    gx, gy = x / s, y / s
    x0, y0 = math.floor(gx), math.floor(gy)
    fx, fy = gx - x0, gy - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    h = lambda i, j: ak.h32(i, j, seed) / 65535
    return (h(x0, y0) * (1 - fx) + h(x0 + 1, y0) * fx) * (1 - fy) + (h(x0, y0 + 1) * (1 - fx) + h(x0 + 1, y0 + 1) * fx) * fy


def puff(x, y):
    """Is a breath of wind on this spot right now?"""
    for k, ((ax, ay), (bx, by), r, _) in BREEZES.items():
        e = STATE.get(k, 0)
        if e:
            t = (e - .5) / PUFF
            return math.hypot(x - ax - (bx - ax) * t, (y - ay - (by - ay) * t) * 1.3) < r
    return False


# ============================================================================== ground
def grass(cv):
    cv.rect(0, 0, W, H, "green0")
    for y in range(HUD, H):
        for x in range(W):
            n = noise(x, y * 1.7, 26, 5) * .7 + noise(x, y * 1.7, 9, 6) * .3
            if n < .33 or (n < .41 and chk(x, y)):
                cv.b[y, x] = ci("cyan1")                      # cool hollows
    for i in range(0, W, 5):
        for j in range(HUD + 4, H, 4):
            h = ak.h32(i, j, 21)
            x, y = i + h % 5, j + (h >> 4) % 3
            if x + 3 >= W or y >= H:
                continue
            lush = noise(x, y * 1.7, 22, 9)
            if (h >> 7) % 100 > 24 + 60 * lush:
                continue
            k = (h >> 9) % 8
            g = 1 if (h >> 5) % 3 == 0 and puff(x, y) else 0          # one tuft in three gives a little
            tone = "green1" if lush > .42 or k == 1 else "green0"
            cv.px(x, y, tone); cv.px(x + 2, y, tone); cv.px(x + 1, y, "cyan1")
            cv.px(x + g, y - 1, "green1" if tone == "green0" else "green1")
            cv.px(x + 2 + g, y - 1, tone)
            if lush > .6:
                cv.px(x + 1 + g, y - 2, "green2")
            if k == 7 and (h >> 12) % 3 == 0:
                cv.px(x + 1 + g, y - 2, ("gold6", "neon4", "stone3", "neon5")[(h >> 3) % 4])


def path_surface(cv, loop, spurs):
    m = bo2.stroke_mask(loop, v.PATH_R)
    for s in spurs:
        m |= bo2.stroke_mask(s, v.SPUR_R)
    m[:HUD + 2] = False
    v.paint_mask(cv, m, "stone0", "stone1", "ink3", drop="ink1")
    for y, x in zip(*[a.tolist() for a in np.nonzero(m)]):
        if cv.b[y, x] != ci("stone0"):
            continue
        r = y // 3
        cx = (x + (r % 2) * 2) // 4
        h = ak.h32(cx, r, 4)
        px_ = (x + (r % 2) * 2) % 4
        if px_ == 3 and y % 3 != 2 or y % 3 == 2 and px_ in (0, 1) and h % 4:
            cv.b[y, x] = ci("ink4")
        elif y % 3 == 0 and h % 3 == 0:
            cv.b[y, x] = ci("stone1")
    return m


_flow: dict = {}


def water(cv, wm):
    """The river's banks from v2b, then deep water and a current that really runs."""
    keep = ak.h32
    v.ak.h32 = lambda x, y, s=0: 1 if s == 17 else keep(x, y, s)   # v2b's painted-on streaks off: ours move
    try:
        face = v2_water(cv, wm)
    finally:
        v.ak.h32 = keep
    if "f" not in _flow:
        _flow["f"] = v.flow_field(wm)
    tx, ty = _flow["f"]
    surf = wm & (cv.b == ci("cyan1"))
    for y, x in zip(*[a.tolist() for a in np.nonzero(surf)]):
        n = noise(x * 1.3, y, 11, 31)
        if n < .36 or (n < .45 and chk(x, y)):
            cv.b[y, x] = ci("cyan0")
    for y in range(HUD, H, 2):
        for x in range(0, W, 2):
            h = keep(x, y, 17)
            if not surf[y, x] or h % 9:
                continue
            fx, fy, pts = float(x), float(y), []
            for _ in range(N + 3):
                ix, iy = int(round(fx)), int(round(fy))
                if not (0 <= ix < W and 0 <= iy < H and surf[iy, ix]):
                    break
                pts.append((ix, iy)); fx += tx[iy, ix]; fy += ty[iy, ix]
            if len(pts) < 6:
                continue
            head = (STATE["t"] + h) % N
            for k in range(3 + h % 2):
                p = head - k
                if 0 <= p < len(pts):
                    edge = p == 0 or head > N - 3
                    cv.px(*pts[p], "cyan2" if k or edge else ("cyan4" if h % 5 == 0 else "cyan3"))
    return face


# ============================================================================== plants
def rustle(s, x, y):
    """A few leaves catch the light as the wind passes. The outline never moves."""
    if not any(STATE.get(k) for k in BREEZES):
        return s
    up = {ci("cyan1"): ci("cyan2"), ci("cyan2"): ci("green1"), ci("green1"): ci("green2"), ci("green0"): ci("green1")}
    h, w = s.b.shape
    src = s.b.copy()
    for j in range(1, h - 1):
        for i in range(1, w - 1):
            c = int(src[j, i])
            inside = src[j - 1, i] >= 0 and src[j + 1, i] >= 0 and src[j, i - 1] >= 0 and src[j, i + 1] >= 0
            if inside and c in up and ak.h32((x + i) // 2, y + j, 51) % 6 == 0 and puff(x + i, y + j):
                s.b[j, i] = up[c]
    return s


def tree(cv, x, g, r=6, seed=0, ramp="green"):
    if r < 5 or x in (12, 376):                   # tight spots beside a sign keep the small drawn tree
        return v2_tree(cv, x, g, r, seed, ramp)
    s = spr("tree_1")
    if r < 6:                                     # a younger tree: same clumps, fewer rows
        s = drop(drop(s, 0, 9, 4), 1, 9, 3)
    h, w = s.b.shape
    v.shadow_ellipse(cv, x + 4, g, r + 3, r * .5)
    cv.blit(rustle(s, x - w // 2, g - h + 1), x - w // 2, g - h + 1)


# ============================================================================== buildings
def p_bank(cv, b, mild=False):
    s = drop(spr("bank_1"), 0, 24, 2)              # two rows shorter so the coin clears the top bar
    s.rect(4, 7, 34, 7, "stone3"); s.hline(4, 7, 34, "stone4"); s.hline(4, 13, 34, "stone1")
    s.text_c("BANK", 21, 8, "ink2", None)
    e = STATE.get("bank-light", 0)
    fx, fy, fw, fh = 16, 16, 10, 3                # the fanlight over the door
    s.rect(fx - 1, fy - 1, fw + 2, fh + 2, "ink0"); s.rect(fx, fy, fw, fh, "gold5" if e else "cyan1")
    if e:
        s.hline(fx, fy, fw, "gold7")
        if e > 1:                                 # somebody is still up, counting
            k = fx + (e - 2) * 3
            s.rect(k, fy + 1, 3, 2, "ink1"); s.px(k + 1, fy, "ink1")
    w = s.b.shape[1]
    cv.blit(s, b["x0"] + (b["x1"] - b["x0"] + 1 - w) // 2, b["g"] - s.b.shape[0])
    v.spill(cv, (b["x0"] + b["x1"]) // 2 + 1, b["g"], 9)


def p_crypto(cv, b, mild=False):
    x0, x1, g, rt = b["x0"], b["x1"], b["g"], b["roof_top"]
    s = drop(drop(spr("crypto_3"), 1, 13, 9), 0, 1, 2)       # one stripe pair and two awning rows narrower
    h, w = s.b.shape
    top = g - h
    ox = x0 + (x1 - x0 + 1 - w) // 2
    s.rect(1, 10, w - 2, 9, "ink0"); s.rect(2, 11, w - 4, 7, "ink1"); s.hline(2, 17, w - 4, "ink3")
    s.text("CRYPTO", 2, 12, "cyan4", None)
    e = STATE.get("kiosk-screen", 0)
    s.rect(4, 20, 7, 5, "ink0"); s.rect(5, 20, 6, 4, ("cyan1", "cyan1", "cyan2", "coral0")[e])
    pts = [(0, 2), (1, 1), (2, 2), (3, 1), (4, 0), (5, 1)] if e < 3 else [(0, 0), (1, 1), (2, 1), (3, 2), (4, 3), (5, 3)]
    for i, (a, c) in enumerate(pts):
        if e == 0 or e == 3 or i < e * 3:
            s.px(5 + a, 20 + c, "green2" if e < 3 else "coral3")
    k = STATE.get("kiosk-eyes", 0)                # Blaze, lurking: hood, two eyes
    hx = 13 + (1 if k == 2 else 0)
    s.rect(12, 19, 6, 6, "ink0"); s.rect(hx, 20, 4, 5, "ink3"); s.hline(hx + 1, 19, 2, "ink3")
    if k != 1:
        s.px(hx + 1, 21, "cyan5"); s.px(hx + 3, 21, "cyan5")
    s.rect(3, h - 8, w - 6, 7, "ink0")
    s.text_c("-99%", w // 2, h - 7, "coral3", None)
    cv.blit(s, ox, top)
    v.spill(cv, ox + w // 2, g, 9, "cyan")
    # the chart sign: green climb off the roof, coral crash into the bin
    r = ox + w
    for a, c in zip([(r - 4, top + 3), (r, top), (r + 2, top + 2)], [(r, top), (r + 2, top + 2), (r + 5, top - 2)]):
        cv.line(*a, *c, "green2"); cv.line(a[0], a[1] + 1, c[0], c[1] + 1, "green0")
    for a, c in zip([(r + 5, top - 2), (r + 7, g - 14)], [(r + 7, g - 14), (r + 7, g - 8)]):
        cv.line(*a, *c, "coral3"); cv.line(a[0] + 1, a[1], c[0] + 1, c[1], "coral1")
    bx = r + 3
    v.shadow_ellipse(cv, bx + 7, g + 1, 4, 1.5)
    cv.rect(bx, g - 6, 9, 6, "ink0"); cv.rect(bx + 1, g - 5, 7, 5, "stone0"); cv.vline(bx + 1, g - 5, 5, "stone1"); cv.vline(bx + 5, g - 5, 5, "ink4")
    cv.ellipse(bx + 4.5, g - 6, 5, 2, "ink0"); cv.ellipse(bx + 4.5, g - 6, 3.6, 1.2, "ink2")
    cv.stamp(bx + 3, g - 8, [".c.", "ccc"], {"c": "coral3"})


def solid(s):
    """Holes the painter left inside a building become shadow."""
    from collections import deque
    h, w = s.b.shape
    out = np.zeros((h + 2, w + 2), bool)
    q = deque([(0, 0)]); out[0, 0] = True
    while q:
        y, x = q.popleft()
        for a, c in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= a < h + 2 and 0 <= c < w + 2 and not out[a, c] and not (0 < a <= h and 0 < c <= w and s.b[a - 1, c - 1] >= 0):
                out[a, c] = True; q.append((a, c))
    s.b[(s.b < 0) & ~out[1:-1, 1:-1]] = ci("ink0")
    return s


def put(cv, b, s, dx=0):
    """Stand a sprite on its plot; returns its top left corner on the board."""
    h, w = s.b.shape
    x, y = b["x0"] + (b["x1"] - b["x0"] + 1 - w) // 2 + dx, b["g"] - h
    cv.blit(s, x, y)
    return x, y


ROOF = {ci(c) for c in ("coral0", "coral1", "coral2", "gold1", "gold2", "gold3", "gold4")}


def p_moms(cv, b, mild=False):
    s = solid(spr("mums_2"))                      # 36 x 35
    for y in range(3, 14):                        # tiles in calm courses: lit row, body, shadow
        for x in range(36):
            c = s.b[y, x]
            if c in ROOF and not (25 <= x <= 31 and y < 7):
                n = ak.h32((x + (y // 3 % 2) * 2) // 4, y // 3, 7) % 5
                s.b[y, x] = ci(("coral2", "coral1", "coral0")[y % 3] if n else ("gold3", "coral1", "coral0")[y % 3])
    s.rect(2, 20, 23, 7, "stone3"); s.hline(2, 20, 23, "stone4"); s.hline(2, 26, 23, "stone1")
    s.text_c("MUM'S", 13, 21, "ink1", None)
    s.rect(2, 27, 21, 7, "ink0")                  # the basement: a glow at the window and a CEO's card
    s.rect(3, 28, 4, 5, "neon3"); s.vline(3, 28, 5, "cyan4"); s.vline(6, 28, 5, "green2")
    s.text("CEO", 9, 28, "gold7", None)
    e = STATE.get("mum-telly", 0)                 # right window: the telly
    wx = 24
    s.rect(wx, 16, 5, 4, ("cyan2", "cyan3", "cyan1", "ink5")[e]); s.hline(wx, 16, 5, ("cyan3", "cyan4", "cyan2", "neon4")[e])
    s.rect(wx + 1, 18, 3, 2, "ink1")
    e = STATE.get("mum-curtain", 0)               # left window: Mum
    if e:
        s.rect(6, 16, 5, 4, "gold6"); s.vline(6, 16, 4, "stone3"); s.vline(10, 16, 4, "stone3")
        if e == 2:
            s.rect(7, 17, 3, 3, "ink2"); s.hline(7, 16, 3, "neon4")          # curlers
    x, y = put(cv, b, s)
    cv.pool(x + 5, b["g"] + 1, 9, 2.2, "neon", 1, core=0.3)
    v.spill(cv, x + 27, b["g"], 5)


def p_club(cv, b, mild=False):
    s = drop(solid(spr("club_2")), 1, 1, 2)       # 38 x 37
    h, w = s.b.shape
    for y in (7, 19):
        s.rect(1, y, w - 2, 7, "ink1"); s.hline(1, y + 6, w - 2, "ink3")
    e = STATE.get("club-dancers", 0)
    if e:                                         # heads and arms against the pink: two beats, then they swap windows
        for k, dx in (((0, 1), (2, 3)) if e < 3 else ((1, 2), (2, 1))):
            a = (5, 15, 26)[k] + dx
            up_ = (e + k) % 2
            s.rect(a + 1, 15, 2, 3, "ink1"); s.px(a if up_ else a + 3, 15, "ink1"); s.px(a + 3 if up_ else a, 16, "ink1")
    s.text_c("HANGOVER", w // 2, 20, "cyan4", None)
    x, y = put(cv, b, s)
    e = STATE.get("club-neon", 0)
    tw = v.fonts.text_width("VELVET", "F5P", 1)
    tx = x + (w - tw) // 2
    pts = Canvas.glyph_pts("VELVET", tx, y + 8, "F5P", 1)
    if e == 1:                                    # half the word lets go
        dead = [p for p in pts if p[0] > tx + tw // 2]
        for p in dead:
            cv.px(*p, "neon1")
        pts = [p for p in pts if p not in set(dead)]
    if e == 2:
        for p in pts:
            cv.px(*p, "neon2")
    else:
        cv.neon(pts, "neon5", "neon1", "neon", radius=1)
    dx = x + 28
    cv.pool(dx + .5, b["g"] + 2.5, 8, 2.8, "neon", 1, core=0.35)
    v.br.bouncer(cv, x + 6, b["g"] - 7)


# The Blocks' small windows, three to a floor: lit at rest, and which ones each event frame has switched
LIT = {(0, 0), (1, 0), (2, 0), (0, 1), (1, 2), (2, 2), (0, 3), (2, 3), (1, 4)}
SWITCH = ((), ((1, 1),), ((1, 1), (2, 0)), ((1, 1), (2, 0), (0, 2)), ((2, 0), (0, 2), (0, 3)))


def p_blocks(cv, b, mild=False):
    s = drop(drop(solid(spr("blocks_2")), 1, 26, 2), 1, 20, 2)               # 38 x 63
    h, w = s.b.shape
    s.rect(1, 45, w - 2, 7, "ink2"); s.hline(1, 45, w - 2, "ink4")
    s.text_c("BLOCKS", w // 2, 46, "stone4", None)
    s.swap(0, 0, w, 12, {"stone4": "stone2"})
    if W == 384:                                  # the wide map has its own RENT tank up here
        for y in range(0, 10):
            s.b[y, 24:33] = s.b[y, 21]
    lit = LIT ^ set(SWITCH[STATE.get("blocks-lights", 0)])
    for fl in range(5):
        for k, fx in enumerate((5, 13, 20)):
            fy = 13 + fl * 7
            s.rect(fx, fy, 4, 4, "ink0")
            s.rect(fx + 1, fy + 1, 2, 2, "gold6" if (k, fl) in lit else "cyan1")
            s.hline(fx + 1, fy + 1, 2, "gold7" if (k, fl) in lit else "cyan2")
    e = STATE.get("blocks-neighbour", 0)
    if e:                                         # somebody at the balcony door
        s.rect(29 if e == 1 else 30, 30, 2, 4, "ink2"); s.px(29 if e == 1 else 30, 29, "ink2")
    x, y = put(cv, b, s)
    v.spill(cv, x + 8, b["g"], 5)
    v.spill(cv, x + 24, b["g"], 9)


def regret_bridge(cv, pm, wm):
    """v2b's deck, piers and lamps; the stonework is the painted bridge, column by column along the hump."""
    wx = [x for x in range(280, 330) if wm[44:60, x].any()]
    x0, x1 = min(wx) - 4, max(wx) + 4
    D = v.deck_cols(pm, x0, x1, 38, 64)
    out = v2_bridge(cv, pm, wm)
    s = spr("bridge_1")
    h, w = s.b.shape
    base = max(bt for _, bt in D.values()) + 9
    for x, (tp, bt) in D.items():
        sx = min(w - 1, round((x - x0) / (x1 - x0) * (w - 1)))
        if x0 + 1 < x < x1 - 1:
            for j in range(3):
                c = s.b[j, max(5, min(w - 6, sx))]
                if c >= 0:
                    cv.b[tp - 3 + j, x] = c
        for j in range(6, h):
            y, c = bt - 7 + j, s.b[j, sx]
            if c >= 0 and y <= base and (j > 6 or c != ci("ink0")):
                cv.b[y, x] = c
        for y in range(bt + 1, base + 1):                # under the arch: dark water
            if s.b[min(h - 1, y - bt + 7), sx] < 0 and x0 + 5 < x < x1 - 5:
                cv.b[y, x] = ci("ink1" if y < base - 2 else "cyan0")
    for px_ in (x0 - 2, x1 - 2):                         # end piers back on top
        tp, bt = D[max(x0, min(x1, px_ + 1))]
        cv.rect(px_ - 1, tp - 6, 6, bt - tp + 12, "ink0")
        cv.rect(px_, tp - 5, 4, bt - tp + 10, "stone1"); cv.hline(px_, tp - 5, 4, "stone3"); cv.vline(px_ + 3, tp - 4, bt - tp + 9, "stone0")
        for y in range(tp - 1, bt + 4, 3):
            cv.hline(px_, y, 4, "stone0")
        off = STATE.get("lamps", 0) and px_ > x0
        cv.rect(px_ + 1, tp - 18, 2, 2, "gold3" if off else "gold7")
    return out


def props_list(B, mild):
    P = [p for k, p in enumerate(v2_props(B, mild)) if p[0] != 26]      # the tree squeezed behind the Bank goes
    P.append((40, fish))
    return P


def town_sign(cv, x, y):
    cv.swap(x - 2, y - 1, 34, 18, {"cyan1": "green0"})          # an even lawn, or the letters run together
    v2_sign(cv, x, y)


def bush(cv, x, g, w=7):
    if g == 106:                                  # low ones under the CEO sign
        return v2_bush(cv, x, g, w)
    s = spr("bush_1")
    h, sw = s.b.shape
    n = max(0, sw - (w + 6))
    if n:
        s = drop(s, 1, sw // 2 - n // 2, n)
    h, sw = s.b.shape
    v.shadow_ellipse(cv, x + w / 2 + 2, g, sw / 2, 1.8)
    ox = int(x + w / 2 - sw / 2)
    cv.blit(rustle(s, ox, g - h + 1), ox, g - h + 1)


def fish(cv):
    e = STATE.get("fish", 0)
    x, y = 311, 27
    if e == 1:
        cv.px(x, y, "cyan4")
    if e == 2:
        cv.hline(x, y - 3, 3, "stone2"); cv.px(x + 3, y - 4, "stone1"); cv.px(x, y, "cyan5"); cv.px(x + 2, y, "cyan4")
    if e == 3:
        cv.hline(x - 1, y, 5, "cyan4"); cv.px(x + 1, y - 1, "cyan5")
    if e == 4:
        cv.hline(x - 2, y, 2, "cyan3"); cv.hline(x + 3, y, 2, "cyan3")


def duck(cv, x, y, flip=False):
    v2_duck(cv, x, y + STATE.get("ducks", 0), flip)


v2_bush, v2_sign = v.bush, v.town_sign
v2_water, v2_tree, v2_bridge, v2_props, v2_duck = v.water, v.tree, v.regret_bridge, v.props_list, v.duck
for _n in ("grass", "path_surface", "water", "tree", "regret_bridge", "props_list", "duck", "bush", "town_sign"):
    setattr(v, _n, globals()[_n])
v.PAINTERS["bank-of-mild-regret"] = p_bank
v.PAINTERS["crypto-kiosk"] = p_crypto
v.PAINTERS["moms-basement"] = p_moms
v.PAINTERS["club-velvet-hangover"] = p_club
v.PAINTERS["the-blocks"] = p_blocks


# ============================================================================== movement
def frame(job):
    STATE.clear(); STATE["t"] = 0
    STATE.update(job)
    return v.render(False)[0].b.copy()


def patch(base, f):
    c = Canvas(W, H, None)
    m = f != base
    c.b[m] = f[m]
    return c


def export(out=ANIM, draw=frame, events=EVENTS):
    """Render every frame and cut the moving parts out of it (board_tall.py uses this too, with its own plate and events)."""
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.png"):
        old.unlink()
    jobs = [{"t": t} for t in range(N)] + [{e: k} for e, (n, _, _) in events.items() for k in range(1, n + 1)]
    with ProcessPoolExecutor(4) as ex:
        F = list(ex.map(draw, jobs))
    base = F[0]
    layers = []

    def strip(name, frames, order, ms):
        ch = np.any([f != base for f in frames], axis=0)
        assert ch.any(), f"{name} changes nothing on this map"
        ys, xs = np.nonzero(ch)
        x, y, w, h = int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)
        st = Canvas(w, h * len(frames), None)
        for k, f in enumerate(frames):
            st.b[k * h:(k + 1) * h] = np.where(f != base, f, -1)[y:y + h, x:x + w]
        st.save(out / f"{name}.png")
        layers.append({"name": name, "x": x, "y": y, "w": w, "h": h, "frames": len(frames), "order": order, "ms": ms})
    strip("ambient", F[:N], list(range(N)), MS)
    i = N
    for e, (n, order, ms) in events.items():
        strip(e, [base] + F[i:i + n], order, ms); i += n
    (out / "anim.json").write_text(json.dumps({"layers": layers}, separators=(",", ":")) + "\n")
    print("movement:", [(l["name"], l["w"], l["h"], l["frames"]) for l in layers])


def main():
    import board_lot                              # the strip mall round the edge, and the other nine shops
    board_lot.on()
    if sys.argv[1:2] == ["draft"]:
        c = Canvas(W, H, None); c.b[:] = frame({}); c.save(sys.argv[2]); return
    v.main()
    export()
    import subprocess                             # the phone-shaped map, in its own process: it redraws the kit at another size
    subprocess.run([sys.executable, "-c", "import board_tall; board_tall.main()"], cwd=Path(__file__).parent, check=True)


if __name__ == "__main__":
    import os                                     # run as a module, so the kit is only patched once
    os.chdir(Path(__file__).parent); os.execv(sys.executable, [sys.executable, "-c", "import board_paint; board_paint.main()", *sys.argv[1:]])
