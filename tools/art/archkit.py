"""archkit.py: architecture and prop helpers shared by the batch-1 town map and room interiors.

Everything paints into a scene.Canvas with master-palette names. Conventions:
  - light from the upper left: lit edge on top/left, shadow band on bottom/right
  - hero props get an ink0 outline; architecture separates by value
  - texture is 2-3 px clusters placed by a deterministic hash (no noise, no orphans)
"""
from __future__ import annotations

from scene import Canvas, chk, shift, tint, ci, C  # noqa: F401


def h32(x: int, y: int, seed: int = 0) -> int:
    """Deterministic hash -> 0..65535 (placement of texture clusters)."""
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return (n ^ (n >> 16)) & 0xFFFF


def deorphan(cv: Canvas, keep_glints=True, region=None) -> int:
    """Final clean-up pass (same rule as snap.py / check.py). Returns pixels fixed."""
    from check import orphans  # local import: check imports scene
    import numpy as np
    fixed = 0
    for _ in range(8):
        idx = cv.b.astype(np.int32)
        orph = orphans(idx)
        if region:
            x0, y0, x1, y1 = region
            orph = [(x, y) for x, y in orph if x0 <= x < x1 and y0 <= y < y1]
        if not orph:
            break
        for x, y in orph:
            nb = [cv.get(x + dx, y + dy) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dx or dy)]
            nb = [n for n in nb if n >= 0 or cv.b[y, x] < 0]
            from collections import Counter
            cv.b[y, x] = Counter(nb).most_common(1)[0][0]
            fixed += 1
    return fixed


# ---------------------------------------------------------------- surfaces
def panel(cv, x, y, w, h, tones, outline="ink0", bevel=True):
    """Flat box: tones = [shadow, base, light]; 1 px outline; lit top/left, shadow bottom/right."""
    sh, base, li = tones
    if outline:
        cv.rect(x - 1, y - 1, w + 2, h + 2, outline)
    cv.rect(x, y, w, h, base)
    if bevel:
        cv.hline(x, y, w, li); cv.vline(x, y, h, li)
        cv.hline(x, y + h - 1, w, sh); cv.vline(x + w - 1, y, h, sh)


def bricks(cv, x, y, w, h, base, mortar, light=None, dark=None, bw=6, bh=3, seed=1):
    """Running-bond brick: mortar every bh rows, joints every bw px (offset per course);
    a few bricks pick up `light`/`dark` as 2-3 px clusters (weathering, not noise)."""
    cv.rect(x, y, w, h, base)
    for j in range(h):
        Y = y + j
        course = j // bh
        if j % bh == bh - 1:
            cv.hline(x, Y, w, mortar)
            continue
        off = (bw // 2) * (course & 1)
        for i in range(w):
            if (i + off) % bw == 0:
                cv.px(x + i, Y, mortar)
    for course in range(h // bh + 1):
        off = (bw // 2) * (course & 1)
        for k in range(-1, w // bw + 2):
            bx = x + k * bw - off + 1
            by = y + course * bh
            r = h32(k, course, seed) % 11
            col = light if r == 0 else dark if r in (1, 2) else None
            if col and bx >= x and bx + 2 <= x + w and by + 1 < y + h:
                ln = 3 if r == 1 else 2
                for i in range(ln):
                    if bx + i < x + w:
                        cv.px(bx + i, by, col)
                        if bh > 3:
                            cv.px(bx + i, by + 1, col)


def clapboard(cv, x, y, w, h, base, line, light, step=3):
    cv.rect(x, y, w, h, base)
    for j in range(0, h, step):
        cv.hline(x, y + j, w, light)
        if j + step - 1 < h:
            cv.hline(x, y + j + step - 1, w, line)


def concrete(cv, x, y, w, h, base, seam, light=None, pw=12, ph=10, seed=3):
    cv.rect(x, y, w, h, base)
    for j in range(0, h, ph):
        cv.hline(x, y + j, w, seam)
    for i in range(0, w, pw):
        cv.vline(x + i, y, h, seam)
    if light:
        for j in range(0, h, ph):
            for i in range(0, w, pw):
                if h32(i, j, seed) % 3 == 0 and j + 3 < h and i + 4 < w:
                    cv.hline(x + i + 2, y + j + 2, 2, light)


def shingles(cv, pts_mask, base, line, light, y0, rows=3, seed=5):
    """Fill a roof mask with staggered shingle courses."""
    import numpy as np
    ys, xs = np.nonzero(pts_mask)
    for X, Y in zip(xs.tolist(), ys.tolist()):
        j = Y - y0
        c = base
        if j % rows == rows - 1:
            c = line
        elif (X + (j // rows) * 2) % 5 == 0:
            c = line
        elif j % rows == 0 and h32(X // 5, j // rows, seed) % 4 == 0:
            c = light
        cv.px(X, Y, c)


# ---------------------------------------------------------------- openings
def window(cv, x, y, w, h, kind="lit", frame=("stone0", "stone1", "stone2"), cross=True, sill=True,
           curtain=None, glass_ramp="cyan", warm="gold"):
    """Framed window. kind: lit (warm interior), dark (sky reflection), blind (pulled blind), tv (cyan glow)."""
    fsh, fb, fli = frame
    cv.rect(x - 1, y - 1, w + 2, h + 2, "ink0")
    cv.rect(x, y, w, h, fb)
    cv.hline(x, y, w, fli); cv.vline(x, y, h, fli)
    gx, gy, gw, gh = x + 1, y + 1, w - 2, h - 2
    if kind == "lit":
        G = [f"{warm}{i}" for i in range(9)] if warm == "gold" else [f"{warm}{i}" for i in range(6)]
        cv.rect(gx, gy, gw, gh, "gold6")
        cv.rect(gx, gy, gw, max(1, gh // 3), "gold5")  # ceiling falls off
        cv.hline(gx, gy, gw, "gold4")
        cv.rect(gx, gy + gh - 2, gw, 2, "gold7")       # sill catches the lamp
    elif kind == "tv":
        cv.rect(gx, gy, gw, gh, "cyan2")
        cv.rect(gx, gy, gw, max(1, gh // 3), "cyan1")
        cv.rect(gx, gy + gh - 2, gw, 2, "cyan3")
    elif kind == "blind":
        cv.rect(gx, gy, gw, gh, "gold4")
        for j in range(gy, gy + gh, 2):
            cv.hline(gx, j, gw, "gold3")
        cv.hline(gx, gy + gh - 1, gw, "gold6")
    elif kind == "neon":
        cv.rect(gx, gy, gw, gh, "neon1")
        cv.rect(gx, gy + gh // 2, gw, gh - gh // 2, "neon2")
    else:  # dark glass, reflecting the dusk sky
        cv.rect(gx, gy, gw, gh, f"{glass_ramp}1")
        for j in range(gh):
            for i in range(gw):
                d = (i + j) % (gw + gh)
                if 1 <= d <= 2:
                    cv.px(gx + i, gy + j, f"{glass_ramp}2")
        cv.hline(gx, gy, gw, f"{glass_ramp}0")
    if curtain:
        cw = max(1, gw // 4)
        for i in range(cw):
            cv.vline(gx + i, gy, gh - (cw - i) // 2, curtain)
            cv.vline(gx + gw - 1 - i, gy, gh - (cw - i) // 2, curtain)
    if cross and w >= 6:
        cv.vline(x + w // 2, y, h, fb)
        if h >= 8:
            cv.hline(x, y + h // 2, w, fb)
    if sill:
        cv.hline(x - 1, y + h + 1, w + 2, fli)
        cv.hline(x - 1, y + h + 2, w + 2, fsh)


def door(cv, x, y, w, h, tones=("gold1", "gold2", "gold3"), knob="gold6", panels=True, glass=False):
    sh, base, li = tones
    cv.rect(x - 1, y - 1, w + 2, h + 1, "ink0")
    cv.rect(x, y, w, h, base)
    cv.vline(x, y, h, li); cv.hline(x, y, w, li)
    cv.vline(x + w - 1, y, h, sh)
    if glass:
        cv.rect(x + 2, y + 2, w - 4, h // 2 - 2, "gold6")
        cv.hline(x + 2, y + 2, w - 4, "gold5")
    elif panels and w >= 6 and h >= 10:
        cv.rect(x + 2, y + 2, w - 4, h // 2 - 3, sh)
        cv.rect(x + 2, y + h // 2 + 1, w - 4, h // 2 - 3, sh)
        cv.hline(x + 2, y + 2, w - 4, shift(ci(sh), -1))
    cv.px(x + w - 3, y + h // 2 + 1, knob)
    cv.px(x + w - 3, y + h // 2, knob)


def awning(cv, x, y, w, h, a="coral2", b="stone3", edge="coral1", scallop=True):
    """Striped awning with a scalloped lip; lit top, shadowed lip."""
    cv.rect(x - 1, y - 1, w + 2, h + 2, "ink0")
    for i in range(w):
        col = a if (i // 3) % 2 == 0 else b
        cv.vline(x + i, y, h, col)
    cv.hline(x, y, w, shift(ci(b), 1) if ci(b) != C["stone4"] else b)
    cv.hline(x, y + h - 1, w, edge)
    if scallop:
        for i in range(0, w, 3):
            cv.px(x + i + 1, y + h, edge)
            cv.px(x + i + 1, y + h + 1, "ink0")
            cv.px(x + i, y + h, "ink0"); cv.px(x + i + 2, y + h, "ink0")
    # shadow cast under the awning
    cv.shade(x, y + h + 1, w, 3, -1, checker_edge=0)


def sign(cv, x, y, w, h, bg=("coral0", "coral1", "coral2"), txt=None, col="stone4", shadow="ink0",
         font="F5P", ty=None, bolts=True):
    """Outlined sign board with bevel, centred text (string or list of lines)."""
    panel(cv, x, y, w, h, bg)
    if bolts and w > 10 and h > 6:
        for bx in (x + 1, x + w - 2):
            cv.px(bx, y + 1, shift(ci(bg[2]), 2) if bg[2] else "stone3")
    if txt:
        lines = [txt] if isinstance(txt, str) else txt
        lh = 7 if font != "F7" else 10
        fh = 5 if font != "F7" else 7
        total = lh * (len(lines) - 1) + fh
        yy = ty if ty is not None else y + (h - total) // 2
        for k, s in enumerate(lines):
            cv.text_c(s, x + w // 2, yy + k * lh, col, shadow, font)


# ---------------------------------------------------------------- street furniture
def lamppost(cv, x, ground, height=30, head="gold7", pool=True, pool_r=12):
    """Cast-iron lamp; pool of gold light on the ground (ramp shift, checker rim)."""
    top = ground - height
    if pool:
        cv.pool(x + 1, ground + 2, pool_r, 3.2, "gold", 1, core=0.35)
    cv.rect(x, top, 3, height, "ink1")
    cv.vline(x, top, height, "ink4")
    cv.rect(x - 1, ground - 3, 5, 3, "ink1"); cv.hline(x - 1, ground - 3, 5, "ink4")
    cv.rect(x - 2, top - 1, 7, 2, "ink1")
    cv.rect(x - 1, top - 5, 5, 4, "ink0")
    cv.rect(x, top - 4, 3, 2, head); cv.px(x, top - 4, "gold8")
    cv.hline(x - 1, top - 6, 5, "ink1")
    # halo
    for dy in range(-3, 4):
        for dx in range(-4, 7):
            X, Y = x + dx, top - 3 + dy
            d = abs(dx - 1) + abs(dy)
            if 3 <= d <= 4 and chk(X, Y) and cv.get(X, Y) >= 0 and cv.get(X, Y) not in (C["ink0"], C["ink1"]):
                cv.px(X, Y, tint(cv.get(X, Y), "gold", 2))


def tree(cv, x, ground, r=8, trunk=8, ramp="green", seed=0):
    """Round street tree: clustered leaf blobs lit top-left."""
    cv.rect(x - 1, ground - trunk, 3, trunk, "gold1"); cv.vline(x - 1, ground - trunk, trunk, "gold2")
    cy = ground - trunk - r + 2
    blobs = [(0, 0, r), (-r * .55, r * .25, r * .6), (r * .55, r * .3, r * .6), (0, -r * .5, r * .55)]
    from scene import Canvas as _C  # noqa
    pts = set()
    for bx, by, br in blobs:
        for yy in range(int(cy + by - br) - 1, int(cy + by + br) + 2):
            for xx in range(int(x + bx - br) - 1, int(x + bx + br) + 2):
                if ((xx + .5 - x - bx) ** 2 + (yy + .5 - cy - by) ** 2) <= br * br:
                    pts.add((xx, yy))
    for (xx, yy) in pts:
        if (xx + 1, yy) not in pts or (xx, yy + 1) not in pts or (xx - 1, yy) not in pts or (xx, yy - 1) not in pts:
            cv.px(xx, yy, "ink0")
            continue
        lx, ly = (xx - x) / r, (yy - cy) / r
        lit = -lx * .6 - ly * .8
        col = f"{ramp}0"
        if lit > .45:
            col = f"{ramp}2"
        elif lit > -.1:
            col = f"{ramp}1"
        # leaf clusters: 2 px darker flecks
        if h32(xx // 2, yy // 2, seed) % 5 == 0 and (xx % 2 == 0):
            col = f"{ramp}0" if col != f"{ramp}0" else "ink2"
        cv.px(xx, yy, col)


def hedge(cv, x, y, w, h, ramp="green"):
    cv.rect(x - 1, y - 1, w + 2, h + 1, "ink0")
    cv.rect(x, y, w, h, f"{ramp}0")
    for i in range(0, w, 4):
        cv.hline(x + i, y, 3, f"{ramp}1")
        if h32(i, y) % 2:
            cv.hline(x + i + 1, y + 1, 2, f"{ramp}1")
    for i in range(1, w, 5):
        cv.hline(x + i, y + h - 2, 2, "ink2")
