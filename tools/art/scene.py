"""scene.py: indexed-framebuffer painting kit for Hustle Town backgrounds (art batch 1+).

The Python port of the primitives in docs/art/explorations/pixel-club.html. A Canvas holds one
master-palette index per pixel (-1 = transparent), so nothing it writes can be off-palette.
Colours are named by ramp and step ('ink3', 'gold6'); ints are raw palette indices.

Rules baked in (docs/art/art-direction.md):
  - dithering is 50% checker only (25/75 Bayer leaves orphan pixels; the orphan gate rejects them)
  - light = ramp shift: tint()/lighten() re-express existing pixels in a light's ramp
  - text uses the in-house fonts (fonts.py), with a 1 px shadow
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

import fonts

ROOT = Path(__file__).resolve().parents[2]
PALETTE = json.loads((ROOT / "docs/art/palette.json").read_text())
RAMPS: dict[str, list[str]] = PALETTE["ramps"]
HEX: list[str] = [h.upper() for h in PALETTE["colors"]]
RGB = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in HEX], dtype=np.uint8)
C: dict[str, int] = {}
HOME: dict[int, tuple[str, int]] = {}
for _r, _lst in RAMPS.items():
    for _i, _h in enumerate(_lst):
        _k = HEX.index(_h.upper())
        C[f"{_r}{_i}"] = _k
        HOME.setdefault(_k, (_r, _i))
LUM = [0.3 * r + 0.55 * g + 0.15 * b for r, g, b in RGB.tolist()]


def ci(c) -> int | None:
    """Colour name or index -> palette index (None passes through = 'skip')."""
    if c is None or isinstance(c, (int, np.integer)):
        return c
    return C[c]


def shift(idx: int, n: int) -> int:
    """Move a colour n steps along its home ramp."""
    if idx < 0:
        return idx
    r, p = HOME[idx]
    lst = RAMPS[r]
    return C[f"{r}{max(0, min(len(lst) - 1, p + n))}"]


def tint(idx: int, ramp: str, boost: int = 0) -> int:
    """Re-express a colour in another ramp (closest luminance), then `boost` steps brighter."""
    if idx < 0:
        return idx
    lst = RAMPS[ramp]
    best = min(range(len(lst)), key=lambda i: abs(LUM[C[f"{ramp}{i}"]] - LUM[idx]))
    return C[f"{ramp}{max(0, min(len(lst) - 1, best + boost))}"]


def chk(x: int, y: int) -> bool:
    return ((x + y) & 1) == 0


class Canvas:
    def __init__(self, w: int, h: int, fill="ink0"):
        self.w, self.h = w, h
        self.b = np.full((h, w), -1 if fill is None else ci(fill), dtype=np.int16)

    # ------------------------------------------------------------ basics
    def px(self, x, y, c):
        c = ci(c)
        x, y = int(x), int(y)
        if c is not None and 0 <= x < self.w and 0 <= y < self.h:
            self.b[y, x] = c

    def get(self, x, y) -> int:
        x, y = int(x), int(y)
        return int(self.b[y, x]) if 0 <= x < self.w and 0 <= y < self.h else -1

    def rect(self, x, y, w, h, c):
        c = ci(c)
        x0, y0, x1, y1 = max(0, int(x)), max(0, int(y)), min(self.w, int(x + w)), min(self.h, int(y + h))
        if c is not None and x1 > x0 and y1 > y0:
            self.b[y0:y1, x0:x1] = c

    def hline(self, x, y, w, c):
        self.rect(x, y, w, 1, c)

    def vline(self, x, y, h, c):
        self.rect(x, y, 1, h, c)

    def box(self, x, y, w, h, c):
        """1 px outline rectangle."""
        self.hline(x, y, w, c); self.hline(x, y + h - 1, w, c)
        self.vline(x, y, h, c); self.vline(x + w - 1, y, h, c)

    def checker(self, x, y, w, h, c1, c2):
        c1, c2 = ci(c1), ci(c2)
        for j in range(int(h)):
            for i in range(int(w)):
                X, Y = int(x) + i, int(y) + j
                self.px(X, Y, c2 if (X + Y) & 1 else c1)

    def line(self, x0, y0, x1, y1, c):
        x0, y0, x1, y1 = int(x0), int(y0), int(x1), int(y1)
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
        e = dx + dy
        while True:
            self.px(x0, y0, c)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * e
            if e2 >= dy:
                e += dy; x0 += sx
            if e2 <= dx:
                e += dx; y0 += sy

    def ellipse(self, cx, cy, rx, ry, c):
        for y in range(math.floor(cy - ry), math.ceil(cy + ry) + 1):
            for x in range(math.floor(cx - rx), math.ceil(cx + rx) + 1):
                dx, dy = (x + .5 - cx) / rx, (y + .5 - cy) / ry
                if dx * dx + dy * dy <= 1:
                    self.px(x, y, c)

    def poly_mask(self, pts) -> np.ndarray:
        im = Image.new("1", (self.w, self.h), 0)
        ImageDraw.Draw(im).polygon([tuple(p) for p in pts], fill=1, outline=1)
        return np.asarray(im, dtype=bool)

    def poly(self, pts, c):
        c = ci(c)
        self.b[self.poly_mask(pts)] = c

    def remap(self, x, y, w, h, fn):
        """fn(idx, X, Y) -> idx over a rectangle (lighting passes)."""
        for j in range(int(h)):
            for i in range(int(w)):
                X, Y = int(x) + i, int(y) + j
                if 0 <= X < self.w and 0 <= Y < self.h and self.b[Y, X] >= 0:
                    self.b[Y, X] = fn(int(self.b[Y, X]), X, Y)

    def remap_mask(self, mask: np.ndarray, fn):
        ys, xs = np.nonzero(mask & (self.b >= 0))
        for y, x in zip(ys.tolist(), xs.tolist()):
            self.b[y, x] = fn(int(self.b[y, x]), x, y)

    def swap(self, x, y, w, h, mapping: dict):
        m = {ci(k): ci(v) for k, v in mapping.items()}
        self.remap(x, y, w, h, lambda c, X, Y: m.get(c, c))

    # ------------------------------------------------------------ light (ramp shifts, checker edges)
    def pool(self, cx, cy, rx, ry, ramp=None, boost=1, core=0.45, edge=1.0, steps=None):
        """Elliptical light pool: solid core, checker rim. ramp=None shifts along home ramps."""
        for y in range(math.floor(cy - ry), math.ceil(cy + ry) + 1):
            for x in range(math.floor(cx - rx), math.ceil(cx + rx) + 1):
                dx, dy = (x + .5 - cx) / rx, (y + .5 - cy) / ry
                d = dx * dx + dy * dy
                if d < core or (d < edge and chk(x, y)):
                    c = self.get(x, y)
                    if c >= 0:
                        self.b[y, x] = tint(c, ramp, boost) if ramp else shift(c, boost)

    def shade(self, x, y, w, h, n=-1, checker_edge=0):
        """Shift a rectangle n steps; optional checker band of `checker_edge` px on its top edge."""
        for j in range(int(h)):
            for i in range(int(w)):
                X, Y = int(x) + i, int(y) + j
                if j < checker_edge and not chk(X, Y):
                    continue
                c = self.get(X, Y)
                if c >= 0:
                    self.b[Y, X] = shift(c, n)

    def vignette(self, cx=192, cy=110, rx=230, ry=150, inner=0.66, outer=0.78, top=11):
        for y in range(top, self.h):
            for x in range(self.w):
                dx, dy = (x - cx) / rx, (y - cy) / ry
                d = dx * dx + dy * dy
                if d > outer or (d > inner and chk(x, y)):
                    if self.b[y, x] >= 0:
                        self.b[y, x] = shift(int(self.b[y, x]), -1)

    # ------------------------------------------------------------ text + neon
    def text(self, s, x, y, c, shadow="ink0", font="F5P", sp=1) -> int:
        """Sign text with an optional 1 px drop shadow. In the 3x5 faces the shadow only falls outside the
        letter's own box: inside it would fill the 1 px counters and P, B, R, U turn into blocks."""
        c, shadow = ci(c), ci(shadow)
        cx = int(x)
        small = font != "F7"
        for ch in s:
            g = fonts.glyph(font, ch)
            for pass_c, d in ((shadow, 1), (c, 0)):
                if pass_c is None:
                    continue
                for j, row in enumerate(g):
                    for i, b in enumerate(row):
                        if b == "#" and not (d and small and i + d < len(row) and j + d < len(g)):
                            self.px(cx + i + d, int(y) + j + d, pass_c)
            cx += len(g[0]) + sp
        return cx

    def text_c(self, s, cx, y, c, shadow="ink0", font="F5P", sp=1) -> int:
        """Centred on cx."""
        return self.text(s, cx - fonts.text_width(s, font, sp) // 2, y, c, shadow, font, sp)

    @staticmethod
    def glyph_pts(s, x, y, font="F7", sp=2) -> list[tuple[int, int]]:
        pts, cx = [], x
        for ch in s:
            g = fonts.glyph(font, ch)
            for j, row in enumerate(g):
                for i, b in enumerate(row):
                    if b == "#":
                        pts.append((cx + i, y + j))
            cx += len(g[0]) + sp
        return pts

    def neon(self, pts, core, ring, glow_ramp, dead=False, radius=3, gap=4):
        """Neon tube: core pixels, 1 px ring, then the wall re-expressed in the glow ramp (+2) with a checker rim.
        The glow stays outside the word: wall caught between two strokes (a counter, the gap between two
        letters, up to `gap` px across) goes dark instead, so the letters keep their shape."""
        core, ring = ci(core), ci(ring)
        S = set(pts)

        def between(x, y):
            def hit(dx, dy):
                return next((k for k in range(1, gap + 1) if (x + k * dx, y + k * dy) in S), 99)
            return hit(-1, 0) + hit(1, 0) <= gap + 1 or hit(0, -1) + hit(0, 1) <= gap + 1
        near = {(x + dx, y + dy) for x, y in pts for dx in range(-gap, gap + 1) for dy in range(-gap, gap + 1)}
        inner = {p for p in near - S if between(*p)}
        for p in inner:
            self.px(*p, "ink0")
        if not dead:
            halo: dict[tuple[int, int], int] = {}
            for (x, y) in pts:
                for dy in range(-radius, radius + 1):
                    for dx in range(-radius, radius + 1):
                        d = abs(dx) + abs(dy)
                        k = (x + dx, y + dy)
                        if d <= radius and halo.get(k, 99) > d:
                            halo[k] = d
            for (x, y), d in halo.items():
                if (x, y) in S or (x, y) in inner:
                    continue
                if d <= 1 and ring is not None:
                    self.px(x, y, ring)
                elif d <= radius - 1 or (d <= radius and chk(x, y)):
                    c = self.get(x, y)
                    if c >= 0:
                        self.px(x, y, tint(c, glow_ramp, 2))
        for (x, y) in pts:
            self.px(x, y, core)

    def star(self, x, y, big=False):
        self.px(x, y, "stone4")
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            self.px(x + dx, y + dy, "stone3")
        if big:
            for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2)):
                self.px(x + dx, y + dy, "stone2")

    # ------------------------------------------------------------ sprites
    def stamp(self, x, y, rows: list[str], legend: dict[str, str], flip=False):
        """ASCII stamp; '.' and ' ' skip."""
        w = max(len(r) for r in rows)
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch in ". ":
                    continue
                self.px(x + (w - 1 - i if flip else i), y + j, legend[ch])

    def blit(self, src, x, y, flip=False):
        """Paste another Canvas or an RGBA PIL image (must be on-palette) at (x, y)."""
        if isinstance(src, Canvas):
            a = src.b
        else:
            a = from_image(src).b
        if flip:
            a = a[:, ::-1]
        h, w = a.shape
        for j in range(h):
            Y = y + j
            if not 0 <= Y < self.h:
                continue
            for i in range(w):
                X = x + i
                if 0 <= X < self.w and a[j, i] >= 0:
                    self.b[Y, X] = a[j, i]

    def crop(self, x, y, w, h) -> "Canvas":
        out = Canvas(w, h, None)
        out.b[:, :] = self.b[y:y + h, x:x + w]
        return out

    def copy(self) -> "Canvas":
        out = Canvas(self.w, self.h, None)
        out.b = self.b.copy()
        return out

    # ------------------------------------------------------------ output
    def image(self) -> Image.Image:
        rgba = np.zeros((self.h, self.w, 4), dtype=np.uint8)
        m = self.b >= 0
        rgba[m, :3] = RGB[self.b[m]]
        rgba[m, 3] = 255
        return Image.fromarray(rgba, "RGBA")

    def save(self, path, opaque=None):
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        im = self.image()
        if opaque or (opaque is None and (self.b >= 0).all()):
            im = im.convert("RGB")
        im.save(path, optimize=True)
        return path


_RGB2I = {tuple(v): i for i, v in enumerate(RGB.tolist())}


def from_image(im: Image.Image) -> Canvas:
    im = im.convert("RGBA")
    a = np.asarray(im)
    cv = Canvas(im.width, im.height, None)
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, al = a[y, x].tolist()
            if al >= 128:
                k = _RGB2I.get((r, g, b))
                if k is None:
                    raise ValueError(f"off-palette pixel #{r:02X}{g:02X}{b:02X} at {x},{y}")
                cv.b[y, x] = k
    return cv


def upscale(path_or_img, k: int, out=None) -> Image.Image:
    im = Image.open(path_or_img) if not isinstance(path_or_img, Image.Image) else path_or_img
    big = im.resize((im.width * k, im.height * k), Image.NEAREST)
    if out:
        big.save(out, optimize=True)
    return big
