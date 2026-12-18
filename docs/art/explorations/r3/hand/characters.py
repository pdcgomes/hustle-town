"""Round-3 hand-pixelled characters at the new scale (standard adult = 60 px sole-to-crown).

Run: python docs/art/explorations/r3/hand/characters.py  -> writes r3/hand/*.png (native) + *@6x.png
"""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from kit import Sprite  # noqa: E402
from pixmap import upscale  # noqa: E402  (kit puts tools/art on the path)

SKIN_TAN = ["tan0", "tan1", "tan3", "tan4"]
NEON = ["neon0", "neon1", "neon3", "neon4"]


# ====================================================================== CHIP SHIMMER
def chip() -> Sprite:
    """Host. Silhouette: towering quiff + padded 80s shoulders on pin legs. Gag: the grin and the mic."""
    s = Sprite(50, 76, ox=2, oy=6)
    G = 67  # first row below the shoes
    INK = ["ink0", "ink1", "ink2", "ink3"]
    # legs: skinny plum tux trousers with a satin stripe
    s.shape(s.mask_poly([(15, 46), (21, 46), (20, 63), (16, 63)]), INK)
    s.shape(s.mask_poly([(23, 46), (29, 46), (29, 63), (24, 63)]), INK, line="ink0")
    s.line(16, 48, 16, 62, "ink4")
    s.line(25, 48, 25, 62, "ink4")
    # white patent shoes, toes to the right
    s.shape(s.mask_poly([(12, 63), (21, 63), (21, G - 1), (11, G - 1)]), ["stone1", "stone2", "stone3", "stone4"])
    s.shape(s.mask_poly([(23, 63), (31, 63), (35, 65), (35, G - 1), (23, G - 1)]), ["stone1", "stone2", "stone3", "stone4"], line="ink0")
    s.stamp(13, 63, ["W"], {"W": "stone4"}, rim=False)
    s.stamp(26, 63, ["WW"], {"W": "stone4"}, rim=False)
    # jacket: padded shoulders wider than everything else on him
    jacket = s.mask_poly([(7, 29), (12, 26), (32, 26), (38, 29), (36, 42), (32, 48), (13, 48), (9, 42)])
    s.shape(jacket, NEON, shadow=(3, 2))
    # fold from the armpit and the shoulder-pad seam
    s.line(11, 37, 14, 45, "neon2")
    s.line(34, 36, 31, 45, "neon1")
    s.line(9, 30, 12, 28, "neon5")
    # shirt V + lapels: white shirt and black tie must pop at 1x (the tux read)
    s.shape(s.mask_poly([(16, 27), (28, 27), (22, 40)]), ["stone3", "stone3", "stone4", "stone4"], deep=None, rim=False)
    s.stamp(13, 26, [
        "qppq..........qppq",
        ".qppq........qppq.",
        ".qpppq......qpppq.",
        "..qpppq....qpppq..",
        "..qpppq...qppppq..",
        "...qppq..qpppq....",
        "...qppq..qppq.....",
        "....qppqqppq......",
        ".....qpqqpq.......",
        "......qqqq........",
        ".......qq.........",
    ], {"p": "neon1", "q": "neon0"}, rim=False)
    s.stamp(18, 27, ["KkK.KkK", "KkkKkkK", "Kk...kK"], {"k": "ink2", "K": "ink0"}, rim=False)
    # sequins: 2 px clusters on the lit side, dark sequins in the shadow
    lit = [(10, 33), (13, 39), (16, 43), (12, 46), (27, 33), (29, 38), (26, 43), (21, 45), (8, 37), (31, 30)]
    for i, (x, y) in enumerate(lit):
        s.stamp(x, y, ["oO"] if i % 2 else ["O", "o"], {"o": "neon6", "O": "neon5"}, rim=False)
    for x, y in [(33, 40), (30, 44), (35, 34), (24, 46)]:
        s.stamp(x, y, ["n."], {"n": "neon4"}, rim=False)
    # left sleeve (his right): open-palm "welcome, hustlers!"
    s.shape(s.mask_poly([(8, 29), (13, 32), (10, 40), (6, 45), (2, 43), (6, 37)]), NEON, line="neon0")
    s.stamp(1, 43, ["WW", ".WW"], {"W": "stone4"}, rim=False)
    s.stamp(-1, 42, [
        "...KK.......",
        "..KfeK......",
        ".KfeeK.KK...",
        "KfeedeKfeK..",
        "KeeeeeeeeK..",
        "KddeeeeddK..",
        ".KcddddcK...",
        "..KKKKKK....",
    ], {"K": "ink0", "f": "tan5", "e": "tan4", "d": "tan3", "c": "tan1"})
    # right sleeve (his left): elbow out, fist up holding the mic at the chin
    s.shape(s.mask_poly([(33, 29), (38, 31), (41, 38), (38, 41), (34, 35)]), NEON, line="neon0")
    s.shape(s.mask_poly([(37, 39), (41, 37), (38, 29), (35, 30)]), NEON, line="neon0")
    s.stamp(35, 29, ["WWW"], {"W": "stone4"}, rim=False)
    # head: big jaw, chin juts right
    s.shape(s.mask_rect(18, 24, 8, 4), SKIN_TAN, rim=False)
    head = s.mask_ellipse(22, 16.5, 9.5, 9.5) | s.mask_poly([(14, 18), (31, 17), (30, 24), (27, 27), (18, 27), (14, 23)])
    s.shape(head, SKIN_TAN, shadow=(2, 2), line="ink0")
    s.stamp(12, 14, ["KK..", "KdcK", "KcbK", "KdbK", ".KK."], {"K": "ink0", "d": "tan3", "c": "tan2", "b": "tan1"})
    # face: squint + raised brow, pale goggle rings, nose, too-white grin
    s.stamp(15, 9, [
        "..................",
        "..sss....ssss.....",
        ".s...ss.s....s....",
        ".ffffff..fffffff..",
        ".fKKKKf..fWCCKWf..",
        ".ffffff..ffWWWff..",
        "..eeffd...fffff.d.",
        ".eee..d....ddd.d..",
        "..e........ddcd...",
        "..KKKKKKKKKKKKKKKd.",
        "..KWWWWWWWWWWWWWKd.",
        "...KWwWwWwWwWwWKdd.",
        "...dKKKKKKKKKKKdd..",
        "....ddrrrrrrrdd....",
        "......ddddddd......",
    ], {"s": "stone1", "f": "tan5", "K": "ink0", "W": "stone4", "w": "stone3", "C": "cyan3",
        "d": "tan2", "c": "tan1", "r": "tan4", "e": "tan4"}, rim=False)
    # pompadour: short silver sides, a towering wave that crests forward over the brow
    s.shape(s.mask_poly([(12, 13), (12, 8), (16, 6), (20, 9), (15, 14)]), ["stone0", "stone1", "stone2", "stone3"], line="ink0")
    quiff = s.mask_poly([(14, 9), (14, 3), (17, -1), (22, -4), (29, -5), (35, -3), (38, 1), (38, 5), (35, 8), (33, 5), (30, 6), (27, 9), (22, 10), (17, 10)])
    s.shape(quiff, ["stone0", "stone1", "stone2", "stone3"], shadow=(1, 2), line="ink0")
    s.stamp(15, -4, [
        "........4444.....",
        "......44....444..",
        "....44..111....4.",
        "...4..11...11...4",
        "..4..1..4444..1..",
        "....1..4....4..1.",
        "...1..4...111....",
        "..1..4...1.......",
        "......4..........",
    ], {"4": "stone4", "1": "stone1"}, rim=False)
    s.stamp(34, 5, ["00", "0K", "K."], {"0": "stone0", "K": "ink0"}, rim=False)
    # the quiff casts a hard shadow band on the forehead
    s.stamp(16, 10, ["bbbbbbbbbbbbbb"], {"b": "tan1"}, rim=False)
    # microphone: chrome ball at the grin, black handle into the fist
    s.stamp(31, 17, [
        ".KKKK.",
        "KhWhxK",
        "KWhxhK",
        "KhxhzK",
        ".KKKK.",
        "..KkK.",
        "..KkK.",
        ".KKkKK",
        "KeeeeK",
        "KdeedK",
        "KcdddK",
        ".KKKK.",
    ], {"K": "ink0", "h": "stone3", "W": "stone4", "x": "stone1", "z": "stone0", "k": "ink3",
        "e": "tan4", "d": "tan3", "c": "tan1"})
    # gold medallion
    s.stamp(20, 31, [".gG.", "gyGg", "guyg", ".gg."], {"g": "gold6", "G": "gold7", "y": "gold5", "u": "gold4"}, rim=False)
    s.finish(rim_rows=(0, 63))
    return s


# ====================================================================== GIG GOBLIN
SKIN = ["skin0", "skin1", "skin2", "skin3"]
GREEN = ["green0", "green0", "green1", "green2"]
CORAL = ["coral0", "coral1", "coral2", "coral3"]
HELMET = ["gold3", "gold4", "gold6", "gold7"]


def gig() -> Sprite:
    """Courier. Silhouette: a hunched question mark under a box bigger than he is.
    Gags: a 1-star rating sticker, three phones strapped to one forearm, phone-glow face."""
    s = Sprite(56, 76, ox=2, oy=6)
    G = 67
    # legs: black cycling shorts, knobbly shins, mid-stride
    s.shape(s.mask_poly([(19, 42), (25, 42), (23, 52), (19, 52)]), ["ink0", "ink1", "ink2", "ink3"])
    s.shape(s.mask_poly([(19, 52), (22, 52), (20, 62), (17, 62)]), SKIN)
    s.shape(s.mask_poly([(26, 42), (32, 42), (36, 50), (32, 52)]), ["ink0", "ink1", "ink2", "ink3"], line="ink0")
    s.shape(s.mask_poly([(32, 51), (35, 50), (36, 62), (33, 62)]), SKIN, line="ink0")
    s.stamp(18, 50, ["KKKKK"], {"K": "ink0"})
    # battered trainers, front one flapping open at the toe
    s.shape(s.mask_poly([(13, 61), (21, 61), (22, G - 1), (12, G - 1)]), ["stone0", "stone1", "stone2", "stone3"])
    s.shape(s.mask_poly([(31, 61), (38, 61), (43, 63), (43, G - 1), (31, G - 1)]), ["stone0", "stone1", "stone2", "stone3"], line="ink0")
    s.stamp(12, 65, ["cccccccccc"], {"c": "coral1"}, rim=False)
    s.stamp(31, 65, ["ccccccccc._"], {"c": "coral1"}, rim=False)
    s.stamp(40, 64, ["_", "K"], {"K": "ink0"}, rim=False)
    # THE BOX: front, top and side faces, mint thermal bag, bigger than him
    s.shape(s.mask_poly([(2, 4), (20, 4), (20, 41), (2, 41)]), GREEN, shadow=(2, 2))
    s.shape(s.mask_poly([(2, 4), (7, -1), (26, -1), (20, 4)]), ["green1", "green1", "green2", "green3"], line="green0", rim=False)
    s.shape(s.mask_poly([(21, 4), (26, -1), (26, 35), (21, 40)]), ["green0", "green0", "green0", "green1"], line="ink0", rim=False)
    # lid seam, zip pulls, reflective strip
    s.line(3, 8, 19, 8, "green0")
    s.stamp(15, 9, ["ss", ".s"], {"s": "stone2"}, rim=False)
    s.line(3, 34, 19, 34, "stone2")
    s.line(3, 35, 19, 35, "stone1")
    # the 1-star rating sticker: one gold star, four empty ones
    s.stamp(3, 15, [
        "WWWWWWWWWWWWWWWWW",
        "W.y...K...K...K.W",
        "WyGy.KWK.KWK.KWKW",
        "W.y...K...K...K.W",
        "WWWWWWWWWWWWWWWWW",
    ], {"W": "stone3", ".": "stone4", "y": "gold5", "G": "gold7", "K": "stone1"}, rim=False)
    # a receipt escaping the lid
    s.stamp(9, -3, ["WW", "Ww", ".Ww", ".wW", "..W"], {"W": "stone4", "w": "stone2"}, rim=False)
    # hoodie torso, hunched forward
    torso = s.mask_poly([(17, 27), (25, 21), (32, 23), (35, 31), (33, 43), (19, 43), (17, 36)])
    s.shape(torso, CORAL, shadow=(2, 2), line="ink0")
    s.stamp(18, 42, ["kkkkkkkkkkkkkkk"], {"k": "coral0"}, rim=False)
    # strap over the shoulder
    s.line(22, 22, 25, 36, "green0")
    s.line(23, 22, 26, 36, "green1")
    # hood bunched behind the neck
    s.shape(s.mask_ellipse(27, 22, 4, 3), CORAL, line="coral0", rim=False)
    # head: big, thrust forward and down at the phone
    s.shape(s.mask_ellipse(35.5, 20.5, 8, 8.5), SKIN, shadow=(2, 2), line="ink0")
    # face: visor shadow, heavy-lidded eye staring down at the phone, bags, stubble, chewed lip
    s.stamp(29, 17, [
        "bbbbbbbbbbbbbb",
        "..KK....KKKKK.",
        ".KcbK..bbbbbbK",
        ".KbcK...WWWKW.",
        "..KK....bKKKb.",
        "........bbbb..",
        "..............",
        "....s.s.......",
        ".....s.s.KKKK.",
        "....s.s..KrrK.",
    ], {"K": "ink0", "W": "stone4", "b": "skin1", "c": "skin2", "s": "skin1", "r": "coral1"}, rim=False)
    # nose: long, hooked, catching the phone glow
    s.stamp(42, 21, ["Kdc", "KdcK", "KddcK", ".KKdK", "...K"], {"K": "ink0", "d": "skin2", "c": "skin3"})
    # helmet: yellow dome + visor, phone clamped on top
    helmet = s.mask_ellipse(34.5, 15, 9.5, 6) & s.mask_rect(20, 0, 30, 17)
    s.shape(helmet, HELMET, shadow=(2, 2), line="ink0")
    s.shape(s.mask_poly([(37, 15), (45, 14), (46, 16), (38, 17)]), HELMET, line="ink0", rim=False)
    s.stamp(30, 11, ["K.K.K"], {"K": "gold4"}, rim=False)
    s.stamp(27, 12, ["yyy"], {"y": "gold7"}, rim=False)
    s.stamp(32, 4, ["KKKKKK", "KCCcCK", "KCcCCK", "KKKKKK", "..KK.."], {"K": "ink0", "C": "cyan4", "c": "cyan5"})
    # near arm: elbow down, forearm up to the phone; a third phone strapped to the wrist
    s.shape(s.mask_poly([(27, 26), (32, 27), (33, 37), (29, 38)]), CORAL, line="ink0")
    s.shape(s.mask_poly([(29, 34), (33, 37), (44, 31), (42, 28)]), CORAL, line="ink0")
    s.stamp(33, 29, [
        "KKKKK",
        "KGgGK",
        "KgRgK",
        "KGgGK",
        "KKKKK",
    ], {"K": "ink0", "g": "green2", "G": "green3", "R": "coral2"}, rim=False)
    # the phone in hand, screen lighting the chin
    s.stamp(42, 25, [
        ".KKKK",
        "KCCcK",
        "KCcCK",
        "KCCCK",
        "KeeeeK",
        "KdeedK",
        ".KKKK.",
    ], {"K": "ink0", "C": "cyan5", "c": "cyan4", "e": "skin3", "d": "skin2"})
    s.stamp(39, 27, ["x", "x"], {"x": "cyan3"}, rim=False)
    s.finish(rim_rows=(0, 62))
    return s


# ====================================================================== THE INFLUENCER
DEEP = ["brad0", "brad1", "brad2", "brad3"]
HAIR = ["gold0", "gold0", "gold1", "gold2"]


def influencer() -> Sprite:
    """Influencer. Silhouette: a tall exclamation mark inside a ring-light halo.
    Gags: the ring light is her halo, duck-lip pout, a tiny dog in the handbag."""
    s = Sprite(56, 88, ox=6, oy=16)
    G = 67
    # ring light: drawn first so it sits behind her head like a halo
    ring = s.mask_ellipse(21.5, 3, 15.5, 15.5) - s.mask_ellipse(21.5, 3, 13.5, 13.5)
    s.shape(ring, ["stone1", "stone2", "stone4", "stone4"], shadow=(1, 1), deep=None, rim=False)
    glow = s.mask_ellipse(21.5, 3, 13.5, 13.5) - s.mask_ellipse(21.5, 3, 12.5, 12.5)
    for (x, y) in glow:
        if (x + y) % 2 == 0:
            s.set(x, y, "neon6")
    # pole from the ring down to her raised fist
    s.shape(s.mask_rect(36, 3, 2, 21), ["stone0", "stone0", "stone1", "stone2"], rim=False)
    # platform trainers
    for x0 in (12, 23):
        s.shape(s.mask_poly([(x0, 60), (x0 + 8, 60), (x0 + 9, 62), (x0 + 9, G - 1), (x0, G - 1)]), ["stone1", "stone2", "stone4", "stone4"], line="ink0")
        s.stamp(x0, 64, ["nnnnnnnnnn"], {"n": "neon4"}, rim=False)
        s.stamp(x0, 66, ["kkkkkkkkkk"], {"k": "neon2"}, rim=False)
    # tracksuit trousers, hip cocked to her left (our right), flared hems, side stripe
    s.shape(s.mask_poly([(15, 39), (22, 39), (20, 56), (21, 60), (13, 60), (15, 55)]), NEON, shadow=(2, 1))
    s.shape(s.mask_poly([(21, 38), (30, 37), (29, 55), (31, 60), (23, 60), (24, 54)]), NEON, shadow=(2, 1), line="neon1")
    s.line(14, 44, 14, 58, "stone4")
    s.line(29, 42, 30, 58, "neon6")
    # bare midriff + crop top
    s.shape(s.mask_poly([(16, 35), (28, 35), (29, 39), (15, 39)]), DEEP, rim=False)
    s.stamp(22, 37, ["K"], {"K": "brad0"}, rim=False)
    s.shape(s.mask_poly([(13, 27), (30, 27), (29, 35), (15, 35)]), NEON, line="neon1")
    s.line(15, 34, 28, 34, "neon5")
    # neck
    s.shape(s.mask_rect(19, 22, 6, 6), DEEP, rim=False)
    # left arm: hand on hip, handbag hooked on the elbow
    s.shape(s.mask_poly([(14, 28), (17, 30), (12, 36), (15, 38), (13, 40), (8, 35)]), DEEP, line="ink0")
    # raised arm to the pole
    s.shape(s.mask_poly([(28, 27), (33, 29), (37, 30), (36, 33), (31, 32)]), DEEP, line="ink0")
    s.shape(s.mask_poly([(34, 31), (37, 31), (38, 22), (35, 22)]), DEEP, line="ink0")
    s.stamp(33, 19, [".KKKK.", "KdeedK", "KdddcK", "KcddcK", ".KKKK."], {"K": "ink0", "d": "brad3", "e": "brad4", "c": "brad2"})
    # handbag with a tiny dog peeking out
    s.shape(s.mask_poly([(4, 37), (12, 37), (13, 44), (3, 44)]), ["ink0", "ink1", "ink2", "ink3"], line="ink0")
    s.stamp(4, 36, ["gggggggg"], {"g": "gold6"}, rim=False)
    s.stamp(6, 39, ["gG"], {"g": "gold5", "G": "gold7"}, rim=False)
    s.stamp(3, 30, [
        ".KK...KK.",
        "KvwK.KwvK",
        "KwWWWWWwK",
        "KWKKWKKWK",
        ".KWWkWWK.",
        "..KWrWK..",
        "...KKK...",
    ], {"K": "ink0", "v": "stone2", "w": "stone3", "W": "stone4", "k": "ink0", "r": "coral3"})
    s.line(5, 36, 9, 33, "gold5")
    # head
    s.shape(s.mask_ellipse(22, 15, 8.5, 9.2), DEEP, shadow=(2, 2), line="ink0")
    # big curly hair + bun, texture placed as 2-3 px curls
    hair = (s.mask_ellipse(21.5, 11, 10.5, 7.5) | s.mask_ellipse(20.5, -1.5, 8.5, 7) | s.mask_poly([(11, 11), (15, 11), (14, 23), (11, 22)])) - s.mask_poly([(16, 12), (32, 9), (31, 23), (16, 23)])
    s.shape(hair, HAIR, shadow=(2, 2), line="ink0")
    for x, y in [(15, -4), (19, -7), (23, -5), (14, 0), (18, -1), (22, -1), (25, 1), (13, 5), (17, 4), (24, 5), (28, 6), (12, 10), (12, 15), (13, 19)]:
        s.stamp(x, y, ["hH", "h."], {"h": "gold2", "H": "gold3"}, rim=False)
    # heart sunglasses pushed up into the hair
    s.stamp(17, 7, ["KK.KK..KK.KK", "KNNKNNKKNNKN", ".KNNNK..KNNK", "..KNK....KK."], {"K": "ink0", "N": "neon4"}, rim=False)
    # face: lashes, side-eye to camera, contour, duck-lip pout, hoop earring
    s.stamp(17, 12, [
        "..........K......",
        "..KKK....KKKK....",
        ".K.WWK...WWKK....",
        "...KK.....KK.....",
        "...........cc....",
        "...........cc....",
        "..........ccc....",
        "........KMMMK....",
        ".......KoMMMMK...",
        "........KMMMK....",
    ], {"K": "ink0", "W": "stone4", "c": "brad2", "M": "neon3", "o": "neon5"}, rim=False)
    s.stamp(15, 18, ["gg.", "g.g", ".gg"], {"g": "gold6"}, rim=False)
    s.finish(rim_rows=(-12, 60))
    return s


# ====================================================================== THE CRYPTO BRO
TEAL = ["ink0", "cyan0", "cyan1", "cyan2"]  # dark navy puffer so the diamond hands pop
DENIM = ["ink0", "ink1", "ink2", "ink3"]

DIAMOND_GUN = [  # faceted crystal hand doing a finger gun, pointing right
    "..KK.......",
    ".KCK.......",
    ".KcK.......",
    "KWCcKKKKK..",
    "KCWccCCCcKK",
    "KcCWcccccbK",
    "KbccCcbKKK.",
    "KbbcccbK...",
    ".KbbbbK....",
    "..KKKK.....",
]
DIAMOND = {"K": "ink0", "W": "stone4", "C": "cyan5", "c": "cyan4", "b": "cyan3"}


def crypto() -> Sprite:
    """Crypto Bro. Silhouette: an inverted triangle (puffer vest) on pin legs, laser beams out of the head.
    Gags: literal diamond hands doing finger guns, laser eyes, a coin pendant with an up arrow."""
    s = Sprite(66, 76, ox=4, oy=6)
    G = 67
    # skinny jeans + chunky white sneakers
    s.shape(s.mask_poly([(18, 43), (23, 43), (22, 62), (18, 62)]), DENIM)
    s.shape(s.mask_poly([(24, 43), (29, 43), (30, 62), (25, 62)]), DENIM, line="ink0")
    for x0, x1 in ((14, 23), (24, 34)):
        s.shape(s.mask_poly([(x0, 61), (x1 - 1, 61), (x1 + 1, 63), (x1 + 1, G - 1), (x0, G - 1)]), ["stone1", "stone2", "stone4", "stone4"], line="ink0")
        s.stamp(x0, 65, ["c" * (x1 - x0 + 2)], {"c": "stone1"}, rim=False)
        s.stamp(x0 + 2, 63, ["nn"], {"n": "neon4"}, rim=False)
    # tee sleeves / arms behind the vest
    s.shape(s.mask_poly([(7, 28), (12, 28), (11, 38), (6, 37)]), ["ink2", "ink3", "ink4", "ink5"], line="ink0")
    s.shape(s.mask_poly([(37, 28), (43, 29), (45, 35), (40, 36)]), ["ink2", "ink3", "ink4", "ink5"], line="ink0")
    # puffer vest: huge, baffled, sleeveless
    vest = s.mask_poly([(6, 27), (14, 22), (34, 22), (42, 27), (39, 44), (16, 44), (9, 36)])
    s.shape(vest, TEAL, shadow=(3, 2))
    for y in (27, 31, 35, 39):  # baffle seams with a lit roll above each
        s.line(8, y, 41, y, "ink0")
        s.line(9, y - 1, 40, y - 1, "cyan1")
        s.line(9, y - 3, 30, y - 3, "cyan2")
    # tee showing through the zip
    s.shape(s.mask_poly([(21, 23), (27, 23), (27, 44), (21, 44)]), ["ink2", "ink3", "ink4", "ink5"], line="ink0", rim=False)
    # coin pendant with an up arrow
    s.stamp(22, 29, [".gggg.", "gGGyGg", "gGKKyg", "gKyKKg", "gyKyyg", ".gggg."], {"g": "gold5", "G": "gold7", "y": "gold6", "K": "gold3"}, rim=False)
    s.line(24, 23, 22, 28, "gold6")
    s.line(25, 23, 27, 28, "gold6")
    # neck: thick
    s.shape(s.mask_rect(19, 20, 10, 4), SKIN, rim=False)
    # head: big, square jaw, stubble, smug smirk
    head = s.mask_ellipse(24, 13.5, 9.5, 9.5) | s.mask_poly([(16, 15), (33, 15), (32, 23), (17, 23)])
    s.shape(head, SKIN, shadow=(2, 2), line="ink0")
    s.stamp(15, 11, [
        "...................",
        "......KKK...KKKKK..",
        "..KK..........K....",
        ".KcbK..RWR...RWWWR.",
        ".KbcK...R.....RR.aa",
        "..KK..............a",
        "..b.............ccK",
        "...................",
        "..........KKKKKK.K.",
        "..bbbbbbbbbbKKbbbb.",
        "...bbbbbbbbbbbbbbb.",
        ".....bbbbbbbbbbbb..",
    ], {"K": "ink0", "W": "stone4", "R": "coral3", "b": "skin1", "c": "skin2", "a": "skin3"}, rim=False)
    # backwards cap: dome + brim poking out behind, snapback arch over the forehead
    cap = s.mask_ellipse(23.5, 7.5, 10, 5.5) & s.mask_rect(0, -2, 50, 12)
    s.shape(cap, ["ink1", "ink2", "ink4", "ink5"], shadow=(2, 1), line="ink0")
    s.shape(s.mask_poly([(7, 8), (15, 7), (15, 10), (8, 10)]), ["ink1", "ink2", "ink3", "ink4"], line="ink0")
    s.stamp(25, 8, ["K..K", ".hh."], {"K": "ink2", "h": "gold1"}, rim=False)
    s.stamp(21, 3, ["G"], {"G": "gold6"}, rim=False)
    # diamond hands: finger guns, one high, one low across the body
    s.stamp(42, 28, DIAMOND_GUN, DIAMOND)
    s.shape(s.mask_poly([(9, 36), (13, 36), (24, 40), (23, 43), (11, 40)]), SKIN, line="ink0")
    s.stamp(23, 36, DIAMOND_GUN, DIAMOND)
    s.finish(rim_rows=(0, 62))
    # laser eyes: emissive, drawn after the outline pass so they cut through it
    for x in range(33, 64):
        s.set(x, 14, "stone4" if x < 40 else "neon6")
        s.set(x, 15, "neon5" if x < 50 else "coral3")
        if x % 2 == 0:
            s.set(x, 13, "coral3" if x < 54 else "coral2")
        elif x < 52:
            s.set(x, 16, "coral2")
    return s


# ====================================================================== PORTRAITS (48x51, like Chip's)
def gig_portrait() -> Sprite:
    """Thousand-yard stare lit from below by the phone; helmet, phone mount, stubble, hooked nose."""
    s = Sprite(48, 51)
    # hoodie shoulders, hood bunched up behind, backpack strap
    s.shape(s.mask_poly([(1, 51), (4, 44), (14, 39), (34, 39), (44, 43), (47, 51)]), CORAL, shadow=(3, 2))
    s.shape(s.mask_ellipse(14, 41, 9, 5), CORAL, line="coral0")
    s.shape(s.mask_poly([(6, 42), (11, 40), (15, 51), (9, 51)]), GREEN, line="ink0")
    s.line(10, 42, 13, 50, "green2")
    s.stamp(20, 40, ["w.......w", "w.......w", "w.......w", "W.......W"], {"w": "stone3", "W": "stone4"}, rim=False)
    # neck
    s.shape(s.mask_rect(18, 33, 13, 8), SKIN)
    # head
    s.shape(s.mask_ellipse(24, 24, 13, 13.5) | s.mask_poly([(14, 30), (36, 28), (34, 36), (26, 39), (18, 37)]), SKIN, shadow=(3, 2), line="ink0")
    # ear
    s.stamp(8, 21, [".KKK.", "KbccK", "KcbbK", "KcbcK", "KbbcK", ".KKK."], {"K": "ink0", "b": "skin1", "c": "skin2"})
    # face: sagging brows, heavy lids, eyes sliding down to the phone, bags, stubble, chewed lip
    s.stamp(14, 17, [
        "bbbbbbbbbbbbbbbbbbbb",
        "...KKK.......KKK....",
        "..K...KK...KK...K...",
        "..................a.",
        "..KKKKK....KKKKKK...",
        ".KbbbbbK..KbbbbbbK..",
        ".KWWWKWK..KWWWWKWK..",
        "..bWWKK....bWWWKK...",
        "..abbbb....abbbbb...",
        "..aaaa..c...aabbb...",
        "..c.....cc..........",
        ".ccc..........b.....",
        "..c.................",
        "...........KKKKKK...",
        "..bbbbbbbbKrWrrrKb..",
        "..bbbbbbbbbKKKKKbb..",
        "...bbbbbbbbbbbbbbb..",
        ".....bbbbbbbbbbbb...",
    ], {"K": "ink0", "W": "stone4", "b": "skin1", "a": "skin0", "c": "skin3", "r": "coral1"}, rim=False)
    # sweat drop on the temple
    s.stamp(12, 19, [".W", "WC", "CC"], {"W": "stone4", "C": "cyan4"}, rim=False)
    # long hooked nose (no interior line: it reads by value, lit cyan from below)
    s.shape(s.mask_poly([(31, 24), (36, 27), (40, 31), (38, 33), (32, 32)]), SKIN, shadow=(1, 1), deep=(0, 1))
    # helmet + visor + strap
    helmet = s.mask_ellipse(23, 16, 16, 11) & s.mask_rect(0, 0, 48, 17)
    s.shape(helmet, HELMET, shadow=(3, 2), line="ink0")
    s.shape(s.mask_poly([(30, 13), (44, 13), (46, 16), (31, 17)]), HELMET, line="ink0")
    s.stamp(14, 8, ["K..K..K", "K..K..K", "K..K..K"], {"K": "gold4"}, rim=False)
    s.stamp(10, 9, ["yyy", "yy."], {"y": "gold7"}, rim=False)
    s.line(11, 17, 13, 31, "ink1")
    # phone clamped on top of the helmet
    s.stamp(19, 0, ["KKKKKKK", "KCCcCCK", "KCcCCcK", "KKKKKKK", "..KKK.."], {"K": "ink0", "C": "cyan4", "c": "cyan5"})
    s.finish(rim_left=None, rim_right=None)
    # phone glow from below: nose underside, nostril, jaw line re-expressed in the cyan ramp
    s.stamp(32, 31, [".....", "xxxxx"], {"x": "cyan3"}, rim=False)
    s.stamp(35, 30, ["a"], {"a": "skin0"}, rim=False)
    s.stamp(32, 25, ["cc", ".cc", "..cc"], {"c": "skin3"}, rim=False)
    for x, y in [(26, 38), (27, 38), (28, 37), (29, 37), (30, 36), (31, 36), (32, 35), (33, 35), (34, 34)]:
        if s.c[y][x] and s.c[y][x].startswith("skin"):
            s.c[y][x] = "cyan3"
    return s


def influencer_portrait() -> Sprite:
    """Selfie pout in her own ring light: ring catch-lights in the eyes, glossy duck lips, giant bun."""
    s = Sprite(48, 51)
    # ring light behind everything
    ring = s.mask_ellipse(24, 22, 23.5, 23.5) - s.mask_ellipse(24, 22, 21.5, 21.5)
    s.shape(ring, ["stone1", "stone2", "stone4", "stone4"], shadow=(1, 1), deep=None)
    for (x, y) in s.mask_ellipse(24, 22, 21.5, 21.5) - s.mask_ellipse(24, 22, 20.5, 20.5):
        if (x + y) % 2 == 0:
            s.set(x, y, "neon6")
    # crop-top shoulders
    s.shape(s.mask_poly([(3, 51), (7, 44), (16, 41), (32, 41), (41, 44), (45, 51)]), DEEP, shadow=(3, 2))
    s.shape(s.mask_poly([(8, 51), (11, 47), (37, 47), (40, 51)]), NEON, line="neon1")
    s.stamp(13, 43, ["n", "n", "n", "n"], {"n": "neon3"}, rim=False)
    s.stamp(34, 43, ["n", "n", "n", "n"], {"n": "neon3"}, rim=False)
    s.shape(s.mask_rect(19, 34, 11, 9), DEEP)
    # head
    s.shape(s.mask_ellipse(24, 25, 12, 13) | s.mask_poly([(14, 30), (34, 30), (31, 37), (24, 40), (17, 37)]), DEEP, shadow=(3, 2), line="ink0")
    # hair: volume round the face + a huge curly bun
    hair = (s.mask_ellipse(24, 20, 15, 11) | s.mask_ellipse(24, 6, 11, 8) | s.mask_poly([(9, 20), (14, 20), (14, 36), (9, 34)])
            | s.mask_poly([(34, 20), (39, 20), (39, 33), (35, 34)])) - s.mask_poly([(14, 21), (34, 21), (34, 40), (14, 40)])
    s.shape(hair, HAIR, shadow=(2, 2), line="ink0")
    for x, y in [(16, 1), (21, -1), (27, 0), (31, 3), (15, 6), (20, 5), (25, 4), (30, 8), (17, 10), (12, 14), (23, 9), (35, 14),
                 (10, 21), (37, 22), (10, 27), (37, 28), (28, 12)]:
        s.stamp(x, y, ["hH", "h."], {"h": "gold2", "H": "gold3"}, rim=False)
    # heart sunglasses pushed up
    s.stamp(14, 15, [
        ".KK.KK.....KK.KK.",
        "KNNKNNK...KNNKNNK",
        "KNoNNNKKKKKNoNNNK",
        ".KNNNK.....KNNNK.",
        "..KNK.......KNK..",
        "...K.........K...",
    ], {"K": "ink0", "N": "neon4", "o": "neon6"}, rim=False)
    # face: winged lashes, ring catch-lights, contour, glossy duck lips
    s.stamp(14, 23, [
        ".KK...........KK..",
        "..KKKKK....KKKKK..",
        "..KWWKWK..KWKWWK..",
        "..KWKWKK..KKWKWK..",
        "...KKKK....KKKK...",
        "..............c...",
        "..............c...",
        ".............ccK..",
        "..........KKK.....",
        "........KKMMMKK...",
        ".......KMoMMMMMK..",
        "........KMMMMMK...",
        ".........KKKKK....",
    ], {"K": "ink0", "W": "stone4", "c": "brad2", "M": "neon3", "o": "neon6"}, rim=False)
    s.stamp(15, 29, [".hh", "hh.", "..."], {"h": "brad4"}, rim=False)  # lit cheekbone
    s.stamp(28, 29, ["h"], {"h": "brad4"}, rim=False)  # nose tip
    s.stamp(16, 32, ["b", "b"], {"b": "brad1"}, rim=False)  # beauty mark + contour
    s.stamp(32, 32, ["b"], {"b": "brad1"}, rim=False)
    # hoop earrings
    s.stamp(9, 30, [".gg.", "g..g", "g..g", ".gg."], {"g": "gold6"}, rim=False)
    s.stamp(35, 30, [".gg.", "g..g", "g..g", ".gg."], {"g": "gold6"}, rim=False)
    s.finish(rim_left=None, rim_right=None)
    return s


def crypto_portrait() -> Sprite:
    """Smug smirk, gold tooth, laser eyes cutting the frame, backwards cap, puffer collar."""
    s = Sprite(48, 51)
    # puffer collar + tee + coin
    s.shape(s.mask_poly([(0, 51), (2, 43), (12, 38), (36, 38), (46, 43), (48, 51)]), TEAL, shadow=(3, 2))
    s.line(2, 47, 46, 47, "ink0")
    s.line(3, 46, 45, 46, "cyan2")
    s.shape(s.mask_poly([(18, 39), (30, 39), (28, 51), (20, 51)]), ["ink2", "ink3", "ink4", "ink5"], line="ink0")
    s.stamp(21, 44, [".gggg.", "gGGyGg", "gGKKyg", "gKyKKg", "gyKyyg", ".gggg."], {"g": "gold5", "G": "gold7", "y": "gold6", "K": "gold3"})
    s.line(20, 39, 22, 44, "gold6")
    s.line(28, 39, 26, 44, "gold6")
    # thick neck
    s.shape(s.mask_rect(15, 31, 18, 9), SKIN)
    # head: square jaw
    s.shape(s.mask_ellipse(24, 22, 13, 13) | s.mask_poly([(11, 24), (37, 24), (36, 36), (30, 39), (17, 39), (12, 35)]), SKIN, shadow=(3, 2), line="ink0")
    s.stamp(8, 21, [".KKK.", "KbccK", "KcbbK", "KcbcK", "KbbcK", ".KKK."], {"K": "ink0", "b": "skin1", "c": "skin2"})
    # backwards cap
    cap = s.mask_ellipse(24, 14, 15, 9) & s.mask_rect(0, 0, 48, 17)
    s.shape(cap, ["ink1", "ink2", "ink4", "ink5"], shadow=(3, 2), line="ink0")
    s.shape(s.mask_poly([(0, 13), (10, 11), (11, 16), (1, 17)]), ["ink1", "ink2", "ink3", "ink4"], line="ink0")
    s.stamp(22, 13, ["K....K", ".hhhh."], {"K": "ink2", "h": "gold1"}, rim=False)
    s.stamp(23, 6, ["G"], {"G": "gold6"}, rim=False)
    # face: smug lids, glowing eyes, smirk with a gold tooth, stubble
    s.stamp(13, 17, ["bbbbbbbbbbbbbbbbbbbbbb"], {"b": "skin1"}, rim=False)
    s.stamp(14, 27, [".aa", "aa.", "a.."], {"a": "skin3"}, rim=False)
    s.stamp(13, 18, [
        "......................",
        "..KKKKK.....KKKKKKK...",
        "......................",
        "..KKKKK.....KKKKKKK...",
        ".KRWWWRK...KRWWWWWRK..",
        "..RRRRR.....RRRRRRR...",
        "......................",
        ".................aa...",
        "..................a...",
        "...............ccccK..",
        "......................",
        "......KK.........KK...",
        ".......KKKKKKKKKKK....",
        "..........KGKW........",
        "..bbbbbbbbb....bbbbb..",
        "...bbbbbbbbbbbbbbbb...",
        ".....bbbbbbbbbbbbb....",
    ], {"K": "ink0", "W": "stone4", "R": "coral3", "G": "gold6", "b": "skin1", "c": "skin2", "a": "skin3"}, rim=False)
    s.finish(rim_left=None, rim_right=None)
    # lasers: emissive, out of both eyes and off the right edge of the frame
    for y0, x0 in ((22, 21), (22, 33)):
        for x in range(x0, 48):
            s.set(x, y0, "stone4" if x < x0 + 4 else "neon6")
            s.set(x, y0 + 1, "neon5" if x < x0 + 8 else "coral3")
            if x % 2 == 0:
                s.set(x, y0 - 1, "coral3")
    return s


SPRITES = {"chip": chip, "gig": gig, "influencer": influencer, "crypto": crypto,
           "gig_portrait": gig_portrait, "influencer_portrait": influencer_portrait, "crypto_portrait": crypto_portrait}


def main(names=None):
    out = HERE
    for name, fn in SPRITES.items():
        if names and name not in names:
            continue
        sp = fn()
        im = sp.image() if name.endswith("_portrait") else sp.trim()
        im.save(out / f"{name}.png")
        upscale(im, 6).save(out / f"{name}@6x.png")
        b = im.getchannel("A").getbbox()
        print(name, im.size, "height", b[3] - b[1])


if __name__ == "__main__":
    main(sys.argv[1:])
