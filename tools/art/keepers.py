#!/usr/bin/env python3
"""keepers.py: keeper portraits for the location window (48x51, transparent, r3 hand kit).

Sergeant Gristle (burger-bunker): gruff ex-army fry cook. Silhouette: paper garrison cap with stripes,
bull neck, square jaw, walrus moustache. Gag: he chews a fry like a cigar, and he has lit it.
Frames are whole portraits of the same size, so the client swaps images (no patch offsets):
  portrait.png  rest (mouth shut under the moustache)
  mouth1.png    talking, half open
  mouth2.png    barking, wide open
  blink.png     eyes shut (rest mouth)
Talk = alternate mouth1/mouth2/portrait at 8-10 fps; blink every few seconds for ~120 ms.

  python3 tools/art/keepers.py   -> art/keepers/burger-bunker/*.png (+ sheet@6x.png, review only)
"""
from __future__ import annotations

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

OUT = ROOT / "art/keepers/burger-bunker"
SKIN = ["brad0", "brad1", "brad2", "brad3", "brad4"]          # deep skin, darkest -> lightest
TEE = ["ink0", "green0", "green0", "green1"]                   # army-green tee (deep, shadow, base, lit)
APRON = ["stone0", "stone1", "stone2", "stone3"]
CAP = ["stone0", "stone2", "stone3", "stone4"]
GREY = ["ink2", "stone1", "stone2", "stone3"]                  # grizzled hair, brows, moustache


def gristle(frame: str = "portrait") -> Sprite:
    s = Sprite(48, 51)
    # ---- torso: army tee, apron bib with grease, dog tags
    s.shape(s.mask_poly([(0, 51), (1, 43), (11, 37), (37, 37), (46, 42), (48, 51)]), TEE, shadow=(3, 2))
    s.shape(s.mask_poly([(14, 40), (34, 40), (35, 51), (13, 51)]), APRON, line="ink0", shadow=(2, 1))
    s.line(14, 40, 18, 35, "stone2"); s.line(34, 40, 30, 35, "stone1")          # apron neck straps
    s.stamp(17, 44, ["gg..", "ggG.", ".g..", "....", "...gg", "...gG"], {"g": "gold3", "G": "gold2"}, rim=False)
    s.stamp(27, 46, ["g.", "gg"], {"g": "gold3"}, rim=False)
    s.line(20, 37, 23, 42, "stone3"); s.line(27, 37, 24, 42, "stone3")         # dog-tag chain
    s.stamp(23, 42, ["KK", "WS", "SS", "KK"], {"K": "ink0", "W": "stone4", "S": "stone3"}, rim=False)
    # sergeant stripes on the left sleeve
    s.stamp(3, 43, ["G...G", ".G.G.", "..G..", "G...G", ".G.G.", "..G.."], {"G": "gold6"}, rim=False)
    # ---- bull neck
    s.shape(s.mask_rect(15, 30, 18, 9), SKIN[:4])
    s.stamp(15, 36, ["aaaaaaaaaaaaaaaaaa"], {"a": "brad1"}, rim=False)
    # ---- head: big square jaw, flat back, slight lean right
    head = s.mask_ellipse(24, 20, 12, 12) | s.mask_poly([(12, 21), (36, 21), (36, 32), (31, 37), (18, 37), (13, 32)])
    s.shape(head, SKIN[1:], shadow=(3, 2), line="ink0")
    # ear (left; he faces three-quarters right)
    s.stamp(9, 20, [".KKK.", "KbccK", "KcbbK", "KcbcK", "KbbcK", ".KKK."], {"K": "ink0", "b": "brad2", "c": "brad3"})
    # grizzled flat-top showing at the temple and back of the head
    s.stamp(11, 13, ["..ssss", ".sSsSs", "sSsSs.", "sssS..", "ss...."], {"s": "stone1", "S": "stone2"}, rim=False)
    # ---- face: brows knitted down into a V, squinting eyes, frown crease
    lids = frame == "blink"
    s.stamp(15, 15, [
        "GGG...........GGG.",
        "gGGGG.......GGGGg.",
        ".ggGGGG...GGGGgg..",
        "...KKKgG.GgKKK....",
    ], {"G": "stone3", "g": "stone1", "K": "ink0"}, rim=False)
    s.stamp(23, 16, ["a", "a"], {"a": "brad1"}, rim=False)            # the frown crease
    eyes = [".KKKK.....KKKKK.", "aWWKWa...aWWKKWa", ".aaaa.....aaaaa."] if not lids else \
           [".bbbb.....bbbbb.", "aKKKKa...aKKKKKa", ".aaaa.....aaaaa."]
    s.stamp(16, 18, eyes, {"K": "ink0", "W": "stone4", "a": "brad1", "b": "brad2"}, rim=False)
    # scar through the left brow and cheek
    s.stamp(18, 14, ["c", ".", ".", ".", ".", "c", "c", ".c"], {"c": "brad4"}, rim=False)
    # broken boxer's nose: lit bridge, a bulb, dark nostrils, shadow on the right
    s.stamp(22, 20, [
        "..ld...",
        "..ld...",
        "..lcd..",
        ".llccd.",
        "lcccccd",
        "lccccdd",
        ".KK.KK.",
    ], {"l": "brad4", "c": "brad3", "d": "brad1", "K": "brad0"}, rim=False)
    # stubble clusters on the jaw
    s.stamp(14, 29, ["d.d", ".d.", "...", "d.d"], {"d": "brad1"}, rim=False)
    s.stamp(33, 30, ["d.", ".d", "d."], {"d": "brad1"}, rim=False)
    s.stamp(23, 35, ["d.d.d"], {"d": "brad1"}, rim=False)
    # ---- mouth (under the moustache), per frame
    mouths = {
        "portrait": ["..KKKKKK..", "...aaaa..."],
        "blink":    ["..KKKKKK..", "...aaaa..."],
        "mouth1":   [".KKKKKKKK.", ".KWWWWWWK.", "..KrrrrK..", "...KKKK..."],
        "mouth2":   ["KKKKKKKKKK", "KWWWWWWWWK", "KrrrrrrrrK", "KrrRRRRrrK", ".KWWWWWWK.", "..KKKKKK.."],
    }
    s.stamp(21, 31, mouths[frame], {"K": "ink0", "W": "stone4", "r": "coral0", "R": "coral1", "a": "brad1"}, rim=False)
    # walrus moustache: bristly, hanging past the mouth corners
    s.stamp(19, 28, [
        "...GGGG.GGGG...",
        ".GGgGGgGGgGGgG.",
        "GgGGgGGGgGGgGGG",
        "Gg.g..g..g..gGg",
        "g............Gg" if frame == "portrait" or frame == "blink" else "g.............g",
    ], {"G": "stone2", "g": "stone1"}, rim=False)
    # ---- the fry cigar, lit (right corner of the mouth), a curl of smoke
    fy = 33 if frame in ("portrait", "blink") else (34 if frame == "mouth1" else 35)
    s.stamp(33, fy - 1, ["KKKKKKKK.", "yyyyyyyrK", "ooooooorK", "KKKKKKKK."],
            {"K": "ink0", "y": "gold7", "o": "gold5", "r": "coral3"})
    # ---- paper garrison cap with chevrons, set at an angle
    cap = s.mask_poly([(11, 12), (24, 6), (37, 9), (37, 13), (24, 13), (12, 15)])
    s.shape(cap, CAP, shadow=(2, 1), line="ink0")
    s.stamp(18, 9, ["K...K", ".K.K.", "..K.."], {"K": "coral1"}, rim=False)
    s.line(24, 7, 36, 11, "stone2")                                         # the paper fold
    s.finish(rim_left=None, rim_right=None)
    # after the outline: smoke wisp and the ember glint cut through it
    for (x, y, c) in ((42, fy - 3, "stone2"), (43, fy - 4, "stone2"), (42, fy - 6, "stone1"), (43, fy - 7, "stone1"),
                      (41, fy, "gold7")):
        s.set(x, y, c)
    # gold key from the upper left: lit pixels on brow ridge, cheekbone, cap
    for (x, y) in ((15, 18), (14, 22), (16, 25), (13, 16)):
        if s.get(x, y) and s.get(x, y).startswith("brad"):
            s.set(x, y, "brad4")
    return s


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    ims = []
    for f in ("portrait", "mouth1", "mouth2", "blink"):
        cv = from_image(gristle(f).image())
        deorphan(cv)                       # the ship gate's orphan rule (stubble/brow strays)
        cv.save(OUT / f"{f}.png")
        im = cv.image()
        ims.append(im)
    sheet = Image.new("RGBA", (48 * 4 + 15, 51), (27, 11, 42, 255))
    for k, im in enumerate(ims):
        sheet.alpha_composite(im, (k * 53, 0))
    upscale(sheet, 6).save(OUT / "sheet@6x.png")
    print("keepers ok")


if __name__ == "__main__":
    main()
