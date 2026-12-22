"""vigkit.py: shared kit for the location-window vignettes (112x51, the stage camera at 1/3 scale).

Same camera as vignettes.py (the burger-bunker reference): VP (56, 19), back wall floor line y 31,
stage line y 42, floor tiles of 32 stage px converging on the VP. Wall-mounted things are frontal and
placed in vignette px; furniture is a box parallel to the back wall (`box`), whose top shows only
below the horizon and whose side face shows only on the VP side.

Every vignette is built from: wall() + floor() + props + finish(). finish() applies the frame
vignette and deorphan(), so the gate's orphan rule always holds.
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
from scene import Canvas  # noqa: E402

VW, VH = 112, 51
VPX, HOR, K = 56, 19, 1 / 3
WALL_FLOOR, STAGE = 31, 42
KEEPER_X = 64          # the keeper portrait covers x 64..111 (story props go left of it)


def s_of(z):
    return 288 / (288 + z)


def P(X, Y, Z):
    s = s_of(Z)
    return VPX + X * s * K, HOR + (68 - Y) * s * K


def Pi(X, Y, Z):
    x, y = P(X, Y, Z)
    return round(x), round(y)


def X_at(x, Z):
    """Vignette x -> stage X at depth Z (to place boxes by screen position)."""
    return (x - VPX) / (s_of(Z) * K)


# ------------------------------------------------------------------ planes
def wall(cv: Canvas, base: str, soffit=("ink1", "ink0"), top=0):
    cv.rect(0, top, VW, WALL_FLOOR - top, base)
    if soffit:
        cv.rect(0, 0, VW, 2, soffit[1]); cv.hline(0, 2, VW, soffit[0])


def skirting(cv: Canvas, c1: str, c2: str | None = None, h=2):
    cv.rect(0, WALL_FLOOR - h, VW, h, c1)
    if c2:
        cv.hline(0, WALL_FLOOR - h, VW, c2)


def planks_v(cv, x0, y0, x1, y1, base, seam, lit=None, step=5, seed=1):
    cv.rect(x0, y0, x1 - x0, y1 - y0, base)
    for x in range(x0, x1, step):
        cv.vline(x, y0, y1 - y0, seam)
        if lit and x + 1 < x1:
            cv.vline(x + 1, y0, y1 - y0, lit) if ak.h32(x, 0, seed) % 3 == 0 else None
    for x in range(x0 + 2, x1, step):
        for y in range(y0 + 3, y1 - 2, 7):
            if ak.h32(x, y, seed) % 4 == 0:
                cv.vline(x, y, 2, seam)


def blocks(cv, x0, y0, x1, y1, base, mortar, fleck=None, bw=8, bh=4, seed=3):
    """Breeze-block / brick courses (frontal)."""
    cv.rect(x0, y0, x1 - x0, y1 - y0, base)
    for y in range(y0 + bh - 1, y1, bh):
        cv.hline(x0, y, x1 - x0, mortar)
        off = ((y - y0) // bh) % 2 * (bw // 2)
        for x in range(x0 + off, x1, bw):
            cv.vline(x, y + 1, bh - 1, mortar)
    if fleck:
        for y in range(y0 + 1, y1 - 1, bh):
            for x in range(x0 + 2, x1 - 2, bw // 2 + 3):
                if ak.h32(x, y, seed) % 4 == 0:
                    cv.hline(x, y, 2, fleck)


def floor(cv: Canvas, base: str, line: str, lit_line: str | None = None, z_lines=(255, 192, 128, 64, 0, -32, -64)):
    cv.rect(0, WALL_FLOOR, VW, VH - WALL_FLOOR, base)
    for z in z_lines:
        y = round(P(0, 0, z)[1])
        if WALL_FLOOR <= y < VH:
            cv.hline(0, y, VW, line)
    for X in range(-352, 353, 32):
        x0, y0 = P(X, 0, 255)
        x1, y1 = P(X, 0, -90)
        cv.line(round(x0), round(y0), round(x1), round(y1), line)
    if lit_line:
        cv.hline(0, WALL_FLOOR, VW, lit_line)


def checker_floor(cv, c1, c2, line=None):
    """Chequer tiles (supermarket, bank): alternate fill per 32 px stage tile."""
    zs = [255, 192, 128, 64, 0, -64, -128]
    for zi in range(len(zs) - 1):
        za, zb = zs[zi], zs[zi + 1]
        ya, yb = round(P(0, 0, za)[1]), round(P(0, 0, zb)[1])
        for xi, X in enumerate(range(-352, 352, 32)):
            pts = [P(X, 0, za), P(X + 32, 0, za), P(X + 32, 0, zb), P(X, 0, zb)]
            col = c1 if (xi + zi) % 2 else c2
            cv.poly([(round(x), round(y)) for x, y in pts], col)
    if line:
        for X in range(-352, 353, 32):
            x0, y0 = P(X, 0, 255); x1, y1 = P(X, 0, -128)
            cv.line(round(x0), round(y0), round(x1), round(y1), line)
    cv.hline(0, WALL_FLOOR, VW, c1)


# ------------------------------------------------------------------ boxes
def box(cv: Canvas, X0, X1, Y0, Y1, Z0, Z1, front, top=None, side=None, outline="ink0", lit=None, shade=None):
    """Axis-aligned box (stage px). Front face at Z0 (near), back at Z1. Draws outline first (1 px),
    then top (if below the horizon), the VP-side face, and the front. Returns the front rect."""
    fx0, fy0 = Pi(X0, Y1, Z0)
    fx1, fy1 = Pi(X1, Y0, Z0)
    bx0, by0 = Pi(X0, Y1, Z1)
    bx1, by1 = Pi(X1, Y0, Z1)
    polys = []
    if top and Y1 < 68:
        polys.append(([(fx0, fy0), (fx1, fy0), (bx1, by0), (bx0, by0)], top))
    if side:
        if X1 < 0:      # left of the VP: right face visible
            polys.append(([(fx1, fy0), (bx1, by0), (bx1, by1), (fx1, fy1)], side))
        elif X0 > 0:
            polys.append(([(fx0, fy0), (bx0, by0), (bx0, by1), (fx0, fy1)], side))
    if outline:
        for pts, _ in polys:
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                cv.poly([(x + dx, y + dy) for x, y in pts], outline)
        cv.rect(fx0 - 1, fy0 - 1, fx1 - fx0 + 3, fy1 - fy0 + 3, outline)
    for pts, c in polys:
        cv.poly(pts, c)
    cv.rect(fx0, fy0, fx1 - fx0 + 1, fy1 - fy0 + 1, front)
    if lit:
        cv.hline(fx0, fy0, fx1 - fx0 + 1, lit)
    if shade:
        cv.vline(fx1, fy0, fy1 - fy0 + 1, shade)
    return fx0, fy0, fx1, fy1


def counter(cv, X0, X1, H, depth, front, top, top_lit, edge="ink1", Z0=0, side=None):
    """A counter whose front face stands on the stage line (Z0 = 0)."""
    return box(cv, X0, X1, 0, H, Z0, Z0 + depth, front, top, side, lit=None, shade=edge)


# ------------------------------------------------------------------ wall dressing (frontal, vignette px)
def frame(cv, x, y, w, h, inner, border="gold3", outline="ink0", lit="gold5"):
    cv.rect(x - 1, y - 1, w + 2, h + 2, outline)
    cv.rect(x, y, w, h, border)
    cv.hline(x, y, w, lit)
    cv.rect(x + 1, y + 1, w - 2, h - 2, inner)


def paper(cv, x, y, w, h, c="stone3", outline="ink0", pin="coral2", shade="stone2"):
    cv.rect(x - 1, y - 1, w + 2, h + 2, outline)
    cv.rect(x, y, w, h, c)
    cv.vline(x + w - 1, y, h, shade); cv.hline(x, y + h - 1, w, shade)
    if pin:
        cv.px(x + w // 2, y, pin)


def lamp(cv, x, y, drop=3, glow=True, ramp=None, rx=9, ry=5):
    if glow:
        cv.pool(x, y + drop + 4, rx, ry, ramp, 1, core=0.35)
    cv.vline(x, 0, y + drop, "ink0")
    cv.rect(x - 1, y + drop, 3, 2, "gold7"); cv.px(x, y + drop, "gold8")
    cv.px(x - 1, y + drop + 2, "ink1"); cv.px(x + 1, y + drop + 2, "ink1")


def tube(cv, x, y, w, ramp="cyan", dead_at=None):
    """Fluorescent tube on the soffit, with a light pool on the wall under it."""
    cv.pool(x + w / 2, y + 5, w * 0.7, 6, ramp, 1, core=0.3)
    cv.rect(x - 1, y - 1, w + 2, 3, "ink0")
    cv.hline(x, y, w, "stone4" if ramp is None else f"{ramp}5" if ramp == "cyan" else "stone4")
    if dead_at is not None:
        cv.hline(x + dead_at, y, 3, "stone1")


def shadow_under(cv, x, y, w, h=1):
    cv.shade(x, y, w, h, -1)


def finish(cv: Canvas, vig=True):
    if vig:
        cv.vignette(cx=VW / 2, cy=VH / 2, rx=VW * .7, ry=VH * .9, inner=.8, outer=.95, top=0)
    for fn in getattr(cv, "labels", []):
        fn()
    ak.deorphan(cv)
    return cv


def label(cv, fn):
    """Queue a sign: finish() paints it after every prop, light pool and the vignette, so none of them
    can land on its words."""
    cv.labels = getattr(cv, "labels", []) + [fn]


def text(cv, s, x, y, c, shadow="ink0"):
    return cv.text(s, x, y, c, shadow, "F5P")
