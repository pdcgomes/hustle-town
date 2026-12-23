#!/usr/bin/env python3
"""title_scene.py: the title screen, from the PixelLab paintings in docs/art/explorations/title/raw/, in layers the client stacks (art/ui/title/).

  tall.png    196x322  the town on the hill, for phones held upright (anchored to the menu under it; more plain sky above if needed)
  wide.png    384x216  the same hill with the bay beside it, for everything else
  off-a, off-b, off-neon   196x216 patches: some windows dark, the pink shop sign off; they line up with the hill in both pictures
  logo.png    the lettering;  logo-off.png: its neon letters switched off
  chip.png    Chip Shimmer, cut off flat at the bottom
  title.json  sizes and places

  python3 tools/art/title_scene.py [logo_1|logo_2|logo_3|logo_4]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from title_mock import chip, load  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art/ui/title"
UP, CUT = 66, 20                        # rows of sky added above the tall picture; rows of painting left out of the wide one
# windows that go dark now and then, and the shop sign, in the hill's own pixels (196 wide, painting rows CUT..CUT+216)
WIN_A = [(14, 46, 10, 13), (163, 99, 9, 15), (112, 97, 7, 13)]
WIN_B = [(23, 73, 10, 14), (131, 76, 8, 12), (144, 99, 9, 15), (72, 65, 7, 12)]
NEON = (16, 102, 35, 13)


def palette():
    import re
    s = (ROOT / "docs/art/palette.json").read_text()
    return np.array(sorted({tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in re.findall(r"#[0-9A-Fa-f]{6}", s)}))


PAL = palette()


def snap(rgb):
    return PAL[((PAL[None] - np.asarray(rgb).reshape(-1, 3)[:, None]) ** 2).sum(2).argmin(1)].reshape(np.shape(rgb))


def hill():
    """The painting without its searchlights, which would stop dead behind the letters."""
    a = np.array(load("climb_1"))
    lit = (a[..., 0] > 120) & (a[..., 1] > 60)
    for j in range(31):
        beam = lit[j].copy()
        beam[126:] = False
        if j > 27:
            beam[:97] = beam[107:] = False    # from here on that's the penthouse; only the last beam still stands on its roof
        if j < 24:
            beam = np.convolve(beam, np.ones(5), "same") > 0
        a[j, beam] = np.median(a[j, 108:124] if j > 23 else a[j, :40], axis=0)
    return a


def tall(a):
    top = np.median(a[:6], axis=(0, 1)).astype(np.uint8)
    out = np.concatenate([np.broadcast_to(top, (UP, a.shape[1], 4)), a]).copy()
    return out, top


def wide(a, b):
    """The hill on the left, the bay on the right; the hill's own sky is swapped for the bay's, mirrored at the join, so the bands run on."""
    X, join = 128, 186                  # the bay's left edge; where the hill stops
    out = np.zeros((216, 384, 4), np.uint8)
    out[:] = np.median(b[:3], axis=(0, 1)).astype(np.uint8)
    out[CUT:, X:] = b[:216 - CUT]
    h = a[CUT:CUT + 216, :join]
    # flood the hill's sky from the right edge and the top
    r, g, bl = (h[..., k].astype(int) for k in range(3))
    sky = (r > 55) & ~((g > r)) & ((r > 90) | (bl > r - 20)) & ~((r < 110) & (g > 40))
    seen = np.zeros(sky.shape, bool)
    sky[4:62, 42:131] &= ((r < 140) & (g < 25) & (bl > 50))[4:62, 42:131]    # the penthouse glows in the sunset's colours, not in its plums
    todo = [(y, join - 1) for y in range(80)] + [(0, x) for x in range(join)] + [(y, x) for y in range(64, 90) for x in range(156, 170)]    # and the gap behind the cable
    while todo:
        y, x = todo.pop()
        if 0 <= y < 95 and 0 <= x < join and not seen[y, x] and (sky[y, x] or (y < 28 and x > 126 and r[y, x] > 200)):
            seen[y, x] = True
            todo += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    for y, x in zip(*np.nonzero(seen)):
        out[y, x] = out[y, min(383, 2 * join - x)]
    out[:, :join][~seen] = h[~seen]
    return out


def off(a, rects, mode):
    """The same pixels with the light out."""
    h = a[CUT:CUT + 216].astype(float)
    p = np.zeros((216, 196, 4), np.uint8)
    for x, y, w, hh in rects:
        c = h[y:y + hh, x:x + w, :3]
        lit = c.max(2) > (150 if mode == "window" else 110)
        grey = c.mean(2, keepdims=True)
        dark = snap(np.clip(grey * (.22, .2, .34) + (6, 4, 12), 0, 255)) if mode == "window" else snap(np.clip(c * .38 + (10, 0, 16), 0, 255))
        s = p[y:y + hh, x:x + w]
        s[lit, :3] = dark[lit]; s[lit, 3] = 255
    return p


def lettering(name):
    g = load(name)
    g = np.array(g.crop(g.getbbox()))
    r, gg, b = (g[..., k].astype(int) for k in range(3))
    p = np.zeros_like(g)
    if name == "logo_2":                 # H and both cyan letters are neon tubes
        w = g.shape[1]
        zone = np.zeros(g.shape[:2], bool)
        zone[:50, :38] = True; zone[:52, w - 32:] = True; zone[52:, w - 58:w - 14] = True
        lit = zone & (g[..., 3] > 0) & (np.stack([r, gg, b]).max(0) > 170) & ((b > 110) | (r > 230))
        p[lit, :3] = snap(np.clip(g[lit, :3] * .34 + (8, 4, 16), 0, 255)); p[lit, 3] = 255
    return g, p


def save(n, a):
    a = np.array(a, np.uint8)
    seen = a[..., 3] > 0
    a[seen, :3] = snap(a[seen, :3])
    im = Image.fromarray(a, "RGBA")
    if (np.asarray(a)[..., 3] == 255).all():
        im = im.convert("RGB")
    im.save(OUT / f"{n}.png", optimize=True)
    return im.size


def main(name="logo_2"):
    a, b = hill(), np.array(load("climb_wide_1"))
    t, top = tall(a)
    g, dead = lettering(name)
    c = np.array(chip("chip_1"))
    save("tall", t); save("wide", wide(a, b)); save("logo", g); save("logo-off", dead); save("chip", c)
    save("off-a", off(a, WIN_A, "window")); save("off-b", off(a, WIN_B, "window")); save("off-neon", off(a, [NEON], "neon"))
    gh, gw = g.shape[:2]; ch, cw = c.shape[:2]
    doc = {
        "tall": {"w": 196, "h": 256 + UP, "sky": "#%02X%02X%02X" % tuple(int(v) for v in top[:3]), "hill": UP + CUT, "logo": {"x": (196 - gw) // 2, "y": 3}, "chip": {"x": 196 - cw - 3}},
        "wide": {"w": 384, "h": 216, "hill": 0, "logo": {"x": min(384 - gw - 2, 196), "y": 3}, "chip": {"x": 112}, "menu": {"x": 236, "y": 101, "w": 140, "h": 111}},
        "patch": {"w": 196, "h": 216}, "logo": {"w": gw, "h": gh}, "chip": {"w": cw, "h": ch},
    }
    (OUT / "title.json").write_text(json.dumps(doc, separators=(",", ":")) + "\n")
    print(doc)


if __name__ == "__main__":
    main(*sys.argv[1:2])
