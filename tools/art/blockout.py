#!/usr/bin/env python3
"""blockout.py: greybox perspective blockouts generated from the camera bible.

docs/art/art-direction.md, "Camera and perspective", is the spec; the constants below are that spec in
code. The blockouts lock geometry (camera, horizon, footprints, rooflines, sign bands, stops, UI zones),
so a generator only renders surface and detail on top of them.

  python3 tools/art/blockout.py            # everything into art/reset/
  python3 tools/art/blockout.py board      # board layouts A/B/C (+ colour block for the chosen one)
  python3 tools/art/blockout.py room       # burger-bunker room camera blockout
  python3 tools/art/blockout.py q          # board layout Q (ring in the board-map 3/4 projection)

Outputs per subject (art/reset/):
  <name>-grey.png         native 384x216 greybox, no text (generator init image)
  <name>-guides@3x.png    3x review copy with horizon/VP, ring path, stop numbers, sign text, UI zones
  board-<k>-colour.png    flat colour block on the master palette (init image with colour identity)
  board-<k>-stops.json    stop points in ring order (token foot point), same schema as art/town/stops.json
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fonts  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/reset"
PAL = json.loads((ROOT / "docs/art/palette.json").read_text())["ramps"]
W, H = 384, 216
HUD_H = 11                      # y 0-10
BAND = (158, 214)               # dialogue / planning band, shared by rooms and board option A


def P(name: str) -> tuple[int, int, int]:
    """'gold6' -> RGB from the master palette."""
    r = name.rstrip("0123456789")
    h = PAL[r][int(name[len(r):])]
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def G(v: int) -> tuple[int, int, int]:
    return (v, v, v)


# ------------------------------------------------------------------------------------------ text
def text(img: Image.Image, s: str, x: int, y: int, col, font: str = "F5", shadow=(0, 0, 0), sp: int = 1) -> int:
    px = img.load()
    cx = x
    for ch in s:
        g = fonts.glyph(font, ch)
        for c, d in ((shadow, 1), (col, 0)):
            if c is None:
                continue
            for j, row in enumerate(g):
                for i, b in enumerate(row):
                    X, Y = cx + i + d, y + j + d
                    if b == "#" and 0 <= X < img.width and 0 <= Y < img.height:
                        px[X, Y] = c
        cx += len(g[0]) + sp
    return cx


def text_c(img, s, cx, y, col, font="F5", shadow=(0, 0, 0)):
    return text(img, s, cx - fonts.text_width(s, font, 1) // 2, y, col, font, shadow)


# ================================================================================ ROOM CAMERA
# One-point "stage" camera for every interior. World units are stage pixels: 1 unit = 1 px on the
# stage plane (z = 0), where characters stand. X right (0 = screen centre), Y up (0 = floor), Z depth.
CAM = {
    "vp_x": 192,        # vanishing point x (screen centre)
    "horizon": 88,      # horizon / eye line y
    "stage": 156,       # stage line: floor at z = 0, character feet (y 148-160 band)
    "focal": 288,       # D: s(z) = D / (D + z)
    "back_z": 256,      # back wall depth -> floor line y 124, scale 0.53
    "ceiling": 200,     # ceiling height in stage px -> back wall top y 18
}
CAM_H = CAM["stage"] - CAM["horizon"]   # camera height above the floor = 68 stage px


def s_of(z: float) -> float:
    return CAM["focal"] / (CAM["focal"] + z)


def proj(X: float, Y: float, Z: float) -> tuple[float, float]:
    s = s_of(Z)
    return CAM["vp_x"] + X * s, CAM["horizon"] + (CAM_H - Y) * s


# flat greybox values: key light from the upper left (bible: Light)
SHADE = {"top": 196, "front": 150, "lside": 172, "rside": 104, "under": 78}


def box(d: ImageDraw.ImageDraw, X0, X1, Y0, Y1, Z0, Z1, tone: int = 0, outline=None):
    """Axis-aligned box; faces visible from the camera, flat shaded. tone shifts all faces."""
    def poly(pts, v):
        d.polygon([tuple(round(c) for c in proj(*p)) for p in pts], fill=G(max(0, min(255, v + tone))),
                  outline=outline)
    if Y1 < CAM_H:   # top visible (below the eye)
        poly([(X0, Y1, Z0), (X1, Y1, Z0), (X1, Y1, Z1), (X0, Y1, Z1)], SHADE["top"])
    if Y0 > CAM_H:   # underside visible (above the eye)
        poly([(X0, Y0, Z0), (X1, Y0, Z0), (X1, Y0, Z1), (X0, Y0, Z1)], SHADE["under"])
    if X1 < 0:       # right-hand face visible (object left of the VP)
        poly([(X1, Y0, Z0), (X1, Y1, Z0), (X1, Y1, Z1), (X1, Y0, Z1)], SHADE["rside"])
    if X0 > 0:       # left-hand face visible (object right of the VP)
        poly([(X0, Y0, Z0), (X0, Y1, Z0), (X0, Y1, Z1), (X0, Y0, Z1)], SHADE["lside"])
    poly([(X0, Y0, Z0), (X1, Y0, Z0), (X1, Y1, Z0), (X0, Y1, Z0)], SHADE["front"])


def wall_rect(d, X0, X1, Y0, Y1, v, z=None):
    """Flat panel on the back wall (sign, board, door)."""
    z = CAM["back_z"] - 1 if z is None else z
    a, b = proj(X0, Y1, z), proj(X1, Y0, z)
    d.rectangle([round(a[0]), round(a[1]), round(b[0]) - 1, round(b[1]) - 1], fill=G(v))
    return a, b


def room_bunker():
    """Burger Bunker on the stage camera. Returns (grey image, guide labels)."""
    img = Image.new("RGB", (W, H), G(60))
    d = ImageDraw.Draw(img)
    zb, hc = CAM["back_z"], CAM["ceiling"]
    sb = s_of(zb)
    yb = proj(0, 0, zb)[1]
    yt = proj(0, hc, zb)[1]
    # ceiling (receding plane), back wall (frontal), floor (receding plane, foreground to frame bottom)
    d.rectangle([0, 0, W, round(yt)], fill=G(52))
    d.rectangle([0, round(yt), W, round(yb) - 1], fill=G(118))
    d.rectangle([0, round(yb), W, H], fill=G(88))
    # floor tiles: orthogonals (constant X) converge on the VP, transversals (constant Z) are horizontal
    zmin = -CAM["focal"] * (1 - CAM_H / (H - CAM["horizon"]))   # depth at the frame bottom
    for X in range(-32 * 30, 32 * 31, 32):
        d.line([proj(X, 0, zmin), proj(X, 0, zb)], fill=G(76))
    z = zb
    while z > zmin:
        y = round(proj(0, 0, z)[1])
        d.line([(0, y), (W, y)], fill=G(76))
        z -= 32
    # back-wall dado band and ceiling pipes (boxes along X: undersides show, they are above the eye)
    a, _ = wall_rect(d, -400, 400, 0, 40, 104)
    box(d, -420, 420, 168, 178, zb - 24, zb - 10, -10)
    box(d, -420, 420, 184, 190, zb - 60, zb - 50, -20)
    # menu boards (3), grease-fire sign, employee of the month, drive-thru hatch, walk-in door
    for X in (-104, -20, 64):
        wall_rect(d, X - 38, X + 38, 118, 160, 210)
        wall_rect(d, X - 34, X + 34, 122, 156, 70)
    wall_rect(d, -330, -190, 110, 170, 210)
    wall_rect(d, 150, 210, 96, 160, 196)
    wall_rect(d, -320, -200, 54, 84, 70)
    wall_rect(d, 238, 330, 0, 140, 66)
    wall_rect(d, 242, 326, 4, 136, 92)
    # back counter with fryer, grill, soda machine (against the back wall)
    box(d, -230, 210, 0, 36, zb - 36, zb - 2, -6)
    box(d, -200, -130, 36, 66, zb - 34, zb - 6, -14)    # fryer
    box(d, -110, -30, 36, 56, zb - 32, zb - 6, -24)     # grill
    box(d, 120, 170, 36, 96, zb - 30, zb - 4, 6)       # soda machine
    # heat lamp shelf (projecting shelf above eye -> underside)
    box(d, -10, 100, 82, 86, zb - 40, zb - 2, 0)
    # hanging lamps (boxes above the eye)
    for X in (-240, -80, 80, 240):
        d.line([proj(X, hc, 120), proj(X, 150, 120)], fill=G(40))
        box(d, X - 10, X + 10, 142, 150, 110, 130, 10)
    # service counter on the stage line (keeper stands behind it at stage scale)
    box(d, 30, 230, 0, 34, 0, 24, 0)
    box(d, 44, 80, 34, 48, 6, 18, 20)      # register
    box(d, 150, 190, 34, 42, 8, 18, 30)    # tray of burgers
    # sandbag walls (bunker!) left and right, in front of the stage line
    box(d, -330, -160, 0, 22, -40, -10, -30)
    box(d, 200, 330, 0, 22, -40, -10, -30)
    # wet-floor cone on the stage line, right of centre
    box(d, -60, -48, 0, 26, 0, 10, 40)
    return img


def room_colour(grey: Image.Image) -> Image.Image:
    """Value-locked colour block for generator inits: greybox values mapped onto the room's dominant
    ramp (bunker: stone, with ink darks), so the init carries colour without adding geometry."""
    ramp = ["ink1", "ink2", "ink3", "ink4", "ink5", "stone0", "stone1", "stone2", "stone3"]
    lut = [P(c) for c in ramp]
    src = grey.convert("L")
    out = Image.new("RGB", grey.size)
    o, s = out.load(), src.load()
    for y in range(grey.height):
        for x in range(grey.width):
            v = s[x, y]
            k = min(len(lut) - 1, v * len(lut) // 232)
            o[x, y] = lut[k]
            if 60 <= v <= 72 and 120 <= x <= 250 and 35 <= y <= 64:   # menu-board screens glow green
                o[x, y] = P("green0")
    return out


def guides_room(img: Image.Image, name: str) -> Image.Image:
    k = 3
    big = img.resize((W * k, H * k), Image.NEAREST)
    d = ImageDraw.Draw(big)
    vx, hy, st = CAM["vp_x"] * k, CAM["horizon"] * k, CAM["stage"] * k
    cyan, mag, gold = P("cyan4"), P("neon4"), P("gold6")
    d.line([(0, hy), (W * k, hy)], fill=cyan, width=1)
    d.ellipse([vx - 5, hy - 5, vx + 5, hy + 5], outline=cyan, width=2)
    for X in (-192 * 3, 192 * 3):           # a few orthogonals to the VP
        for Y in (0, CAM["ceiling"]):
            a = proj(X, Y, -150)
            d.line([(a[0] * k, a[1] * k), (vx, hy)], fill=cyan, width=1)
    d.line([(0, st), (W * k, st)], fill=mag, width=2)
    yb = proj(0, 0, CAM["back_z"])[1] * k
    d.line([(0, yb), (W * k, yb)], fill=gold, width=1)
    # UI zones
    d.rectangle([0, 0, W * k - 1, HUD_H * k - 1], outline=P("stone3"), width=2)
    d.rectangle([2 * k, BAND[0] * k, (W - 2) * k, BAND[1] * k], outline=P("stone3"), width=2)
    lab = Image.new("RGB", (W, H), (0, 0, 0))
    labels = [
        (f"HORIZON + VP  Y{CAM['horizon']}", 196, CAM["horizon"] - 7, cyan),
        (f"STAGE LINE Y{CAM['stage']}  FEET  S1.0", 4, CAM["stage"] - 7, mag),
        (f"BACK WALL FLOOR Y{round(yb / k)}  S{s_of(CAM['back_z']):.2f}", 4, round(yb / k) - 7, gold),
        ("HUD 11 PX", 4, 3, P("stone3")),
        ("DIALOGUE BAND Y158-214", 8, 162, P("stone3")),
        (name.upper(), 300, 3, P("stone4")),
    ]
    big = big.copy()
    for s, x, y, c in labels:
        t = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        text(t, s, x, y, c + (255,), "F5", (0, 0, 0, 255))
        big.paste(t.resize((W * k, H * k), Image.NEAREST), (0, 0), t.resize((W * k, H * k), Image.NEAREST))
    del lab
    return big


# ================================================================================ TOWN BOARD
# Projection: "flats on a plan". Ground (streets, pavements, plaza) is drawn in plan as flat bands;
# every building is a strict front elevation standing on its ground line: no side faces, no roof
# tops, no vanishing point. Depth comes from overlap and value only.
MODULE = {"ground": 18, "storey": 10, "cap": 8, "door": (7, 11), "win": (5, 6), "sign_h": 7,
          "pave": 4, "road": 12}

# 14 buildings in ring order (clockwise from the start), with silhouette, storeys, colour identity.
# ramp = facade, trim = roof/trim, sign = sign band colours (bg, text). Sign text is Sign 5, <= 9 chars.
BUILDINGS = [
    ("moms-basement",        "gable",     2, "tan2",   "coral1", ("stone3", "ink1"),  "HOME"),
    ("burger-bunker",        "burger",    2, "green0", "gold5",  ("gold6", "ink1"),   "BUNKER"),
    ("megamart",             "billboard", 2, "stone2", "coral2", ("coral2", "stone4"), "MEGAMART"),
    ("pawn-and-prosper",     "step",      3, "gold2",  "gold1",  ("green1", "gold7"), "PAWN"),
    ("crypto-kiosk",         "kiosk",     1, "cyan1",  "cyan3",  ("ink1", "cyan4"),   "CRYPTO"),
    ("bank-of-mild-regret",  "pediment",  2, "stone3", "stone2", ("stone4", "ink2"),  "BANK"),
    ("polytechnic",          "tower",     2, "coral1", "ink3",   ("ink2", "stone4"),  "POLY"),
    ("gig-o-matic-hq",       "glass",     3, "cyan0",  "cyan2",  ("neon3", "stone4"), "GIGS"),
    ("the-blocks",           "block",     3, "stone1", "stone0", ("ink2", "stone3"),  "BLOCKS"),
    ("rent-a-hovel",         "shack",     2, "gold1",  "gold0",  ("stone3", "ink1"),  "HOVELS"),
    ("kombucha-loft",        "sawtooth",  3, "gold3",  "green1", ("green2", "ink1"),  "LOFT"),
    ("swole-gym",            "dumbbell",  2, "tan2",   "ink1",   ("ink1", "tan4"),    "SWOLE"),
    ("club-velvet-hangover", "flat",      2, "ink3",   "neon2",  ("ink1", "neon4"),   "VELVET"),
    ("content-house",        "ring",      2, "neon5",  "stone4", ("neon3", "stone4"), "CONTENT"),
]
TOKENS = ["neon4", "cyan4", "gold6", "green2", "coral3", "stone4"]   # 6 player colours


def building_height(storeys: int) -> int:
    return MODULE["ground"] + MODULE["storey"] * (storeys - 1)


def draw_building(img, spec, x, ground, plot, mode="grey", label=False):
    """Front elevation of one building in a plot [x, x+plot), standing on y = ground (exclusive).
    Returns the door centre x (stop plates sit in front of the door)."""
    bid, sil, st, ramp, trim, sgn, name = spec
    d = ImageDraw.Draw(img)
    grey = mode == "grey"
    col = (lambda g, c: G(g)) if grey else (lambda g, c: P(c))
    OUTL = G(16) if grey else P("ink0")
    fw = plot - 4
    x0, x1 = x + 2, x + 2 + fw - 1
    h = building_height(st)
    top = ground - h
    face = col(146, ramp)
    tr = col(176, trim)
    dark = col(46, "ink1")
    win = col(66, "gold6" if sil not in ("glass",) else "cyan3")
    shade_c = col(110, _shift(ramp, -1))
    lite_c = col(190, _shift(ramp, +1))
    door_c = col(40, "gold1" if sil not in ("glass", "ring") else "ink1")
    sw = col(222, sgn[0])

    polys: list[tuple[list, tuple]] = []   # roof silhouettes drawn before outline pass
    body = [x0, top, x1, ground - 1]
    if sil == "kiosk":
        kw, kh = 26, 22
        kx0 = x + (plot - kw) // 2
        body = [kx0, ground - kh, kx0 + kw - 1, ground - 1]
        top = ground - kh
        polys.append(([(kx0 - 3, top), (kx0 + kw + 2, top), (kx0 + kw, top - 4), (kx0 - 1, top - 4)], tr))
        # chart arrow mast (the gag) as a flat silhouette
        mx = kx0 + kw - 5
        polys.append(([(mx, top - 4), (mx + 2, top - 4), (mx + 2, top - 22), (mx, top - 22)], tr))
        polys.append(([(mx - 6, top - 14), (mx + 1, top - 22), (mx + 8, top - 14)], col(200, "green2")))
    elif sil == "gable":
        polys.append(([(x0 - 2, top), (x1 + 2, top), ((x0 + x1) // 2, top - 10)], tr))
        polys.append(([(x1 - 9, top - 5), (x1 - 5, top - 5), (x1 - 5, top - 12), (x1 - 9, top - 12)], tr))
    elif sil == "burger":
        cx = (x0 + x1) // 2
        for (dy, rx, c) in ((-2, 14, "gold5"), (-5, 13, "green2"), (-8, 13, "coral1"), (-12, 12, "gold5")):
            polys.append(([(cx - rx, top + dy), (cx + rx, top + dy), (cx + rx, top + dy - 3), (cx - rx, top + dy - 3)],
                          col(170 + dy * 2, c)))
        polys.append(([(cx - 10, top - 15), (cx + 10, top - 15), (cx + 7, top - 18), (cx - 7, top - 18)], col(170, "gold5")))
    elif sil == "billboard":
        polys.append(([(x0 + 4, top - 2), (x0 + 6, top - 2), (x0 + 6, top - 3), (x0 + 4, top - 3)], dark))
        polys.append(([(x0 + 1, top - 3), (x1 - 1, top - 3), (x1 - 1, top - 10), (x0 + 1, top - 10)], tr))
    elif sil == "step":
        polys.append(([(x0 + fw // 4, top), (x1 - fw // 4, top), (x1 - fw // 4, top - 5), (x0 + fw // 4, top - 5)], tr))
    elif sil == "pediment":
        polys.append(([(x0 - 2, top), (x1 + 2, top), ((x0 + x1) // 2, top - 8)], tr))
    elif sil == "tower":
        cx = (x0 + x1) // 2
        polys.append(([(cx - 6, top), (cx + 6, top), (cx + 6, top - 12), (cx - 6, top - 12)], face))
        polys.append(([(cx - 7, top - 12), (cx + 7, top - 12), (cx, top - 19)], tr))
    elif sil == "glass":
        cx = (x0 + x1) // 2   # rain-cloud prop envelope (within the 8 px roof cap)
        polys.append(([(cx - 9, top - 1), (cx + 10, top - 1), (cx + 8, top - 6), (cx + 2, top - 8), (cx - 6, top - 6)],
                      col(120, "stone0")))
    elif sil == "block":
        polys.append(([(x1 - 14, top), (x1 - 4, top), (x1 - 4, top - 7), (x1 - 14, top - 7)], tr))
    elif sil == "shack":
        polys.append(([(x0 - 2, top), (x1 + 2, top), (x1 + 2, top + 2), (x0 - 2, top - 6)], tr))
    elif sil == "sawtooth":
        n = 3
        tw = fw // n
        for i in range(n):
            a = x0 + i * tw
            polys.append(([(a, top), (a + tw, top), (a + tw, top - 7)], tr))
    elif sil == "dumbbell":
        cx = (x0 + x1) // 2
        polys.append(([(cx - 12, top - 4), (cx + 12, top - 4), (cx + 12, top - 6), (cx - 12, top - 6)], col(90, "ink2")))
        for sx in (cx - 14, cx + 9):
            polys.append(([(sx, top - 1), (sx + 5, top - 1), (sx + 5, top - 9), (sx, top - 9)], col(80, "ink1")))
    elif sil == "flat":
        pass
    elif sil == "ring":
        pass

    # outline pass: silhouette dilated by 1 px in ink, then fills (bible: board buildings 1 px ink0 silhouette)
    sil_img = Image.new("1", img.size, 0)
    sd = ImageDraw.Draw(sil_img)
    sd.rectangle(body, fill=1)
    for pts, _ in polys:
        sd.polygon(pts, fill=1)
    dil = sil_img.copy()
    from PIL import ImageFilter
    dil = dil.filter(ImageFilter.MaxFilter(3))
    img.paste(OUTL, (0, 0), dil)
    for pts, c in polys:
        d.polygon(pts, fill=c)
    d.rectangle(body, fill=face)
    bx0, by0, bx1, by1 = body
    # light from the upper left: lit top edge, shaded right edge (1 px each)
    d.line([(bx0, by0), (bx1, by0)], fill=lite_c)
    d.line([(bx1, by0), (bx1, by1)], fill=shade_c)

    # ---- ground floor: sign band over the door, door, shop window
    dw, dh = MODULE["door"]
    door_x = (bx0 + bx1) // 2 - dw // 2 if sil not in ("gable", "shack") else bx0 + 5
    if sil == "kiosk":
        door_x = bx0 + 3
    d.rectangle([door_x, ground - dh, door_x + dw - 1, ground - 1], fill=door_c)
    sy = ground - MODULE["ground"]
    sign_w = min(bx1 - bx0 - 3, max(fonts.text_width(name, "F5", 1) + 4, 18))
    sx0 = (bx0 + bx1) // 2 - sign_w // 2 + (1 if sil == "kiosk" else 0)
    if sil == "kiosk":
        sy = top + 2
    d.rectangle([sx0, sy, sx0 + sign_w - 1, sy + MODULE["sign_h"] - 1], fill=sw)
    d.line([(sx0, sy + MODULE["sign_h"]), (sx0 + sign_w - 1, sy + MODULE["sign_h"])], fill=dark)
    if label:
        text_c(img, name, sx0 + sign_w // 2, sy + 1, col(20, sgn[1]), "F5", None)
    # shop windows either side of the door on the ground floor
    if sil != "kiosk":
        for wx0, wx1 in ((bx0 + 2, door_x - 3), (door_x + dw + 2, bx1 - 3)):
            if wx1 - wx0 >= 4:
                d.rectangle([wx0, ground - 9, wx1, ground - 3], fill=win)
                d.line([(wx0, ground - 2), (wx1, ground - 2)], fill=lite_c)
    else:
        d.rectangle([door_x + dw + 2, ground - 12, bx1 - 3, ground - 4], fill=win)
    # ---- upper storeys: window grid (or glass curtain wall / ring light)
    ww, wh = MODULE["win"]
    for k in range(st - 1):
        y0 = ground - MODULE["ground"] - MODULE["storey"] * (k + 1) + 2
        if sil == "glass":
            d.rectangle([bx0 + 2, y0 - 1, bx1 - 3, y0 + wh], fill=win)
            for gx in range(bx0 + 2, bx1 - 2, 6):
                d.line([(gx, y0 - 1), (gx, y0 + wh)], fill=dark)
            continue
        if sil == "ring" and k == 0:
            cx = (bx0 + bx1) // 2
            d.ellipse([cx - 7, y0 - 2, cx + 7, y0 + 8], fill=col(230, "stone4"))
            d.ellipse([cx - 4, y0, cx + 4, y0 + 6], fill=col(60, "neon1"))
            continue
        n = max(2, (bx1 - bx0 + 1) // 11)
        gap = (bx1 - bx0 + 1 - n * ww) / (n + 1)
        for i in range(n):
            wx = round(bx0 + gap * (i + 1) + ww * i)
            d.rectangle([wx, y0, wx + ww - 1, y0 + wh - 1], fill=win)
            d.line([(wx, y0 + wh), (wx + ww - 1, y0 + wh)], fill=lite_c)
        # storey line (cornice) with a 1 px shadow under it
        d.line([(bx0, y0 + wh + 2), (bx1 - 1, y0 + wh + 2)], fill=shade_c)
    if sil == "pediment":   # columns
        for cx in range(bx0 + 3, bx1 - 1, 7):
            d.rectangle([cx, sy + MODULE["sign_h"] + 1, cx + 2, ground - 1], fill=lite_c)
        d.rectangle([door_x, ground - dh, door_x + dw - 1, ground - 1], fill=door_c)
    if sil == "tower":
        cx = (bx0 + bx1) // 2
        d.ellipse([cx - 3, top - 10, cx + 3, top - 4], fill=col(230, "stone4"))
    return door_x + dw // 2


def _shift(c: str, n: int) -> str:
    r = c.rstrip("0123456789")
    i = int(c[len(r):])
    return f"{r}{max(0, min(len(PAL[r]) - 1, i + n))}"


def token(img, x, y, c, mode="grey", k=0):
    """Player token: 5x8 pawn, feet on (x, y), 1 px ink outline. k = player index (grey values)."""
    d = ImageDraw.Draw(img)
    fill = G(255 - 30 * k) if mode == "grey" else P(c)
    ol = G(10) if mode == "grey" else P("ink0")
    d.rectangle([x - 3, y - 4, x + 3, y], fill=ol)
    d.rectangle([x - 2, y - 8, x + 2, y - 4], fill=ol)
    d.rectangle([x - 2, y - 3, x + 2, y - 1], fill=fill)
    d.rectangle([x - 1, y - 7, x + 1, y - 5], fill=fill)


def plate(img, x, y, mode="grey"):
    d = ImageDraw.Draw(img)
    d.ellipse([x - 5, y - 2, x + 5, y + 2], fill=G(236) if mode == "grey" else P("gold6"),
              outline=G(120) if mode == "grey" else P("gold3"))


def ground_band(img, x0, y0, x1, y1, kind, mode):
    d = ImageDraw.Draw(img)
    c = {"pave": (124, "ink4"), "road": (78, "ink2"), "grass": (64, "green0"), "plaza": (100, "ink3"),
         "kerb": (150, "stone0")}[kind]
    d.rectangle([x0, y0, x1, y1], fill=G(c[0]) if mode == "grey" else P(c[1]))
    if kind == "road":   # centre dashes (plan view)
        cy = (y0 + y1) // 2
        if y1 - y0 > x1 - x0:   # vertical road
            cx = (x0 + x1) // 2
            for y in range(y0 + 2, y1, 8):
                d.line([(cx, y), (cx, y + 3)], fill=G(110) if mode == "grey" else P("ink4"))
        else:
            for x in range(x0 + 2, x1, 8):
                d.line([(x, cy), (x + 3, cy)], fill=G(110) if mode == "grey" else P("ink4"))


def sky(img, mode, y1):
    d = ImageDraw.Draw(img)
    if mode == "grey":
        d.rectangle([0, 0, W, y1], fill=G(34))
    else:
        bands = ["ink1", "ink2", "ink3"]
        step = max(1, (y1 - HUD_H) // len(bands))
        for i, b in enumerate(bands):
            d.rectangle([0, HUD_H + i * step if i else 0, W, y1], fill=P(b))


def hud(img, mode):
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W - 1, HUD_H - 1], fill=G(14) if mode == "grey" else P("ink0"))
    d.line([(0, HUD_H - 1), (W, HUD_H - 1)], fill=G(90) if mode == "grey" else P("gold3"))


def panel(img, box_, mode, title=None):
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = box_
    d.rectangle(box_, fill=G(26) if mode == "grey" else P("ink1"))
    d.rectangle(box_, outline=G(150) if mode == "grey" else P("gold4"))
    d.rectangle([x0 + 1, y0 + 1, x1 - 1, y1 - 1], outline=G(70) if mode == "grey" else P("gold2"))


# ---------------------------------------------------------------------------------------- layouts
def layout_a():
    """A: two streets, 7 + 7, permanent planning/dialogue band at y 158-214 (same band as rooms)."""
    plot = 48
    xs = [24 + i * plot for i in range(7)]
    rows = {"top": 78, "bottom": 142}
    roads = {"top": (82, 93), "bottom": (146, 157)}
    side = [(6, 17), (366, 377)]
    slots = [(xs[i], rows["top"], "top") for i in range(7)] + \
            [(xs[6 - i], rows["bottom"], "bottom") for i in range(7)]
    stop_y = {"top": 88, "bottom": 152}
    return dict(key="a", title="A  TWO STREETS + PLAN BAND", plot=plot, slots=slots, rows=rows, roads=roads,
                side=side, stop_y=stop_y, panel=(2, BAND[0], W - 3, BAND[1]), sky_to=78,
                corners=[(11, 88), (371, 88), (371, 152), (11, 152)])


def layout_b():
    """B: classic board ring, 5 top / 2 right / 5 bottom / 2 left, central plaza panel."""
    plot = 48
    xs = [72 + i * plot for i in range(5)]
    slots = [(xs[i], 60, "top") for i in range(5)]
    slots += [(328, 124, "right"), (328, 180, "right")]
    slots += [(xs[4 - i], 196, "bottom") for i in range(5)]
    slots += [(8, 180, "left"), (8, 124, "left")]
    return dict(key="b", title="B  RING + PLAZA PANEL", plot=plot, slots=slots,
                rows={"top": 60, "bottom": 196}, roads={"top": (64, 75), "bottom": (200, 211)},
                side=[(58, 69), (314, 325)], stop_y={"top": 70, "bottom": 206},
                panel=(78, 80, 306, 146), sky_to=60,
                corners=[(63, 70), (319, 70), (319, 206), (63, 206)])


def layout_c():
    """C: docked side panel (plan list always visible), two streets of 7 narrow townhouses, 3-4 storeys."""
    plot = 38
    xs = [12 + i * plot for i in range(7)]
    slots = [(xs[i], 94, "top") for i in range(7)] + [(xs[6 - i], 188, "bottom") for i in range(7)]
    return dict(key="c", title="C  DOCKED PLAN PANEL", plot=plot, slots=slots,
                rows={"top": 94, "bottom": 188}, roads={"top": (98, 108), "bottom": (192, 202)},
                side=[(0, 9), (277, 286)], stop_y={"top": 103, "bottom": 197},
                panel=(289, 13, W - 3, H - 3), sky_to=94, tall=True,
                corners=[(4, 103), (281, 103), (281, 197), (4, 197)])


def render_board(L, mode="grey", label=False, tokens=4, ui=True):
    img = Image.new("RGB", (W, H), G(34))
    d = ImageDraw.Draw(img)
    sky(img, mode, L["sky_to"])
    if L["key"] == "b":   # corner landmarks in the sky corners: hill with the town sign, water tower
        d.polygon([(0, 60), (0, 30), (20, 22), (44, 34), (62, 60)], fill=G(58) if mode == "grey" else P("ink3"))
        d.rectangle([8, 24, 50, 30], fill=G(200) if mode == "grey" else P("stone2"))
        for lx in (12, 46):
            d.line([(lx, 31), (lx, 36)], fill=G(90) if mode == "grey" else P("ink4"))
        d.rectangle([340, 20, 362, 36], fill=G(120) if mode == "grey" else P("stone1"))
        d.polygon([(338, 20), (364, 20), (351, 13)], fill=G(150) if mode == "grey" else P("stone2"))
        for lx in (342, 360):
            d.line([(lx, 37), (lx, 59)], fill=G(90) if mode == "grey" else P("ink4"))
    # ground in plan: grass base under everything below the first street
    ground_band(img, 0, L["sky_to"], W - 1, H - 1, "grass", mode)
    if L["key"] == "b":
        ground_band(img, 70, 76, 313, 199, "plaza", mode)
    # roads (plan) and pavements
    for name, (y0, y1) in L["roads"].items():
        x0 = L["side"][0][0]
        x1 = L["side"][1][1]
        ground_band(img, x0, y0 - MODULE["pave"], x1, y0 - 1, "pave", mode)
        ground_band(img, x0, y0, x1, y1, "road", mode)
    for (x0, x1) in L["side"]:
        ground_band(img, x0, L["roads"]["top"][0], x1, L["roads"]["bottom"][1], "road", mode)
    if L["key"] == "b":   # pavement spurs from column buildings to the side roads
        for (x, g, side) in L["slots"]:
            if side in ("left", "right"):
                sx0, sx1 = (x, 58) if side == "left" else (325, x + L["plot"] - 1)
                ground_band(img, sx0, g, sx1, g + 3, "pave", mode)
    if L["key"] == "c":   # a park strip between the rows
        pass
    # buildings, back row first; C uses taller storeys (3-4) from the same module
    stops = []
    for ring, (x, g, side) in enumerate(L["slots"]):
        spec = list(BUILDINGS[ring])
        if L.get("tall") and spec[1] not in ("kiosk",):
            spec[2] = min(4, spec[2] + 1)
        door = draw_building(img, tuple(spec), x, g, L["plot"], mode, label)
        if side in ("top", "bottom"):
            sx, sy = door, L["stop_y"][side]
        else:
            sx = (L["side"][0][0] + L["side"][0][1]) // 2 if side == "left" else (L["side"][1][0] + L["side"][1][1]) // 2
            sy = g + 2
        stops.append({"ring": ring, "id": spec[0], "x": sx, "y": sy})
    if not ui:
        return img, stops
    for s in stops:
        plate(img, s["x"], s["y"], mode)
    # UI: HUD, planning panel
    hud(img, mode)
    panel(img, L["panel"], mode)
    # tokens: 4 players on assorted stops (two sharing one stop, offset 4 px)
    picks = [0, 3, 3, 9, 12, 6][:tokens]
    seen: dict[int, int] = {}
    for k, r in enumerate(picks):
        s = stops[r]
        off = seen.get(r, 0)
        seen[r] = off + 1
        token(img, s["x"] - 3 + 6 * off, s["y"] + 1, TOKENS[k], mode, k)
    return img, stops


def board_guides(img: Image.Image, L, stops) -> Image.Image:
    k = 3
    big = img.resize((W * k, H * k), Image.NEAREST)
    d = ImageDraw.Draw(big)
    # ring path (clockwise) through the stops and corners
    pts = []
    c = L["corners"]
    order = [(s["x"], s["y"]) for s in stops]
    # route: top stops -> TR corner -> right/bottom stops -> BL corner -> left stops -> TL corner
    path = []
    for i, p in enumerate(order):
        path.append(p)
        if i + 1 < len(order):
            q = order[i + 1]
            if L["key"] in ("a", "c") and i == 6:
                path += [c[1], c[2]]
            if L["key"] in ("b", "q") and i == 4:
                path += [c[1]]
            if L["key"] in ("b", "q") and i == 6:
                path += [c[2]]
            if L["key"] in ("b", "q") and i == 11:
                path += [c[3]]
    path += [c[3], c[0]] if L["key"] in ("a", "c") else [c[0]]
    path.append(order[0])
    for a, b in zip(path, path[1:]):
        d.line([(a[0] * k, a[1] * k), (b[0] * k, b[1] * k)], fill=P("cyan4"), width=2)
    for s in stops:
        x, y = s["x"] * k, s["y"] * k
        d.ellipse([x - 9, y - 9, x + 9, y + 9], outline=P("neon4"), width=2)
    t = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for s in stops:
        text_c(t, str(s["ring"] + 1), s["x"], s["y"] + 4, P("neon5") + (255,), "F5", (0, 0, 0, 255))
    text(t, L["title"], 4, 3, P("stone4") + (255,), "F5", (0, 0, 0, 255))
    text(t, "HUD 11", 340, 3, P("stone2") + (255,), "F5", (0, 0, 0, 255))
    x0, y0, x1, y1 = L["panel"]
    label = {"a": ["PLAN / DIALOGUE BAND", "WEEK  HOURS  TURN  PLAN CHIPS"],
             "b": ["PLAZA PANEL", "WEEK  TIMER  TURN ORDER", "HEADLINE  CHIP SAYS"],
             "q": ["PLAZA PANEL", "WEEK  TIMER  TURN ORDER", "HEADLINE  CHIP SAYS", "",
                   "ROOF = TOP VALUE, FACADE SLIVER = FRONT VALUE", "ALL BUILDINGS FACE SOUTH, ONE ANGLE"],
             "c": ["PLAN", "PANEL", "", "WEEK", "HOURS", "TURN", "STEPS"]}[L["key"]]
    for i, s in enumerate(label):
        text(t, s, x0 + 5, y0 + 5 + 8 * i, P("gold6") + (255,), "F5", (0, 0, 0, 255))
    tb = t.resize((W * k, H * k), Image.NEAREST)
    big.paste(tb, (0, 0), tb)
    return big


# ======================================================================= BOARD MAP (3/4, layout Q)
# Projection: "board map". Plan ground (roads, pavements, plaza, grass) exactly as layout B, drawn 1:1.
# Every building is an axis-aligned box seen from one fixed high camera: the roof shows at full plan
# depth, the south facade below it is squashed to a sliver, and nothing else shows (no side walls, no
# vanishing point). Every building faces south at the same angle, whatever side of the ring it is on.
# A building's screen box is: roof y [g-face-depth, g-face), facade y [g-face, g), ground line g.
QMOD = {"ground": 15, "storey": 6, "sign_h": 7, "door": (5, 7), "win": (4, 4), "eave": 1,
        "shadow": 3}   # cast shadow: 3 px down-right on the ground, one step darker, solid
# id -> (left inset in the 48 px plot, facade width, storeys, roof depth, roof form). Faces <= 44 px.
QSHAPE = {
    "moms-basement":        (6, 36, 2, 22, "gable"),
    "burger-bunker":        (3, 42, 1, 24, "slab"),
    "megamart":             (2, 44, 2, 24, "flat"),
    "pawn-and-prosper":     (6, 34, 3, 18, "parapet"),
    "crypto-kiosk":         (11, 26, 1, 14, "awning"),
    "bank-of-mild-regret":  (4, 40, 2, 22, "temple"),
    "polytechnic":          (2, 44, 2, 20, "hip"),
    "gig-o-matic-hq":       (3, 42, 2, 22, "glass"),
    "the-blocks":           (5, 38, 3, 18, "flat"),
    "rent-a-hovel":         (4, 30, 1, 20, "lean"),
    "kombucha-loft":        (2, 44, 2, 24, "sawtooth"),
    "swole-gym":            (3, 42, 2, 22, "sag"),
    "club-velvet-hangover": (4, 40, 2, 22, "flat"),
    "content-house":        (4, 40, 2, 22, "flat"),
}


def q_face(storeys: int) -> int:
    return QMOD["ground"] + QMOD["storey"] * (storeys - 1)


def q_box(bid: str, x: int, g: int) -> dict:
    """Screen geometry of one board-map building in plot x with ground line g."""
    inset, w, st, depth, roof = QSHAPE[bid]
    x0 = x + inset
    face = q_face(st)
    return {"x0": x0, "x1": x0 + w - 1, "g": g, "face_top": g - face, "roof_top": g - face - depth,
            "storeys": st, "depth": depth, "roof": roof, "door_x": x0 + w // 2}


def layout_q():
    """Q: the ring of layout B (same plots, roads, stops, plaza panel) in the board-map projection."""
    L = layout_b()
    L.update(key="q", title="Q  RING, BOARD-MAP 3/4")
    return L


def render_q(mode="grey", label=False, ui=True, tokens=6):
    """Greybox of layout Q: ground in plan, roofs (top value), facade slivers (front value), cast shadows."""
    L = layout_q()
    img = Image.new("RGB", (W, H), G(64))
    d = ImageDraw.Draw(img)
    col = (lambda g_, c: G(g_)) if mode == "grey" else (lambda g_, c: P(c))
    d.rectangle([0, HUD_H, W - 1, H - 1], fill=col(64, "green0"))
    d.rectangle([70, 76, 313, 199], fill=col(100, "ink3"))
    for name, (y0, y1) in L["roads"].items():
        d.rectangle([L["side"][0][0], y0 - 4, L["side"][1][1], y0 - 1], fill=col(124, "ink4"))
        d.rectangle([L["side"][0][0], y0, L["side"][1][1], y1], fill=col(78, "ink2"))
    for (x0, x1) in L["side"]:
        d.rectangle([x0, L["roads"]["top"][0], x1, L["roads"]["bottom"][1]], fill=col(78, "ink2"))
        px0 = x0 - 4 if x0 < W // 2 else x1 + 1
        d.rectangle([px0, 76, px0 + 3, 199], fill=col(124, "ink4"))
    stops = []
    for ring, (x, g, side) in enumerate(L["slots"]):
        bid, *_r, sgn, name = BUILDINGS[ring]
        b = q_box(bid, x, g)
        if side in ("left", "right"):   # forecourt: paved lot from the facade to the side road
            fx0, fx1 = (b["x0"] - 3, 57) if side == "left" else (326, b["x1"] + 3)
            d.rectangle([fx0, g, fx1, g + 7], fill=col(124, "ink4"))
        sh = QMOD["shadow"]
        d.rectangle([b["x0"] + sh, b["roof_top"] + sh, b["x1"] + sh, g - 1 + sh], fill=col(40, "ink1"))
        d.rectangle([b["x0"] - 1, b["roof_top"] - 1, b["x1"] + 1, g - 1], fill=G(16) if mode == "grey" else P("ink0"))
        d.rectangle([b["x0"], b["roof_top"], b["x1"], b["face_top"] - 1], fill=col(196, "stone2"))
        d.rectangle([b["x0"], b["face_top"], b["x1"], g - 1], fill=col(150, "stone1"))
        d.line([(b["x0"], b["face_top"]), (b["x1"], b["face_top"])], fill=G(16) if mode == "grey" else P("ink0"))
        sy = g - QMOD["door"][1] - QMOD["sign_h"] - 1   # sign band sits on the door; storeys stack above
        sw = min(b["x1"] - b["x0"] - 3, fonts.text_width(name, "F5", 1) + 4)
        d.rectangle([b["door_x"] - sw // 2, sy + 1, b["door_x"] - sw // 2 + sw - 1, sy + QMOD["sign_h"]],
                    fill=col(222, sgn[0]))
        if label:
            text_c(img, name, b["door_x"], sy + 2, col(20, sgn[1]), "F5", None)
        dw, dh = QMOD["door"]
        d.rectangle([b["door_x"] - dw // 2, g - dh, b["door_x"] - dw // 2 + dw - 1, g - 1], fill=col(40, "gold1"))
        ww, wh = QMOD["win"]
        for k in range(b["storeys"] - 1):   # one window row per upper storey, above the sign band
            wy = b["face_top"] + QMOD["eave"] + 1 + QMOD["storey"] * k
            for wx in range(b["x0"] + 3, b["x1"] - ww, 8):
                d.rectangle([wx, wy, wx + ww - 1, wy + wh - 1], fill=col(66, "gold6"))
        if side in ("top", "bottom"):
            sx, sy_ = b["door_x"], L["stop_y"][side]
        else:
            sx = (L["side"][0][0] + L["side"][0][1]) // 2 if side == "left" else (L["side"][1][0] + L["side"][1][1]) // 2
            sy_ = g + 2
        stops.append({"ring": ring, "id": bid, "x": sx, "y": sy_})
    if not ui:
        return img, stops, L
    for s in stops:
        plate(img, s["x"], s["y"], mode)
    hud(img, mode)
    panel(img, L["panel"], mode)
    for k, r in enumerate([0, 3, 3, 9, 12, 6][:tokens]):
        s = stops[r]
        token(img, s["x"] - 3 + 6 * (k == 2), s["y"] + 1, TOKENS[k], mode, k)
    return img, stops, L


def main(which=("board", "room")):
    OUT.mkdir(parents=True, exist_ok=True)
    if "board" in which:
        for L in (layout_a(), layout_b(), layout_c()):
            g, stops = render_board(L, "grey", label=False)
            g.save(OUT / f"board-{L['key']}-grey.png")
            gl, _ = render_board(L, "grey", label=True)
            board_guides(gl, L, stops).save(OUT / f"board-{L['key']}-guides@3x.png")
            col, _ = render_board(L, "colour", label=False, tokens=0)
            col.save(OUT / f"board-{L['key']}-colour.png")
            render_board(L, "colour", ui=False)[0].save(OUT / f"board-{L['key']}-init-colour.png")
            render_board(L, "grey", ui=False)[0].save(OUT / f"board-{L['key']}-init-grey.png")
            (OUT / f"board-{L['key']}-stops.json").write_text(json.dumps(
                {"note": f"Layout {L['key'].upper()} stops in clockwise ring order; x,y = token foot point.",
                 "stops": stops, "corners": [{"x": x, "y": y} for x, y in L["corners"]]}, indent=1) + "\n")
            print("board", L["key"], "ok")
    if "room" in which:
        g = room_bunker()
        g.save(OUT / "bunker-grey.png")
        room_colour(g).save(OUT / "bunker-colour.png")
        guides_room(g, "burger bunker").save(OUT / "bunker-guides@3x.png")
        print("room ok")
    if "q" in which or "board" in which:
        g, stops, L = render_q("grey")
        g.save(OUT / "board-q-grey.png")
        gl, _, _ = render_q("grey", label=True)
        board_guides(gl, L, stops).save(OUT / "board-q-guides@3x.png")
        render_q("colour", ui=False)[0].save(OUT / "board-q-init-colour.png")
        (OUT / "board-q-stops.json").write_text(json.dumps(
            {"note": "Layout Q (board map 3/4) stops in clockwise ring order; x,y = token foot point.",
             "stops": stops, "corners": [{"x": x, "y": y} for x, y in L["corners"]]}, indent=1) + "\n")
        print("board q ok")


if __name__ == "__main__":
    main(tuple(sys.argv[1:]) or ("board", "room"))
