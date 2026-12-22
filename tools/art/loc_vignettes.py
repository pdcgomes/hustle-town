#!/usr/bin/env python3
"""loc_vignettes.py: window vignettes (112x51) for the 13 locations after the burger-bunker reference.

Same system as vignettes.py: the room's stage camera at 1/3 scale (vigkit), one dominant ramp per
room, gold key from the upper left, story props and gags in the left 64 px (the keeper's bust covers
the right), 1 px ink0 outline only on hero props, architecture separated by value, Sign 5 text only.

Dominant ramps (measured with check.py --ramps; shared dark ends count to gold/ink):
  moms-basement gold (warm wood) | megamart cyan | pawn-and-prosper gold/brad (dark wood) | crypto-kiosk ink
  bank-of-mild-regret stone (pale marble) | polytechnic coral | gig-o-matic-hq neon (wine) | the-blocks stone
  (+ green gloss) | rent-a-hovel skin | kombucha-loft gold/tan (brick) | swole-gym ink (+ cyan mirror wall)
  club-velvet-hangover ink | content-house neon (pastel)

  python3 tools/art/loc_vignettes.py [id ...]   -> art/locations/<id>/vignette.png (+ -mild, variants.json, @6x)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import vigkit as vk  # noqa: E402
import refine_rooms  # noqa: E402
import refine_bank  # noqa: E402  (the painted bank; bank() below is the earlier scripted one)
from vigkit import P, Pi, VW, VH, WALL_FLOOR, STAGE  # noqa: E402
from scene import Canvas, upscale  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]


# ============================================================================ moms-basement (gold)
def moms_basement(mild=False) -> Canvas:
    """Wood-panelled basement. Gags: the 5-year plan (MOVE OUT crossed out, MAYBE?), the racecar bed,
    a TAX box under the stairs, heart boxers drying on the washer (mild: socks)."""
    cv = Canvas(VW, VH, "ink0")
    vk.planks_v(cv, 0, 0, VW, WALL_FLOOR, "gold2", "gold1", "gold3", step=5, seed=4)
    # joists + pipe in the soffit
    cv.rect(0, 0, VW, 3, "gold0"); cv.hline(0, 3, VW, "ink1")
    for x in range(3, VW, 14):
        cv.rect(x, 0, 4, 3, "gold1"); cv.hline(x, 0, 4, "gold2")
    cv.hline(0, 5, VW, "stone1"); cv.hline(0, 6, VW, "ink2")
    for x in range(10, VW, 24):
        cv.rect(x, 4, 2, 4, "stone2")
    vk.skirting(cv, "gold1", "gold3")
    # floor: brown carpet with placed tufts
    vk.floor(cv, "gold1", "gold0")
    for y in range(WALL_FLOOR + 2, VH, 3):
        for x in range((y * 5) % 7, VW, 9):
            if ak.h32(x, y, 2) % 3 == 0:
                cv.hline(x, y, 2, "gold2")
    # bare bulb, warm pool
    vk.lamp(cv, 31, 4, drop=1, rx=16, ry=9)
    # --- stairs on the left, parallel to the back wall, rising to the left
    for k in range(8):
        x0, y = 17 - 2 * k, WALL_FLOOR - 3 * k - 3
        cv.rect(0, y, x0 + 2, 3, "gold3"); cv.hline(0, y, x0 + 2, "gold5"); cv.vline(x0 + 1, y, 3, "gold1")
        cv.hline(0, y + 2, x0 + 2, "gold2")
    cv.line(19, WALL_FLOOR - 11, 3, 0, "gold6")                    # handrail + balusters
    # boxes on the bottom steps: TAX on XMAS
    cv.rect(0, 22, 15, 9, "ink0"); cv.rect(1, 23, 13, 7, "tan3"); cv.hline(1, 23, 13, "tan4"); cv.vline(13, 24, 6, "tan2")
    vk.text(cv, "TAX", 2, 24, "ink0", None)
    # --- washing line across the wall: the laundry (mild: socks and a cardigan)
    cv.line(20, 8, 46, 10, "stone2")
    if not mild:   # heart boxers + a sock
        cv.stamp(23, 8, ["KKKKKKKK", "KwhwwhwK", "KwwwwwwK", "KwwKKwwK", "KKK..KKK"],
                 {"K": "ink0", "w": "stone4", "h": "coral2"})
    else:          # mild: a pair of socks
        cv.stamp(23, 8, ["KKK.KKK.", "KsK.KsK.", "KsK.KsK.", "KsKKKsKK", "KKKK.KKK"], {"K": "ink0", "s": "cyan3"})
    cv.stamp(36, 9, ["KKK", "KcK", "KcK", "KccK", "KKKK"], {"K": "ink0", "c": "neon3"})
    cv.px(26, 8, "stone1"); cv.px(29, 8, "stone1"); cv.px(37, 9, "stone1")
    # --- washer
    wx = 21
    cv.rect(wx - 1, 17, 13, 15, "ink0"); cv.rect(wx, 18, 11, 13, "stone3"); cv.hline(wx, 18, 11, "stone4")
    cv.vline(wx + 10, 19, 12, "stone2"); cv.hline(wx, 20, 11, "stone2")
    cv.px(wx + 1, 19, "coral2"); cv.px(wx + 8, 19, "green2")
    cv.ellipse(wx + 5.5, 25.5, 4, 4, "ink0"); cv.ellipse(wx + 5.5, 25.5, 3, 3, "cyan1"); cv.px(wx + 4, 24, "cyan4"); cv.px(wx + 5, 24, "cyan3")
    # --- the five-year plan, framed
    vk.frame(cv, 43, 3, 20, 17, "stone3", "gold3", "ink0", "gold5")
    vk.text(cv, "PLAN", 45, 5, "ink1", None)
    for y in (13, 15):
        cv.hline(46, y, 14, "ink3"); cv.line(45, y, 60, y - 1, "coral2")
    cv.stamp(46, 17, ["c.c.c.cc.cc.."], {"c": "cyan1"})
    # --- CRT on an apple crate, glowing
    cv.pool(42, 26, 9, 5, "cyan", 1, core=0.3)
    _crt(cv, 35, 18)
    cv.rect(34, 27, 16, 5, "ink0"); cv.rect(35, 28, 14, 3, "gold3"); cv.hline(35, 28, 14, "gold4"); cv.hline(35, 30, 14, "gold2")
    # --- racecar bed (hero prop): red, number 8, front on the stage line
    car = [
        "......KKKKKKKKKKK..............",
        "....KKcccccccccccKK............",
        "...KccCCCCCCCCCCCccKKKKKKKKK...",
        "..KccCCrrrrrrrrrrCCcccccccccKK.",
        ".KccCCrrrrrrrrrrrrCCCCCCCCCccK.",
        "KcCCCrrrrrrrrrrrrrrrrrrrrrrrCK.",
        "KcCCrrrrrrrrrrrrrrrrssssssrrCcK",
        "KcCCrrrrrrrrrrrrrrrrrrrrrrrrCcK",
        "KcCCCrrrrrrrrrrrrrrrrrrrrrrrrcK",
        "KKcccKKKKKcccccccccccKKKKKccKK.",
        ".KKKKbbbbKKKKKKKKKKKKKbbbbKKK..",
        "....KbttbK..........KbttbK.....",
        ".....KKKK............KKKK......",
    ]
    cv.stamp(1, 35, car, {"K": "ink0", "c": "coral0", "C": "coral1", "r": "coral2", "s": "gold6", "b": "stone1", "t": "stone3"})
    cv.rect(6, 37, 5, 7, "stone4"); vk.text(cv, "8", 7, 38, "ink1", None)      # its race number
    cv.shade(2, 48, 30, 1, -1)
    cv.pool(42, 34, 9, 3, "cyan", 1, core=0.3)
    vk.finish(cv)
    return cv


def _crt(cv, x, y):
    cv.rect(x, y, 13, 9, "ink0"); cv.rect(x + 1, y + 1, 11, 7, "ink2")
    cv.rect(x + 2, y + 2, 8, 5, "cyan1"); cv.hline(x + 2, y + 6, 8, "green1"); cv.px(x + 4, y + 3, "neon4")
    cv.px(x + 2, y + 2, "cyan4"); cv.px(x + 3, y + 2, "cyan3")
    cv.vline(x + 11, y + 2, 4, "ink3")


# ============================================================================ megamart (cyan)
def megamart(mild=False) -> Canvas:
    """Cold fluorescent aisle. Gags: a self-checkout with a sad face and a red alarm, the runaway trolley,
    the RETURNS bin holding a bridal veil and a bouquet (Deb has processed two marriages)."""
    cv = Canvas(VW, VH, "ink0")
    vk.wall(cv, "cyan2", ("ink1", "ink0"))
    cv.rect(0, 22, VW, WALL_FLOOR - 22, "cyan1"); cv.hline(0, 22, VW, "cyan3")       # dado band
    vk.checker_floor(cv, "stone2", "stone1")
    for x0, w in ((6, 26), (44, 26), (82, 26)):
        vk.tube(cv, x0, 3, w, "cyan")
    # gondola shelving along the back wall: three shelves of product blocks
    sx0, sx1 = 0, 62
    cv.rect(sx0, 7, sx1 - sx0, 24, "ink1")
    prod = ["coral2", "gold6", "green2", "neon3", "stone3", "cyan4", "tan3", "coral3", "green1", "gold5"]
    for k, sy in enumerate((9, 16, 23)):
        cv.hline(sx0, sy + 6, sx1 - sx0, "stone3"); cv.hline(sx0, sy + 7, sx1 - sx0, "stone1")
        x = sx0 + 1
        while x < sx1 - 2:
            w = 2 + ak.h32(x, sy, 5) % 3
            h = 3 + ak.h32(x, sy, 6) % 3
            c = prod[ak.h32(x, sy, 7) % len(prod)]
            cv.rect(x, sy + 6 - h, w, h, c)
            cv.hline(x, sy + 6 - h, w, ak_shift(c, 1))
            x += w + (1 if ak.h32(x, sy, 8) % 4 else 2)
    for x in range(sx0, sx1, 21):
        cv.vline(x, 7, 24, "stone2")
    # the price strip says -50% in coral
    cv.rect(40, 14, 11, 2, "coral2")
    # RETURNS sign hung from the ceiling
    cv.vline(10, 2, 2, "ink0"); cv.vline(36, 2, 2, "ink0")
    cv.rect(6, 4, 33, 9, "ink0"); cv.rect(7, 5, 31, 7, "coral1"); cv.hline(7, 5, 31, "coral2")
    vk.text(cv, "RETURNS", 9, 6, "stone4", "coral0")
    # --- returns bin: bridal veil + bouquet, a RETURN tag
    bx0, bx1 = 32, 52
    vk.box(cv, vk.X_at(bx0, 20), vk.X_at(bx1, 20), 0, 22, 20, 40, "cyan3", "cyan4", "cyan2", lit="cyan5", shade="cyan1")
    cv.stamp(37, 21, ["...KKK....", "...KnK....", "..KKKKK...", "..KwwwK...", ".KKKKKKK..", ".KwwnwwK..", "KKKKKKKKK.",
                      "KwwwwwwwK.", "KKKKKKKKK."], {"K": "ink0", "w": "stone4", "n": "neon4"})        # wedding cake, returned
    cv.rect(46, 26, 7, 5, "ink0"); cv.rect(47, 27, 5, 3, "stone3"); cv.px(51, 27, "coral2")
    # --- self-checkout (left foreground): sad screen, red alarm light, scanner glass
    cv.rect(1, 22, 14, 21, "ink0")
    cv.rect(2, 30, 12, 12, "stone2"); cv.hline(2, 30, 12, "stone3"); cv.vline(13, 31, 11, "stone1")
    cv.rect(2, 23, 12, 7, "ink2"); cv.rect(3, 24, 10, 5, "cyan1")
    cv.stamp(4, 24, ["K....K", "......", ".KKKK.", "K....K"],
             {"K": "coral3"})
    cv.rect(5, 19, 4, 3, "ink0"); cv.rect(6, 20, 2, 1, "coral3")
    cv.pool(7, 20, 5, 3, "coral", 1, core=0.4)
    cv.rect(3, 32, 9, 2, "cyan3"); cv.hline(4, 32, 4, "cyan5")
    # --- the runaway trolley, mid-escape, front wheel off the floor
    tx, ty = 18, 31
    cv.stamp(tx, ty, [
        "K..............",
        "KKKKKKKKKKKKKKK",
        ".KsKsKsKsKsKsKK",
        ".KsKsKsKsKsKsK.",
        "..KsKsKsKsKsK..",
        "..KKKKKKKKKKK..",
        "...K.......K...",
        "..KKKKKKKKKKKK.",
        "..KoK......KoK.",
        "...K.......K...",
    ], {"K": "ink0", "s": "stone3", "o": "stone1"})
    cv.stamp(tx + 4, ty - 2, ["KKK.", "KgK.", "KKK."], {"K": "ink0", "g": "green2"})
    for (x, y, w) in ((tx - 4, ty + 3, 3), (tx - 6, ty + 5, 5), (tx - 4, ty + 7, 3)):
        cv.hline(x, y, w, "stone3")
    # service desk front under the keeper (left end shows)
    vk.box(cv, vk.X_at(54, 0), 168, 0, 30, 0, 26, "cyan1", "stone3", None, lit="cyan3", shade=None)
    cv.hline(54, 39, 58, "coral1")
    vk.finish(cv)
    return cv


def ak_shift(name, n):
    from scene import shift, HOME, ci
    r, p = HOME[ci(name)]
    from scene import RAMPS
    return f"{r}{max(0, min(len(RAMPS[r]) - 1, p + n))}"


# ============================================================================ pawn-and-prosper (brad)
def price_tag(cv, x, y):
    """Everything in the shop is 40: an 11x9 tag with the number clear of its edge."""
    cv.rect(x, y, 11, 9, "ink0"); cv.rect(x + 1, y + 1, 9, 7, "stone3")
    vk.text(cv, "40", x + 2, y + 2, "coral1", None)


def pawn(mild=False) -> Canvas:
    """Dark-wood pawn shop under a green banker's lamp. Gags: a wall of guitars, every tag 40; a framed
    wedding dress (never worn); a '#1 DAD' trophy for sale; the glass case of other people's rings."""
    cv = Canvas(VW, VH, "ink0")
    vk.planks_v(cv, 0, 0, VW, WALL_FLOOR, "brad1", "brad0", "brad2", step=6, seed=7)
    cv.rect(0, 0, VW, 2, "ink0"); cv.hline(0, 2, VW, "ink1")
    cv.rect(0, 19, VW, 1, "brad2"); cv.rect(0, 20, VW, WALL_FLOOR - 20, "brad2")     # wainscot
    for x in range(2, VW, 9):
        cv.rect(x, 22, 7, 6, "brad1"); cv.hline(x, 22, 7, "brad0"); cv.vline(x, 22, 6, "brad0")
    vk.skirting(cv, "brad0")
    vk.floor(cv, "brad1", "brad0")
    cv.pool(24, 10, 26, 12, None, 1, core=0.3)
    # guitars on the wall, each tagged 40
    for k, gx in enumerate((2, 13, 24)):
        body = ("gold6", "gold4", "gold3") if k != 1 else ("coral2", "coral1", "coral0")
        cv.rect(gx + 3, 2, 4, 3, "ink0"); cv.rect(gx + 4, 3, 2, 1, "gold2")          # headstock
        cv.rect(gx + 4, 5, 3, 9, "ink0"); cv.vline(gx + 5, 5, 9, "gold2")              # neck
        cv.stamp(gx, 12, [
            "..KKKKKKK..",
            ".KbbBBBbbK.",
            ".KbBBBBBaK.",
            "..KbBhBaK..",
            ".KbbBhBbaK.",
            "KbBBBBBBBaK",
            "KbBBBBBBBaK",
            "KabBBBBBaaK",
            ".KaaaaaaaK.",
            "..KKKKKKK..",
        ], {"K": "ink0", "b": body[1], "B": body[0], "a": body[2], "h": "ink1", "w": "stone2"})
        cv.line(gx + 9, 17, gx + 10, 21, "stone2")
        price_tag(cv, gx + 6, 21)
    # framed wedding dress, lit by its own little picture light
    vk.frame(cv, 37, 4, 15, 17, "ink2", "gold4", "ink0", "gold6")
    cv.stamp(40, 6, [
        "...ww....",
        "..wWWw...",
        "...WW....",
        "..wWWw...",
        ".wWWWWw..",
        ".wWWWWWw.",
        "wWWWWWWWw",
        "wwwwwwwww",
    ], {"w": "stone3", "W": "stone4"})
    cv.hline(39, 3, 11, "gold6")
    # glass display counter in the foreground (hero prop)
    x0, y0, x1, y1 = vk.box(cv, -170, vk.X_at(66, 0), 0, 32, 0, 30, "cyan0", "brad3", None, lit="brad4", shade=None)
    cv.rect(x0, y0 + 1, x1 - x0 + 1, 2, "brad2")
    cv.rect(x0 + 1, y0 + 3, x1 - x0 - 1, y1 - y0 - 4, "cyan1")
    cv.hline(x0 + 1, y0 + 3, x1 - x0 - 1, "cyan2")
    for x in range(x0 + 3, x1 - 2, 6):                                                   # rings + watches
        c = ("gold6", "stone3", "gold7", "cyan4")[ak.h32(x, 1, 3) % 4]
        cv.stamp(x, y0 + 5, [".c.", "c.c", ".c."], {"c": c})
    for x in range(x0 + 2, x1, 11):
        cv.line(x, y0 + 4, x + 3, y0 + 7, "cyan3")
    cv.rect(x0, y1 - 1, x1 - x0 + 1, 2, "brad1")
    # on the counter: the '#1 DAD' trophy, tagged; a service bell
    tx, ty = 43, y0 - 7
    cv.stamp(tx, ty, ["KKKKKKK", "KgGGGgK", ".KgGgK.", "..KgK..", "..KgK..", ".KgggK.", "KKKKKKK"],
             {"K": "ink0", "g": "gold5", "G": "gold7"})
    cv.line(tx + 6, ty + 2, tx + 9, ty + 3, "stone2")
    price_tag(cv, tx + 9, y0 - 7)
    cv.stamp(2, y0 - 4, ["..K..", ".KgK.", "KgGgK", "KKKKK"], {"K": "ink0", "g": "gold6", "G": "gold7"})
    vk.finish(cv)
    return cv


# ============================================================================ crypto-kiosk (ink)
def crypto(mild=False) -> Canvas:
    """A dark mall booth lit by screens. Gags: the hand-drawn chart whose arrow runs off the whiteboard,
    up the wall and across the ceiling; the -99% ticker; a cardboard supercar with a parking ticket."""
    cv = Canvas(VW, VH, "ink0")
    vk.wall(cv, "ink2", ("ink1", "ink0"))
    for x in range(0, VW, 12):                                                           # booth panels
        cv.vline(x, 3, WALL_FLOOR - 3, "ink1"); cv.vline(x + 1, 3, WALL_FLOOR - 3, "ink3")
    cv.hline(0, 3, VW, "cyan3"); cv.hline(0, 4, VW, "cyan1")                             # cyan strip light
    cv.pool(56, 6, 60, 4, "cyan", 1, core=0.2)
    vk.skirting(cv, "ink1", "cyan1")
    vk.floor(cv, "ink1", "ink2")
    # whiteboard with the moon chart
    vk.paper(cv, 3, 9, 24, 15, "stone3", "ink0", None, "stone2")
    cv.hline(4, 21, 21, "stone2"); cv.vline(5, 10, 12, "stone2")
    chart = [(6, 20), (8, 19), (10, 20), (12, 18), (14, 18), (16, 16), (18, 14), (20, 11), (22, 9)]
    for a, b in zip(chart, chart[1:]):
        cv.line(*a, *b, "green0")
    # ...and the arrow keeps going: off the board, up the wall, across the ceiling
    cv.line(22, 9, 25, 5, "stone3"); cv.line(25, 5, 27, 2, "stone3")
    cv.hline(27, 2, 26, "stone3")
    cv.stamp(52, 1, [".s.", "..s", ".s."][:3], {"s": "stone3"})
    # -99% ticker
    def ticker():
        cv.rect(31, 7, 21, 9, "ink0"); cv.box(31, 7, 21, 9, "coral0")
        vk.text(cv, "-99%", 33, 9, "coral3", None)
    vk.label(cv, ticker)
    # two screens with candles
    cv.pool(42, 22, 18, 9, "cyan", 1, core=0.5)
    for sx in (30, 43):
        cv.rect(sx, 19, 12, 9, "ink0"); cv.rect(sx + 1, 20, 10, 7, "cyan0")
        for i in range(4):
            up = ak.h32(sx, i, 4) % 2
            cv.vline(sx + 2 + 2 * i, 21 + i + (0 if up else 1), 3, "green2" if up else "coral2")
        cv.vline(sx + 5, 28, 2, "ink0")
    # cardboard supercar cutout (hero prop), parking ticket on the windscreen
    car = [
        "...........KKKKKKKKK.........",
        "........KKKgggwwwwggKKK......",
        "......KKgggwccccccwgggKK.....",
        "..KKKKggggwcccccccTTwggggKKKK",
        ".KggggggggwwwwwwwwTTwgggggggK",
        "KggGGGGGGGGGGGGGGGGGGGGGGGgK.",
        "KgGGGGGGGGGGGGGGGGGGGGGGGGGgK",
        "KgGGKKKKGGGGGGGGGGGGGKKKKGGgK",
        "KKKKbbbbKKKKKKKKKKKKKbbbbKKKK",
        "...KbssbK...........KbssbK...",
        "....KKKK.............KKKK....",
    ]
    cv.stamp(1, 32, car, {"K": "ink0", "g": "coral1", "G": "coral2", "w": "stone3", "c": "cyan2",
                         "T": "gold7", "b": "ink2", "s": "stone2"})
    cv.stamp(4, 43, ["tt.....................tt"], {"t": "tan2"})       # cardboard stand feet
    cv.rect(17, 30, 1, 2, "tan2")
    # kiosk counter under the keeper (left end)
    vk.box(cv, vk.X_at(58, 0), 168, 0, 30, 0, 26, "ink3", "ink4", None, lit="cyan3", shade=None)
    vk.finish(cv)
    return cv


# ============================================================================ bank-of-mild-regret (stone)
def bank(mild=False) -> Canvas:
    """Pale marble hall with a plum runner. Gags: SAFE* poster whose footnote runs down the wall and under
    the carpet; the 0.01% rate board; the pen chained to the desk with a chain heavier than the vault's."""
    cv = Canvas(VW, VH, "ink0")
    vk.wall(cv, "stone2", ("stone1", "ink1"))
    for x in range(-2, VW, 4):                                                            # marble veining
        for y in range(4, WALL_FLOOR, 5):
            if ak.h32(x, y, 11) % 5 == 0:
                cv.line(x, y, x + 2, y + 1, "stone1")
    for px_ in (0, 28, 84):                                                               # pilasters
        cv.rect(px_, 3, 6, WALL_FLOOR - 3, "stone3"); cv.vline(px_, 3, WALL_FLOOR - 3, "stone4")
        cv.vline(px_ + 5, 3, WALL_FLOOR - 3, "stone1")
        cv.rect(px_ - 1, 3, 8, 2, "stone4"); cv.rect(px_ - 1, WALL_FLOOR - 3, 8, 2, "stone1")
        for x in (px_ + 2, px_ + 3):
            cv.vline(x, 6, WALL_FLOOR - 10, "stone2") if x == px_ + 2 else None
    cv.rect(0, 3, VW, 1, "gold5")
    vk.skirting(cv, "stone1")
    vk.checker_floor(cv, "stone3", "stone2")
    # plum runner down the middle (to the VP)
    cv.poly([Pi(-40, 0, 255), Pi(40, 0, 255), Pi(40, 0, -90), Pi(-40, 0, -90)], "ink3")
    cv.line(*Pi(-40, 0, 255), *Pi(-40, 0, -90), "gold4")
    cv.line(*Pi(40, 0, 255), *Pi(40, 0, -90), "gold4")
    # the vault door (round, a dainty little padlock chain)
    cv.ellipse(56, 17, 10, 10, "ink0"); cv.ellipse(56, 17, 9, 9, "stone1"); cv.ellipse(56, 17, 7, 7, "stone2")
    cv.ellipse(56, 17, 3, 3, "stone1"); cv.px(54, 15, "stone3"); cv.px(55, 15, "stone3")
    for dx, dy in ((0, -5), (5, 0), (0, 5), (-5, 0)):
        cv.px(56 + dx, 17 + dy, "ink2")
    cv.px(56, 17, "gold6")
    cv.stamp(60, 22, ["k.k.k", ".k.k.", "..L.."], {"k": "gold5", "L": "gold6"})
    # SAFE* poster, its footnote runs down the wall and under the runner
    vk.paper(cv, 6, 6, 24, 13, "stone4", "ink0", None, "stone2")
    cv.rect(7, 7, 22, 4, "ink4")
    vk.text(cv, "SAFE", 7, 12, "ink3", None); cv.stamp(23, 12, ["..c..", "c.c.c", ".ccc.", "c.c.c", "..c.."], {"c": "coral1"})
    cv.stamp(15, 7, [".KK.", "K..K", "KKKK", "KggK"], {"K": "stone4", "g": "gold6"})
    for y in range(19, WALL_FLOOR + 6):
        if y % 2 == 0:
            cv.hline(17, y, 3, "ink3")
    fx, fy = Pi(-40, 0, 150)
    cv.line(19, WALL_FLOOR + 6, fx, fy + 3, "ink3")
    cv.hline(fx - 1, fy + 3, 3, "stone3")         # a bump in the carpet: the footnote went under it
    # 0.01% board
    cv.rect(33, 5, 23, 9, "ink0"); cv.rect(34, 6, 21, 7, "gold1"); cv.hline(34, 6, 21, "gold3")
    vk.text(cv, "0.01%", 35, 7, "gold7", None)
    # writing desk (hero) with the pen on a ship's anchor chain
    x0, y0, x1, y1 = vk.box(cv, -170, vk.X_at(40, 0), 0, 34, 0, 26, "ink3", "stone3", None, lit="stone4", shade="ink2")
    cv.hline(x0, y0 + 1, x1 - x0 + 1, "stone2")
    for x in range(x0 + 4, x1 - 2, 9):
        cv.rect(x, y0 + 4, 6, y1 - y0 - 6, "ink2"); cv.hline(x, y0 + 4, 6, "ink4")
    cv.stamp(20, y0 - 3, ["......KK", "....KKpK", "..KKpK..", "KKpK....", "KK......"], {"K": "ink0", "p": "stone4"})
    for i, x in enumerate(range(27, 41, 3)):                                              # huge links
        cv.stamp(x, y0 - 1 + (i % 2), ["KKKK", "KgGK", "KKKK"] if i % 2 else ["KKK", "KgK", "KgK", "KKK"],
                 {"K": "ink0", "g": "gold5", "G": "gold7"})
    cv.stamp(40, y0, ["KKK", "KgK", "KKK"], {"K": "ink0", "g": "gold6"})
    vk.finish(cv)
    return cv


# ============================================================================ polytechnic (coral)
def polytechnic(mild=False) -> Canvas:
    """Crimson damask and dark panelling. Gags: the crest's motto PROBABLY; a trophy cabinet holding one
    participation ribbon and the framed rejection letter from the accreditation board; the clock whose hands
    have fallen off and lie in the bottom of the case."""
    cv = Canvas(VW, VH, "ink0")
    vk.wall(cv, "coral0", ("ink1", "ink0"))
    for y in range(5, 20, 5):                                                             # damask
        for x in range((y // 5) % 2 * 4, VW, 8):
            cv.stamp(x, y, [".d.", "d.d", ".d."], {"d": "coral1"})
    cv.rect(0, 20, VW, WALL_FLOOR - 20, "brad1"); cv.hline(0, 20, VW, "brad3"); cv.hline(0, 21, VW, "brad0")
    for x in range(2, VW, 10):
        cv.rect(x, 23, 8, 6, "brad2"); cv.hline(x, 23, 8, "brad0"); cv.vline(x, 23, 6, "brad0")
    vk.skirting(cv, "brad0")
    vk.floor(cv, "coral0", "neon0")
    cv.poly([Pi(-60, 0, 255), Pi(60, 0, 255), Pi(60, 0, -90), Pi(-60, 0, -90)], "coral1")       # red carpet runner
    vk.lamp(cv, 22, 2, drop=1, rx=12, ry=6)
    # the crest + PROBABLY banner (swallowtail ends)
    cv.stamp(9, 2, [
        "KKKKKKKKKKK",
        "KgggggggggK",
        "KgCCCCcccgK",
        "KgCCWCcccgK",
        "KgCCCCcccgK",
        "KgcccCCCCgK",
        "KgcccCWCCgK",
        ".KgccCCCgK.",
        "..KgcCCgK..",
        "...KggK....",
        "....KK.....",
    ], {"K": "ink0", "g": "gold5", "C": "coral1", "c": "stone3", "W": "gold7"})
    cv.stamp(0, 14, ["KKKK", "KssK", ".KsK", "KssK", "KKKK"], {"K": "ink0", "s": "stone2"})
    cv.stamp(35, 14, ["KKKK", "KssK", "KsK.", "KssK", "KKKK"], {"K": "ink0", "s": "stone2"})
    cv.rect(2, 13, 35, 9, "ink0"); cv.rect(3, 14, 33, 7, "stone3"); cv.hline(3, 14, 33, "stone4")
    vk.text(cv, "PROBABLY", 4, 15, "coral1", None)
    # the clock, its hands fallen into the bottom of the case
    cv.ellipse(52, 7, 6, 6, "ink0"); cv.ellipse(52, 7, 5, 5, "gold4"); cv.ellipse(52, 7, 4, 4, "stone2")
    cv.ellipse(51, 6, 2, 2, "stone3")
    for dx, dy in ((0, -3), (3, 0), (-3, 0)):
        cv.px(52 + dx, 7 + dy, "ink2")
    cv.px(52, 7, "ink1")
    cv.line(49, 10, 52, 11, "ink1"); cv.line(52, 11, 55, 10, "ink0")
    # trophy cabinet: one participation ribbon, one framed rejection letter
    cv.rect(39, 15, 23, 16, "ink0"); cv.rect(40, 16, 21, 14, "cyan0"); cv.hline(40, 16, 21, "cyan1")
    cv.hline(40, 22, 21, "brad3"); cv.hline(40, 23, 21, "brad1")
    cv.stamp(43, 16, [".ccc.", "ccWcc", ".ccc.", ".c.c.", "c...c"], {"c": "cyan3", "W": "cyan5"})
    cv.rect(49, 24, 10, 6, "gold3"); cv.rect(50, 25, 8, 4, "stone3")
    cv.line(51, 25, 56, 28, "coral2"); cv.line(51, 28, 56, 25, "coral2")
    cv.vline(60, 16, 14, "cyan2"); cv.line(41, 17, 44, 21, "cyan2")
    # the dean's lectern (hero), front on the stage line
    x0, y0, x1, y1 = vk.box(cv, -170, vk.X_at(40, 0), 0, 34, 0, 24, "brad2", "brad4", None, lit="brad4", shade="brad1")
    for x in range(x0 + 3, x1 - 2, 8):
        cv.rect(x, y0 + 3, 6, y1 - y0 - 5, "brad1"); cv.hline(x, y0 + 3, 6, "brad3")
    cv.stamp(12, y0 - 4, ["KKKKKKKKK", "KwwwwwwwK", "KwgwwgwwK", "KKKKKKKKK"], {"K": "ink0", "w": "stone3", "g": "coral1"})   # diplomas
    cv.stamp(24, y0 - 3, ["KKKKKK", "KwwwwKK", "KKKKKK"], {"K": "ink0", "w": "stone3"})
    vk.finish(cv)
    return cv


# ============================================================================ gig-o-matic-hq (neon)
def gig(mild=False) -> Canvas:
    """Wine-dark start-up lobby under the app's neon smile. Gags: an indoor rain cloud raining on the
    hot desk; the FLEX poster (a soaked cyclist); the wellness room door, ajar on an energy-drink machine."""
    cv = Canvas(VW, VH, "ink0")
    vk.wall(cv, "neon0", ("ink1", "ink0"))
    for x in range(0, VW, 16):
        cv.vline(x, 3, WALL_FLOOR - 3, "ink2")
    vk.skirting(cv, "ink1", "neon1")
    vk.floor(cv, "ink2", "neon0")
    # the app's name in neon (the room's one hero neon)
    cv.neon(Canvas.glyph_pts("GIG", 41, 5, "F7", 2), "neon6", "neon4", "neon", radius=3, gap=7)
    # FLEX poster: a cyclist in the rain
    vk.paper(cv, 3, 3, 17, 16, "ink3", "ink0", None, "ink2")
    for (x, y) in ((5, 5), (9, 6), (13, 5), (17, 6), (7, 8), (15, 8)):
        cv.vline(x, y, 2, "cyan3")
    cv.stamp(6, 6, ["...KK...", "..KgK...", "KKKKKK..", "K.K..K.K", "KKK..KKK"], {"K": "ink0", "g": "gold6"})
    vk.text(cv, "FLEX", 4, 13, "gold6", None)
    # wellness door, ajar: the energy-drink machine glows inside
    cv.rect(23, 6, 14, 25, "ink0"); cv.rect(24, 7, 12, 24, "cyan1")
    cv.rect(26, 9, 8, 15, "cyan3"); cv.hline(26, 9, 8, "cyan5")
    for y in (11, 14, 17, 20):
        for x in (27, 29, 31):
            cv.vline(x, y, 2, ("gold6", "green2", "neon4")[(x + y) % 3])
    cv.rect(24, 7, 5, 24, "neon1"); cv.vline(24, 7, 24, "neon2"); cv.px(27, 19, "gold6")     # the door leaf, open
    cv.stamp(30, 3, ["KKKKK", "KnKnK", "KnnnK", ".KnK.", "..K.."], {"K": "ink0", "n": "neon4"})   # heart plaque
    # hot desk with a rain cloud parked over it
    x0, y0, x1, y1 = vk.box(cv, -170, vk.X_at(44, 0), 0, 30, 0, 24, "ink3", "ink5", None, lit="ink6", shade="ink2")
    cv.vline(4, y0 + 1, y1 - y0 - 1, "ink1"); cv.vline(38, y0 + 1, y1 - y0 - 1, "ink1")
    cv.stamp(2, 20, [
        ".....KKKK..........",
        "...KKsSSsKK.KKK....",
        "..KsSSSSSSsKsSsK...",
        ".KsSSSSSSSSSSSSsKK.",
        "KsSSSSSSSSSSSSSSSsK",
        "KssssssssssssssssK.",
        ".KKKKKKKKKKKKKKKK..",
    ], {"K": "ink0", "s": "stone1", "S": "stone2"})
    for x, y in ((4, 27), (7, 28), (10, 27), (13, 28), (16, 27), (5, 29), (12, 29)):
        cv.vline(x, y, 2, "cyan3")
    cv.ellipse(11, y0 + 1, 8, 1.5, "cyan1")                                                # puddle on the desk
    cv.stamp(20, y0 - 4, ["KKKKK", "KcccK", "KcncK", "KKKKK"], {"K": "ink0", "c": "cyan2", "n": "neon4"})   # a laptop, soaked
    vk.finish(cv)
    return cv


# ============================================================================ the-blocks (green)
def blocks(mild=False) -> Canvas:
    """Gloss-green stairwell lobby. Gags: the lift taped over (OUT OF ORDER, permanently), the neighbour's
    music coming through a crack in the wall, mailboxes stuffed with final demands, a cone on a missing stair."""
    cv = Canvas(VW, VH, "ink0")
    vk.wall(cv, "stone2", ("ink1", "ink0"))
    cv.rect(0, 12, VW, WALL_FLOOR - 12, "green1"); cv.hline(0, 12, VW, "green2"); cv.hline(0, 13, VW, "green0")
    for y in range(16, WALL_FLOOR, 5):
        for x in range((y * 3) % 11, VW, 13):
            if ak.h32(x, y, 21) % 3 == 0:
                cv.hline(x, y, 2, "green0")
    vk.skirting(cv, "green0")
    vk.floor(cv, "stone1", "stone0")
    vk.tube(cv, 10, 3, 18, "green")
    vk.tube(cv, 60, 3, 18, "green")
    cv.hline(66, 3, 4, "stone1")                                                         # a dead section
    # the lift: steel doors, taped across, LIFT sign
    cv.rect(26, 6, 22, 25, "ink0"); cv.rect(27, 10, 20, 21, "stone1"); cv.vline(37, 10, 21, "ink1")
    cv.vline(27, 10, 21, "stone2"); cv.vline(38, 10, 21, "stone2")
    cv.rect(28, 3, 19, 9, "ink0"); cv.box(29, 4, 17, 7, "ink2")
    vk.text(cv, "LIFT", 30, 5, "gold7", None)
    for k in range(-2, 22):                                                              # hazard tape X
        for (x, y) in ((27 + k, 11 + k), (46 - k, 11 + k)):
            if 27 <= x <= 46 and 11 <= y <= 30:
                cv.px(x, y, "gold6" if (k // 2) % 2 else "ink0")
                cv.px(x, y + 1, "gold6" if (k // 2) % 2 else "ink0")
    # mailboxes, stuffed
    cv.rect(2, 13, 20, 13, "ink0")
    for j in range(3):
        for i in range(4):
            x, y = 3 + 5 * i, 14 + 4 * j
            cv.rect(x, y, 4, 3, "stone2"); cv.hline(x, y, 4, "stone3")
            if ak.h32(i, j, 9) % 2:
                cv.rect(x + 1, y - 1, 2, 2, "stone4")
                if ak.h32(i, j, 8) % 2:
                    cv.px(x + 2, y - 1, "coral2")
    # the crack, with music coming through it
    cv.line(52, 13, 55, 18, "green0"); cv.line(55, 18, 53, 23, "green0"); cv.line(53, 23, 56, 28, "green0")
    cv.stamp(56, 8, ["..K.", "..KK", "..K.", "KKK.", "KKK."], {"K": "neon4"})
    cv.stamp(50, 4, ["..K", "..K", "KKK", "KK."], {"K": "neon3"})
    # stairs bottom-left with a cone on the missing step
    for k in range(4):
        y = STAGE - 3 * (k + 1)
        cv.rect(0, y, 14 - 3 * k, 3, "stone2"); cv.hline(0, y, 14 - 3 * k, "stone3"); cv.hline(0, y + 2, 14 - 3 * k, "stone1")
    cv.rect(0, STAGE - 9, 8, 3, "ink0")                                                    # the missing step
    cv.stamp(2, STAGE - 17, ["...K...", "..KcK..", "..KwK..", ".KcccK.", ".KwwwK.", "KcccccK", "KKKKKKK"],
             {"K": "ink0", "c": "tan3", "w": "stone4"})
    # bin bags by the lift
    cv.stamp(15, 33, [".KK..KK.....", "KggKKggK....", "KgGgggGgKK..", "KggggggKgGK.", ".KKKKKKKggK.", "......KKKKK."],
             {"K": "ink0", "g": "ink2", "G": "ink4"})
    vk.finish(cv)
    return cv


# ============================================================================ rent-a-hovel (skin)
def hovel(mild=False) -> Canvas:
    """A letting agent's office in damp peach wallpaper. Gags: the SPACIOUS 1BR listing (a wardrobe with a
    folded mattress); the DEPOSITS jar with a yacht sticker; a damp bloom and mould in the corner; a bucket
    under the drip."""
    cv = Canvas(VW, VH, "ink0")
    vk.wall(cv, "skin2", ("brad1", "ink0"))
    for x in range(1, VW, 6):                                                               # stripe paper
        cv.vline(x, 3, WALL_FLOOR - 3, "skin3")
    # damp bloom + mould spreading from the top-left corner
    cv.ellipse(6, 4, 13, 9, "skin1")
    cv.ellipse(4, 3, 8, 5, "brad3")
    for (x, y) in ((2, 6), (6, 4), (10, 7), (4, 9), (13, 4), (8, 10), (1, 12), (15, 8)):
        cv.stamp(x, y, ["gg", "g."], {"g": "green0"})
    vk.skirting(cv, "brad2", "brad3")
    vk.floor(cv, "brad2", "brad1")
    for y in range(WALL_FLOOR + 3, VH, 4):                                                 # worn lino scuffs
        for x in range((y * 7) % 9, VW, 15):
            cv.hline(x, y, 3, "brad3")
    vk.lamp(cv, 40, 3, drop=1, rx=14, ry=8)
    # listings board: three cards, the middle one is the SPACIOUS 1BR (a wardrobe, mattress folded inside)
    cv.rect(17, 3, 45, 20, "ink0"); cv.rect(18, 4, 43, 18, "brad3"); cv.hline(18, 4, 43, "brad4")
    for k, x in enumerate((19, 33, 47)):
        cv.rect(x, 5, 13, 16, "stone3"); cv.hline(x, 5, 13, "stone4")
        if k == 1:
            cv.rect(x + 3, 5, 7, 7, "gold2"); cv.vline(x + 6, 5, 7, "gold1"); cv.hline(x + 3, 5, 7, "gold3")
            cv.rect(x + 7, 7, 2, 4, "stone4"); cv.px(x + 7, 6, "stone4")
            vk.text(cv, "1BR", x + 1, 14, "coral1", None)
        else:
            cv.stamp(x + 3, 5, ["...K...", "..KrK..", ".KrrrK.", "KKKKKKK", ".KwKwK.", ".KwKwK.", ".KKKKK."],
                     {"K": "ink0", "r": "coral1", "w": "stone2"})
            cv.text("$$", x + 1, 13, "green0", None, "F7")      # the 3x5 dollar reads as an S
    # drip + bucket
    cv.vline(14, 3, 2, "cyan3"); cv.px(14, 12, "cyan3"); cv.px(14, 20, "cyan4")
    cv.stamp(10, 34, ["KKKKKKKKK", "KcCCCCCcK", ".KssssssK", ".KsssssK.", "..KKKKK.."], {"K": "ink0", "c": "cyan2", "C": "cyan4", "s": "stone1"})
    cv.stamp(12, 32, ["c...c"], {"c": "cyan4"})
    # agent's desk with the DEPOSITS jar (yacht sticker)
    x0, y0, x1, y1 = vk.box(cv, vk.X_at(22, 0), vk.X_at(70, 0), 0, 30, 0, 24, "brad2", "brad4", None, lit="skin2", shade="brad1")
    cv.rect(x0 + 2, y0 + 3, 12, y1 - y0 - 5, "brad1"); cv.hline(x0 + 2, y0 + 3, 12, "brad3")
    cv.stamp(27, y0 - 11, [
        ".KKKKKKK.",
        "KcccccccK",
        "KcgcwwccK",
        "KcwwwwccK",
        "KcwbwwgcK",
        "KcwwwwwcK",
        "KcgccgccK",
        "KcccccccK",
        ".KKKKKKK.",
    ], {"K": "ink0", "c": "cyan1", "g": "gold6", "w": "stone4", "b": "cyan3"})
    cv.stamp(28, y0 - 12, ["KKKKKKK"], {"K": "ink0"})
    cv.stamp(37, y0 - 3, ["..K...", ".KsK..", "KKKKKK", ".KwwK."], {"K": "ink0", "s": "stone4", "w": "cyan2"})   # SOLD-style boat stamp
    vk.finish(cv)
    return cv


# ============================================================================ kombucha-loft (tan)
def kombucha(mild=False) -> Canvas:
    """Exposed-brick loft with Edison bulbs. Gags: the pivot whiteboard (app > heart > dog > ?), the SCOBY
    jar wearing a co-founder lanyard, the PIVOT neon, kombucha on tap."""
    cv = Canvas(VW, VH, "ink0")
    vk.blocks(cv, 0, 0, VW, WALL_FLOOR, "tan1", "tan0", "tan2", bw=6, bh=3, seed=12)
    cv.rect(0, 0, VW, 2, "ink1"); cv.hline(0, 2, VW, "gold1")
    for x in range(6, VW, 22):                                                                # steel beams
        cv.rect(x, 0, 3, 4, "ink2"); cv.hline(x, 0, 3, "ink3")
    vk.skirting(cv, "tan0")
    vk.floor(cv, "gold2", "gold1")
    for y in range(WALL_FLOOR + 2, VH, 3):
        cv.hline(0, y, VW, "gold1") if y % 6 == 0 else None
    for bx in (8, 30, 52):                                                                    # Edison bulbs
        vk.lamp(cv, bx, 5, drop=1, rx=10, ry=6)
    # PIVOT neon (the room's hero neon)
    def neon_sign():
        cv.rect(32, 9, 27, 9, "ink0")
        cv.neon(Canvas.glyph_pts("PIVOT", 35, 11, "F5P", 1), "neon6", "neon2", None, radius=1)
    vk.label(cv, neon_sign)
    # pivot whiteboard
    vk.paper(cv, 2, 10, 28, 14, "stone3", "ink0", None, "stone2")
    cv.stamp(4, 12, ["KKK", "KcK", "KcK", "KKK"], {"K": "ink2", "c": "cyan2"})                 # app
    cv.stamp(8, 13, ["K.", "KK", "K."], {"K": "ink3"})
    cv.stamp(11, 12, ["n.n", "nnn", ".n."], {"n": "coral2"})                                 # dating
    cv.stamp(15, 13, ["K.", "KK", "K."], {"K": "ink3"})
    cv.stamp(18, 12, ["K.K.", "KKKK", ".KK."], {"K": "gold2"})                               # dog
    cv.stamp(23, 13, ["K.", "KK", "K."], {"K": "ink3"})
    cv.stamp(26, 11, ["KK.", "..K", ".K.", "...", ".K."], {"K": "coral1"})
    cv.hline(4, 20, 22, "ink3"); cv.hline(4, 22, 14, "ink3")
    # counter with the kombucha taps + the SCOBY jar in its lanyard (hero)
    x0, y0, x1, y1 = vk.box(cv, -170, vk.X_at(62, 0), 0, 32, 0, 24, "gold2", "gold4", None, lit="gold5", shade="gold1")
    for x in range(x0 + 2, x1, 5):
        cv.vline(x, y0 + 2, y1 - y0 - 2, "gold1")
    for k, tx in enumerate((44, 49, 54)):
        cv.rect(tx, y0 - 6, 3, 6, "ink0"); cv.rect(tx + 1, y0 - 5, 1, 4, "stone2"); cv.px(tx + 1, y0 - 6, ("neon4", "green2", "gold6")[k])
    cv.stamp(21, y0 - 13, [
        "..KKKKKKK..",
        ".KsssssssK.",
        "..KKKKKKK..",
        ".KcyyyyycK.",
        "KcyyyyyyycK",
        "KcygggggycK",
        "KcyggGggycK",
        "KcyyyWyyycK",
        "KcyyKwKyycK",
        "KcyyKKKyycK",
        "KcyyyyyyycK",
        ".KKKKKKKKK.",
    ], {"K": "ink0", "s": "stone2", "c": "cyan2", "y": "gold6", "g": "gold3", "G": "gold4", "W": "green2", "w": "stone4"})
    cv.line(22, y0 - 10, 26, y0 - 5, "green2"); cv.line(30, y0 - 10, 26, y0 - 5, "green2")
    # plant in a pot
    cv.stamp(34, y0 - 9, ["..g.g..", ".gGgGg.", "gGgggGg", ".gggGg.", "..KKK..", ".KtttK.", ".KtttK.", "..KKK.."],
             {"g": "green1", "G": "green2", "K": "ink0", "t": "tan3"})
    vk.finish(cv)
    return cv


# ============================================================================ swole-gym (cyan)
def swole(mild=False) -> Canvas:
    """Red gym wall around a full mirror wall. Gags: the NO SELFIES sign stuck on the mirror; the treadmill used
    as a coat rack with its OUT OF ORDER note dated JAN; a dumbbell rack missing every light weight."""
    cv = Canvas(VW, VH, "ink0")
    vk.wall(cv, "coral0", ("ink1", "ink0"))
    # mirror wall: cyan panels, diagonal sheen, a reflection of the room's lamps
    cv.rect(16, 4, VW - 16, WALL_FLOOR - 4, "cyan1")
    for x in range(16, VW, 15):
        cv.vline(x, 4, WALL_FLOOR - 4, "ink1"); cv.vline(x + 1, 4, WALL_FLOOR - 4, "cyan2")
    for k in range(4):
        sx = 22 + 26 * k
        cv.line(sx, 26, sx + 10, 6, "cyan2"); cv.line(sx + 2, 26, sx + 12, 6, "cyan3"); cv.line(sx + 3, 26, sx + 13, 6, "cyan2")
    cv.hline(16, 4, VW - 16, "stone2"); cv.hline(16, WALL_FLOOR - 2, VW - 16, "stone1")
    # the reflection: a dim mirror-image of the rack
    for x in range(22, 52, 6):
        cv.rect(x, 22, 3, 3, "cyan0")
    vk.skirting(cv, "ink1", "coral1")
    vk.floor(cv, "ink1", "ink2")
    for (lx) in (30, 82):
        vk.tube(cv, lx - 10, 2, 20, "cyan")
    # NO SELFIES sign on the mirror
    vk.paper(cv, 30, 7, 15, 12, "stone4", "ink0", None, "stone2")
    cv.ellipse(37.5, 13, 5, 5, "coral2"); cv.ellipse(37.5, 13, 3.6, 3.6, "stone4")
    cv.rect(36, 10, 3, 6, "ink1"); cv.px(37, 11, "cyan3")
    cv.line(34, 10, 41, 16, "coral2"); cv.line(35, 10, 41, 15, "coral2")
    # treadmill-turned-coat-rack (left, against the red wall): console, uprights, deck, a jacket hung on it
    cv.rect(1, 10, 14, 3, "ink0"); cv.rect(2, 11, 12, 1, "stone2"); cv.px(7, 11, "coral3")
    cv.rect(1, 13, 2, 16, "ink0"); cv.rect(13, 13, 2, 16, "ink0"); cv.vline(2, 13, 16, "stone1"); cv.vline(14, 13, 16, "stone1")
    cv.stamp(4, 12, [
        "..KKKK..",
        ".KhKKhK.",
        "KhhhhhhK",
        "KhhhhhhK",
        "KhKhhKhK",
        "KhKhhKhK",
        "KhKhhKhK",
        "KK.KK.KK",
    ], {"K": "ink0", "h": "gold3"})
    cv.stamp(0, 28, ["KKKKKKKKKKKKKKKKKK", "KssssssssssssssssK", ".KKKKKKKKKKKKKKKK."], {"K": "ink0", "s": "stone1"})
    vk.paper(cv, 1, 20, 14, 7, "gold7", "ink0", None, "gold6")
    vk.text(cv, "JAN", 2, 21, "ink1", None)
    for (x, y) in ((0, 9), (15, 9), (14, 20)):
        cv.px(x, y, "stone2")                                                                      # cobweb wisps
    # dumbbell rack (hero) on the stage, heavy ones only
    x0, y0, x1, y1 = vk.box(cv, vk.X_at(18, 0), vk.X_at(62, 0), 0, 22, 0, 20, "ink2", "ink3", None, lit="ink4", shade="ink1")
    for k, bx in enumerate((22, 31, 40, 49)):
        if k == 0:
            continue
        cv.stamp(bx, y0 - 4, ["KK...KK", "KcKKKcK", "KcwwwcK", "KcKKKcK", "KK...KK"], {"K": "ink0", "c": "coral1", "w": "stone2"})
    cv.rect(22, y0 - 1, 7, 1, "ink1")                                                              # gap where the light ones were
    # protein tub on the floor
    cv.stamp(7, 35, [".KKKKK.", "KwwwwwK", "KcccccK", "KcwwwcK", "KcccccK", ".KKKKK."], {"K": "ink0", "w": "stone4", "c": "tan3"})
    vk.finish(cv)
    return cv


# ============================================================================ club-velvet-hangover (ink)
def club(mild=False) -> Canvas:
    """The club at window size, after the room plate: plum brick, the REGRETS neon with its dead NO, the back
    bar, the velvet rope tied to nothing, and FEELINGS: A WORKBOOK under Brad's stool."""
    cv = Canvas(VW, VH, "ink0")
    vk.blocks(cv, 0, 0, VW, WALL_FLOOR, "ink2", "ink1", "ink3", bw=6, bh=3, seed=31)
    cv.rect(0, 0, VW, 2, "ink0")
    vk.skirting(cv, "ink1", "neon1")
    vk.floor(cv, "ink1", "ink2")
    # back bar shelves with bottles
    cv.rect(0, 13, 40, 14, "gold1"); cv.hline(0, 13, 40, "gold2")
    for sy in (19, 26):
        cv.hline(0, sy, 40, "gold4"); cv.hline(0, sy + 1, 40, "gold1")
    for k, x in enumerate(range(1, 39, 3)):
        for sy in (19, 26):
            c = ("green1", "coral1", "gold5", "cyan2", "neon2", "stone2")[(k + sy) % 6]
            h = 3 + (k * 7 + sy) % 3
            cv.rect(x, sy - h, 2, h, c); cv.px(x, sy - h - 1, "ink0"); cv.px(x, sy - h, ak_shift(c, 2))
    # NO REGRETS neon, the NO dead
    def no_regrets():
        cv.neon(Canvas.glyph_pts("REGRETS", 15, 4, "F5P", 1), "neon6", "neon2", "neon", radius=2)
        cv.rect(1, 3, 10, 7, "ink0")
        cv.neon(Canvas.glyph_pts("NO", 2, 4, "F5P", 1), "stone1", None, "neon", dead=True)
    vk.label(cv, no_regrets)
    # disco ball
    cv.vline(52, 0, 4, "ink0")
    cv.ellipse(52, 7, 3.5, 3.5, "ink0"); cv.ellipse(52, 7, 2.6, 2.6, "stone2")
    for (x, y, c) in ((51, 6, "stone4"), (53, 7, "stone1"), (52, 8, "cyan4"), (51, 8, "neon5")):
        cv.px(x, y, c)
    for (x, y, c) in ((44, 12, "neon5"), (58, 15, "cyan4"), (47, 20, "cyan4"), (60, 6, "neon5")):
        cv.px(x, y, c)
    # bar counter in front
    x0, y0, x1, y1 = vk.box(cv, -170, vk.X_at(40, 0), 0, 30, 0, 22, "neon0", "gold4", None, lit="gold6", shade="ink1")
    for y in range(y0 + 2, y1, 3):
        cv.hline(x0, y, x1 - x0, "neon1")
    cv.stamp(10, y0 - 6, ["KKKKK", "KcccK", ".KcK.", "..K..", "..K..", ".KKK."], {"K": "ink0", "c": "cyan3"})   # cocktail
    cv.stamp(20, y0 - 7, ["KKKKKKK", "KwwwwwK", "KwKKKwK", "KwwwwwK", "KKKKKKK"], {"K": "ink0", "w": "stone3"})  # RENT jar
    cv.rect(22, y0 - 5, 3, 1, "green1")
    # the velvet rope: a brass post, the rope slumped to the floor, attached to nothing
    cv.stamp(46, 28, [".KK.", "KggK", "KggK", ".Kg.", ".Kg.", ".Kg.", ".Kg.", ".Kg.", ".Kg.", ".Kg.", "KggK", "KKKK"],
             {"K": "ink0", "g": "gold6"})
    cv.line(49, 30, 53, 36, "coral1"); cv.line(53, 36, 56, 40, "coral1"); cv.hline(56, 40, 6, "coral1"); cv.px(62, 40, "coral2")
    cv.line(49, 31, 53, 37, "coral0")
    # FEELINGS: A WORKBOOK, dog-eared on the floor by the stool
    cv.stamp(56, 42, ["KKKKKKK", "KnnnnnK", "KnWnnnK", "KKKKKKK"], {"K": "ink0", "n": "neon3", "W": "stone4"})
    vk.finish(cv)
    return cv


# ============================================================================ content-house (neon, pastel)
def content(mild=False) -> Canvas:
    """Millennial-pink set wall. Gags: the content schedule whiteboard (FIGHT / SORRY / MERCH), a houseplant
    with its own ring light and a verified tick, the real mould creeping in from the corner, the LIVE sign."""
    cv = Canvas(VW, VH, "ink0")
    vk.wall(cv, "neon5", ("neon2", "ink1"))
    for y in range(6, WALL_FLOOR, 6):
        for x in range((y // 6) % 2 * 5, VW, 10):
            cv.px(x, y, "neon6")
    vk.skirting(cv, "stone3", "stone4")
    vk.floor(cv, "stone2", "stone1")
    cv.ellipse(30, 42, 22, 5, "neon4"); cv.ellipse(30, 42, 20, 4, "neon5")                    # fluffy rug
    # mould creeping in from the top-left corner (the real part)
    for (x, y) in ((0, 3), (3, 3), (1, 6), (6, 4), (2, 9), (5, 8), (9, 3), (0, 12)):
        cv.stamp(x, y, ["gg", "gk"], {"g": "green0", "k": "ink2"})
    # LIVE sign
    def live():
        cv.rect(12, 3, 25, 9, "ink0"); cv.rect(13, 4, 23, 7, "coral1"); cv.hline(13, 4, 23, "coral2")
        cv.rect(14, 6, 2, 2, "stone4")
        vk.text(cv, "LIVE", 18, 5, "stone4", None)
    vk.label(cv, live)
    # the schedule whiteboard, propped against the wall
    vk.paper(cv, 2, 14, 27, 19, "stone4", "ink0", None, "stone3")
    for k, (word, col) in enumerate((("FIGHT", "coral1"), ("SORRY", "cyan1"), ("MERCH", "green0"))):
        vk.text(cv, word, 6, 15 + 6 * k, col, None)
        cv.rect(3, 16 + 6 * k, 1, 2, "ink2")
    # the big ring light (hero)
    cv.pool(46, 15, 14, 12, None, 1, core=0.2)
    cv.ellipse(46, 14, 9, 9, "ink0"); cv.ellipse(46, 14, 8, 8, "stone4"); cv.ellipse(46, 14, 6, 6, "neon5")
    cv.vline(46, 23, 15, "ink0"); cv.vline(47, 23, 15, "stone2")
    cv.line(46, 38, 42, 42, "ink0"); cv.line(47, 38, 51, 42, "ink0")
    # the houseplant with its own ring light and a verified tick
    cv.stamp(30, 26, [
        "...KKKKK...",
        "..KW...WK..",
        ".KW.g.g.WK.",
        ".KWgGgGgWK.",
        ".KW.ggg.WK.",
        "..KWgGgWK..",
        "...KKKKK...",
        "....KtK....",
        "...KtttK...",
        "...KtttK...",
        "....KKK....",
    ], {"K": "ink0", "W": "stone4", "g": "green1", "G": "green2", "t": "tan3"})
    cv.stamp(37, 24, [".KKKK.", "KccWcK", "KcWccK", ".KKKK."],
             {"K": "ink0", "c": "cyan3", "W": "stone4"})
    vk.finish(cv)
    return cv


VIGNETTES = {
    "moms-basement": moms_basement,
    "megamart": megamart,
    "pawn-and-prosper": pawn,
    "crypto-kiosk": crypto,
    "bank-of-mild-regret": refine_bank.room,
    "polytechnic": polytechnic,
    "gig-o-matic-hq": gig,
    "the-blocks": blocks,
    "rent-a-hovel": hovel,
    "kombucha-loft": kombucha,
    "swole-gym": swole,
    "club-velvet-hangover": club,
    "content-house": content,
} | refine_rooms.ROOMS
MILD = {"moms-basement": "heart boxers on the washing line become a pair of socks"}


def build(ids=None):
    for lid, fn in VIGNETTES.items():
        if ids and lid not in ids:
            continue
        out = ROOT / "art/locations" / lid
        out.mkdir(parents=True, exist_ok=True)
        fn().save(out / "vignette.png")
        upscale(out / "vignette.png", 6, out / "vignette@6x.png")
        if lid in MILD:
            fn(mild=True).save(out / "vignette-mild.png")
            (out / "variants.json").write_text(json.dumps({
                "vignette.png": {"mild": "vignette-mild.png", "note": MILD[lid]}}, indent=1) + "\n")
        print("vignette", lid)


if __name__ == "__main__":
    build(sys.argv[1:] or None)
