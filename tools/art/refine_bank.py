#!/usr/bin/env python3
"""refine_bank.py: hand finish of the PixelLab bank room and Gerald (docs/art/explorations/bakeoff/).

The generator paints the mood; this script makes it ours: the vault slides left of the keeper, the wall behind
his head is calmed so he stands out, stray pixels go, our signs go on, and he gets talking and blinking frames.
  python3 tools/art/refine_bank.py     -> docs/art/explorations/bakeoff/final/{vignette,portrait,mouth1,mouth2,blink}.png
"""
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
from scene import C, chk, from_image  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
B = ROOT / "docs/art/explorations/bakeoff"
OUT = B / "final"


def room():
    a = Image.open(B / "snapped/bank_pixflux_1.png").convert("RGBA").crop((0, 1, 112, 52))
    im = Image.new("RGBA", (112, 51)); im.paste(a, (-24, 0))
    cv = from_image(im)
    # pink and mint specks on the marble and floor
    for y in range(51):
        for x in range(60):
            c = cv.get(x, y)
            if c == C["neon6"]:
                cv.px(x, y, "stone3")
            elif 8 <= x <= 56 and c in (C["green0"], C["green1"], C["green2"]):
                cv.px(x, y, "stone0" if y < 38 else "ink3")
    # the keeper's side: a quiet teal wall with a low glow, a plain counter and floor
    cv.rect(61, 0, 51, 30, "cyan0")
    cv.rect(61, 0, 51, 2, "ink1"); cv.hline(61, 2, 51, "stone0"); cv.hline(61, 3, 51, "ink1")
    for y in range(5, 28):
        for x in range(66, 112):
            d = ((x - 88) / 25) ** 2 + ((y - 17) / 14) ** 2
            if d < .7 or (d < 1 and chk(x, y)):
                cv.px(x, y, "cyan1")
    for x in (61, 109):
        cv.rect(x, 3, 3, 27, "ink2"); cv.vline(x, 3, 27, "stone0")
    cv.rect(61, 30, 51, 1, "brad2"); cv.rect(61, 31, 51, 1, "ink0"); cv.rect(61, 32, 51, 13, "gold0")
    for x in range(63, 112, 6):
        cv.vline(x, 34, 9, "gold1")
    cv.rect(61, 45, 51, 1, "ink0"); cv.rect(61, 46, 51, 5, "gold1")
    ak.deorphan(cv)
    # our words: the reassuring lintel and the generous rate
    cv.rect(19, 0, 27, 10, "ink0"); cv.rect(20, 1, 25, 8, "stone3")
    x = cv.text("SAFE", 22, 2, "ink3", None); cv.text("*", x, 2, "coral1", None)
    cv.rect(1, 36, 24, 11, "ink0"); cv.rect(2, 37, 22, 9, "gold1"); cv.hline(2, 37, 22, "gold3")
    cv.text("0.01%", 3, 39, "gold7", None)
    cv.vline(5, 47, 4, "ink0"); cv.vline(19, 47, 4, "ink0")
    return cv


def gerald(frame):
    im = Image.open(B / "snapped/gerald_proflash_1.png").convert("RGBA").crop((0, 1, 48, 52))
    pal = {k: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,) for k, h in
           {"skin": "#FFDDB0", "mid": "#DC9F7A", "line": "#6E3A26", "ink": "#1B0B2A", "red": "#A81E3A", "tooth": "#FFF1D6", "teal": "#0E7380", "grey": "#9C8798"}.items()}
    for y in range(8, 24):                      # teal flecks in his hair read as noise at this size
        for x in range(48):
            if im.getpixel((x, y)) == pal["teal"]:
                im.putpixel((x, y), pal["grey"])

    def row(y, x, s):
        for i, ch in enumerate(s):
            if ch != ".":
                im.putpixel((x + i, y), pal[{"s": "skin", "m": "mid", "l": "line", "k": "ink", "r": "red", "w": "tooth"}[ch]])
    if frame == "mouth1":
        row(29, 24, "lllll"); row(30, 24, "lkkl"); row(31, 24, "smms")
    if frame == "mouth2":
        row(28, 24, ".lll."); row(29, 24, "lwwwl"); row(30, 24, "lkkkl"); row(31, 24, "lrrl"); row(32, 24, "smms")
    if frame == "blink":
        row(17, 22, "mmm"); row(18, 21, "mssm"); row(19, 21, "kkkk"); row(17, 29, "mm"); row(18, 28, "mss"); row(19, 28, "kkk")
    cv = from_image(im); ak.deorphan(cv)
    return cv


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    room().save(OUT / "vignette.png")
    for f in ("portrait", "mouth1", "mouth2", "blink"):
        gerald(f).save(OUT / f"{f}.png")
    v = Image.open(OUT / "vignette.png").convert("RGBA")
    sh = Image.new("RGBA", (112 * 2 + 4, 51 * 2 + 4), (90, 80, 100, 255))
    for i, f in enumerate(("portrait", "mouth1", "mouth2", "blink")):
        m = v.copy(); m.alpha_composite(Image.open(OUT / f"{f}.png").convert("RGBA"), (64, 0)); sh.paste(m, ((i % 2) * 116, (i // 2) * 55))
    sh.resize((sh.width * 6, sh.height * 6), 0).save(OUT / "sheet@6x.png")
