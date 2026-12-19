#!/usr/bin/env python3
"""room_club.py: Club Velvet Hangover interior, production plate (art batch 1).

Ported from the approved mockup (docs/art/explorations/pixel-club.html, drawClub) and finished:
no HUD, dialogue or characters baked in (those are UI and sprites), the rope now ties to nothing,
Brad's stool hides his FEELINGS workbook, a loo sign carries the spicy/mild swap, three loops.

Dominant ramp: ink (velvet). Lights: neon (magenta) + cyan, gold key on the bar.
  python tools/art/room_club.py   -> art/locations/club-velvet-hangover/
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from scene import Canvas, RAMPS, C, chk, shift, tint  # noqa: E402
from pixmap import round2_sprites  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/locations/club-velvet-hangover"
W, H = 384, 216
F = {"neon": 0, "disco": 0, "dance": 0}
LOOPS = {"neon": (4, 6), "disco": (3, 8), "dance": (2, 4)}
SPR = round2_sprites()


def R(ramp):
    return [f"{ramp}{i}" for i in range(len(RAMPS[ramp]))]


def sprite(cv, name, x, y, flip=False):
    rows, leg = SPR[name]
    cv.stamp(x, y, rows, leg, flip=flip)


# ---------------------------------------------------------------- ceiling + truss
def ceiling(cv):
    cv.rect(0, 0, W, 26, "ink0")
    cv.checker(0, 20, W, 6, "ink0", "ink1")
    cv.hline(0, 25, W, "ink1")
    x0, x1 = 120, 304
    cv.hline(x0, 14, x1 - x0, "stone0"); cv.hline(x0, 13, x1 - x0, "ink4")
    cv.hline(x0, 19, x1 - x0, "stone0"); cv.hline(x0, 20, x1 - x0, "ink2")
    for x in range(x0, x1, 8):
        cv.line(x, 15, x + 4, 18, "ink4"); cv.line(x + 4, 15, x + 8, 18, "ink3")
    for x, lens in ((168, "neon4"), (196, "cyan4"), (228, "gold6"), (256, "neon4")):
        cv.rect(x - 1, 20, 3, 2, "ink0")
        cv.rect(x - 3, 22, 7, 5, "ink0"); cv.hline(x - 2, 22, 5, "ink3"); cv.px(x - 2, 23, "ink4")
        cv.hline(x - 2, 27, 5, lens); cv.px(x - 1, 27, "stone4")


# ---------------------------------------------------------------- tufted velvet
def velvet(cv, x0, y0, w, h, ramp, ox, oy, slots=None):
    r = R(ramp)
    cr, ba, li, hi = slots or ((r[1], r[2], r[3], r[4]) if ramp == "ink" else (r[0], r[1], r[2], r[3]))
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            X, Y = x - ox, y - oy
            a, b = X / 7 + Y / 5, X / 7 - Y / 5
            fa, fb = a - math.floor(a), b - math.floor(b)
            edge = min(fa, 1 - fa, fb, 1 - fb)
            s = fb - fa
            c = ba
            if edge < 0.07:
                c = cr
            elif s > 0.55 and edge > 0.26:
                c = hi
            elif s > 0.18:
                c = li
            elif s < -0.5:
                c = cr
            cv.px(x, y, c)
    for k in range(-2, w // 7 + 4):
        for m in range(-2, h // 5 + 4):
            if (k + m) & 1:
                continue
            bx, by = ox + 7 * k, oy + 5 * m
            if x0 <= bx < x0 + w - 1 and y0 <= by < y0 + h:
                cv.px(bx, by, "ink0"); cv.px(bx + 1, by, "ink0")
                cv.px(bx, by - 1, "ink6" if hi == r[min(4, len(r) - 1)] and ramp == "ink" else "neon5")
                cv.px(bx + 1, by - 1, "ink6" if hi == r[min(4, len(r) - 1)] and ramp == "ink" else "neon5")


# ---------------------------------------------------------------- back bar
def bottle(cv, x, yb, h, w, ramp, label):
    r = R(ramp)
    n = len(r)
    body_h = round(h * 0.62)
    neck_h = h - body_h
    for j in range(body_h):
        y = yb - 1 - j
        cv.px(x - 1, y, "ink0"); cv.px(x + w, y, "ink0")
        for i in range(w):
            cv.px(x + i, y, r[1] if i in (0, w - 1) else r[2])
        cv.px(x + w - 2, y, r[min(n - 1, 3)])
    cv.hline(x - 1, yb - 1 - body_h, w + 2, "ink0")
    cv.hline(x, yb - body_h, w, r[1])
    nx = x + (w >> 1) - (1 if w > 3 else 0)
    nw = 2 if w > 3 else 1
    for j in range(neck_h):
        yy = yb - 2 - body_h - j
        cv.px(nx - 1, yy, "ink0"); cv.px(nx + nw, yy, "ink0")
        for i in range(nw):
            cv.px(nx + i, yy, r[2])
    cv.hline(nx - 1, yb - 2 - h, nw + 2, "ink0")
    for i in range(nw):
        cv.px(nx + i, yb - 1 - h, "gold6")
    if label:
        ly = yb - 2 - (body_h >> 1)
        cv.hline(x, ly, w, label); cv.hline(x, ly + 1, w, label)
        cv.px(x, ly + 1, "stone2")


def back_bar(cv):
    cv.rect(0, 26, 148, 80, "gold0")
    for x in range(6, 148, 24):
        cv.vline(x, 26, 80, "ink0"); cv.vline(x + 1, 26, 80, "gold1")
    cv.hline(0, 26, 148, "gold1")
    mx, my, mw, mh = 6, 46, 136, 56
    cv.rect(mx - 2, my - 2, mw + 4, mh + 4, "gold3"); cv.hline(mx - 2, my - 2, mw + 4, "gold5"); cv.vline(mx - 2, my - 2, mh + 4, "gold4")
    cv.rect(mx, my, mw, mh, "cyan0")
    for y in range(my, my + mh):
        for x in range(mx, mx + mw):
            d = (x - mx) + (y - my) * 0.8
            if d % 46 < 12:
                cv.px(x, y, "cyan1")
            if 12 < d % 46 < 14:
                cv.px(x, y, "cyan2")
    shelves = [60, 76, 93]
    kinds = [("green", "stone3"), ("gold", None), ("cyan", "neon4"), ("neon", "stone3"), ("stone", "gold6"),
             ("coral", None), ("ink", "cyan4"), ("gold", "stone3")]
    for si, sy in enumerate(shelves):
        x, k = mx + 4 + si * 3, si * 3
        while x < mx + mw - 8:
            ramp, lab = kinds[k % len(kinds)]
            w = 5 if k % 3 == 0 else (4 if k % 3 == 1 else 3)
            h = [14, 11, 16, 12, 9, 15][k % 6]
            bottle(cv, x, sy, min(h, 12 if si == 2 else 14), w, ramp, lab)
            x += w + 3 + ((k * 7) % 4)
            k += 1
        cv.hline(mx - 2, sy, mw + 4, "gold5"); cv.hline(mx - 2, sy + 1, mw + 4, "gold2"); cv.hline(mx - 2, sy + 2, mw + 4, "ink0")


VIP = [
    "X.....X..XXX..XXXXX.",
    "X.....X...X...X....X",
    "X.....X...X...X....X",
    ".X...X....X...X....X",
    ".X...X....X...XXXXX.",
    "..X.X.....X...X.....",
    "..X.X.....X...X.....",
    "...X.....XXX..X.....",
]


# ---------------------------------------------------------------- gags
def poster(cv, x, y):
    w, h = 36, 40
    cv.rect(x + 1, y + 1, w, h, "ink1")
    cv.rect(x, y, w, h, "stone3"); cv.vline(x + w - 1, y, h, "stone2"); cv.hline(x, y + h - 1, w, "stone2")
    cv.px(x + w - 1, y + h - 1, "ink1"); cv.px(x + w - 2, y + h - 1, "ink1"); cv.px(x + w - 1, y + h - 2, "ink1"); cv.px(x + w - 2, y + h - 2, "stone1")
    cv.rect(x + 13, y - 2, 9, 4, "stone4"); cv.hline(x + 13, y + 1, 9, "stone2")
    cv.rect(x + 1, y + 2, w - 2, 1, "neon4")
    import fonts
    tw = fonts.text_width
    cv.text("SPEED", x + (w - tw("SPEED", "F5")) // 2, y + 5, "neon2", None)
    dx = x + (w - tw("DATING", "F5")) // 2
    cv.text("DATING", dx, y + 12, "neon2", None)
    cv.hline(dx - 2, y + 14, tw("DATING", "F5") + 4, "coral2")
    cv.px(dx - 3, y + 15, "coral2"); cv.px(dx - 4, y + 15, "coral2")
    cv.px(dx + tw("DATING", "F5") + 2, y + 13, "coral2"); cv.px(dx + tw("DATING", "F5") + 3, y + 13, "coral2")
    cx = x + 2
    for i, ch in enumerate("PITCHING"):
        cx = cv.text(ch, cx, y + 21 + (-1 if i % 3 == 1 else 0), "cyan2", None)
    cv.px(x + 33, y + 22, "cyan2"); cv.px(x + 33, y + 23, "cyan2"); cv.px(x + 33, y + 25, "cyan2")
    cv.stamp(x + 29, y + 5, [".#.#.", "#####", ".###.", "..#.."], {"#": "neon3"})
    cv.text("THU", x + 3, y + 31, "ink3", None)
    cv.text("9PM", x + 20, y + 31, "ink3", None)


def mvp_wall(cv, x, y):
    head = [".ccc.", "cdddc", "KKcKK", "ccccc", ".cac."]
    leg = {"c": "brad2", "d": "brad3", "a": "brad1", "K": "ink0"}
    for r in range(2):
        for k in range(3):
            fx, fy = x + k * 10, y + r * 11
            cv.rect(fx + 1, fy + 1, 9, 10, "ink0")
            cv.rect(fx, fy, 9, 10, "gold4"); cv.hline(fx, fy, 9, "gold6"); cv.vline(fx, fy, 10, "gold5")
            cv.rect(fx + 1, fy + 1, 7, 8, ["neon1", "cyan1", "ink4"][(r + k) % 3])
            cv.stamp(fx + 2, fy + 3, head, leg)
            cv.px(fx + 2, fy + 5, "stone4")
            cv.hline(fx + 3, fy + 8, 3, "ink0")
    cv.rect(x + 6, y + 23, 18, 7, "gold3"); cv.hline(x + 6, y + 23, 18, "gold6"); cv.rect(x + 7, y + 24, 16, 5, "gold5")
    cv.text("MVP", x + 9, y + 24, "gold1", None)


def vip_door(cv, x, y, w, h):
    cv.rect(x - 3, y - 3, w + 6, h + 3, "gold3"); cv.hline(x - 3, y - 3, w + 6, "gold6"); cv.vline(x - 3, y - 3, h + 3, "gold5"); cv.vline(x + w + 2, y - 3, h + 3, "gold2")
    cv.rect(x - 1, y - 1, w + 2, h + 1, "ink0")
    velvet(cv, x, y, w, h, "neon", x + 3, y + 2, ("ink1", "neon0", "neon1", "neon2"))
    cv.vline(x + (w >> 1), y, h, "ink0")
    for hx in (x + (w >> 1) - 4, x + (w >> 1) + 3):
        cv.rect(hx, y + 26, 2, 14, "gold4"); cv.vline(hx, y + 26, 14, "gold7"); cv.px(hx + 1, y + 26, "gold8"); cv.px(hx, y + 39, "gold2")
    cv.rect(x + 6, y + 6, w - 12, 9, "gold4"); cv.rect(x + 7, y + 7, w - 14, 7, "gold6"); cv.hline(x + 7, y + 7, w - 14, "gold7")
    cv.text_c("NOPE", x + w // 2, y + 8, "gold1", None)


def loo_sign(cv, x, y, mild):
    """Brass loo sign by the dance floor: the spicy line is the one mild mode swaps."""
    w, h = 44, 24
    cv.rect(x - 1, y - 1, w + 2, h + 2, "ink0")
    cv.rect(x, y, w, h, "gold4"); cv.hline(x, y, w, "gold7"); cv.vline(x, y, h, "gold6"); cv.hline(x, y + h - 1, w, "gold2"); cv.vline(x + w - 1, y, h, "gold3")
    cv.rect(x + 2, y + 2, w - 4, h - 4, "gold6")
    cv.text("LOO", x + 4, y + 3, "ink1", None)
    cv.stamp(x + 19, y + 3, ["...#..", "...##.", "######", "...##.", "...#.."], {"#": "ink1"})
    cv.text_c("MAX 2", x + w // 2, y + 10, "coral1", None)
    cv.text_c("PER SELFIE" if mild else "PER STALL", x + w // 2, y + 16, "coral1", None)
    cv.px(x + 2, y + 2, "gold8"); cv.px(x + 3, y + 2, "gold8")


# ---------------------------------------------------------------- floor
def carpet(cv):
    cv.rect(0, 106, W, 110, "ink1")
    for y in range(108, H):
        for x in range(W):
            u, v = (x + (y >> 1) * 3) % 16, y % 8
            if v == 0 and u < 2:
                cv.px(x, y, "ink2")
            if (x + y * 2) % 32 == 0 and y % 4 == 2:
                cv.px(x, y, "neon0"); cv.px(x + 1, y, "neon0")
    cv.checker(0, 106, W, 3, "ink1", "ink0")


def dance_floor(cv):
    vx, vy, ys = 212, 36, [112, 118, 125, 133, 145, 160]
    Z = lambda y: 1000 / (y - vy)  # noqa: E731
    zs = [Z(y) for y in ys]
    cols, half, NR = 8, 0.68, len(ys) - 1
    lit = lambda i, j: ((i * 5 + j * 3) % 7) < 2 or (i == 4 and j == 3) or (i == 2 and j == 4)  # noqa: E731
    hues = ["neon", "cyan", "gold", "neon"]
    for y in range(112, 160):
        z = Z(y)
        j = 0
        while j < NR - 1 and z < zs[j + 1]:
            j += 1
        row_top, row_bot = math.ceil(vy + 1000 / zs[j]), math.floor(vy + 1000 / zs[j + 1])
        for x in range(W):
            X = (x + .5 - vx) / (y - vy)
            if X < -half or X > half:
                continue
            fi = (X + half) / (2 * half) * cols
            i = math.floor(fi)
            fx = fi - i
            gx = fx * (2 * half / cols) * (y - vy)
            tw = (2 * half / cols) * (y - vy)
            if gx < 1 or y == row_top:
                c = "ink0"
            elif lit(i, j):
                hue = hues[(i + j * 2) % 4]
                r = R(hue)
                top = y - row_top
                rh = row_bot - row_top
                g = 2 if hue == "gold" else 0
                inset = min(top, rh - 1 - top, gx - 1, tw - gx)
                cx, cy = abs(gx - tw / 2) / tw, abs(top - rh / 2) / rh
                c = r[2 + g]
                if inset >= 1.5:
                    c = r[3 + g]
                if cx < 0.18 and cy < 0.22:
                    c = r[4 + g]
                if cx < 0.07 and cy < 0.12 and rh > 8:
                    c = r[5 + g]
                if top >= rh - 1:
                    c = r[1 + g]
            else:
                top = y - row_top
                c = "ink2"
                if top <= 0 or gx < 2:
                    c = "ink3"
                if gx > tw - 1.5:
                    c = "ink1"
            cv.px(x, y, c)
    for x in range(W):
        X = (x + .5 - vx) / (160 - vy)
        if -half <= X <= half:
            cv.px(x, 160, "gold5"); cv.px(x, 161, "gold2"); cv.px(x, 162, "ink0")
    for y in range(112, 166):
        for x in range(120, 310):
            X = (x + .5 - vx) / (y - vy)
            out = (abs(X) - half) * (y - vy)
            if y >= 163 or 0 < out < 9:
                d = y - 162 if y >= 163 else out
                if cv.get(x, y) == C["ink1"] and (d < 4 or (d < 9 and chk(x, y))):
                    cv.px(x, y, "ink3" if d < 4 else "ink2")


# ---------------------------------------------------------------- bar counter + stools
def counter(cv):
    x0, x1 = 0, 146
    cv.hline(x0, 100, x1, "gold7"); cv.hline(x0, 101, x1, "gold5"); cv.rect(x0, 102, x1, 2, "gold4"); cv.hline(x0, 104, x1, "gold2"); cv.hline(x0, 105, x1, "ink0")
    for x in range(10, x1, 31):
        cv.hline(x, 101, 6, "gold6"); cv.px(x + 2, 100, "gold8")
    cv.vline(x1, 100, 50, "ink0")
    velvet(cv, x0, 106, x1, 40, "neon", 4, 108, ("ink1", "neon0", "neon1", "neon2"))
    cv.hline(x0, 106, x1, "gold6"); cv.hline(x0, 107, x1, "gold3")
    cv.hline(x0, 139, x1, "gold7"); cv.hline(x0, 140, x1, "gold5"); cv.hline(x0, 141, x1, "gold3"); cv.hline(x0, 142, x1, "ink0")
    for x in range(12, x1, 34):
        cv.rect(x, 142, 2, 4, "gold3"); cv.px(x, 142, "gold6")
    cv.rect(x0, 146, x1 + 1, 4, "ink0")
    cv.checker(x0, 150, x1 + 8, 3, "ink1", "ink0")
    cv.hline(x0, 145, x1, "neon1")


def stool(cv, cx, top=130, seat="neon"):
    cv.rect(cx - 1, top + 6, 3, 24, "stone0"); cv.vline(cx, top + 6, 24, "stone2"); cv.px(cx, top + 10, "stone4")
    cv.ellipse(cx + .5, top + 21, 6, 1.6, "stone0"); cv.hline(cx - 4, top + 20, 9, "stone1")
    cv.ellipse(cx + .5, top + 30.5, 7, 1.8, "ink0"); cv.hline(cx - 5, top + 30, 11, "stone0"); cv.hline(cx - 3, top + 29, 7, "stone1")
    cv.ellipse(cx + .5, top + 3, 10, 3.6, "ink0")
    cv.ellipse(cx + .5, top + 2.5, 9, 2.6, f"{seat}2"); cv.hline(cx - 6, top + 1, 10, f"{seat}3"); cv.hline(cx - 4, top, 6, f"{seat}4"); cv.px(cx - 3, top, f"{seat}6" if seat == "neon" else f"{seat}5")
    cv.hline(cx - 8, top + 4, 17, f"{seat}0"); cv.hline(cx - 7, top + 5, 15, "ink0")


def counter_props(cv):
    jx, jy, jw, jh = 100, 84, 19, 16
    cv.rect(jx - 1, jy, jw + 2, jh, "ink0")
    cv.rect(jx, jy + 1, jw, jh - 1, "cyan1")
    cv.rect(jx + 1, jy + 9, jw - 2, 5, "cyan0")
    for i in range(0, jw - 2, 3):
        cv.px(jx + 1 + i, jy + 12, "gold6"); cv.px(jx + 2 + i, jy + 12, "gold4")
    cv.rect(jx + 3, jy + 10, 5, 2, "green1"); cv.px(jx + 4, jy + 10, "green2"); cv.px(jx + 5, jy + 10, "green2")
    cv.vline(jx + jw - 3, jy + 2, jh - 4, "cyan4"); cv.vline(jx + jw - 2, jy + 3, 3, "cyan5")
    cv.hline(jx - 1, jy - 1, jw + 2, "ink0"); cv.hline(jx, jy, jw, "cyan3")
    cv.rect(jx + 1, jy + 3, jw - 3, 7, "stone3"); cv.hline(jx + 1, jy + 9, jw - 3, "stone1")
    cv.text("RENT", jx + 2, jy + 4, "ink1", None)
    mx = 60
    cv.line(mx - 4, 89, mx, 93, "cyan3"); cv.line(mx + 4, 89, mx, 93, "cyan2"); cv.hline(mx - 4, 89, 9, "cyan4"); cv.hline(mx - 3, 90, 7, "cyan2")
    cv.vline(mx, 94, 5, "stone2"); cv.hline(mx - 3, 99, 7, "stone1"); cv.px(mx + 1, 90, "green2"); cv.px(mx + 1, 89, "green3")
    cv.line(mx + 1, 90, mx + 6, 85, "gold5")
    cv.rect(30, 87, 6, 13, "stone1"); cv.vline(30, 87, 13, "stone0"); cv.vline(34, 88, 11, "stone3"); cv.rect(31, 84, 4, 3, "stone2"); cv.px(32, 83, "stone3")
    cv.hline(30, 92, 6, "stone0"); cv.px(34, 89, "stone4")


def disco(cv, cx, cy, r, frame=0):
    cv.vline(cx, 20, cy - r - 20, "stone0")
    for y in range(-r, r + 1):
        for x in range(-r, r + 1):
            d = (x * x + y * y) / (r * r)
            if d > 1:
                continue
            facet = ((x + 20 + frame * 2) >> 1) + ((y + 20) >> 1)
            litv = -x * 0.6 - y * 0.8 + math.sqrt(1 - d) * r * 0.4
            c = C["stone4"] if litv > r * 0.6 else C["stone2"] if litv > r * 0.2 else C["stone1"] if litv > -r * 0.3 else C["stone0"]
            if facet % 2:
                c = shift(c, -1)
            if ((x + 20) & 1) == 0 and ((y + 20) & 1) == 0:
                c = C["ink1"]
            if facet % 7 == 0 and litv > -2:
                c = C["neon5"]
            if facet % 9 == 4 and litv > -2:
                c = C["cyan5"]
            cv.px(cx + x, cy + y, c)
    for a in range(64):
        t = a / 64 * math.tau
        cv.px(round(cx + math.cos(t) * (r + 0.6)), round(cy + math.sin(t) * (r + 0.6)), "ink0")
    star_at = [(-3, -4), (2, -5), (-5, 0)][frame]
    cv.star(cx + star_at[0], cy + star_at[1], True)


def in_poly(x, y, P):
    c = False
    j = len(P) - 1
    for i in range(len(P)):
        xi, yi = P[i]
        xj, yj = P[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def beam(cv, sx, sy, ex, ey, w_top, w_bot, ramp):
    inner = [(sx - w_top, sy), (sx + w_top, sy), (ex + w_bot - 4, ey), (ex - w_bot + 4, ey)]
    y0, y1 = min(sy, ey), max(sy, ey)
    xs = [p[0] for p in inner]
    for y in range(y0, y1 + 1):
        for x in range(min(xs) - 1, max(xs) + 2):
            if in_poly(x + .5, y + .5, inner) and chk(x, y) and (y & 1):
                cv.px(x, y, tint(cv.get(x, y), ramp, 1))
    for y in range(ey - 5, ey + 6):
        for x in range(ex - w_bot - 2, ex + w_bot + 3):
            dx, dy = (x - ex) / (w_bot + 2), (y - ey) / 5.5
            d = dx * dx + dy * dy
            if d < 0.35 or (d < 0.8 and chk(x, y)):
                cv.px(x, y, tint(cv.get(x, y), ramp, 1))


def stanchion(cv, x, yb):
    cv.ellipse(x + 1, yb, 6, 1.8, "ink0"); cv.hline(x - 3, yb - 1, 9, "gold4"); cv.hline(x - 2, yb - 2, 7, "gold6")
    cv.rect(x, yb - 30, 3, 28, "gold4"); cv.vline(x, yb - 30, 28, "gold6"); cv.vline(x + 2, yb - 30, 28, "gold2"); cv.px(x, yb - 24, "gold8")
    cv.rect(x - 1, yb - 35, 5, 5, "gold5"); cv.hline(x, yb - 36, 3, "gold6"); cv.px(x, yb - 34, "gold8"); cv.px(x + 3, yb - 32, "gold3")
    cv.px(x - 1, yb - 35, "ink0"); cv.px(x + 3, yb - 35, "ink0")


def loose_rope(cv, x0, y0, x1, yb):
    """Rope hooked on the post at (x0, y0), sagging down and lying on the floor to (x1, yb): attached to nothing."""
    pts = []
    n = 40
    for k in range(n + 1):
        t = k / n
        x = x0 + (x1 - x0) * t
        y = y0 + (yb - y0) * min(1, (t / 0.55) ** 1.6) if t < 0.55 else yb
        pts.append((round(x), round(y)))
    for (x, y) in pts:
        cv.px(x, y - 1, "coral3"); cv.px(x, y, "coral2"); cv.px(x, y + 1, "coral1"); cv.px(x, y + 2, "coral0")
    ex, ey = pts[-1]
    cv.rect(ex, ey - 1, 3, 4, "gold5"); cv.px(ex + 1, ey - 1, "gold7"); cv.px(ex + 3, ey, "gold3"); cv.px(ex + 3, ey + 1, "gold3")


def brad_stool(cv, x, yb):
    """Brad's own stool (gold, short) with FEELINGS: A WORKBOOK tucked under it."""
    cv.rect(x - 1, yb - 3, 22, 4, "ink0")
    cv.rect(x, yb - 2, 20, 2, "coral2"); cv.hline(x, yb - 2, 20, "coral3"); cv.vline(x + 19, yb - 2, 2, "coral1")
    cv.text("FEELINGS", x + 1, yb - 8, "stone3", None) if False else None
    # book: spine facing us, title in Sign 5 is too long, so the cover shows a heart + "WORKBOOK" tab
    cv.rect(x + 1, yb - 7, 18, 5, "coral1"); cv.hline(x + 1, yb - 7, 18, "coral2"); cv.box(x, yb - 8, 20, 7, "ink0")
    cv.stamp(x + 3, yb - 6, ["#.#", "###", ".#."], {"#": "neon5"})
    cv.hline(x + 8, yb - 5, 9, "stone3"); cv.hline(x + 8, yb - 3, 6, "stone2")
    # stool on top
    cv.rect(x + 3, yb - 22, 2, 14, "gold3"); cv.rect(x + 15, yb - 22, 2, 14, "gold3")
    cv.vline(x + 3, yb - 22, 14, "gold5"); cv.vline(x + 15, yb - 22, 14, "gold5")
    cv.hline(x + 4, yb - 14, 11, "gold2")
    cv.ellipse(x + 10, yb - 24, 9, 2.6, "ink0"); cv.ellipse(x + 10, yb - 24.5, 8, 1.8, "neon2"); cv.hline(x + 5, yb - 26, 8, "neon4")


def vignette(cv):
    cv.vignette(cx=200, cy=110, rx=230, ry=150, top=0)


def compose(mild=False, frames=None):
    F.update({k: 0 for k in F})
    F.update(frames or {})
    cv = Canvas(W, H, "ink0")
    ceiling(cv)
    velvet(cv, 148, 26, 236, 80, "ink", 151, 28)
    back_bar(cv)
    cv.rect(146, 26, 3, 80, "gold2"); cv.vline(147, 26, 80, "gold4")
    cv.rect(148, 98, 236, 8, "ink1"); cv.hline(148, 98, 236, "gold4"); cv.hline(148, 99, 236, "gold2")
    # NO REGRETS: the NO is dead (the neon loop lets it splutter on for one frame)
    no = Canvas.glyph_pts("NO", 22, 31, "F7", 2)
    re = Canvas.glyph_pts("REGRETS", 46, 31, "F7", 2)
    if F["neon"] == 2:
        cv.neon(no, "neon3", "neon1", "neon", radius=2)
    else:
        cv.neon(no, "neon1", None, "neon", dead=True)
        for (x, y) in no:
            if chk(x, y):
                cv.px(x, y, "ink5")
    cv.neon(re, "neon6", "neon4", "neon")
    vip_pts = [(336 + i, 30 + j) for j, r in enumerate(VIP) for i, ch in enumerate(r) if ch == "X"]
    vip_door(cv, 326, 46, 40, 52)
    cv.neon(vip_pts, "cyan5", "cyan4", "cyan")
    poster(cv, 270, 40)
    mvp_wall(cv, 222, 42)
    loo_sign(cv, 154, 44, mild)
    carpet(cv)
    dance_floor(cv)
    bob = F["dance"]
    sprite(cv, "dancerA", 172, 96 + bob)
    sprite(cv, "dancerB", 204, 101 - bob, True)
    sprite(cv, "dancerA", 250, 98 + bob, True)
    disco(cv, 212, 40, 8, F["disco"])
    beam(cv, 168, 28, 190, 136, 2, 16, "neon")
    beam(cv, 256, 28, 238, 132, 2, 16, "cyan")
    for x, y, c in [(160, 70, "neon5"), (178, 76, "cyan5"), (246, 58, "neon5"), (262, 84, "stone3"), (190, 88, "cyan5"),
                    (300, 86, "neon5"), (232, 32, "stone3"), (150, 36, "cyan5")]:
        cv.px(x, y, c); cv.px(x + 1, y, c)
    cv.star(286, 30)
    cv.star(150, 80)
    counter(cv)
    counter_props(cv)
    for sx in (26, 72, 118):
        stool(cv, sx)
    # Brad's post: his stool + workbook by the VIP door, one brass post, a rope tied to nothing
    brad_stool(cv, 352, 160)
    stanchion(cv, 286, 161)
    loose_rope(cv, 289, 128, 318, 159)
    for y in range(150, 166):
        for x in range(292, 384):
            dx, dy = (x - 336) / 44, (y - 159) / 6
            d = dx * dx + dy * dy
            if d < 0.45 or (d < 1 and chk(x, y)):
                cv.px(x, y, tint(cv.get(x, y), "cyan", 1))
    vignette(cv)
    return cv, {"keeper": {"name": "Bouncer Brad", "sprite": "bradIdle", "x": 306, "y": 88, "feet_y": 160},
                "player_mark": {"x": 232, "feet_y": 160}}


def main():
    import json
    from export import export_scene
    rep = export_scene(compose, LOOPS, OUT)
    print(json.dumps({k: v for k, v in rep.items() if k != "meta"}, indent=1)[:1500])


if __name__ == "__main__":
    main()
