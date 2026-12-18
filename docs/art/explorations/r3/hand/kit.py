"""Hand-pixel kit for round-3 characters.

Big masses are blocked in as shapes with *directional* offset-mask shading (light from the upper
left, so shadow bands hug the lower-right edges: no pillow shading). Everything that carries
personality (faces, hands, props, sequins, glints) is placed pixel by pixel with ASCII stamps.
Then the finishing passes every character shares with Brad:
  - 1 px ink0 silhouette, 4-connected (no doubled corners)
  - interior separation lines in the darkest local step (`line=`) where a part overlaps another
  - club rim light on the inner silhouette pixel: magenta (neon3) on the left, cyan (cyan3) on the right
All colours are master-palette names ('neon3'), so nothing can drift off-palette.
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[5] / "tools/art"))
from pixmap import colour  # noqa: E402

N4 = [(1, 0), (-1, 0), (0, 1), (0, -1)]


class Sprite:
    def __init__(self, w: int, h: int, ox: int = 0, oy: int = 0):
        """(ox, oy) is where logical (0, 0) sits on the canvas, so art can poke above y=0."""
        self.w, self.h, self.ox, self.oy = w, h, ox, oy
        self.c: list[list[str | None]] = [[None] * w for _ in range(h)]
        self.part: list[list[int]] = [[-1] * w for _ in range(h)]  # which part painted it
        self.norim: set[int] = set()
        self.n = 0

    # ---------------------------------------------------------------- masks
    def mask_poly(self, pts) -> set[tuple[int, int]]:
        im = Image.new("1", (self.w, self.h), 0)
        ImageDraw.Draw(im).polygon([(p[0] + self.ox, p[1] + self.oy) for p in pts], fill=1, outline=1)
        px = im.load()
        return {(x - self.ox, y - self.oy) for y in range(self.h) for x in range(self.w) if px[x, y]}

    def mask_ellipse(self, cx, cy, rx, ry) -> set[tuple[int, int]]:
        out = set()
        for y in range(-self.oy, self.h - self.oy):
            for x in range(-self.ox, self.w - self.ox):
                dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
                if dx * dx + dy * dy <= 1.0:
                    out.add((x, y))
        return out

    def mask_rect(self, x, y, w, h) -> set[tuple[int, int]]:
        return {(i, j) for j in range(y, y + h) for i in range(x, x + w)
                if 0 <= i + self.ox < self.w and 0 <= j + self.oy < self.h}

    # ---------------------------------------------------------------- painting
    def shape(self, m: set, tones: list[str], light=(-1, -1), shadow=(2, 1), deep=(1, 0),
              hi=True, line: str | None = None, rim=True, clip: set | None = None) -> set:
        """Fill mask with tones [deep, shadow, base, light] (light optional).

        shadow: pixel is in shadow if p+shadow falls outside the mask (lower-right band)
        deep:   darkest step if p+deep falls outside (the 1 px terminator on the far edge)
        hi:     light step if p+light falls outside (the lit upper-left rim of the form)
        line:   colour for this part's edge where it overlaps earlier parts (interior line)
        """
        if clip is not None:
            m = m & clip
        pid = self.n
        self.n += 1
        if not rim:
            self.norim.add(pid)
        deep_t, sh_t, base_t = tones[0], tones[1], tones[2]
        hi_t = tones[3] if len(tones) > 3 else None
        for (x, y) in m:
            t = base_t
            if (x + shadow[0], y + shadow[1]) not in m:
                t = sh_t
            if deep and (x + deep[0], y + deep[1]) not in m:
                t = deep_t
            if hi and hi_t and (x + light[0], y + light[1]) not in m and t == base_t:
                t = hi_t
            if line:
                for dx, dy in N4:
                    q = (x + dx, y + dy)
                    if q not in m and self.get(*q) is not None:
                        t = line
                        break
            self.set(x, y, t, pid)
        return m

    def get(self, x, y):
        x, y = x + self.ox, y + self.oy
        return self.c[y][x] if 0 <= x < self.w and 0 <= y < self.h else None

    def set(self, x, y, name, pid=None):
        x, y = x + self.ox, y + self.oy
        if 0 <= x < self.w and 0 <= y < self.h:
            self.c[y][x] = name
            if pid is not None:
                self.part[y][x] = pid

    def flat(self, m: set, name: str, rim=True):
        pid = self.n
        self.n += 1
        if not rim:
            self.norim.add(pid)
        for x, y in m:
            self.set(x, y, name, pid)

    def stamp(self, x0: int, y0: int, rows: list[str], legend: dict[str, str], rim=True, part=None):
        """ASCII stamp: '.' leaves the pixel alone, '_' erases to transparent."""
        pid = part if part is not None else self.n
        if part is None:
            self.n += 1
        if not rim:
            self.norim.add(pid)
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch == ".":
                    continue
                x, y = x0 + i, y0 + j
                if ch == "_":
                    x, y = x + self.ox, y + self.oy
                    if 0 <= x < self.w and 0 <= y < self.h:
                        self.c[y][x] = None
                        self.part[y][x] = -1
                    continue
                self.set(x, y, legend[ch], pid)
        return pid

    def line(self, x0, y0, x1, y1, name):
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
        e = dx + dy
        while True:
            self.set(x0, y0, name)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * e
            if e2 >= dy:
                e += dy
                x0 += sx
            if e2 <= dx:
                e += dx
                y0 += sy

    # ---------------------------------------------------------------- finishing
    def finish(self, outline="ink0", rim_left="neon3", rim_right="cyan3", rim_rows=None, rim_skip=(),
               rim_min=8) -> None:
        """rim_min: only rim-light forms at least this wide (thin limbs would turn into stripes)."""
        w, h = self.w, self.h
        filled = {(x, y) for y in range(h) for x in range(w) if self.c[y][x] is not None}
        ring = set()
        for (x, y) in filled:
            for dx, dy in N4:
                q = (x + dx, y + dy)
                if q not in filled and 0 <= q[0] < w and 0 <= q[1] < h:
                    ring.add(q)
        for x, y in ring:
            self.c[y][x] = outline
        lo, hi_ = (r + self.oy for r in rim_rows) if rim_rows else (0, h)
        if rim_left or rim_right:
            for (x, y) in filled:
                if not (lo <= y < hi_) or self.part[y][x] in self.norim or self.c[y][x] in rim_skip:
                    continue
                if rim_left and (x - 1, y) in ring and all((x + k, y) in filled for k in range(1, rim_min)):
                    self.c[y][x] = rim_left
                elif rim_right and (x + 1, y) in ring and all((x - k, y) in filled for k in range(1, rim_min)):
                    self.c[y][x] = rim_right

    def image(self) -> Image.Image:
        im = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        p = im.load()
        for y in range(self.h):
            for x in range(self.w):
                if self.c[y][x]:
                    p[x, y] = colour(self.c[y][x]) + (255,)
        return im

    def trim(self, pad=0) -> Image.Image:
        im = self.image()
        b = im.getchannel("A").getbbox()
        return im.crop((b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad))
