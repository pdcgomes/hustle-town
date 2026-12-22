#!/usr/bin/env python3
"""board_shops.py: the other nine painted buildings (PixelLab sprites in docs/art/explorations/map/raw/), trimmed to their plots, with our
signs on and one small sign of life each. board_lot.on() puts them on both maps. Coordinates are on the trimmed sprite.
"""
from __future__ import annotations

import archkit as ak
import board_paint as bp
import board_v2b as v
from board_paint import STATE, drop, put, solid, spr
from scene import Canvas, ci

# event -> (frames beyond rest, running order, ms per step). Long rests: about one second of life in eight, never all at once.
EVENTS = {
    "bunker-hatch": (2, [0] * 63 + [1] * 2 + [2] * 5 + [1] * 2, 330),
    "mega-tube": (1, [0] * 149 + [1, 0, 1, 1, 0, 0, 1], 110),
    "pawn-upstairs": (2, [0] * 17 + [1] * 3 + [2] * 2, 1900),
    "poly-class": (2, [0] * 13 + [1] * 4 + [2] * 3, 2300),
    "gig-cleaner": (3, [0] * 11 + [1] * 2 + [2] * 2 + [3] * 2, 2700),
    "hovel-bulb": (1, [0] * 171 + [1, 1, 0, 1, 0, 0, 0, 1], 100),
    "kombucha-lights": (3, [0] * 47 + [1, 2, 3, 1, 2, 3], 420),
    "swole-lifter": (2, [0] * 61 + [1, 1, 2, 2, 1, 1, 2, 2, 1], 430),
    "content-flash": (1, [0] * 113 + [1, 0, 1], 130),
}
DOORS = {1: 28, 3: 24, 9: 20, 10: 33, 11: 20}      # where the painted door is, from the facade's left edge


def board(s, x, y, w, base, lit, dark):
    """A plain sign board, seven rows: five for the letters and one of air above and below."""
    s.rect(x, y, w, 7, base); s.hline(x, y, w, lit); s.hline(x, y + 6, w, dark)


def p_bunker(cv, b, mild=False):
    s = solid(spr("bunker_1"))
    s.hline(1, 15, 38, "ink0")
    board(s, 2, 16, 34, "gold6", "gold7", "gold4")
    s.text_c("BUNKER", 19, 17, "ink1", None)
    e = STATE.get("bunker-hatch", 0)                # the fryer lights up; a paper hat goes by
    if e:
        s.rect(7, 28, 8, 4, "gold4"); s.hline(7, 31, 8, "gold6")
        if e == 2:
            s.rect(10, 29, 3, 3, "ink1"); s.hline(10, 28, 3, "stone4")
    x, _ = put(cv, b, s)
    v.spill(cv, x + 28, b["g"], 5)


def p_megamart(cv, b, mild=False):
    s = drop(solid(spr("megamart_2")), 1, 56, 6)
    h, w = s.b.shape
    s.rect(2, 2, 28, 9, "ink0"); board(s, 3, 3, 26, "gold6", "gold7", "gold4")
    s.text_c("25 HRS", 16, 4, "ink1", None)
    s.text_c("MEGAMART", w // 2, 13, "stone4", None)
    s.px(5, 15, "gold7"); s.px(w - 6, 15, "gold7")
    if STATE.get("mega-tube", 0):
        s.swap(5, 22, 18, 5, {"cyan3": "cyan1", "cyan2": "cyan0", "green3": "cyan2", "cyan5": "cyan2"})
    s.rect(w - 22, 28, 21, 9, "ink0"); board(s, w - 21, 29, 19, "gold6", "gold7", "gold4")
    s.text_c("-50%", w - 12, 30, "ink1", None)
    x, _ = put(cv, b, s)
    v.spill(cv, x + 33, b["g"], 9)


def p_pawn(cv, b, mild=False):
    s = drop(solid(spr("pawn_1")), 1, 1, 2)
    h, w = s.b.shape
    e = STATE.get("pawn-upstairs", 0)
    if e:
        x = 4 if e == 1 else 13
        s.swap(x, 9, 4, 4, {"gold6": "cyan1", "gold7": "cyan2", "gold8": "cyan2"})
    board(s, 2, 17, w - 4, "green0", "green1", "ink1")
    s.text_c("PAWN", w // 2, 18, "gold7", None)
    x, y = put(cv, b, s)
    if v.W == 384:                                  # the kiosk stands too close on the phone map
        bx, by = x + w, y + 9                           # three gold balls on a bracket
        cv.hline(bx, by, 5, "ink0"); cv.vline(bx + 4, by, 3, "ink0")
        for dx, dy in ((4, 4), (2, 7), (6, 7)):
            cv.ellipse(bx + dx + .5, by + dy + .5, 1.8, 1.8, "ink0")
        for dx, dy in ((4, 4), (2, 7), (6, 7)):
            cv.ellipse(bx + dx + .5, by + dy + .5, 1.1, 1.1, "gold6"); cv.px(bx + dx, by + dy, "gold7")
    v.spill(cv, x + 24, b["g"], 4)


def p_poly(cv, b, mild=False):
    s = solid(spr("poly_1"))
    e = STATE.get("poly-class", 0)
    if e:
        for wx in (5,) if e == 1 else (5, 11):
            s.swap(wx, 15, 4, 5, {k: "cyan1" for k in ("gold5", "gold6", "gold7", "gold8", "tan3", "tan4", "tan5", "stone3")})
    board(s, 0, 21, 33, "ink2", "ink4", "ink1")
    s.text_c("POLYTECH", 16, 22, "stone4", None)
    x, _ = put(cv, b, s)
    v.spill(cv, x + 8, b["g"], 5)


def p_gig(cv, b, mild=False):
    s = solid(spr("gig_2"))
    h, w = s.b.shape
    e = STATE.get("gig-cleaner", 0)                 # the cleaner's light goes from floor to floor
    warm = {k: "cyan1" for k in ("tan2", "tan3", "tan4", "tan5", "gold5", "gold6", "stone3", "stone0", "brad4", "skin1", "skin2", "gold3", "gold4")}
    for k, (wx, wy, ww) in enumerate(((23, 11, 7), (7, 17, 7), (23, 23, 7))):
        if e == k + 1:
            s.swap(wx, wy, ww, 4, warm)
    x, y = put(cv, b, s)
    sy = y + 28
    cv.rect(b["x0"], sy, b["x1"] - b["x0"] + 1, 7, "neon3"); cv.hline(b["x0"], sy, b["x1"] - b["x0"] + 1, "neon4")
    cv.hline(b["x0"], sy + 6, b["x1"] - b["x0"] + 1, "neon2")
    tx = b["x0"] + 1
    for part in ("GIG", None, "O", None, "MAT"):    # two-pixel hyphens, so the name fits its own building
        if part:
            tx = cv.text(part, tx, sy + 1, "stone4", None)
        else:
            cv.hline(tx, sy + 3, 2, "stone4"); tx += 3
    v.bq.rain_q(cv, x + 19, y - 4, y + 8)           # its own weather
    v.spill(cv, x + 8, b["g"], 5, "cyan"); v.spill(cv, x + 24, b["g"], 8)


def p_hovel(cv, b, mild=False):
    s = drop(solid(spr("hovel_2")), 1, 15, 4)
    h, w = s.b.shape
    board(s, 2, 12, w - 4, "stone3", "stone4", "stone1")
    s.text_c("HOVELS", w // 2, 13, "ink1", None)
    if STATE.get("hovel-bulb", 0):
        s.rect(6, 21, 7, 6, "gold1")
    x, y = put(cv, b, s)
    bx, by = v.SPEC[9].get("sign_x", b["x1"] - 10), max(v.WIN[1] + v.WIN[3], y - 5)     # TO LET, and somebody's improvement
    cv.vline(bx + 13, by + 7, 4, "gold1"); cv.vline(bx + 14, by + 7, 4, "gold2")
    ak.panel(cv, bx, by, 29, 7, ("stone2", "stone3", "stone4"))
    e = cv.text("TO", bx + 2, by + 1, "coral1", None)
    e = cv.text("I", e + 1, by + 1, "cyan2", None)
    cv.text("LET", e + 1, by + 1, "coral1", None)
    v.spill(cv, x + 22, b["g"], 4)


def p_kombucha(cv, b, mild=False):
    s = drop(solid(spr("kombucha_1")), 1, 28, 4)
    h, w = s.b.shape
    e = STATE.get("kombucha-lights", 0)
    for k, x in enumerate(range(3, w - 2, 4)):
        s.px(x, 11, ("gold7", "neon4", "cyan4")[k % 3] if not e or k % 3 != e - 1 else "ink3")
    board(s, 5, 12, w - 10, "green2", "green3", "green1")
    s.text_c("KOMBUCHA", w // 2, 13, "ink1", None)
    x, _ = put(cv, b, s)
    v.spill(cv, x + 33, b["g"], 5); v.spill(cv, x + 15, b["g"], 8)


def p_swole(cv, b, mild=False):
    s = drop(solid(spr("swole_1")), 1, 31, 2)
    h, w = s.b.shape
    board(s, 7, 13, 26, "ink1", "ink3", "ink0")
    s.text_c("SWOLE", w // 2, 14, "tan5", None)
    e = STATE.get("swole-lifter", 0)                # one more rep
    if e:
        a = 23 if e == 1 else 21
        s.rect(29, 23, 2, 4, "ink1"); s.px(29, 22, "ink1"); s.hline(26, a + 1, 8, "ink1")
        s.vline(26, a, 3, "ink0"); s.vline(33, a, 3, "ink0")
    x, _ = put(cv, b, s)
    g, sx = b["g"], x + w + 1                       # the tub of protein
    cv.rect(sx, g - 9, 7, 9, "ink0"); cv.rect(sx + 1, g - 8, 5, 8, "stone3"); cv.rect(sx + 1, g - 4, 5, 4, "tan3")
    cv.ellipse(sx + 3.5, g - 9, 2.6, 0.9, "neon3"); cv.vline(sx + 1, g - 8, 8, "stone4")
    v.spill(cv, x + 20, g, 5)


def p_content(cv, b, mild=False):
    s = solid(spr("content_1"))
    s.b[29:, :4] = -1; s.b[27:, 36:] = -1           # the painted hedge goes: it is a car park now
    s.rect(34, 27, 4, 10, "ink4"); s.vline(38, 16, 21, "ink0"); s.hline(35, 36, 4, "ink0")
    c = Canvas(37, s.b.shape[0], None); c.b[:] = s.b[:, 2:39]; s = c
    board(s, 0, 16, 37, "neon3", "neon4", "neon2")
    s.text_c("CONTENT", 18, 17, "stone4", None)
    if STATE.get("content-flash", 0):
        s.swap(5, 25, 15, 9, {k: "stone4" for k in ("tan3", "tan4", "tan5", "gold5", "gold6")})
    x, y = put(cv, b, s)
    ak.panel(cv, x + 1, y - 3, 25, 7, ("coral0", "coral1", "coral2"))
    cv.rect(x + 3, y - 1, 2, 2, "stone4"); cv.text("LIVE", x + 7, y - 2, "stone4", None)
    v.spill(cv, x + 27, b["g"], 6)
    for bx, by in ((x + 3, b["g"] + 1), (x + 8, b["g"] + 1), (x + 5, b["g"] - 3)):
        v.box_prop(cv, bx - 2, by - 2, 4, 2, 3, "gold6", "gold5")


def on():
    for ring, dx in DOORS.items():
        v.SPEC[ring]["door"] = v.SPEC[ring]["x0"] + dx
    for name, fn in (("burger-bunker", p_bunker), ("megamart", p_megamart), ("pawn-and-prosper", p_pawn), ("polytechnic", p_poly),
                     ("gig-o-matic-hq", p_gig), ("rent-a-hovel", p_hovel), ("kombucha-loft", p_kombucha), ("swole-gym", p_swole),
                     ("content-house", p_content)):
        v.PAINTERS[name] = fn
