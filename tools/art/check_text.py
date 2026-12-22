#!/usr/bin/env python3
"""check_text.py: can every painted word be read? Finds each word in the shipped PNGs and judges it.

  python3 tools/art/check_text.py

A word passes when its exact letterforms are in the image (every stroke one colour, every counter open), it is
whole, a clear 1 px margin runs all round it, and every pixel beside a stroke differs from it by CONTRAST in
OKLab lightness. Vignettes are judged with each keeper frame in front, and the board with the week clock on.
The list below is the inventory of painted words: a new sign goes in here too. Exit code 1 if any word fails.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fonts  # noqa: E402
from check import PAL_L, index_map  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CONTRAST = 0.2
P, S, V = ("F5P", 1), ("F5", 1), ("F7", 1)

TALL = json.loads((ROOT / "art/board/tall/board.json").read_text())          # the phone map: no loose M or RENT sign
BOARD = ["MUM'S", "CEO", "BUNKER", "25 HRS", "MEGAMART", "-50%", "M", "PAWN", "CRYPTO", "-99%", "BANK", "0.01%",
         ("WK", S), "POLYTECH", "GIG", "O", "MAT", "RENT", "BLOCKS", "FREE", "HOVELS", "TO", "I", "LET", "BUS", "NEVER",
         ("HUSTLE", S), ("TOWN", S), "KOMBUCHA", "SWOLE", "VELVET", "HANGOVER", "LIVE", "CONTENT"]
ROOMS = {  # location: (words in the room, words on the keeper)
    "moms-basement": (["TAX", "PLAN", "8"], []),
    "burger-bunker": (["0 DAYS", "NO FIRE"], []),
    "megamart": (["RETURNS"], ["DEB"]),
    "pawn-and-prosper": (["40"], ["$40"]),
    "crypto-kiosk": (["-99%"], []),
    "bank-of-mild-regret": (["SAFE", "0.01%"], []),
    "polytechnic": (["PROBABLY"], []),
    "gig-o-matic-hq": (["FLEX", ("GIG", ("F7", 2))], []),
    "the-blocks": (["LIFT"], [("$", V), "5"]),
    "rent-a-hovel": ([("$$", V), "1BR"], []),
    "kombucha-loft": (["PIVOT"], ["CVO"]),
    "swole-gym": (["JAN"], ["SWOLE"]),
    "club-velvet-hangover": (["NO", "REGRETS"], ["MUM"]),
    "content-house": (["LIVE", "FIGHT", "SORRY", "MERCH"], []),
}
TITLE = ["OPEN SINCE", "TUESDAY", "NOW HIRING", "NOW FIRING", "HONK", "CEO", "BURGER", "BUNKER", ("VELVET", V), "HANGOVER",
         ("$", V), "PAWN &", "PROSPER", ("CITY HALL", V), "BACK IN", "5 YEARS", "RENT", "TO LET"]


def load(rel) -> Image.Image:
    return Image.open(ROOT / rel).convert("RGBA")


def over(base: Image.Image, *layers) -> np.ndarray:
    im = base.copy()
    for layer, xy in layers:
        im.alpha_composite(layer, xy)
    return index_map(im)[0]


def glyphs(word, font, sp) -> np.ndarray:
    rows = max(len(fonts.glyph(font, c)) for c in word)
    m = np.zeros((rows + 2, fonts.text_width(word, font, sp) + 2), bool)
    x = 1
    for c in word:
        g = fonts.glyph(font, c)
        for j, r in enumerate(g):
            for i, b in enumerate(r):
                m[j + 1, x + i] = b == "#"
        x += len(g[0]) + sp
    return m


def best(idx: np.ndarray, m: np.ndarray):
    """Best (contrast, x, y) over every place the word's ink is one colour and nothing else in its box is."""
    H, W = idx.shape
    h, w = m.shape
    ys, xs = np.nonzero(m)
    base = idx[ys[0]:H - h + 1 + ys[0], xs[0]:W - w + 1 + xs[0]]
    ok = base >= 0
    for y, x in zip(ys, xs):
        ok = ok & (idx[y:H - h + 1 + y, x:W - w + 1 + x] == base)
    near = np.zeros_like(m)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            near |= np.roll(np.roll(m, dy, 0), dx, 1)
    near &= ~m
    out = (-1.0, 0, 0)
    for y, x in np.argwhere(ok).tolist():
        box = idx[y:y + h, x:x + w]
        ink = int(base[y, x])
        if (box[~m] == ink).any() or (box[near] < 0).any():
            continue
        c = float(np.abs(PAL_L[box[near]] - PAL_L[ink]).min())
        out = max(out, (c, x + 1, y + 1))
    return out


def jobs():
    for mode in ("", "-mild"):
        for wk in (1, 24):
            yield f"board{mode} week {wk}", over(load(f"art/board/board{mode}.png"), (load(f"art/board/clock/week-{wk:02d}.png"), (325, 19))), BOARD + [(str(wk), V)]
            c = TALL["clock"]
            yield f"tall board{mode} week {wk}", over(load(f"art/board/tall/board{mode}.png"), (load(f"art/board/clock/week-{wk:02d}.png"), (c["x"], c["y"]))), ["BAIL"] + [w for w in BOARD if w not in ("M", "RENT")] + [(str(wk), V)]
    for lid, (room, who) in ROOMS.items():
        d = ROOT / "art/locations" / lid
        for v in sorted(d.glob("vignette*.png")):
            if "@" in v.name:
                continue
            for f in ("portrait", "mouth1", "mouth2", "blink"):
                k = load(f"art/keepers/{lid}/{f}.png")
                im = over(Image.open(v).convert("RGBA"), (k, (64, 0)))
                yield f"{lid}/{v.stem}+{f}", im, room
                if who:
                    yield f"{lid}/{v.stem}+{f} keeper", im[:, 63:], who
    sky, patch = load("art/ui/title/sky.png"), load("art/ui/title/front-mild.png")
    import json
    at = json.loads((ROOT / "art/ui/title/title.json").read_text())["mild"]
    front = load("art/ui/title/front.png")
    yield "title", over(sky, (front, (0, 0))), TITLE + ["BIG BUNS", "LOOSE MORALS"]
    yield "title mild", over(sky, (front, (0, 0)), (patch, (at["x"], at["y"]))), TITLE + ["40% BEEF", "LOOSE CHANGE"]
    yield "blimp", over(load("art/ui/title/blimp.png")), ["RENT DUE"]
    yield "pass", over(load("art/ui/scene/pass.png")), ["NO PEEKING", "APPLAUSE"]
    yield "winner", over(load("art/ui/scene/winner.png")), ["WORLD'S OKAYEST HUSTLER", "TEARS", ("1", V), ("2", V), ("3", V)]
    yield "scores", over(load("art/ui/scene/scores.png")), [("THE DAMAGE SO FAR", ("F7", 2))]
    yield "clout icon", over(load("art/ui/icon/fam-clout.png")), ["99"]
    for n in "123":
        yield f"medal {n}", over(load(f"art/ui/icon/medal-{n}.png")), [n]
    yield "wealth icon", over(load("art/ui/icon/fam-wealth.png")), [("$", V)]


def main() -> int:
    n = bad = 0
    for name, idx, words in jobs():
        for w in words:
            word, (font, sp) = (w, P) if isinstance(w, str) else w
            c, x, y = best(idx, glyphs(word, font, sp))
            n += 1
            if c < CONTRAST:
                bad += 1
                print(f"FAIL {name}: {word!r} " + ("not found whole and clear" if c < 0 else f"contrast {c:.2f} at {x},{y}"))
            elif "-v" in sys.argv:
                print(f"ok   {name}: {word!r} at {x},{y} contrast {c:.2f}")
    print(f"{n} words, {bad} failing")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
