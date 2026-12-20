#!/usr/bin/env python3
"""loc_keepers.py: keeper portraits (48x51) for the 13 locations after Sergeant Gristle (keepers.py).

Same kit and finish as Gristle (docs/art/explorations/r3/hand/kit.py): masses as shapes with directional
shading (light from the upper left), faces and gags placed with ASCII stamps, 1 px ink0 silhouette,
interior lines in the darkest local step, rim light only where the room has a neon source.
Each keeper function takes the frame name and returns a Sprite:
  portrait (rest) | mouth1 (talking) | mouth2 (wide) | blink
A keeper whose gag is risqué gets a mild frame set (keeper(frame, mild=True)) saved as <frame>-mild.png.

Skin ramps (diverse cast; all from the master palette):
  VDEEP brad0-3 | DEEP brad1-4 | MED brad2-4+skin2 | WARM skin0,brad3,skin1,skin2 | LIGHT skin0-3
  PALE skin1-3+stone3 | TANNED tan0,1,3,4 (spray tan)

  python3 tools/art/loc_keepers.py [id ...]   -> art/keepers/<id>/{portrait,mouth1,mouth2,blink}.png + sheet@6x.png
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "docs/art/explorations/r3/hand"))
sys.path.insert(0, str(HERE))
from kit import Sprite  # noqa: E402
from pixmap import upscale  # noqa: E402
from archkit import deorphan  # noqa: E402
from scene import from_image  # noqa: E402

FRAMES = ("portrait", "mouth1", "mouth2", "blink")

VDEEP = ["brad0", "brad1", "brad2", "brad3"]
DEEP = ["brad1", "brad2", "brad3", "brad4"]
MED = ["brad2", "brad3", "brad4", "skin2"]
WARM = ["skin0", "brad3", "skin1", "skin2"]
LIGHT = ["skin0", "skin1", "skin2", "skin3"]
PALE = ["skin1", "skin2", "skin3", "stone3"]
TANNED = ["tan0", "tan1", "tan3", "tan4"]


def ear(s, x, y, T, flip=False):
    rows = [".KKK.", "KbccK", "KcbbK", "KcbcK", "KbbcK", ".KKK."]
    if flip:
        rows = [r[::-1] for r in rows]
    s.stamp(x, y, rows, {"K": "ink0", "b": T[1], "c": T[2]}, rim=False)


def lit(s, pts, T):
    """Gold key: lift skin pixels at these points to the light step."""
    for (x, y) in pts:
        c = s.get(x, y)
        if c in T[:3]:
            s.set(x, y, T[3])


# ============================================================================ Mum (moms-basement)
def mum(f="portrait", mild=False) -> Sprite:
    """Rollers in, specs down the nose, one eyebrow up: 'Have you eaten?' Wooden spoon raised like a gavel."""
    s = Sprite(48, 51)
    T = LIGHT
    CARD = ["cyan0", "cyan1", "cyan2", "cyan3"]
    HAIR = ["gold1", "gold2", "gold3", "gold4"]
    # cardigan + blouse + pearls
    s.shape(s.mask_poly([(0, 51), (2, 43), (12, 38), (36, 38), (46, 43), (48, 51)]), CARD, shadow=(3, 2))
    s.shape(s.mask_poly([(17, 38), (31, 38), (24, 49)]), ["stone1", "stone2", "stone3", "stone4"], line="cyan0", rim=False)
    s.stamp(19, 41, ["p...p", "..p.."], {"p": "coral2"}, rim=False)
    s.stamp(17, 38, ["W...........W", ".W.........W.", "..W.......W..", "...W.W.W.W..."], {"W": "stone4"}, rim=False)
    s.line(12, 40, 16, 50, "cyan1"); s.line(36, 40, 32, 50, "cyan0")
    for y in (43, 47):
        s.stamp(15, y, ["g"], {"g": "gold6"}, rim=False)
    # hair: a set perm, wide at the sides (the silhouette), behind the head
    back = (s.mask_ellipse(24, 19, 16, 13) & s.mask_rect(0, 0, 48, 33)) | s.mask_ellipse(11, 27, 4, 5) | s.mask_ellipse(37, 27, 4, 5)
    s.shape(back, HAIR, shadow=(3, 2))
    for (x, y) in ((9, 20), (8, 25), (10, 29), (37, 21), (38, 26), (36, 30), (12, 16), (35, 15)):
        s.stamp(x, y, ["cc", "c."], {"c": "gold4"}, rim=False)
        s.stamp(x + 1, y + 1, ["d"], {"d": "gold1"}, rim=False)
    s.shape(s.mask_rect(18, 30, 12, 9), T[:4])                                      # neck
    s.stamp(18, 37, ["aaaaaaaaaaaa"], {"a": T[1]}, rim=False)
    head = s.mask_ellipse(24, 22, 10, 11) | s.mask_poly([(14, 22), (34, 22), (33, 30), (28, 35), (20, 35), (15, 30)])
    s.shape(head, T, shadow=(3, 2), line="gold1")
    # headscarf over the rollers: lumpy crown, polka dots, a knot with two ears on top
    scarf = (s.mask_ellipse(24, 12, 13, 8) & s.mask_rect(0, 0, 48, 16))
    for cx in (15, 21, 27, 33):
        scarf |= s.mask_ellipse(cx, 7, 3.5, 3.5)
    s.shape(scarf, ["coral0", "coral1", "coral2", "coral3"], shadow=(2, 2), line="ink0")
    for (x, y) in ((14, 7), (20, 5), (26, 6), (32, 8), (17, 11), (23, 10), (29, 12), (12, 13), (35, 13)):
        s.stamp(x, y, ["W"], {"W": "stone4"}, rim=False)
    s.shape(s.mask_poly([(19, 2), (23, 4), (19, 7), (17, 4)]) | s.mask_poly([(29, 2), (25, 4), (29, 7), (31, 4)]),
            ["coral0", "coral1", "coral2", "coral3"], line="ink0")
    s.shape(s.mask_rect(23, 3, 3, 3), ["coral0", "coral0", "coral1", "coral2"], line="ink0")
    # fringe curls peeking out under the scarf
    s.shape(s.mask_poly([(13, 15), (35, 15), (35, 17), (31, 16), (27, 18), (22, 16), (17, 18), (13, 19)]), HAIR, line="gold1")
    s.stamp(16, 15, ["hh...hh...hh"], {"h": "gold5"}, rim=False)
    s.stamp(12, 29, ["W", "W"], {"W": "stone4"}, rim=False)                         # pearl earring
    blink = f == "blink"
    # face: left brow flat, right brow hooked way up; knowing half-lids; crow's feet
    eyes = [
        "...........GGG...",
        "..GGGGG...G...G..",
        ".G...........G...",
        "..............  .",
        ".aKKKKa...aKKKKa.",
        "..WKKW.....WKKW..",
        "..aaa..d....aaa.d",
    ] if not blink else [
        "...........GGG...",
        "..GGGGG...G...G..",
        ".G...........G...",
        ".................",
        ".................",
        ".aKKKKa...aKKKKa.",
        "..aaa..d....aaa.d",
    ]
    s.stamp(15, 14, [r.replace(" ", ".") for r in eyes], {"G": "gold1", "K": "ink0", "W": "stone4", "a": T[1], "d": T[1]}, rim=False)
    s.stamp(14, 19, ["d", ".", "d"], {"d": T[1]}, rim=False); s.stamp(33, 19, ["d", ".", "d"], {"d": T[1]}, rim=False)
    # nose
    s.stamp(23, 21, [".l.", ".lc", ".lc", "lccd", ".dd."], {"l": T[3], "c": T[2], "d": T[1]}, rim=False)
    # reading specs down the nose: dark frames, a lens glint each
    s.stamp(16, 24, ["KKKKKK.KKKKKK", "Kw...K.K.w..K", ".KKKK.K.KKKK."][:3], {"K": "ink1", "w": "stone4"}, rim=False)
    s.line(16, 24, 13, 22, "ink1"); s.line(28, 24, 33, 22, "ink1")
    # smile lines + mouth: lips pressed into a knowing smirk
    mouths = {
        "portrait": ["..........", "..rKKKKr..", "......Kr..", "...aaaa..."],
        "blink":    ["..........", "..rKKKKr..", "......Kr..", "...aaaa..."],
        "mouth1":   ["..rrrrrr..", ".rKKKKKKr.", "..KkkkkK..", "...rrrr..."],
        "mouth2":   [".rrrrrrrr.", "rKWWWWWWKr", "rKkkKKkkKr", ".rKkkkkKr.", "..rrrrrr.."],
    }
    s.stamp(19, 28, mouths[f], {"K": "ink0", "W": "stone4", "k": "coral0", "r": "coral1", "a": T[1]}, rim=False)
    s.stamp(17, 28, ["a", "a", ".a"], {"a": T[1]}, rim=False); s.stamp(30, 28, ["a", "a", "a."], {"a": T[1]}, rim=False)
    s.stamp(15, 26, ["rr"], {"r": "skin1"}, rim=False); s.stamp(31, 26, ["rr"], {"r": "skin1"}, rim=False)
    # arm up, fist round the wooden spoon (viewer's right)
    s.shape(s.mask_poly([(36, 51), (37, 44), (40, 40), (46, 40), (47, 51)]), CARD, line="cyan0")
    # the wooden spoon, raised like a gavel
    s.stamp(39, 6, [
        "..KKKK..",
        ".KgGGgK.",
        "KgGllggK",
        "KgllldgK",
        "KglldggK",
        "KgllddgK",
        ".KgddgK.",
        "..KggK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
        "...KgK..",
    ], {"K": "ink0", "g": "gold4", "G": "gold6", "l": "gold5", "d": "gold3"})
    s.stamp(37, 30, [
        "..KKKKKK.",
        ".KllccccK",
        "KlcKcccdK",
        "KlcKccddK",
        "KccKcccdK",
        "KcccKccdK",
        ".KcccccdK",
        "..KddddK.",
        "...KKKK..",
    ], {"K": "ink0", "c": T[2], "l": T[3], "d": T[1]})
    s.stamp(41, 31, ["g", "."], {"g": "gold4"}, rim=False)
    s.finish(rim_left=None, rim_right=None)
    lit(s, [(16, 20), (15, 21), (16, 22)], T)
    return s


# ============================================================================ Deb (megamart)
def deb(f="portrait", mild=False) -> Sprite:
    """31 years on the desk. A tall silver bouffant, headset and boom mic, cat-eye specs on a bead chain,
    lids at half mast, red MegaMart vest, a DEB badge and a long-service star."""
    s = Sprite(48, 51)
    T = MED
    HAIR = ["stone0", "stone1", "stone2", "stone3"]
    VEST = ["coral0", "coral0", "coral1", "coral2"]
    # body: white shirt under a red vest, plump shoulders
    s.shape(s.mask_poly([(0, 51), (1, 42), (10, 38), (38, 38), (47, 42), (48, 51)]), ["stone1", "stone2", "stone3", "stone4"], shadow=(3, 2))
    s.shape(s.mask_poly([(0, 51), (1, 42), (10, 38), (17, 38), (21, 51)]), VEST, line="coral0")
    s.shape(s.mask_poly([(31, 38), (38, 38), (47, 42), (48, 51), (27, 51)]), VEST, line="coral0")
    s.stamp(21, 38, ["WW.....WW", ".WW...WW.", "..WWWWW.."], {"W": "stone4"}, rim=False)
    # name badge DEB + a long-service star
    s.stamp(30, 42, ["KKKKKKKKKKKKKK"] + ["KwwwwwwwwwwwwK"] * 6 + ["KKKKKKKKKKKKKK"], {"K": "ink0", "w": "stone3"}, rim=False)
    from fonts import glyph
    x = 31 + 1
    for ch in "DEB":
        for j, row in enumerate(glyph("F5", ch)):
            for i, b in enumerate(row):
                if b == "#":
                    s.set(x + i, 44 + j, "ink1")
        x += 4
    s.stamp(4, 43, [".g.", "gGg", ".g."], {"g": "gold6", "G": "gold7"}, rim=False)
    # tall teased bouffant behind and above the head (the silhouette)
    puff = s.mask_ellipse(24, 15, 15, 14) & s.mask_rect(0, 0, 48, 33)
    s.shape(puff, HAIR, shadow=(3, 2))
    for (x, y) in ((14, 5), (20, 3), (27, 3), (33, 6), (11, 11), (36, 12), (10, 18), (37, 19), (17, 8), (29, 7)):
        s.stamp(x, y, ["ll.", "l.d"], {"l": "stone3", "d": "stone1"}, rim=False)
    s.shape(s.mask_rect(18, 31, 12, 8), T)
    s.stamp(18, 37, ["aaaaaaaaaaaa"], {"a": T[1]}, rim=False)
    head = s.mask_ellipse(24, 23, 10, 11) | s.mask_poly([(14, 23), (34, 23), (34, 31), (28, 36), (20, 36), (14, 31)])
    s.shape(head, T, shadow=(3, 2), line="stone0")
    s.shape(s.mask_poly([(13, 17), (18, 13), (26, 12), (33, 13), (35, 18), (30, 16), (24, 17), (18, 16), (14, 20)]), HAIR, line="stone0")
    # headset band across the puff, ear cup left, boom mic to the mouth
    for x in range(9, 40):
        y = 4 + int(((x - 24) / 15) ** 2 * 10)
        s.set(x, y, "ink1"); s.set(x, y + 1, "ink3")
    s.shape(s.mask_rect(7, 18, 5, 8), ["ink0", "ink1", "ink2", "ink3"], line="ink0")
    s.line(10, 26, 18, 31, "ink2"); s.stamp(18, 30, ["KK", "KK"], {"K": "ink1"}, rim=False)
    s.stamp(34, 28, [".gg.", "g..g", "g..g", ".gg."], {"g": "gold6"}, rim=False)
    blink = f == "blink"
    eyes = [
        "..dddd......dddd..",
        "PPPPPPPP..PPPPPPPP",
        ".PlllllP..PlllllP." if not blink else ".PaaaaaP..PaaaaaP.",
        ".PKKWKKP..PKKWKKP." if not blink else ".PKKKKKP..PKKKKKP.",
        "..PPPPP....PPPPP..",
    ]
    s.stamp(15, 18, eyes, {"d": "stone1", "P": "ink1", "l": T[1], "K": "ink0", "W": "stone4", "a": T[1]}, rim=False)
    s.set(15, 18, "neon2"); s.set(32, 18, "neon2"); s.set(14, 18, "neon2"); s.set(33, 18, "neon2")
    for (x, y) in ((13, 21), (12, 24), (12, 27), (13, 30), (15, 33)):
        s.set(x, y, "gold6")
    for (x, y) in ((34, 22), (35, 25)):
        s.set(x, y, "gold6")
    s.stamp(23, 23, [".l.", ".lc", "lccd", ".dd."], {"l": T[3], "c": T[2], "d": T[1]}, rim=False)
    mouths = {
        "portrait": ["..........", "..RRRRRR..", "..rrrrrn..", "......nn.."],
        "blink":    ["..........", "..RRRRRR..", "..rrrrrn..", "......nn.."],
        "mouth1":   ["..RRRRRR..", ".RKKKKKKR.", "..rrrrrr.."],
        "mouth2":   [".RRRRRRRR.", "RKWWWWWWKR", "RKkkkkkkKR", ".RKKKKKKR.", "..rrrrrr.."],
    }
    s.stamp(19, 29, mouths[f], {"K": "ink0", "W": "stone4", "k": "coral0", "R": "coral1", "r": "coral0", "n": "neon4"}, rim=False)
    s.stamp(16, 28, ["a", "a"], {"a": T[1]}, rim=False); s.stamp(31, 28, ["a", "a"], {"a": T[1]}, rim=False)
    s.finish(rim_left=None, rim_right=None)
    lit(s, [(16, 25), (17, 26), (15, 27)], T)
    return s


# ============================================================================ Vinnie Lowball (pawn-and-prosper)
def vinnie(f="portrait", mild=False) -> Sprite:
    """Bald dome with a three-strand comb-over, a jeweller's loupe magnifying one eye, the other squinting,
    toothpick, gold chains on a loud shirt, a fat thumb on a $40 tag."""
    s = Sprite(48, 51)
    T = WARM
    SHIRT = ["green0", "green0", "green1", "green2"]
    s.shape(s.mask_poly([(0, 51), (0, 42), (8, 37), (40, 37), (48, 42), (48, 51)]), SHIRT, shadow=(3, 2))
    for (x, y) in ((4, 44), (11, 41), (8, 48), (37, 41), (43, 46), (33, 48)):
        s.stamp(x, y, [".g.", "gGg", ".g."], {"g": "gold5", "G": "gold7"}, rim=False)
    # open collar: chest, chest hair, two chains
    s.shape(s.mask_poly([(15, 37), (33, 37), (24, 50)]), T, line="green0", rim=False)
    s.stamp(13, 36, ["WWW...............WWW", ".WWW.............WWW.", "..WWW...........WWW..", "...WW...........WW..."],
            {"W": "stone3"}, rim=False)
    s.stamp(19, 40, ["k.k...k", ".k..k..", "k..k.k."], {"k": "ink2"}, rim=False)
    s.stamp(17, 38, ["g.............g", ".g...........g.", "..g.........g..", "...gg.....gg...", ".....ggggg....."],
            {"g": "gold6"}, rim=False)
    s.stamp(18, 38, ["...............", "...............", "..h.........h..", "...h.......h...", "....hh...hh....",
                     "......hhh......", ".......M.......", "......MmM......"], {"h": "gold7", "M": "gold5", "m": "gold7"}, rim=False)
    # thick neck, head: wide bald dome + jowls
    s.shape(s.mask_rect(13, 30, 22, 8), T)
    head = s.mask_ellipse(24, 19, 13, 13) | s.mask_poly([(11, 21), (37, 21), (38, 30), (32, 37), (16, 37), (10, 30)])
    s.shape(head, T, shadow=(3, 2), line="ink0")
    ear(s, 7, 19, T); ear(s, 36, 19, T, flip=True)
    # side hair, grey at the temples; three comb-over strands
    s.stamp(10, 15, ["kk.", "kkk", "skk", "sSk", "kk.", "k.."], {"k": "ink2", "s": "stone1", "S": "stone2"}, rim=False)
    s.stamp(35, 15, [".kk", "kkk", "kks", "kSs", ".kk", "..k"], {"k": "ink2", "s": "stone1", "S": "stone2"}, rim=False)
    s.line(13, 11, 34, 9, "ink2"); s.line(12, 13, 35, 12, "ink2"); s.line(14, 8, 31, 7, "ink2")
    s.stamp(17, 8, ["ll", ".ll"], {"l": T[3]}, rim=False)     # scalp shine
    blink = f == "blink"
    # brows: one up over the loupe, one down over the squint
    s.stamp(14, 13, [".kkkkk.......", "k.....k...kkkkk", "...........kkkk"][:3], {"k": "ink2"}, rim=False)
    # squinting eye (viewer's right)
    s.stamp(27, 18, ["KKKKKK", ".aaaaa"] if not blink else ["......", "KKKKKK"], {"K": "ink0", "a": T[1]}, rim=False)
    if not blink:
        s.set(29, 18, "stone4")
    # jeweller's loupe over the left eye: black barrel, cyan glass, a huge magnified eye
    s.shape(s.mask_ellipse(18, 19, 5.5, 5.5), ["ink0", "ink1", "ink2", "ink3"], line="ink0")
    s.shape(s.mask_ellipse(18, 19, 3.6, 3.6), ["cyan1", "cyan2", "cyan3", "cyan4"], hi=False, rim=False)
    if not blink:
        s.stamp(15, 17, [".WWWWW.", "WWKKKWW", "WWKKKWW", ".WWKWW."], {"W": "stone4", "K": "ink0"}, rim=False)
        s.set(17, 18, "cyan5")
    else:
        s.stamp(15, 18, [".......", "KKKKKKK", ".aaaaa."], {"K": "ink0", "a": T[1]}, rim=False)
    s.set(14, 16, "stone4")
    # bulb nose
    s.stamp(22, 20, ["..lc..", "..lc..", ".llccd", "lcccccd", "lcccccd", ".KccdK."], {"l": T[3], "c": T[2], "d": T[1], "K": T[0]}, rim=False)
    # stubble on the jowls
    for (x, y) in ((13, 29), (15, 31), (12, 26), (34, 29), (32, 31), (35, 26), (19, 34), (28, 34)):
        s.stamp(x, y, ["dd"], {"d": T[0]}, rim=False)
    mouths = {
        "portrait": ["..........", ".KKKKKKKK.", "......KK..", "..aaaaa..."],
        "blink":    ["..........", ".KKKKKKKK.", "......KK..", "..aaaaa..."],
        "mouth1":   ["..KKKKKK..", ".KWWWWWWK.", "..KrrrrK..", "...KKKK..."],
        "mouth2":   [".KKKKKKKK.", "KWWgWWWWWK", "KrrrrrrrrK", ".KrrRRrrK.", "..KKKKKK.."],
    }
    s.stamp(19, 29, mouths[f], {"K": "ink0", "W": "stone4", "r": "coral0", "R": "coral1", "a": T[1], "g": "gold6"}, rim=False)
    # toothpick out of the right corner
    ty = 30 if f in ("portrait", "blink") else 31
    s.line(28, ty, 34, ty - 3, "gold6"); s.set(35, ty - 4, "gold7")
    # fat hand holding up the tag: forty bucks
    s.stamp(1, 38, [
        "..KKKKKKKKK.",
        "..KwwwwwwwK.",
        "..Kw.....wK.",
        "..Kw.....wK.",
        "..Kw.....wK.",
        "..Kw.....wK.",
        "..KwwwwwwwK.",
        "KKKKKKKKKK..",
        "KcclccccdK..",
        "KclllcccdK..",
        "KcccccccdK..",
        ".KddddddK...",
        "..KKKKKK....",
    ], {"K": "ink0", "w": "stone3", ".": "stone3", "c": T[2], "l": T[3], "d": T[1]})
    from fonts import glyph
    x = 4
    for ch in "40":
        for j, row in enumerate(glyph("F5", ch)):
            for i, b in enumerate(row):
                if b == "#":
                    s.set(x + i, 40 + j, "coral1")
        x += 4
    s.finish(rim_left=None, rim_right=None)
    lit(s, [(13, 22), (12, 24), (15, 12)], T)
    return s


# ============================================================================ Blaze Chainsworth (crypto-kiosk)
def blaze(f="portrait", mild=False) -> Sprite:
    """Frosted-tip spikes, wraparound shades indoors (the lenses reflect a red chart going down), spray tan,
    chin-strap beard, popped collar, diamond stud. Blink = a glint sweeping the shades."""
    s = Sprite(48, 51)
    T = TANNED
    POLO = ["neon0", "neon1", "neon2", "neon3"]
    s.shape(s.mask_poly([(0, 51), (0, 41), (8, 36), (40, 36), (48, 41), (48, 51)]), POLO, shadow=(3, 2))
    # popped collar standing up either side of the neck
    s.shape(s.mask_poly([(11, 37), (16, 28), (19, 31), (18, 40)]), ["stone1", "stone2", "stone3", "stone4"], line="ink0")
    s.shape(s.mask_poly([(37, 37), (32, 28), (29, 31), (30, 40)]), ["stone1", "stone2", "stone3", "stone4"], line="ink0")
    s.shape(s.mask_rect(18, 30, 12, 9), T)
    s.shape(s.mask_poly([(18, 37), (30, 37), (24, 44)]), T, rim=False)
    # chain + diamond
    s.stamp(18, 37, ["g..........g", ".g........g.", "..g......g..", "...gg..gg...", ".....cc.....", "....cCCc....", ".....cc....."],
            {"g": "gold6", "c": "cyan3", "C": "cyan5"}, rim=False)
    # head: square jaw
    head = s.mask_ellipse(24, 21, 11, 12) | s.mask_poly([(13, 22), (35, 22), (35, 31), (29, 37), (19, 37), (13, 31)])
    s.shape(head, T, shadow=(3, 2), line="ink0")
    ear(s, 9, 19, T); ear(s, 34, 19, T, flip=True)
    s.stamp(10, 24, ["C"], {"C": "cyan5"}, rim=False)
    # gelled spikes in clumps off a dome: brown roots, frosted tips, swept right
    spikes = [(13, 11, 7, 6), (17, 8, 13, 1), (22, 7, 22, 0), (27, 7, 30, 0), (32, 9, 37, 3), (35, 12, 42, 9)]
    m = (s.mask_ellipse(24, 12, 13, 5) & s.mask_rect(0, 0, 48, 15)) | s.mask_poly([(12, 13), (36, 13), (36, 16), (33, 14), (28, 15), (24, 14), (20, 15), (15, 14), (12, 17)])
    for (x0, y0, xt, yt) in spikes:
        m |= s.mask_poly([(x0 - 3, y0 + 4), (xt, yt), (x0 + 3, y0 + 3)])
    s.shape(m, ["gold1", "gold2", "gold3", "gold4"], shadow=(2, 1), line="ink0")
    for (x0, y0, xt, yt) in spikes:
        n = y0 + 3 - yt
        for k in range(4):
            px_ = (xt + round((x0 - xt) * k / n), yt + k)
            for dx in ((0,) if k < 2 else (-1, 0)):
                p = (px_[0] + dx, px_[1])
                if p in m:
                    s.set(*p, "stone4" if k < 1 else "gold7" if k < 3 else "gold6")
    # chin-strap beard
    for (x, y) in ((13, 29), (13, 30), (14, 31), (14, 32), (15, 33), (16, 34), (17, 35), (18, 36), (19, 36), (20, 37), (21, 37),
                   (22, 37), (23, 37), (24, 37), (25, 37), (26, 37), (27, 37), (28, 36), (29, 36), (30, 35), (31, 34), (32, 33),
                   (33, 32), (34, 31), (34, 30), (24, 36), (23, 36), (25, 36)):
        s.stamp(x, y, ["b"], {"b": "gold2"}, rim=False)
    s.stamp(29, 23, ["aaaa", ".aaa", "..aa"], {"a": T[1]}, rim=False)
    s.stamp(14, 23, ["l", "l"], {"l": T[3]}, rim=False)
    # cocky brows over the shades
    s.stamp(14, 15, ["..bbbb....bbbb..", "bb....b..b....bb"], {"b": "gold2"}, rim=False)
    # wraparound shades with the crash reflected
    s.stamp(11, 17, [
        "KKKKKKKKKKKKKKKKKKKKKKKKKK",
        "KKkkkkkkkkKKKKKkkkkkkkkkKK",
        ".KkccccrkkK...KkccccrkkkK.",
        ".KkkkkkkrkK...Kkkkkkkrkk K".replace(" ", "K"),
        "..KkkkkkkrK...KkkkkkkkrK..",
        "...KKKKKKK.....KKKKKKKK...",
    ], {"K": "ink0", "k": "ink2", "c": "cyan3", "r": "coral3"}, rim=False)
    if f == "blink":
        s.stamp(14, 18, [".W..", "W...", ".....W", "....W."], {"W": "stone4"}, rim=False)
        s.stamp(29, 18, ["..W", ".W.", "W..", "..."], {"W": "stone4"}, rim=False)
    s.stamp(23, 22, [".lc", ".lc", "llcd", ".KdK"], {"l": T[3], "c": T[2], "d": T[1], "K": T[0]}, rim=False)
    mouths = {
        "portrait": ["..........", "........KK", ".KKKKKKKK.", "...aaaa..."],
        "blink":    ["..........", "........KK", ".KKKKKKKK.", "...aaaa..."],
        "mouth1":   ["........KK", ".KKKKKKKK.", ".KWWWWWWK.", "..KrrrrK..", "...KKKK..."],
        "mouth2":   [".KKKKKKKKK", "KWWWWWWWWK", "KrrrRRrrrK", "KWWWWWWWWK", ".KKKKKKKK."],
    }
    s.stamp(19, 28, mouths[f], {"K": "ink0", "W": "stone4", "r": "coral0", "R": "coral1", "a": T[1]}, rim=False)
    s.finish(rim_left=None, rim_right="cyan3")
    lit(s, [(14, 25), (15, 26), (14, 27)], T)
    return s


# ============================================================================ Gerald Overdraft (bank-of-mild-regret)
def gerald(f="portrait", mild=False) -> Sprite:
    """Long pale face, high dome, grey tufts over big ears, half-moon specs, sorry eyebrows; a finger to his
    lips for the whisper, and the whisper has a price tag."""
    s = Sprite(48, 51)
    T = PALE
    SUIT = ["ink0", "ink1", "ink2", "ink3"]
    s.shape(s.mask_poly([(2, 51), (4, 43), (13, 39), (35, 39), (44, 43), (46, 51)]), SUIT, shadow=(3, 2))
    s.shape(s.mask_poly([(16, 39), (32, 39), (29, 51), (19, 51)]), ["ink2", "ink3", "ink4", "ink5"], line="ink1")  # waistcoat
    for x in (21, 24, 27):
        s.line(x, 41, x, 50, "ink3")
    s.stamp(23, 44, ["g", ".", "g", ".", "g"], {"g": "gold6"}, rim=False)
    s.stamp(17, 37, ["WWWW......WWWW", ".WWWW....WWWW.", "..WWW....WWW.."], {"W": "stone3"}, rim=False)
    # bow tie
    s.stamp(18, 36, ["KKK......KKK", "KbbKK..KKbbK", "KbgbbKKbbgbK", "KbbbbKKbbbbK", "KbbKK..KKbbK", "KKK......KKK"],
            {"K": "ink0", "b": "neon1", "g": "gold6"}, rim=False)
    s.stamp(23, 38, ["KK", "KK"], {"K": "neon0"}, rim=False)
    s.shape(s.mask_rect(19, 30, 10, 7), T)
    ear(s, 9, 19, T); ear(s, 34, 19, T, flip=True)
    head = s.mask_ellipse(24, 18, 10, 14) | s.mask_poly([(14, 21), (34, 21), (33, 30), (28, 35), (20, 35), (15, 30)])
    s.shape(head, T, shadow=(3, 2), line="ink0")
    # grey tufts sticking out over the ears
    s.shape(s.mask_poly([(7, 13), (14, 12), (15, 19), (11, 19), (6, 17)]), ["stone1", "stone1", "stone2", "stone3"], line="stone1")
    s.shape(s.mask_poly([(41, 13), (34, 12), (33, 19), (37, 19), (42, 17)]), ["stone1", "stone1", "stone2", "stone3"], line="stone1")
    s.stamp(18, 6, ["ll", "l."], {"l": "stone3"}, rim=False)
    s.stamp(25, 9, ["d", ".d"], {"d": T[1]}, rim=False)                 # a worried crease on the dome
    blink = f == "blink"
    eyes = [
        ".....b......b.....",
        "...bb........bb...",
        ".bb............bb.",
        "..................",
        "..KKK........KKK..",
        ".aKWKa......aKWKa." if not blink else ".aaaaa......aaaaa.",
        "..aaa........aaa..",
    ] if not blink else [
        ".....b......b.....",
        "...bb........bb...",
        ".bb............bb.",
        "..................",
        "..................",
        ".aKKKa......aKKKa.",
        "..aaa........aaa..",
    ]
    s.stamp(15, 13, eyes, {"b": "stone1", "K": "ink0", "W": "stone4", "a": T[1]}, rim=False)
    # long thin nose with half-moon specs on its tip
    s.stamp(23, 19, [".l.", ".lc", ".lc", ".lc", ".lc", "llcd", ".dd."], {"l": T[3], "c": T[2], "d": T[1]}, rim=False)
    s.stamp(15, 16, [".GGGGG......GGGGG.", "G.....G....G.....G", "G.....GGGGGG.....G", "G.....G....G.....G", ".GGGGG......GGGGG."],
            {"G": "gold4"}, rim=False)
    s.set(16, 17, "stone4"); s.set(28, 17, "stone4")
    mouths = {
        "portrait": ["..........", "...KKKK...", "..a....a.."],
        "blink":    ["..........", "...KKKK...", "..a....a.."],
        "mouth1":   ["....KK....", "...KrrK...", "....KK...."],
        "mouth2":   ["...KKKK...", "..KrrrrK..", "..KrRRrK..", "...KKKK..."],
    }
    s.stamp(20, 29, mouths[f], {"K": "ink0", "r": "coral0", "R": "coral1", "a": T[1]}, rim=False)
    s.finish(rim_left=None, rim_right=None)
    # 'shh': index finger up beside the lips, after the outline so it reads in front of the face
    hand = [
        "...KK.....",
        "..KlcK....",
        "..KlcK....",
        "..KlcK....",
        "..KlcK....",
        "..KlcK....",
        ".KKlcKKK..",
        "KclccccdK.",
        "KlcccccdK.",
        "KcccccddK.",
        "KcccccddK.",
        ".KddddKK..",
        ".KSSSSK...",
        ".KSSSSK...",
    ]
    s.stamp(13, 26, hand, {"K": "ink0", "l": T[3], "c": T[2], "d": T[1], "S": "ink2"})
    # the fee tag on a string
    s.line(14, 37, 9, 41, "stone2")
    s.stamp(4, 40, ["KKKKKKK", "KwwwwwK", "KwwwwwK", "KwwwwwK", "KwwwwwK", "KwwwwwK", "KwwwwwK", "KKKKKKK"],
            {"K": "ink0", "w": "stone3"})
    from fonts import glyph
    for j, row in enumerate(glyph("F5", "$")):
        for i, b in enumerate(row):
            if b == "#":
                s.set(6 + i, 41 + j, "green0")
    lit(s, [(16, 20), (15, 22), (16, 8), (17, 9)], T)
    return s


# ============================================================================ Dean Cornelius Credential (polytechnic)
def dean(f="portrait", mild=False) -> Sprite:
    """Mortarboard with a tassel, enormous white eyebrows, a monocle on a chain, white goatee, a gown with a
    crimson hood and a chestful of medals he awarded himself (one is a participation rosette)."""
    s = Sprite(48, 51)
    T = VDEEP
    GOWN = ["ink0", "ink0", "ink1", "ink2"]
    s.shape(s.mask_poly([(0, 51), (1, 42), (11, 37), (37, 37), (47, 42), (48, 51)]), GOWN, shadow=(3, 2))
    s.shape(s.mask_poly([(9, 38), (16, 37), (20, 51), (13, 51)]), ["coral0", "coral0", "coral1", "coral2"], line="ink0")
    s.shape(s.mask_poly([(39, 38), (32, 37), (28, 51), (35, 51)]), ["coral0", "coral0", "coral1", "coral2"], line="ink0")
    s.shape(s.mask_poly([(19, 37), (29, 37), (27, 51), (21, 51)]), ["stone1", "stone2", "stone3", "stone4"], line="ink0", rim=False)
    s.stamp(22, 38, ["KK..KK", ".KKKK.", "..KK.."], {"K": "ink1"}, rim=False)
    # medals: three rows across the gown, the last a cyan participation rosette
    medals = [(34, 41, "gold6"), (38, 42, "stone3"), (42, 43, "gold6"), (34, 47, "gold5"), (38, 48, "gold6")]
    for (x, y, c) in medals:
        s.stamp(x, y - 2, ["rb"], {"r": "coral2", "b": "cyan3"}, rim=False)
        s.stamp(x, y - 1, [".c.", "cCc", ".c."], {"c": c, "C": "gold7" if c != "stone3" else "stone4"}, rim=False)
    s.stamp(28, 43, [".ccc.", "ccWcc", "cWWWc", "ccWcc", ".ccc.", ".c.c.", "c...c"], {"c": "cyan3", "W": "cyan5"}, rim=False)
    s.shape(s.mask_rect(18, 30, 12, 8), T)
    head = s.mask_ellipse(24, 21, 11, 12) | s.mask_poly([(13, 22), (35, 22), (34, 31), (29, 36), (19, 36), (14, 31)])
    s.shape(head, T, shadow=(3, 2), line="ink0")
    ear(s, 8, 19, T); ear(s, 35, 19, T, flip=True)
    # white hair at the temples and a goatee
    s.stamp(11, 14, ["ww.", "wWw", "wW.", "w.."], {"w": "stone2", "W": "stone3"}, rim=False)
    s.stamp(35, 14, [".ww", "wWw", ".Ww", "..w"], {"w": "stone2", "W": "stone3"}, rim=False)
    s.stamp(21, 33, ["wWWWWw", ".wWWw.", "..ww.."], {"w": "stone2", "W": "stone3"}, rim=False)
    # mortarboard: cap band + a wide flat board seen edge-on, tassel on the right
    s.shape(s.mask_poly([(13, 13), (35, 13), (35, 9), (13, 9)]), ["ink0", "ink1", "ink2", "ink3"], line="ink0")
    s.shape(s.mask_poly([(4, 8), (24, 4), (44, 8), (24, 11)]), ["ink0", "ink1", "ink2", "ink4"], shadow=(0, 1), line="ink0")
    s.stamp(23, 6, ["gG"], {"g": "gold5", "G": "gold7"}, rim=False)
    s.line(25, 7, 40, 9, "gold5")
    for y in range(9, 17):
        s.set(40, y, "gold6")
    s.stamp(39, 17, ["ggg", "gGg", "g.g"], {"g": "gold5", "G": "gold7"})
    blink = f == "blink"
    # huge white eyebrows, raised high in delight
    s.stamp(12, 14, ["..WWWWWW...WWWWWW...", ".WWWwwwWW.WWwwwWWW..", "WWw.....w.w.....wWW.", "W..................W"],
            {"W": "stone3", "w": "stone2"}, rim=False)
    if not blink:
        s.stamp(16, 18, ["KKKK....KKKK", "KWKW....WKWK", ".aa......aa."], {"K": "ink0", "W": "stone4", "a": T[0]}, rim=False)
    else:
        s.stamp(16, 18, ["....", "KKKK....KKKK", ".aa......aa."], {"K": "ink0", "a": T[0]}, rim=False)
    # monocle on the right eye, chain down to the gown
    s.stamp(23, 16, ["..GGGGG.", ".G.....G", ".G.....G", ".G.....G", "..GGGGG."], {"G": "gold6"}, rim=False)
    s.set(25, 17, "stone4")
    for (x, y) in ((30, 21), (31, 24), (32, 27), (33, 30), (34, 33), (35, 36)):
        s.set(x, y, "gold5")
    s.stamp(22, 22, [".l.", ".lc", "llcd", "KccK"], {"l": T[3], "c": T[2], "d": T[1], "K": T[0]}, rim=False)
    mouths = {
        "portrait": ["K........K", ".KKKKKKKK.", "..aaaaaa.."],
        "blink":    ["K........K", ".KKKKKKKK.", "..aaaaaa.."],
        "mouth1":   ["K........K", ".KWWWWWWK.", "..KrrrrK..", "...KKKK..."],
        "mouth2":   ["KKKKKKKKKK", "KWWWWWWWWK", "KrrrRRrrrK", ".KrrrrrrK.", "..KKKKKK.."],
    }
    s.stamp(19, 28, mouths[f], {"K": "ink0", "W": "stone4", "r": "coral0", "R": "coral1", "a": T[0]}, rim=False)
    s.stamp(15, 26, ["c", "c"], {"c": T[3]}, rim=False); s.stamp(32, 26, ["c"], {"c": T[2]}, rim=False)
    s.finish(rim_left=None, rim_right=None)
    lit(s, [(15, 23), (16, 24), (14, 21)], T)
    return s


# ============================================================================ GIGI (gig-o-matic-hq)
def gigi(f="portrait", mild=False) -> Sprite:
    """The app, given a body: a support-kiosk tablet on a gooseneck, chrome bezel with speaker 'ears',
    a pixel face that never stops smiling, a rating bar of one gold star, a crack in the corner, and a
    claw arm holding out a 1-star card. Neon key from the HQ sign (magenta left, cyan right)."""
    s = Sprite(48, 51)
    CHROME = ["stone0", "stone1", "stone2", "stone3"]
    # gooseneck + base plate
    s.shape(s.mask_poly([(10, 51), (14, 45), (34, 45), (38, 51)]), ["ink0", "ink1", "ink2", "ink3"], shadow=(3, 1))
    s.stamp(18, 47, ["nnnnnnnnnnnn"], {"n": "neon3"}, rim=False)
    s.shape(s.mask_rect(21, 33, 6, 13), CHROME, line="ink0")
    for y in range(35, 45, 2):
        s.stamp(21, y, ["dddddd"], {"d": "stone1"}, rim=False)
    # claw arm from the neck, holding the card
    s.shape(s.mask_poly([(27, 40), (36, 36), (38, 38), (29, 43)]), CHROME, line="ink0")
    s.shape(s.mask_rect(36, 31, 4, 8), CHROME, line="ink0")
    # speaker ears
    s.shape(s.mask_ellipse(6, 19, 3.5, 6), ["ink0", "ink1", "ink2", "ink3"], line="ink0")
    s.shape(s.mask_ellipse(42, 19, 3.5, 6), ["ink0", "ink1", "ink2", "ink3"], line="ink0")
    # the tablet: bezel + screen
    s.shape(s.mask_rect(8, 5, 32, 29) - {(8, 5), (39, 5), (8, 33), (39, 33)}, CHROME, shadow=(2, 2), line="ink0")
    s.flat(s.mask_rect(10, 7, 28, 23), "ink1", rim=False)
    s.stamp(10, 7, ["n" * 28], {"n": "neon0"}, rim=False)
    s.stamp(22, 31, ["ss.ss"], {"s": "stone1"}, rim=False)                   # camera / mic holes
    blink = f == "blink"
    C, C2 = "cyan4", "cyan5"
    if not blink:
        s.stamp(13, 10, [
            "..cccc......cccc..",
            ".cCCCCc....cCCCCc.",
            "cCC..CCc..cCC..CCc",
            "cC....Cc..cC....Cc",
        ], {"c": C, "C": C2}, rim=False)
    else:
        s.stamp(13, 12, ["................", "ccccccc...ccccccc"[:18]], {"c": C}, rim=False)
    s.stamp(12, 15, ["nn", "nn"], {"n": "neon3"}, rim=False); s.stamp(34, 15, ["nn", "nn"], {"n": "neon3"}, rim=False)
    mouths = {
        "portrait": ["c..........c", ".c........c.", "..cccccccc.."],
        "blink":    ["c..........c", ".c........c.", "..cccccccc.."],
        "mouth1":   ["cccccccccccc", ".cKKKKKKKKc.", "..cnnnnnnc..", "...cccccc..."],
        "mouth2":   ["cccccccccccc", "cKKKKKKKKKKc", "cKKnnnnnnKKc", ".cKnnnnnnKc.", "..cccccccc.."],
    }
    s.stamp(18, 16, mouths[f], {"c": C, "K": "ink0", "n": "neon3"}, rim=False)
    # rating bar: one gold star of five
    s.stamp(11, 24, ["....................", ".g...s...s...s...s..", "ggg.sss.sss.sss.sss.", ".g...s...s...s...s.."],
            {"g": "gold6", "s": "ink3"}, rim=False)
    # crack across the top-right corner
    s.stamp(31, 7, ["......W", ".....W.", "..WWW..", ".W.....", "W......"], {"W": "stone3"}, rim=False)
    s.finish(rim_left="neon3", rim_right="cyan3")
    # the card (after the outline so it reads in front)
    s.stamp(35, 23, ["KKKKKKKKKKK", "KwwwwwwwwwK", "KwwwwgwwwwK", "KwwwgGgwwwK", "KwwwwgwwwwK", "KwwwwwwwwwK", "KKKKKKKKKKK"],
            {"K": "ink0", "w": "stone3", "g": "gold6", "G": "gold7"})
    s.stamp(35, 30, ["KcK.KcK", "KcK.KcK", ".KKKKK."], {"K": "ink0", "c": "stone2"})
    # screen glow: scanlines on the face of the tablet
    for y in range(8, 30, 3):
        for x in range(10, 38):
            if s.get(x, y) == "ink1":
                s.set(x, y, "ink2")
    return s


# ============================================================================ Trev the Caretaker (the-blocks)
def trev(f="portrait", mild=False) -> Sprite:
    """Flat cap, pencil behind the ear, eye bags you could keep things in, a mug of tea, a brown warehouse
    coat with a ring of keys, and THE ladder behind him, padlocked, with a $5 hire tag."""
    s = Sprite(48, 51)
    T = LIGHT
    COAT = ["gold0", "gold1", "gold2", "gold3"]
    # the ladder (behind everything)
    for x in (36, 43):
        s.shape(s.mask_rect(x, 0, 2, 51), ["stone0", "stone1", "stone2", "stone3"], line="ink0", rim=False)
    for y in range(3, 51, 5):
        s.shape(s.mask_rect(38, y, 5, 1), ["stone1", "stone1", "stone2", "stone2"], line="ink0", rim=False)
    s.shape(s.mask_poly([(0, 51), (1, 42), (11, 37), (37, 37), (46, 42), (48, 51)]), COAT, shadow=(3, 2))
    s.shape(s.mask_poly([(18, 37), (30, 37), (24, 46)]), ["cyan0", "cyan1", "cyan2", "cyan3"], line="gold0", rim=False)   # jumper V
    s.line(18, 37, 24, 50, "gold1"); s.line(30, 37, 24, 50, "gold0")
    s.stamp(10, 44, ["KKKKKK", "KppppK", "KKKKKK"], {"K": "gold0", "p": "gold1"}, rim=False)     # breast pocket
    s.stamp(11, 41, ["c.r", "c.r", "c.r"], {"c": "stone3", "r": "coral2"}, rim=False)           # pens in the pocket
    s.shape(s.mask_rect(18, 30, 12, 8), T)
    s.stamp(18, 36, ["aaaaaaaaaaaa"], {"a": T[1]}, rim=False)
    head = s.mask_ellipse(24, 21, 11, 12) | s.mask_poly([(13, 22), (35, 22), (34, 31), (29, 36), (19, 36), (14, 31)])
    s.shape(head, T, shadow=(3, 2), line="ink0")
    ear(s, 8, 19, T); ear(s, 35, 19, T, flip=True)
    s.stamp(11, 16, ["s.", "ss", "s."], {"s": "stone2"}, rim=False); s.stamp(36, 16, [".s", "ss", ".s"], {"s": "stone2"}, rim=False)
    # flat cap with a brim, tweed flecks
    cap = s.mask_ellipse(24, 11, 13, 6) & s.mask_rect(0, 0, 48, 14)
    cap |= s.mask_poly([(11, 13), (38, 12), (40, 15), (12, 16)])
    s.shape(cap, ["gold1", "gold2", "gold3", "gold4"], shadow=(2, 2), line="ink0")
    for (x, y) in ((15, 9), (20, 7), (26, 7), (31, 9), (18, 11), (28, 11), (34, 12)):
        s.stamp(x, y, ["d"], {"d": "gold1"}, rim=False)
    s.line(12, 15, 39, 14, "gold0")
    # pencil behind the right ear
    s.line(34, 22, 40, 16, "gold6"); s.set(40, 16, "ink1"); s.set(34, 22, "coral2")
    blink = f == "blink"
    s.stamp(15, 17, ["GGGGG.....GGGGG", "....GG...GG...."], {"G": "stone1"}, rim=False)
    if not blink:
        s.stamp(15, 19, [".KKKK.....KKKK.", ".WKKW.....WKKW.", ".aaaa.....aaaa.", "..dd.......dd.."], {"K": "ink0", "W": "stone4", "a": T[1], "d": T[0]}, rim=False)
        s.stamp(15, 19, [".bbbb.....bbbb."], {"b": T[1]}, rim=False)
    else:
        s.stamp(15, 19, ["...........", ".KKKK.....KKKK.", ".aaaa.....aaaa.", "..dd.......dd.."], {"K": "ink0", "a": T[1], "d": T[0]}, rim=False)
    s.stamp(22, 21, ["..lc", "..lc", ".llcd", "llcccd", "lccccd", ".KccK."], {"l": T[3], "c": T[2], "d": T[1], "K": T[0]}, rim=False)
    s.stamp(15, 26, ["rr"], {"r": "coral1"}, rim=False); s.stamp(31, 26, ["rr"], {"r": "coral1"}, rim=False)
    mouths = {
        "portrait": ["..........", "..KKKKKK..", ".K......K.", "...aaaa..."],
        "blink":    ["..........", "..KKKKKK..", ".K......K.", "...aaaa..."],
        "mouth1":   ["..KKKKKK..", ".KrrrrrrK.", "..KKKKKK.."],
        "mouth2":   ["..KKKKKK..", ".KWWWWWWK.", ".KrrRRrrK.", "..KrrrrK..", "...KKKK..."],
    }
    s.stamp(19, 29, mouths[f], {"K": "ink0", "W": "stone4", "r": "coral0", "R": "coral1", "a": T[1]}, rim=False)
    for (x, y) in ((16, 31), (30, 31), (20, 34), (27, 34)):
        s.stamp(x, y, ["dd"], {"d": T[1]}, rim=False)
    # mug of tea, held up in both... one hand
    s.stamp(2, 33, [
        ".KKKKKKKK..",
        "KwwwwwwwwK.",
        "KbbbbbbbbKK",
        "KwwwwwwwwKwK",
        "KwnwwwwwwKwK",
        "KwwwwwwwwKK.",
        "KwwwwwwwwK..",
        ".KKKKKKKK...",
        "KcccccccdK..",
        "KclccccddK..",
        ".KddddddK...",
    ], {"K": "ink0", "w": "stone3", "b": "gold2", "n": "coral2", "c": T[2], "l": T[3], "d": T[1]})
    s.stamp(4, 29, [".s..s", "s..s.", ".s..s"], {"s": "stone2"})
    s.finish(rim_left=None, rim_right=None)
    # padlock + hire tag on the ladder
    s.stamp(40, 27, [".KKK.", "K...K", "KKKKK", "KgggK", "KgGgK", "KKKKK"], {"K": "ink0", "g": "gold5", "G": "gold7"})
    s.stamp(39, 34, ["KKKKKKKKK", "KwwwwwwwK", "KwwwwwwwK", "KwwwwwwwK", "KwwwwwwwK", "KwwwwwwwK", "KKKKKKKKK"], {"K": "ink0", "w": "stone3"})
    from fonts import glyph
    x = 40
    for ch in "$5":
        for j, row in enumerate(glyph("F5", ch)):
            for i, b in enumerate(row):
                if b == "#":
                    s.set(x + i, 35 + j, "green0")
        x += 4
    lit(s, [(15, 22), (14, 24), (16, 23)], T)
    return s


# ============================================================================ Landon Lordsworth (rent-a-hovel)
def landon(f="portrait", mild=False) -> Sprite:
    """Slicked-back blond wave, a pastel jumper knotted over the shoulders, striped shirt, a smile with too
    many teeth, and a key on a novelty fob the size of the flat it opens."""
    s = Sprite(48, 51)
    T = PALE
    SHIRT = ["stone1", "stone2", "stone3", "stone4"]
    s.shape(s.mask_poly([(1, 51), (3, 43), (12, 38), (36, 38), (45, 43), (47, 51)]), SHIRT, shadow=(3, 2))
    for x in range(4, 46, 3):
        for y in range(40, 51):
            if s.get(x, y) in SHIRT[1:]:
                s.set(x, y, "cyan2")
    # jumper over the shoulders, sleeves knotted on the chest
    s.shape(s.mask_poly([(2, 44), (10, 38), (38, 38), (46, 44), (42, 46), (33, 41), (15, 41), (6, 46)]), ["neon2", "neon3", "neon4", "neon5"], line="ink0")
    s.shape(s.mask_poly([(15, 41), (22, 44), (20, 50), (16, 49)]), ["neon2", "neon3", "neon4", "neon5"], line="neon1")
    s.shape(s.mask_poly([(33, 41), (26, 44), (28, 50), (32, 49)]), ["neon2", "neon3", "neon4", "neon5"], line="neon1")
    s.shape(s.mask_ellipse(24, 44, 3, 2.5), ["neon1", "neon2", "neon3", "neon4"], line="neon1")
    s.shape(s.mask_rect(19, 31, 10, 8), T)
    s.stamp(20, 37, ["WW....WW"], {"W": "stone4"}, rim=False)
    head = s.mask_ellipse(24, 21, 10, 12) | s.mask_poly([(14, 22), (34, 22), (34, 30), (29, 36), (19, 36), (14, 30)])
    s.shape(head, T, shadow=(3, 2), line="ink0")
    ear(s, 9, 19, T); ear(s, 34, 19, T, flip=True)
    # slicked wave, swept up and back
    hair = s.mask_poly([(13, 17), (12, 10), (17, 5), (26, 3), (34, 5), (38, 10), (37, 16), (34, 13), (27, 12), (19, 12)])
    s.shape(hair, ["gold2", "gold4", "gold5", "gold7"], shadow=(2, 2), line="ink0")
    s.stamp(14, 5, ["....dddd.......", "..dd....ddd....", ".d.........dd..", "d.....ddd....d.", "....dd...dd....", "..d........d..."],
            {"d": "gold3"}, rim=False)
    s.stamp(18, 4, ["lll......", "...lll...", "......ll."], {"l": "gold8"}, rim=False)
    s.line(16, 12, 14, 7, "gold2")
    blink = f == "blink"
    s.stamp(15, 15, ["..GGGG....GGGG..", ".G..........G..."], {"G": "gold4"}, rim=False)
    if not blink:
        s.stamp(15, 18, ["..KKKK....KKKK..", "..aKWK....aKWK..", "...aa......aa..."], {"K": "ink0", "W": "cyan3", "a": T[1]}, rim=False)
    else:
        s.stamp(15, 18, ["................", "..KKKK....KKKK..", "...aa......aa..."], {"K": "ink0", "a": T[1]}, rim=False)
    s.stamp(23, 20, [".l.", ".lc", ".lc", "llcd", ".dd."], {"l": T[3], "c": T[2], "d": T[1]}, rim=False)
    mouths = {
        "portrait": ["K..........K", ".KWWWWWWWWK.", "..KWKWKWKK..", "...KKKKKK..."],
        "blink":    ["K..........K", ".KWWWWWWWWK.", "..KWKWKWKK..", "...KKKKKK..."],
        "mouth1":   ["K..........K", ".KWKWKWKWKK.", ".KrrrrrrrrK.", "..KWKWKWKK..", "...KKKKKK..."],
        "mouth2":   ["KKKKKKKKKKKK", "KWKWKWKWKWKK", "KrrrrRRrrrrK", "KWKWKWKWKWKK", ".KKKKKKKKKK."],
    }
    s.stamp(18, 27, mouths[f], {"K": "ink0", "W": "stone4", "r": "coral0", "R": "coral1"}, rim=False)
    s.stamp(16, 25, ["d"], {"d": T[1]}, rim=False); s.stamp(31, 25, ["d"], {"d": T[1]}, rim=False)
    s.stamp(32, 18, ["*"], {"*": "stone4"}, rim=False)
    s.finish(rim_left=None, rim_right=None)
    # the key on a novelty house fob, dangling from a pinkie (signet ring)
    s.stamp(35, 33, [
        ".KKKKK...",
        "KcccccK..",
        "KclccdK..",
        "KccccdK..",
        ".KgddK...",
        "..KKK....",
    ], {"K": "ink0", "c": T[2], "l": T[3], "d": T[1], "g": "gold6"})
    s.line(38, 39, 38, 41, "gold6")
    s.stamp(33, 41, [
        "....KK....",
        "...KrrK...",
        "..KrrrrK..",
        ".KrrrrrrK.",
        "KKKKKKKKKK",
        ".KwwwwwwK.",
        ".KwKwwKwK.",
        ".KwKwwwwK.",
        ".KKKKKKKK.",
    ], {"K": "ink0", "r": "coral2", "w": "stone3"})
    s.stamp(42, 46, ["KKK.", "KgKK", "KKgK", "..KK"], {"K": "ink0", "g": "gold6"})
    lit(s, [(15, 22), (14, 24), (16, 21)], T)
    return s


# ============================================================================ Skye Ferment (kombucha-loft)
def skye(f="portrait", mild=False) -> Sprite:
    """Chief Vibes Officer: a top-knot the size of a second head, round specs, septum ring, leaf earrings,
    mustard turtleneck, CVO lanyard, and a jar of kombucha with the SCOBY floating in it, held up like a toast."""
    s = Sprite(48, 51)
    T = DEEP
    KNIT = ["gold2", "gold3", "gold4", "gold5"]
    HAIR = ["ink0", "ink1", "ink2", "ink3"]
    s.shape(s.mask_poly([(1, 51), (3, 43), (13, 38), (35, 38), (45, 43), (47, 51)]), KNIT, shadow=(3, 2))
    for y in range(41, 51, 2):
        for x in range(4, 45, 4):
            if s.get(x, y) == KNIT[2]:
                s.set(x, y, KNIT[1])
    s.shape(s.mask_rect(17, 30, 14, 10), KNIT, line="gold1")                                # the turtleneck
    for y in (32, 34, 36, 38):
        s.stamp(17, y, ["dddddddddddddd"], {"d": "gold3"}, rim=False)
    # lanyard + CVO badge
    s.line(17, 39, 20, 43, "green2"); s.line(31, 39, 28, 43, "green2")
    s.stamp(18, 43, ["KKKKKKKKKKKKK"] + ["KwwwwwwwwwwwK"] * 5 + ["KKKKKKKKKKKKK"], {"K": "ink0", "w": "stone3"}, rim=False)
    from fonts import glyph
    x = 20
    for ch in "CVO":
        for j, row in enumerate(glyph("F5", ch)):
            for i, b in enumerate(row):
                if b == "#":
                    s.set(x + i, 44 + j, "green0")
        x += 4
    # head
    head = s.mask_ellipse(24, 21, 10, 11) | s.mask_poly([(14, 22), (34, 22), (33, 29), (28, 34), (20, 34), (15, 29)])
    s.shape(head, T, shadow=(3, 2), line="ink0")
    ear(s, 9, 19, T); ear(s, 34, 19, T, flip=True)
    s.stamp(10, 25, ["g", "G", "g"], {"g": "green1", "G": "green2"}, rim=False); s.stamp(37, 25, ["g", "G", "g"], {"g": "green1", "G": "green2"}, rim=False)
    # hair pulled back tight + the giant top-knot with a scrunchie
    s.shape(s.mask_ellipse(24, 15, 11, 6) & s.mask_rect(0, 0, 48, 17), HAIR, shadow=(2, 1), line="ink0")
    s.shape(s.mask_ellipse(24, 4, 8, 5.5), HAIR, shadow=(2, 2), line="ink0")
    s.shape(s.mask_rect(19, 8, 10, 3), ["green0", "green0", "green1", "green2"], line="ink0")
    s.stamp(20, 1, ["..ll....", ".l..l...", "l...ll.."], {"l": "ink4"}, rim=False)
    s.stamp(15, 12, ["ll......ll", "..llll...."], {"l": "ink3"}, rim=False)
    blink = f == "blink"
    # big round specs; serene eyes gazing up and off to the future
    s.stamp(13, 16, [
        "..KKKKK...KKKKK..",
        ".K.....K.K.....K.",
        "K.......K.......K",
        "K.......K.......K",
        "K.......K.......K",
        ".K.....K.K.....K.",
        "..KKKKK...KKKKK..",
    ], {"K": "gold5"}, rim=False)
    if not blink:
        s.stamp(15, 18, ["..KKK.....KKK..", ".KWKW.....WKWK.", "..aaa.....aaa.."], {"K": "ink0", "W": "stone4", "a": T[1]}, rim=False)
    else:
        s.stamp(15, 18, ["...............", ".KKKK.....KKKK.", "..aaa.....aaa.."], {"K": "ink0", "a": T[1]}, rim=False)
    s.stamp(14, 17, ["w"], {"w": "stone3"}, rim=False); s.stamp(24, 17, ["w"], {"w": "stone3"}, rim=False)
    s.stamp(14, 14, ["bbb.......bbb"], {"b": "ink1"}, rim=False)
    s.stamp(23, 22, [".l.", ".lc", "llcd", "KccK", ".gg."], {"l": T[3], "c": T[2], "d": T[1], "K": T[0], "g": "gold6"}, rim=False)
    mouths = {
        "portrait": ["..........", ".K......K.", "..KKKKKK..", "...aaaa..."],
        "blink":    ["..........", ".K......K.", "..KKKKKK..", "...aaaa..."],
        "mouth1":   ["..KKKKKK..", ".KWWWWWWK.", "..KrrrrK..", "...KKKK..."],
        "mouth2":   [".KKKKKKKK.", "KWWWWWWWWK", "KrrrRRrrrK", ".KrrrrrrK.", "..KKKKKK.."],
    }
    s.stamp(19, 27, mouths[f], {"K": "ink0", "W": "stone4", "r": "coral0", "R": "coral1", "a": T[1]}, rim=False)
    s.finish(rim_left=None, rim_right=None)
    # the kombucha jar, raised (a hand round it)
    s.stamp(35, 20, [
        "..KKKKKKK..",
        ".KsSsssSsK.",
        "..KKKKKKK..",
        ".KcccccccK.",
        "KcayyyyyccK",
        "KcygggggycK",
        "KcyggGggycK",
        "KcyyyyyyycK",
        "KcyyyyyyycK",
        "KcyyyyyyycK",
        "KKhhhhhhhKK",
        "KhlhhhhhdhK",
        "KhhhhhhhddK",
        ".KcyyyyycK.",
        "..KKKKKKK..",
    ], {"K": "ink0", "s": "stone2", "S": "stone3", "c": "cyan2", "a": "cyan4", "y": "gold6", "g": "gold3", "G": "gold4",
        "h": T[2], "l": T[3], "d": T[1]})
    lit(s, [(15, 22), (15, 24), (16, 25)], T)
    return s


# ============================================================================ Coach Brick Deltoid (swole-gym)
def brick(f="portrait", mild=False) -> Sprite:
    """A small head on a mountain of trapezius. Sweatband, flat-top, veins, whistle on a lanyard, a red
    SWOLE tank. The jaw is clenched mid-rep even at rest."""
    s = Sprite(48, 51)
    T = WARM
    TANK = ["coral0", "coral0", "coral1", "coral2"]
    # traps + shoulders: from under the ears out past the frame
    s.shape(s.mask_poly([(0, 51), (0, 33), (10, 27), (16, 21), (32, 21), (38, 27), (48, 33), (48, 51)]), T, shadow=(3, 2))
    s.shape(s.mask_poly([(10, 37), (16, 33), (32, 33), (38, 37), (40, 51), (8, 51)]), TANK, line="coral0")
    s.stamp(15, 34, ["s................s"], {"s": "coral0"}, rim=False)
    from fonts import glyph
    x = 14
    for ch in "SWOLE":
        for j, row in enumerate(glyph("F5", ch)):
            for i, b in enumerate(row):
                if b == "#":
                    s.set(x + i, 41 + j, "stone4")
        x += 4
    # pecs line, veins on the traps
    s.line(4, 34, 9, 31, T[1]); s.line(43, 34, 38, 31, T[0])
    s.stamp(6, 30, ["v...", ".v..", ".v..", "..v."], {"v": "brad3"}, rim=False)
    s.stamp(39, 29, ["...v", "..v.", "..v.", ".v.."], {"v": T[0]}, rim=False)
    # whistle on a lanyard
    s.line(16, 33, 20, 37, "cyan3"); s.line(32, 33, 28, 37, "cyan3"); s.line(20, 37, 28, 37, "cyan3")
    s.stamp(33, 36, ["KKKKKK", "KwWwwK", "KwwwwKK", ".KKKKKK"], {"K": "ink0", "w": "stone2", "W": "stone4"})
    s.line(28, 37, 33, 38, "cyan3")
    # neck wider than the head
    s.shape(s.mask_poly([(16, 21), (32, 21), (33, 33), (15, 33)]), T, line="ink0")
    s.stamp(19, 27, ["d.........d", ".d.......d.", "..........."], {"d": T[1]}, rim=False)
    # small head
    head = s.mask_ellipse(24, 14, 8, 9) | s.mask_poly([(16, 15), (32, 15), (31, 21), (27, 24), (21, 24), (17, 21)])
    s.shape(head, T, shadow=(2, 2), line="ink0")
    ear(s, 13, 12, T); ear(s, 30, 12, T, flip=True)
    s.shape(s.mask_rect(17, 2, 14, 5), ["ink1", "ink2", "ink3", "ink4"], line="ink0")      # flat-top
    s.stamp(18, 3, ["l.l.l.l.l.l."], {"l": "ink4"}, rim=False)
    s.shape(s.mask_rect(16, 7, 16, 3), ["coral0", "coral1", "coral2", "coral3"], line="ink0")   # sweatband
    s.stamp(18, 8, ["w.w.w.w.w.w.w"], {"w": "stone4"}, rim=False)
    blink = f == "blink"
    s.stamp(18, 10, ["GGGG..GGGG", "...GG.G..."], {"G": "ink1"}, rim=False)
    if not blink:
        s.stamp(18, 12, [".KKK..KKK.", ".KWK..KWK."], {"K": "ink0", "W": "stone4"}, rim=False)
    else:
        s.stamp(18, 12, ["..........", ".KKK..KKK."], {"K": "ink0"}, rim=False)
    s.stamp(22, 13, [".l.", ".lc", "lccd", "KccK"], {"l": T[3], "c": T[2], "d": T[1], "K": T[0]}, rim=False)
    mouths = {
        "portrait": ["KKKKKKKK", "KWKWKWKK", "KKKKKKKK"],
        "blink":    ["KKKKKKKK", "KWKWKWKK", "KKKKKKKK"],
        "mouth1":   ["KKKKKKKK", "KWWWWWWK", "KrrrrrrK", ".KKKKKK."],
        "mouth2":   ["KKKKKKKK", "KWWWWWWK", "KrrRRrrK", "KrrrrrrK", ".KKKKKK."],
    }
    s.stamp(20, 18, mouths[f], {"K": "ink0", "W": "stone4", "r": "coral0", "R": "coral1"}, rim=False)
    s.finish(rim_left=None, rim_right="cyan3")
    # sweat drop off the temple
    s.stamp(14, 8, [".C", "CC", "CW"], {"C": "cyan4", "W": "stone4"})
    lit(s, [(18, 16), (17, 15), (5, 36), (6, 35), (12, 29)], T)
    return s


# ============================================================================ Bouncer Brad (club-velvet-hangover)
def brad(f="portrait", mild=False) -> Sprite:
    """Brad from r3 at portrait size: bald dome, the brow shelf, small stern eyes, shades parked on top of his
    head, earpiece coil, a neck as wide as his head, the gold chain, arms folded over the MUM tattoo.
    Club rim light: magenta left, cyan right (as on his sprite)."""
    s = Sprite(48, 51)
    T = DEEP
    TEE = ["ink0", "ink1", "ink2", "ink3"]
    s.shape(s.mask_poly([(0, 51), (0, 34), (8, 29), (40, 29), (48, 34), (48, 51)]), TEE, shadow=(3, 2))
    s.stamp(14, 30, ["g................g", ".g..............g.", "..g............g..", "...gg........gg...", ".....gg....gg.....", ".......gGGg......."],
            {"g": "gold5", "G": "gold7"}, rim=False)
    # folded arms across the bottom: left forearm over right, MUM + heart on top
    s.shape(s.mask_poly([(0, 40), (40, 41), (44, 44), (42, 49), (0, 49)]), T, shadow=(2, 2), line="ink0")
    s.shape(s.mask_poly([(30, 44), (48, 42), (48, 51), (30, 51)]), T, line="ink0")
    s.stamp(4, 43, [".rr.rr..", "rRRrRRr.", "rRRRRRr.", ".rRRRr..", "..rRr...", "...r...."], {"r": "coral0", "R": "coral1"}, rim=False)
    from fonts import glyph
    x = 13
    for ch in "MUM":
        for j, row in enumerate(glyph("F5", ch)):
            for i, b in enumerate(row):
                if b == "#":
                    s.set(x + i, 43 + j, T[0])
        x += 4
    s.stamp(34, 40, ["KKKKK", "KdddK", "KdKdK"], {"K": "ink0", "d": T[2]})             # knuckles of the hidden hand
    # neck as wide as the head
    s.shape(s.mask_poly([(14, 22), (34, 22), (36, 31), (12, 31)]), T)
    s.stamp(15, 28, ["d................d"], {"d": T[1]}, rim=False)
    head = s.mask_ellipse(24, 15, 10, 11) | s.mask_poly([(14, 15), (34, 15), (34, 24), (29, 28), (19, 28), (14, 24)])
    s.shape(head, T, shadow=(3, 2), line="ink0")
    ear(s, 9, 14, T); ear(s, 34, 14, T, flip=True)
    # earpiece coil to the collar
    s.stamp(37, 16, ["CC", "C.", ".C", "C.", ".C", "C.", ".C", "C.", ".C", "C.", ".C", "C."], {"C": "cyan3"}, rim=False)
    s.stamp(18, 5, ["llll", "l..."], {"l": T[3]}, rim=False)                              # dome shine
    # shades parked on the dome
    s.stamp(13, 6, ["KKKKKKKKKKKKKKKKKKKKKK", ".KccccKKKKKKKKKccccK..", "..KkkKK......KKkkK..."][:3],
            {"K": "ink0", "c": "cyan2", "k": "ink2"}, rim=False)
    blink = f == "blink"
    # the brow shelf, small stern eyes
    s.stamp(14, 10, ["dddd............dddd", "ddddddd......ddddddd", ".bbbbbbdd..ddbbbbbb.", "........dddd........"], {"d": T[0], "b": T[1]}, rim=False)
    if not blink:
        s.stamp(16, 14, [".KKKK.....KKKK.", ".KCKK.....KKCK.", "..aa.......aa.."], {"K": "ink0", "C": "cyan3", "a": T[1]}, rim=False)
    else:
        s.stamp(16, 14, ["...............", ".KKKK.....KKKK.", "..aa.......aa.."], {"K": "ink0", "a": T[1]}, rim=False)
    s.stamp(22, 16, [".lc.", ".lc.", "llccd", "KccdK"], {"l": T[3], "c": T[2], "d": T[1], "K": T[0]}, rim=False)
    mouths = {
        "portrait": ["..........", ".KKKKKKKK.", "..aaaaaa.."],
        "blink":    ["..........", ".KKKKKKKK.", "..aaaaaa.."],
        "mouth1":   ["..KKKKKK..", ".KrrrrrrK.", "..KKKKKK.."],
        "mouth2":   [".KKKKKKKK.", "KWWWWWWWWK", "KrrRRRRrrK", ".KKKKKKKK."],
    }
    s.stamp(19, 22, mouths[f], {"K": "ink0", "W": "stone4", "r": "coral0", "R": "coral1", "a": T[1]}, rim=False)
    s.stamp(17, 24, ["d.d.....d.d"], {"d": T[1]}, rim=False)
    s.finish(rim_left="neon3", rim_right="cyan3")
    lit(s, [(15, 17), (15, 19), (16, 20)], T)
    return s


# ============================================================================ Kenzie Klout (content-house)
def kenzie(f="portrait", mild=False) -> Sprite:
    """Always live: a ponytail fountain with a giant scrunchie, ring-light catchlights, lash flicks, heart
    sticker, duck pout at rest, a cyan hoodie, and the phone on a selfie stick with the red REC dot."""
    s = Sprite(48, 51)
    T = MED
    HOOD = ["cyan1", "cyan2", "cyan3", "cyan4"]
    HAIR = ["gold0", "gold1", "gold2", "gold3"]
    # selfie stick + phone (behind the hood edge, in front of the background)
    s.shape(s.mask_poly([(1, 51), (3, 43), (13, 38), (35, 38), (45, 43), (47, 51)]), HOOD, shadow=(3, 2))
    s.shape(s.mask_ellipse(24, 40, 13, 4) & s.mask_rect(0, 36, 48, 6), HOOD, line="cyan0")       # hood bunched behind the neck
    s.line(19, 40, 18, 48, "stone4"); s.line(29, 40, 30, 48, "stone4")
    s.stamp(18, 48, ["W"], {"W": "stone4"}, rim=False); s.stamp(30, 48, ["W"], {"W": "stone4"}, rim=False)
    s.shape(s.mask_rect(19, 30, 10, 9), T)
    # ponytail fountain: from the crown up and over to the left
    tail = s.mask_poly([(19, 7), (14, 2), (8, 1), (3, 4), (2, 10), (5, 16), (9, 10), (13, 7), (18, 10)])
    s.shape(tail, HAIR, shadow=(2, 2), line="ink0")
    s.stamp(4, 4, ["..ll...", ".l..ll.", "l......"], {"l": "gold4"}, rim=False)
    head = s.mask_ellipse(24, 21, 10, 11) | s.mask_poly([(14, 22), (34, 22), (33, 29), (28, 34), (20, 34), (15, 29)])
    s.shape(s.mask_ellipse(24, 17, 12, 10) & s.mask_rect(0, 0, 48, 26), HAIR, shadow=(3, 2))
    s.shape(head, T, shadow=(3, 2), line="gold0")
    s.shape(s.mask_poly([(13, 18), (15, 11), (24, 9), (33, 11), (35, 18), (30, 13), (22, 13), (17, 15)]), HAIR, line="ink0")
    s.stamp(17, 10, ["..lll.....", "ll...lll.."], {"l": "gold4"}, rim=False)
    s.shape(s.mask_ellipse(19, 7, 3.5, 2.5), ["neon1", "neon2", "neon4", "neon5"], line="ink0")      # scrunchie
    s.stamp(12, 25, [".g.", "g.g", "g.g", ".g."], {"g": "gold6"}, rim=False); s.stamp(34, 25, [".g.", "g.g", "g.g", ".g."], {"g": "gold6"}, rim=False)
    blink = f == "blink"
    if not blink:
        s.stamp(15, 16, [
            "K.KKKK....KKKK.K",
            ".KKKKKK..KKKKKK.",
            ".KWKKWK..KWKKWK.",
            "..KKKK....KKKK..",
        ], {"K": "ink0", "W": "stone4"}, rim=False)
    else:
        s.stamp(15, 16, ["................", "K..............K", ".KKKKKK..KKKKKK.", "..aaaa....aaaa.."], {"K": "ink0", "a": T[1]}, rim=False)
    s.stamp(16, 14, ["bbbb......bbbb"], {"b": "gold1"}, rim=False)
    s.stamp(23, 21, [".l.", ".lc", "llcd", ".KK."], {"l": T[3], "c": T[2], "d": T[1], "K": T[0]}, rim=False)
    s.stamp(30, 23, [".n.n.", "nnnnn", ".nnn.", "..n.."], {"n": "neon4"}, rim=False)      # heart sticker
    s.stamp(15, 24, ["pp"], {"p": "neon2"}, rim=False)
    mouths = {
        "portrait": ["...nnn....", "..nNNNn...", "..nnnnn...", "...nnn...."],
        "blink":    ["...nnn....", "..nNNNn...", "..nnnnn...", "...nnn...."],
        "mouth1":   ["..nnnnn...", ".nKKKKKn..", ".nKrrrKn..", "..nnnnn..."],
        "mouth2":   [".nnnnnnnn.", "nKWWWWWWKn", "nKrrRRrrKn", ".nKKKKKKn.", "..nnnnnn.."],
    }
    s.stamp(19, 27, mouths[f], {"K": "ink0", "W": "stone4", "r": "coral0", "R": "coral1", "n": "neon3", "N": "neon5"}, rim=False)
    s.finish(rim_left=None, rim_right=None)
    # the selfie stick and the phone filming (after the outline)
    s.line(35, 47, 41, 16, "ink0"); s.line(36, 47, 42, 16, "stone2"); s.line(37, 47, 43, 16, "ink0")
    s.stamp(36, 2, [
        ".KKKKKKKKK.",
        "KsssssssssK",
        "KsrRcccccsK",
        "KsrRcccccsK",
        "KscccccccsK",
        "KsccCccccsK",
        "KscccccccsK",
        "KscccccccsK",
        "KscccccccsK",
        "KsssssssssK",
        ".KKKKKKKKK.",
        "....KsK....",
        "....KsK....",
        "....KsK....",
        "....KKK....",
    ], {"K": "ink0", "s": "ink2", "c": "cyan3", "C": "cyan5", "r": "coral2", "R": "coral3"})
    s.stamp(31, 40, [".KKKK..", "KccccKK", "KclccdK", "KccccdK", ".KdddK."], {"K": "ink0", "c": T[2], "l": T[3], "d": T[1]})
    lit(s, [(15, 22), (15, 24), (16, 25)], T)
    return s


KEEPERS = {
    "moms-basement": ("Mum", mum),
    "megamart": ("Deb", deb),
    "pawn-and-prosper": ("Vinnie Lowball", vinnie),
    "crypto-kiosk": ("Blaze Chainsworth", blaze),
    "bank-of-mild-regret": ("Gerald Overdraft", gerald),
    "polytechnic": ("Dean Cornelius Credential", dean),
    "gig-o-matic-hq": ("GIGI", gigi),
    "the-blocks": ("Trev the Caretaker", trev),
    "rent-a-hovel": ("Landon Lordsworth", landon),
    "kombucha-loft": ("Skye Ferment", skye),
    "swole-gym": ("Coach Brick Deltoid", brick),
    "club-velvet-hangover": ("Bouncer Brad", brad),
    "content-house": ("Kenzie Klout", kenzie),
}
MILD = {}


def render(lid, f, mild=False):
    cv = from_image(KEEPERS[lid][1](f, mild=mild).image())
    deorphan(cv)
    return cv


def build(ids=None):
    for lid, (name, fn) in KEEPERS.items():
        if ids and lid not in ids:
            continue
        out = ROOT / "art/keepers" / lid
        out.mkdir(parents=True, exist_ok=True)
        ims = []
        for f in FRAMES:
            cv = render(lid, f)
            cv.save(out / f"{f}.png")
            ims.append(cv.image())
        if lid in MILD:
            for f in FRAMES:
                render(lid, f, mild=True).save(out / f"{f}-mild.png")
            (out / "variants.json").write_text(json.dumps(
                {f"{f}.png": {"mild": f"{f}-mild.png"} for f in FRAMES} | {"note": MILD[lid]}, indent=1) + "\n")
        sheet = Image.new("RGBA", (48 * 4 + 15, 51), (27, 11, 42, 255))
        for k, im in enumerate(ims):
            sheet.alpha_composite(im, (k * 53, 0))
        upscale(sheet, 6).save(out / "sheet@6x.png")
        print("keeper", lid)


if __name__ == "__main__":
    build(sys.argv[1:] or None)
