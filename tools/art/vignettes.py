#!/usr/bin/env python3
"""vignettes.py: small room vignettes for the location window (board.json window.vignette, 112x51).

Each vignette is the room's stage camera (art-direction "Camera and perspective") at 1/3 scale, cropped
to the window: one-point perspective, VP (56, 19) = the full room's VP (192, 88) scaled about the frame,
horizon y 19, back wall a frontal plane (floor line y 31), stage line y 42, floor tiles converging on the
VP. Furniture is boxes parallel to the back wall. The keeper portrait (48x51) stands over the right part
(window.portrait sits inside window.vignette), so the story props sit in the left 64 px.

  python3 tools/art/vignettes.py   -> art/locations/burger-bunker/vignette.png (+ @3x review)
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
from scene import Canvas, upscale  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
VW, VH = 112, 51
VPX, HOR, K = 56, 19, 1 / 3


def s_of(z):
    return 288 / (288 + z)


def P(X, Y, Z):
    """Stage px -> vignette px (the stage camera, scaled by K about the VP)."""
    s = s_of(Z)
    return VPX + X * s * K, HOR + (68 - Y) * s * K


def bunker() -> Canvas:
    cv = Canvas(VW, VH, "stone0")
    wall_floor = round(P(0, 0, 255)[1])                  # back wall at scale 0.53 -> y 31
    stage = round(P(0, 0, 0)[1])                         # y 42
    # ---- back wall: poured concrete blocks, stone ramp (dominant), lit from the upper left
    cv.rect(0, 0, VW, wall_floor, "stone1")
    for y in range(4, wall_floor, 4):
        cv.hline(0, y, VW, "stone0")
        for x in range((y // 4) % 2 * 4, VW, 8):
            cv.vline(x, y + 1, 3, "stone0")
    for y in range(5, wall_floor, 8):
        for x in range(2 + (y % 3), VW, 11):
            if ak.h32(x, y, 3) % 3 == 0:
                cv.px(x, y, "stone2")
    cv.hline(0, wall_floor - 3, VW, "green0"); cv.hline(0, wall_floor - 2, VW, "green0"); cv.hline(0, wall_floor - 1, VW, "ink2")
    # vault soffit + camo netting sagging between ribs
    cv.rect(0, 0, VW, 3, "ink2"); cv.hline(0, 3, VW, "ink1")
    for x in range(VW):
        sag = int(2.5 * math.sin(((x + 6) % 24) / 24 * math.pi))
        for y in range(3, 4 + sag):
            if (x + y) % 3 == 0:
                cv.px(x, y, "green0")
        if x % 3 == 0 and ak.h32(x, 1, 9) % 3:
            cv.px(x, 3 + sag, ("green1", "gold3", "green0")[ak.h32(x, 2, 9) % 3])
    # caged lamps on the conduit, light pools on the wall
    for lx in (22, 58, 94):
        cv.pool(lx, 9, 8, 5, None, 1, core=0.35)
        cv.vline(lx, 3, 2, "ink0"); cv.rect(lx - 1, 5, 3, 2, "gold7"); cv.px(lx, 5, "gold8")
        cv.px(lx - 1, 7, "ink1"); cv.px(lx + 1, 7, "ink1")
    # DAYS WITHOUT A GREASE FIRE: 0
    cv.rect(2, 4, 15, 12, "ink0"); cv.rect(3, 5, 13, 10, "stone3"); cv.rect(3, 5, 13, 3, "coral1")
    cv.hline(4, 6, 11, "stone4")
    cv.stamp(6, 9, [".ccc.", "c...c", "c...c", "c...c", ".ccc.", "..d.."], {"c": "coral1", "d": "coral0"})   # 0 days; it drips
    # three CRT menu boards (green light), price pips in gold
    for k, bx in enumerate((22, 40, 58)):
        cv.rect(bx, 10, 16, 10, "ink0"); cv.rect(bx + 1, 11, 14, 8, "green0")
        cv.hline(bx + 3, 12, 10, "green2"); cv.hline(bx + 3, 14, 4, "green1"); cv.hline(bx + 8, 14, 5, "green1")
        cv.rect(bx + 6, 16, 4, 2, "gold6"); cv.px(bx + 6, 16, "gold7")
        cv.px(bx + 1, 11, "green1")
    cv.rect(21, 20, 54, 1, "ink1")
    # alarm beacon (coral light) top right, behind the keeper's head
    cv.pool(104, 8, 8, 5, "coral", 1, core=0.35)
    cv.rect(102, 4, 5, 4, "ink0"); cv.rect(103, 5, 3, 2, "coral2"); cv.px(103, 5, "coral3")
    # ---- floor: tiles converging on the VP, a gold pool under each lamp
    cv.rect(0, wall_floor, VW, VH - wall_floor, "ink3")
    for z in (255, 192, 128, 64, 0, -32, -64):
        y = round(P(0, 0, z)[1])
        if wall_floor <= y < VH:
            cv.hline(0, y, VW, "ink2")
    for X in range(-352, 353, 32):
        x0, y0 = P(X, 0, 255)
        x1, y1 = P(X, 0, -90)
        cv.line(round(x0), round(y0), round(x1), round(y1), "ink2")
    for lx in (22, 58, 94):
        cv.pool(lx, stage + 4, 9, 2.5, None, 1, core=0.3)
    # ---- the deep fryer on the back counter, fries glowing under the heat lamp
    fx0, fy0 = 4, 19
    cv.rect(fx0, fy0, 17, 9, "ink0"); cv.rect(fx0 + 1, fy0 + 1, 15, 7, "stone2"); cv.hline(fx0 + 1, fy0 + 1, 15, "stone3")
    cv.vline(fx0 + 15, fy0 + 1, 7, "stone1")
    cv.rect(fx0 + 2, fy0 - 3, 6, 4, "ink0"); cv.rect(fx0 + 9, fy0 - 3, 6, 4, "ink0")
    for bx in (fx0 + 3, fx0 + 10):
        cv.rect(bx, fy0 - 2, 4, 2, "gold6")
        cv.px(bx, fy0 - 3, "gold7"); cv.px(bx + 2, fy0 - 4, "gold6"); cv.px(bx + 3, fy0 - 3, "gold7")
    cv.px(fx0 + 4, fy0 + 4, "coral2"); cv.px(fx0 + 12, fy0 + 4, "green2")
    for (sx, sy, c) in ((fx0 + 5, fy0 - 7, "stone2"), (fx0 + 6, fy0 - 8, "stone2"), (fx0 + 12, fy0 - 7, "stone1"), (fx0 + 11, fy0 - 9, "stone1")):
        cv.px(sx, sy, c)
    # ---- the front counter: a box parallel to the back wall, front face on the stage line
    lx, ty = P(-150, 40, 40)
    rx, _ = P(150, 40, 40)
    flx, fty = P(-150, 40, 0)
    frx, _ = P(150, 40, 0)
    ty, fty = round(ty), round(fty)
    cv.rect(round(lx) - 1, ty - 1, round(rx) - round(lx) + 3, stage - ty + 2, "ink0")
    cv.rect(round(lx), ty, round(rx) - round(lx) + 1, fty - ty, "stone3")              # steel top, lit
    cv.hline(round(lx), ty, round(rx) - round(lx) + 1, "stone4")
    cv.rect(round(flx), fty, round(frx) - round(flx) + 1, stage - fty, "green0")         # front face at base
    cv.hline(round(flx), fty, round(frx) - round(flx) + 1, "ink1")
    for x in range(round(flx) + 7, round(frx), 10):                                      # panel seams + rivets
        cv.vline(x, fty + 1, stage - fty - 3, "ink2"); cv.px(x - 2, fty + 2, "green1")
    for x in range(round(flx), round(frx) + 1):                                          # hazard stripe
        cv.px(x, stage - 2, "gold6" if (x // 2) % 2 else "ink0")
        cv.px(x, stage - 1, "gold6" if ((x + 1) // 2) % 2 else "ink0")
    cv.vline(round(frx), fty, stage - fty, "ink2")                                       # shaded right edge
    cv.text("*", 28, fty + 3, "gold6", None)
    # on the counter: a tray with a Triple Regret, ketchup and mustard shells
    cv.rect(33, ty - 2, 11, 2, "ink0"); cv.hline(34, ty - 2, 9, "coral1")
    cv.stamp(34, ty - 7, ["..KKKKK..", ".KooOooK.", "KoooooooK", "KgGgGgGgK", "KppppppK.", ".KbbbbbK."],
             {"K": "ink0", "o": "tan3", "O": "tan5", "g": "green1", "G": "green2", "p": "gold1", "b": "tan2"})
    for (x, c) in ((48, "coral2"), (51, "gold6")):
        cv.rect(x, ty - 5, 2, 5, "ink0"); cv.vline(x, ty - 4, 4, c); cv.px(x, ty - 5, "stone3")
    # ---- sandbags on the floor, left of the counter
    for (bx, by) in ((0, stage + 2), (5, stage + 2), (2, stage - 1)):
        cv.rect(bx, by, 6, 3, "ink0"); cv.rect(bx + 1, by, 4, 2, "tan3"); cv.hline(bx + 1, by, 4, "tan4")
    cv.vignette(cx=VW / 2, cy=VH / 2, rx=VW * .7, ry=VH * .9, inner=.8, outer=.95, top=0)
    ak.deorphan(cv)
    return cv


if __name__ == "__main__":
    out = ROOT / "art/locations/burger-bunker"
    v = bunker()
    v.save(out / "vignette.png")
    upscale(out / "vignette.png", 6, out / "vignette@6x.png")
    print("vignette ok")
