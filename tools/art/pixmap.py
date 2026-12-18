"""Tiny helpers for Hustle Town's character-map sprites (the format used in pixel-club.html).

A sprite is a list of equal-ish strings plus a legend {char: 'ramp+step'}; '.' and ' ' are transparent.
Everything resolves through docs/art/palette.json so sprites can only use master-palette colours.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PALETTE_JSON = ROOT / "docs/art/palette.json"
ROUND2_HTML = ROOT / "docs/art/explorations/pixel-club.html"


def load_ramps(path: Path = PALETTE_JSON) -> dict[str, list[str]]:
    return json.loads(Path(path).read_text())["ramps"]


RAMPS = load_ramps()


def hex2rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def colour(name: str) -> tuple[int, int, int]:
    """'ink0' -> (11, 7, 22)."""
    m = re.fullmatch(r"([a-z]+)(\d+)", name)
    if not m:
        raise KeyError(name)
    return hex2rgb(RAMPS[m.group(1)][int(m.group(2))])


def render(rows: list[str], legend: dict[str, str]) -> Image.Image:
    w = max(len(r) for r in rows)
    img = Image.new("RGBA", (w, len(rows)), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in ". ":
                continue
            if ch not in legend:
                raise KeyError(f"legend miss {ch!r} at {x},{y}")
            px[x, y] = colour(legend[ch]) + (255,)
    return img


def round2_sprites(path: Path = ROUND2_HTML) -> dict[str, tuple[list[str], dict[str, str]]]:
    """Parse the SPR object out of pixel-club.html: {name: (rows, legend)}."""
    src = Path(path).read_text()
    body = src[src.index("const SPR = {"):]
    out = {}
    for m in re.finditer(r"\n (\w+): \{\n  leg: (\{.*?\}),\n  map: \[\n(.*?)\n  \]\}", body, re.S):
        name, leg, rows = m.group(1), json.loads(m.group(2)), m.group(3)
        out[name] = (re.findall(r"'([^']*)'", rows), leg)
    return out


def upscale(img: Image.Image, k: int) -> Image.Image:
    return img.resize((img.width * k, img.height * k), Image.NEAREST)


def bbox_height(img: Image.Image) -> int:
    b = img.getchannel("A").getbbox()
    return 0 if not b else b[3] - b[1]


# ---------------------------------------------------------------- in-house pixel fonts (Velvet 7, Sign 5)
def round2_fonts(path: Path = ROUND2_HTML) -> dict[str, dict[str, list[str]]]:
    src = Path(path).read_text()
    out = {}
    for name in ("F7", "F5"):
        body = src[src.index(f"const {name} = {{"):]
        body = body[: body.index("\n};")]
        glyphs = {}
        for m in re.finditer(r"(?:(\w)|'(.)'|\"(.)\"):'([^']*)'", body):
            ch = m.group(1) or m.group(2) or m.group(3)
            glyphs[ch] = m.group(4).split("|")
        out[name] = glyphs
    return out


_FONTS: dict | None = None


def text(img: Image.Image, s: str, x: int, y: int, col: str, shadow: str | None = "ink0", font: str = "F7", sp: int = 1) -> int:
    """Draw native-pixel text in a palette colour; returns the end x."""
    global _FONTS
    _FONTS = _FONTS or round2_fonts()
    f = _FONTS[font]
    px = img.load()
    c, sh = colour(col) + (255,), (colour(shadow) + (255,) if shadow else None)
    for ch in s:
        g = f.get(ch) or f.get(ch.upper()) or f["?"]
        for pass_, (dx, dy, cc) in enumerate(((1, 1, sh), (0, 0, c))):
            if cc is None:
                continue
            for j, row in enumerate(g):
                for i, b in enumerate(row):
                    X, Y = x + i + dx, y + j + dy
                    if b == "#" and 0 <= X < img.width and 0 <= Y < img.height:
                        px[X, Y] = cc
        x += len(g[0]) + sp
    return x


def text_width(s: str, font: str = "F7", sp: int = 1) -> int:
    global _FONTS
    _FONTS = _FONTS or round2_fonts()
    f = _FONTS[font]
    return sum(len((f.get(ch) or f.get(ch.upper()) or f["?"])[0]) + sp for ch in s) - sp


if __name__ == "__main__":
    for name, (rows, leg) in round2_sprites().items():
        im = render(rows, leg)
        print(name, im.size)
