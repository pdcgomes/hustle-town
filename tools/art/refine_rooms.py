#!/usr/bin/env python3
"""refine_rooms.py: hand finish of the PixelLab keepers and rooms (docs/art/explorations/keepers/snapped/), as refine_bank.py does for Gerald:
our words on top, soft edges where an arm was cut off, and talking and blinking frames. loc_sheets.py builds the shipped files from here.
  python3 tools/art/refine_rooms.py out.png     -> review sheet of every room with its keeper's four frames
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
from scene import ci, from_image  # noqa: E402

SRC = Path(__file__).resolve().parents[2] / "docs/art/explorations/keepers/snapped"


def src(name, w):
    cv = from_image(Image.open(SRC / f"{name}.png").convert("RGBA").crop((0, 0, w, 51)))
    on = np.pad(cv.b >= 0, 1).astype(int)                            # dust: a pixel with nothing beside it
    near = sum(np.roll(on, (dy, dx), (0, 1)) for dy in (-1, 0, 1) for dx in (-1, 0, 1)) - on
    cv.b[(near[1:-1, 1:-1] == 0)] = -1
    pale = [ci(c) for c in ("stone1", "stone2", "stone3", "stone4", "tan4", "tan5", "skin2", "skin3", "gold7", "gold8")]
    for y in (49, 50):                                               # the painter sometimes signs off with a pale line along the bottom
        row = cv.b[y][cv.b[y] >= 0]
        if len(row) and np.isin(row, pale).mean() > .5:
            cv.b[y] = cv.b[y - 1]
    return cv


def rows(cv, key, *lines):
    """Paint little rows of pixels: (y, x, "letters"), each letter a colour in key, a dot leaves the pixel alone."""
    for y, x, s in lines:
        for i, ch in enumerate(s):
            if ch != ".":
                cv.px(x + i, y, key[ch])


def edge(cv, left=None, right=None):
    """Close the outline where the body runs off the side; {row: inset} rounds a shoulder or an elbow."""
    w, h = cv.b.shape[1], cv.b.shape[0]
    for y in range(h):
        for ins, xs in ((left, range(w)), (right, range(w - 1, -1, -1))):
            n = (ins or {}).get(y, 0)
            xs = list(xs)
            if cv.b[y, xs[n]] >= 0:
                for x in xs[:n]:
                    cv.b[y, x] = -1
                cv.px(xs[n], y, "ink1")


# ------------------------------------------------------------------------------------------------ keepers
def gristle(f="portrait", mild=False):
    cv = src("gristle_1", 48)
    K = {"k": "ink1", "r": "coral1", "w": "stone4", "s": "brad3", "S": "brad4", "d": "brad2"}
    if f == "mouth1":
        rows(cv, K, (27, 26, "kkkkkk"), (28, 26, "kkrrkk"), (29, 26, "dkkkkd"))
    if f == "mouth2":
        rows(cv, K, (27, 26, "kwwwwk"), (28, 25, "kkkkkkk"), (29, 25, "kkrrrkk"), (30, 26, "kkkkkk"), (31, 26, "dssssd"))
    if f == "blink":
        rows(cv, K, (17, 19, "SSSSSS"), (18, 19, "kkkkkk"), (17, 29, "SSS"), (18, 29, "kkk"))
    edge(cv)
    ak.deorphan(cv)
    return cv


def brad(f="portrait", mild=False):
    cv = src("brad_1", 48)
    K = {"k": "ink0", "r": "coral1", "w": "stone4", "s": "gold4", "d": "gold3", "l": "gold1", "g": "stone3"}
    rows(cv, K, (16, 23, "sssss"), (17, 23, "ssssssss"), (17, 24, "llllll"), (18, 25, "dddd"))      # he had no mouth
    if f == "mouth1":
        rows(cv, K, (17, 24, "llllll"), (18, 24, "lkkkkl"), (19, 25, "llll"))
    if f == "mouth2":
        rows(cv, K, (16, 24, "llllll"), (17, 23, "lwwwwwl"), (18, 23, "lkkrrkl"), (19, 24, "lllll"))
    if f == "blink":                                                 # behind shades nobody sees a blink: the light slides across
        rows(cv, K, (9, 24, "k"), (8, 27, "g"), (9, 26, "gg"), (10, 25, "gg"))
    # MUM, on the forearm
    cv.rect(5, 43, 17, 7, "gold4"); cv.rect(4, 45, 19, 3, "gold4")
    cv.text("MUM", 6, 44, "ink1", None)
    edge(cv, {37: 3, 38: 2, 39: 1, 48: 1, 49: 2, 50: 3})
    ak.deorphan(cv)
    return cv


def vinnie(f="portrait", mild=False):
    cv = src("vinnie_1", 48)
    K = {"k": "ink1", "r": "coral1", "w": "stone4", "G": "gold6", "s": "tan5", "m": "skin2", "l": "brad2"}
    if f == "mouth1":
        rows(cv, K, (25, 17, "kkkkkk"), (26, 17, "lkrrkkl"), (27, 18, "llll"))
    if f == "mouth2":
        rows(cv, K, (25, 16, "kwwGwwk"), (26, 16, "kkkkkkk"), (27, 17, "krrrk"), (28, 18, "lll"))
    if f == "blink":
        rows(cv, K, (15, 16, "mmmm"), (16, 16, "mmmm"), (17, 16, "kkkk"), (18, 25, "kkkk"))
    # everything is forty
    cv.rect(29, 28, 15, 10, "ink1"); cv.rect(30, 29, 13, 8, "tan5"); cv.hline(30, 29, 13, "stone4")
    cv.text_c("$40", 36, 31, "coral1", None)
    edge(cv, {28: 3, 29: 2, 30: 1})
    ak.deorphan(cv)
    return cv


SKIN = {"k": "ink1", "r": "coral1", "p": "coral3", "w": "stone4", "c": "cyan4", "C": "cyan5", "g": "stone3"}


def talk(name, key, frames, extra=None):
    """A keeper from its painting: rows for mouth1, mouth2 and blink, then anything of ours on top."""
    def fn(f="portrait", mild=False):
        cv = src(name, 48)
        if frames.get("all"):
            rows(cv, SKIN | key, *frames["all"])
        if f in frames:
            fr = frames[f]
            fr(cv) if callable(fr) else rows(cv, SKIN | key, *fr)
        edge(cv)
        ak.deorphan(cv)
        if extra:
            extra(cv)
        return cv
    return fn


def badge(word, x, y, w, base="stone3", ink="ink1"):
    def put(cv):
        cv.rect(x, y, w, 9, "ink0"); cv.rect(x + 1, y + 1, w - 2, 7, base)
        cv.text_c(word, x + w // 2, y + 2, ink, None)
    return put


mum = talk("mum_1", {"s": "tan5", "m": "skin2"}, {
    "mouth1": ((30, 22, "kkkkk"), (31, 22, "krrrk"), (32, 23, "ppp")),
    "mouth2": ((29, 22, "kkkkk"), (30, 22, "kwwwk"), (31, 22, "kkkkk"), (32, 22, "krrrk"), (33, 23, "ppp")),
    "blink": ((22, 20, "sss"), (23, 20, "kkk"), (22, 26, "sss"), (23, 26, "kkk"))})
deb = talk("deb_1", {"s": "skin1", "m": "brad3"}, {
    "mouth1": ((28, 28, "pppp"), (29, 27, "pkkkkp"), (30, 27, "pkkkkp"), (31, 28, "pppp")),
    "mouth2": ((27, 28, "pppp"), (28, 27, "pwwwwp"), (29, 27, "pkkkkp"), (30, 27, "pkrrkp"), (31, 28, "pppp")),
    "blink": ((22, 23, "ssss"), (23, 23, "kkkk"), (22, 31, "sss"), (23, 31, "kkk"))}, badge("DEB", 22, 42, 17))
blaze = talk("blaze_1", {"m": "tan2"}, {
    "mouth1": ((28, 23, "kkkkkk"), (29, 24, "krrk"), (30, 24, "mmmm")),
    "mouth2": ((27, 23, "kkkkkk"), (28, 23, "kwwwwk"), (29, 23, "kkkkkk"), (30, 24, "krrk"), (31, 24, "mmmm")),
    "blink": ((17, 26, "gg"), (18, 25, "gg"), (19, 24, "gg"), (20, 23, "gg"))})
dean = talk("dean_2", {"s": "gold3", "m": "gold2"}, {
    "mouth1": ((25, 14, "kkkkkkkk"), (26, 15, "krrrrk"), (27, 18, "mmm")),
    "mouth2": ((24, 14, "kkkkkkkk"), (25, 14, "kwwwwwwk"), (26, 14, "kkrrrrkk"), (27, 18, "kkm")),
    "blink": ((16, 12, "ssss"), (17, 12, "kkkk"), (16, 22, "sss"), (17, 22, "kkkk"))})


def face_off(cv, x, y, w, h):
    cv.rect(x, y, w, h, "cyan0")


def gigi_o(cv):
    face_off(cv, 17, 19, 9, 7); rows(cv, SKIN, (21, 19, "cCCc"), (22, 18, "cc..cc"), (23, 19, "cccc"))


def gigi_ah(cv):
    face_off(cv, 17, 19, 9, 7); rows(cv, SKIN, (20, 18, "CCCCCC"), (21, 18, "CppppC"), (22, 18, "cppppc"), (23, 19, "cppc"), (24, 20, "cc"))


def gigi_blink(cv):
    face_off(cv, 13, 14, 15, 6); rows(cv, SKIN, (17, 14, "CCCCC"), (16, 22, "CCCCC"))


gigi = talk("gigi_1", {}, {"mouth1": gigi_o, "mouth2": gigi_ah, "blink": gigi_blink})
trev = talk("trev_1", {"s": "skin2", "m": "skin1"}, {
    "mouth1": ((28, 23, "kkkkk"), (29, 23, "krrk"), (30, 24, "mm")),
    "mouth2": ((27, 23, "kkkkk"), (28, 23, "kwwwk"), (29, 23, "kkkkk"), (30, 23, "krrk"), (31, 24, "mm")),
    "blink": ((17, 20, "ssss"), (18, 20, "kkkk"), (17, 29, "ss"), (18, 29, "kk"))},
    lambda cv: (cv.rect(30, 36, 9, 7, "stone3"), cv.text("$5", 31, 37, "coral1", None)))      # the tea is also a service
landon = talk("landon_1", {"s": "tan5", "m": "skin2"}, {
    "mouth1": ((24, 20, "kkkkkk"),),
    "mouth2": ((23, 22, "wwww"), (24, 20, "kkkkkk"), (25, 20, "krrrkk"), (26, 20, "krrk"), (27, 20, "mmm")),
    "blink": ((14, 21, "sssss"), (15, 21, "sssss"), (16, 21, "kkkk"), (17, 15, "sss"), (18, 15, "kkk"))})
skye = talk("skye_1", {"s": "gold3", "l": "gold2"}, {
    "mouth1": ((30, 21, "kkkkkk"), (31, 22, "krrk"), (32, 22, "llll")),
    "mouth2": ((29, 21, "kkkkkk"), (30, 21, "kwwwwk"), (31, 21, "kkrrkk"), (32, 22, "llll")),
    "blink": ((21, 18, "ssss"), (22, 18, "ssss"), (23, 18, "kkkk"), (21, 27, "sss"), (22, 27, "sss"), (23, 27, "kkk"))}, badge("CVO", 14, 42, 19))


def vest(cv):
    cv.rect(5, 42, 25, 9, "coral2"); cv.text_c("SWOLE", 17, 44, "stone4", None)


brick = talk("brick_2", {"s": "skin2"}, {
    "mouth1": ((23, 21, "kkkkkkkk"),),
    "mouth2": ((23, 21, "kkkkkkkk"), (24, 21, "krrrrrrk"), (25, 22, "kkkkkk")),
    "blink": ((14, 20, "ssss"), (15, 20, "kkkk"), (14, 29, "ss"), (15, 29, "kkk"))}, vest)
kenzie = talk("kenzie_1", {"s": "tan4", "n": "neon4"}, {
    "mouth1": ((26, 28, ".nnn."), (27, 28, "nkkkn"), (28, 28, "nkkkn"), (29, 28, ".nnn.")),
    "mouth2": ((25, 28, ".nnn."), (26, 28, "nwwwn"), (27, 28, "nkkkn"), (28, 28, "nkrkn"), (29, 28, ".nnn.")),
    "blink": ((20, 19, "ssssss"), (21, 19, "ssssss"), (22, 19, "sssssss"), (23, 19, "sssssss"), (24, 19, "kkkkkk"), (18, 30, "sss"), (19, 30, "ssss"), (20, 30, "sss"), (21, 30, "sss"), (22, 30, "kkkk"))})


# ------------------------------------------------------------------------------------------------ rooms
def sign(cv, x, y, w, h, base, lit, dark):
    cv.rect(x - 1, y - 1, w + 2, h + 2, "ink0"); cv.rect(x, y, w, h, base); cv.hline(x, y, w, lit); cv.hline(x, y + h - 1, w, dark)


def bunker(mild=False):
    cv = src("bunker_2", 112)
    sign(cv, 15, 34, 29, 13, "gold6", "gold7", "gold4")             # the safety record
    ak.deorphan(cv)
    cv.text_c("0 DAYS", 29, 35, "ink1", None); cv.text_c("NO FIRE", 29, 41, "coral0", None)
    return cv


def club(mild=False):
    cv = src("club_1", 112)
    cv.rect(10, 28, 36, 13, "neon0")                                # the rope: tied to a post at one end and to nothing at the other
    cv.hline(10, 28, 36, "ink0"); cv.hline(10, 40, 36, "ink0")
    cv.rect(24, 41, 5, 5, "ink1")
    ak.deorphan(cv)
    for x, y in ((7, 31), (8, 33), (8, 35), (9, 37), (10, 39), (10, 41), (11, 43), (12, 45), (14, 46)):
        cv.rect(x, y, 2, 2, "coral2")
    sign(cv, 14, 30, 41, 9, "ink1", "ink2", "ink0")
    cv.text("NO", 16, 32, "ink5", None); cv.text("REGRETS", 26, 32, "neon5", None)
    return cv


def pawn(mild=False):
    cv = src("pawn_1", 112)
    ak.deorphan(cv)
    for x in (5, 18):                                               # every dream has a price; it's the same price
        sign(cv, x, 23, 11, 7, "tan5", "stone4", "tan4")
        cv.text("40", x + 2, 24, "coral1", None)
    return cv



def calm(cv, x0, wall, glow, y1, base, dark):
    """The keeper's side: a quiet wall with a low glow, and a plain counter."""
    w = 112 - x0
    cv.rect(x0, 0, w, y1, wall)
    for y in range(3, y1 - 2):
        for x in range(x0 + 4, 112):
            d = ((x - 88) / 24) ** 2 + ((y - y1 / 2) / (y1 / 2)) ** 2
            if d < .7 or (d < 1 and (x + y) % 2):
                cv.px(x, y, glow)
    cv.hline(x0, y1, w, "brad3"); cv.hline(x0, y1 + 1, w, "ink0"); cv.rect(x0, y1 + 2, w, 13, base)
    for x in range(x0 + 4, 112, 6):
        cv.vline(x, y1 + 4, 9, dark)
    cv.hline(x0, y1 + 15, w, "ink0")


def lift(cv, name, x0, y0, w, h, dx, dy, skip=(), mild=False):
    """Carry a gag over from the scripted room."""
    import loc_vignettes as lv
    o = getattr(lv, name)(mild=mild)
    sk = [ci(c) for c in skip]
    for y in range(h):
        for x in range(w):
            if o.b[y0 + y, x0 + x] not in sk:
                cv.b[dy + y, dx + x] = o.b[y0 + y, x0 + x]


def moms(mild=False):
    cv = src("mum_room_1", 112)
    cv.hline(1, 4, 54, "stone1"); cv.vline(44, 4, 2, "stone1"); cv.vline(49, 4, 2, "stone1")
    lift(cv, "moms_basement", 23, 7, 8, 6, 43, 5, ("gold1", "gold2", "gold3", "stone2"), mild)      # the washing line, spicy or mild
    ak.deorphan(cv)
    sign(cv, 1, 9, 20, 9, "stone3", "tan3", "stone2"); cv.text("PLAN", 3, 11, "ink1", None)
    sign(cv, 29, 31, 15, 9, "tan3", "tan4", "tan2"); cv.text("TAX", 31, 33, "ink1", None)
    cv.rect(1, 32, 6, 8, "stone4"); cv.text("8", 2, 33, "ink1", None)
    return cv


def megamart(mild=False):
    cv = src("deb_room_1", 112)
    ak.deorphan(cv)
    sign(cv, 3, 41, 32, 8, "coral1", "coral2", "coral0"); cv.text("RETURNS", 5, 42, "stone4", None)
    return cv


def crypto(mild=False):
    cv = src("blaze_room_1", 112)
    cv.rect(29, 7, 21, 20, "cyan0"); cv.rect(29, 27, 23, 22, "ink1"); cv.hline(29, 27, 22, "ink0"); cv.rect(29, 44, 23, 5, "ink2")
    lift(cv, "crypto", 2, 31, 27, 12, 26, 34, ("ink1", "ink2", "ink3", "gold4", "tan2", "tan3"))      # the supercar, still cardboard
    ak.deorphan(cv)
    sign(cv, 28, 11, 21, 9, "ink0", "coral0", "coral0"); cv.text("-99%", 30, 13, "coral3", None)
    return cv


def poly(mild=False):
    cv = src("dean_room_3", 112)
    calm(cv, 61, "cyan0", "cyan1", 27, "brad0", "brad1")
    ak.deorphan(cv)
    sign(cv, 1, 39, 35, 9, "gold6", "gold7", "gold4"); cv.text("PROBABLY", 3, 41, "ink1", None)
    return cv


def gig(mild=False):
    cv = src("gigi_room_1", 112)
    ak.deorphan(cv)
    sign(cv, 17, 1, 19, 8, "ink1", "cyan3", "ink0"); cv.text("FLEX", 19, 2, "cyan5", None)
    sign(cv, 43, 12, 15, 9, "ink1", "ink2", "ink0"); cv.text("GIG", 45, 14, "neon5", None)
    return cv


def blocks(mild=False):
    cv = src("trev_room_1", 112)
    ak.deorphan(cv)
    sign(cv, 2, 1, 19, 8, "gold6", "gold7", "gold4"); cv.text("LIFT", 4, 2, "ink1", None)
    return cv


def hovel(mild=False):
    cv = src("landon_room_2", 112)
    ak.deorphan(cv)
    sign(cv, 4, 14, 11, 7, "stone3", "stone4", "stone2"); cv.text("$$", 6, 15, "coral1", None)
    sign(cv, 16, 16, 15, 7, "stone3", "stone4", "stone2"); cv.text("1BR", 18, 17, "ink1", None)
    return cv


def kombucha(mild=False):
    cv = src("skye_room_1", 112)
    ak.deorphan(cv)
    sign(cv, 31, 33, 25, 9, "green0", "green1", "ink1"); cv.text("PIVOT", 33, 35, "stone4", None)
    return cv


def swole(mild=False):
    cv = src("brick_room_1", 112)
    ak.deorphan(cv)
    cv.ellipse(27.5, 11.5, 5.5, 5.5, "ink0"); cv.ellipse(27.5, 11.5, 4.6, 4.6, "coral1"); cv.ellipse(27.5, 11.5, 3.2, 3.2, "stone4")
    cv.rect(26, 10, 4, 4, "ink1"); cv.line(25, 9, 30, 14, "coral1")                                # no selfies, says the mirror
    sign(cv, 42, 29, 16, 9, "gold6", "gold7", "gold4"); cv.text("JAN", 44, 31, "ink1", None)
    return cv


def content(mild=False):
    cv = src("kenzie_room_2", 112)
    calm(cv, 57, "ink2", "ink3", 28, "neon0", "ink2")
    ak.deorphan(cv)
    cx, cy = 48.5, 17.5                                                                           # the ring light
    for r, c in ((9.5, "ink0"), (8.6, "stone4"), (5.8, "neon6"), (5.0, "neon3")):
        cv.ellipse(cx, cy, r, r, c)
    cv.rect(47, 27, 3, 15, "ink0"); cv.vline(48, 27, 15, "stone1"); cv.line(47, 42, 43, 47, "ink0"); cv.line(49, 42, 53, 47, "ink0")
    sign(cv, 1, 11, 25, 21, "stone4", "stone4", "stone2")
    for k, (w, c) in enumerate((("FIGHT", "coral1"), ("SORRY", "cyan1"), ("MERCH", "green0"))):
        cv.text(w, 3, 13 + 6 * k, c, None)
    sign(cv, 15, 1, 24, 7, "coral1", "coral2", "coral0"); cv.rect(17, 3, 2, 2, "stone4"); cv.text("LIVE", 21, 2, "stone4", None)
    return cv



KEEPERS = {"burger-bunker": ("Sergeant Gristle", gristle), "club-velvet-hangover": ("Bouncer Brad", brad), "pawn-and-prosper": ("Vinnie Lowball", vinnie),
           "moms-basement": ("Mum", mum), "megamart": ("Deb", deb), "crypto-kiosk": ("Blaze Chainsworth", blaze), "polytechnic": ("Dean Cornelius Credential", dean),
           "gig-o-matic-hq": ("GIGI", gigi), "the-blocks": ("Trev the Caretaker", trev), "rent-a-hovel": ("Landon Lordsworth", landon),
           "kombucha-loft": ("Skye Ferment", skye), "swole-gym": ("Coach Brick Deltoid", brick), "content-house": ("Kenzie Klout", kenzie)}
ROOMS = {"burger-bunker": bunker, "club-velvet-hangover": club, "pawn-and-prosper": pawn, "moms-basement": moms, "megamart": megamart,
         "crypto-kiosk": crypto, "polytechnic": poly, "gig-o-matic-hq": gig, "the-blocks": blocks, "rent-a-hovel": hovel, "kombucha-loft": kombucha,
         "swole-gym": swole, "content-house": content}


def tidy(fn):
    def room(mild=False):
        cv = fn(mild=mild)
        ak.deorphan(cv)                                              # whatever the signs cut off
        return cv
    return room


ROOMS = {k: tidy(fn) for k, fn in ROOMS.items()}


if __name__ == "__main__":
    for lid in ("burger-bunker", "club-velvet-hangover", "pawn-and-prosper") if sys.argv[2:] == ["new"] else ():
        ROOMS.pop(lid)
    n = len(ROOMS)
    sh = Image.new("RGBA", (112 * 4 + 12, 55 * n), (90, 80, 100, 255))
    for j, lid in enumerate(ROOMS):
        v = ROOMS[lid]().image()
        for i, f in enumerate(("portrait", "mouth1", "mouth2", "blink")):
            m = v.copy(); m.alpha_composite(KEEPERS[lid][1](f).image(), (64, 0)); sh.paste(m, (i * 116, j * 55))
    sh.resize((sh.width * 4, sh.height * 4), 0).save(sys.argv[1])
