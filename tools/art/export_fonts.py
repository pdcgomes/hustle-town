#!/usr/bin/env python3
"""export_fonts.py: Velvet 7 (F7) and Sign 5 (F5) as client bitmap-font atlases.

Writes art/fonts/velvet7.{png,json} and art/fonts/sign5.{png,json}. The PNG is a single row of glyph cells,
white ink on transparent, so the client can tint it. The JSON lists, per character, its x offset in the PNG,
its width, and the advance (width + 1 px spacing). `h` is the cell height (cap height plus descender rows),
`cap` the cap height and `leading` the line pitch (Velvet 7: 10 px). This script only reads fonts.py.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fonts  # noqa: E402
from PIL import Image  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "art" / "fonts"
SPECS = {"F7": ("velvet7", 7, 10), "F5": ("sign5", 5, 6)}


def export(key: str, name: str, cap: int, leading: int) -> None:
    glyphs = fonts.FONTS[key]
    h = max(len(g) for g in glyphs.values())
    x = 0
    meta: dict[str, dict[str, int]] = {}
    cells = []
    for ch in sorted(glyphs):
        g = glyphs[ch]
        w = len(g[0])
        meta[ch] = {"x": x, "w": w}
        cells.append((x, g))
        x += w
    im = Image.new("RGBA", (max(1, x), h), (0, 0, 0, 0))
    px = im.load()
    for ox, g in cells:
        for yy, row in enumerate(g):
            for xx, c in enumerate(row):
                if c == "#":
                    px[ox + xx, yy] = (255, 255, 255, 255)
    OUT.mkdir(parents=True, exist_ok=True)
    im.save(OUT / f"{name}.png")
    (OUT / f"{name}.json").write_text(json.dumps({"image": f"{name}.png", "h": h, "cap": cap, "leading": leading, "spacing": 1, "fallback": "?", "glyphs": meta}, separators=(",", ":")))
    print(name, im.size, len(meta), "glyphs")


for k, (n, c, l) in SPECS.items():
    export(k, n, c, l)
