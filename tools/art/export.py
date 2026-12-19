"""export.py: turn a scene's compose() into shippable files.

compose(mild: bool, frames: dict) -> (Canvas, meta) is the contract every batch-1 generator follows.
For one scene this writes, under `outdir`:
  <stem>.png            spicy plate, native 1x (the base everything else patches)
  <stem>-mild.png       mild plate (only if any sign differs)
  signs.json            the rectangles where spicy and mild differ, with both patches cut out
  signs/<k>-spicy.png / signs/<k>-mild.png
  anim/<loop>_<k>.png   each loop frame as its own PNG, cut to the loop's rectangle (frame 0 == the plate)
  anim/<loop>@3x.png    a 3x strip of the frames, for review only
  anims.json            loop name -> rect, fps, frame paths
  <stem>@3x.png, <stem>-mild@3x.png, preview@3x.gif (all loops playing)
Every full render goes through deorphan() (the snap.py orphan rule) before anything is cut out.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image

from archkit import deorphan
from scene import Canvas, upscale

ROOT = Path(__file__).resolve().parents[2]


def render(compose, mild=False, frames=None) -> tuple[Canvas, dict, int]:
    cv, meta = compose(mild=mild, frames=frames or {})
    fixed = deorphan(cv)
    return cv, meta, fixed


def regions(a: np.ndarray, b: np.ndarray, grow=2) -> list[tuple[int, int, int, int]]:
    """Bounding boxes of connected difference clusters (clusters closer than `grow` px merge)."""
    d = a != b
    if not d.any():
        return []
    h, w = d.shape
    m = d.copy()
    for _ in range(grow):
        n = m.copy()
        n[1:, :] |= m[:-1, :]; n[:-1, :] |= m[1:, :]; n[:, 1:] |= m[:, :-1]; n[:, :-1] |= m[:, 1:]
        m = n
    seen = np.zeros_like(m)
    out = []
    for y, x in np.argwhere(m):
        if seen[y, x]:
            continue
        stack = [(y, x)]
        seen[y, x] = True
        ys, xs = [], []
        while stack:
            cy, cx = stack.pop()
            ys.append(cy); xs.append(cx)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        sub = d[min(ys):max(ys) + 1, min(xs):max(xs) + 1]
        yy, xx = np.nonzero(sub)
        out.append((int(min(xs) + xx.min()), int(min(ys) + yy.min()), int(xx.max() - xx.min() + 1), int(yy.max() - yy.min() + 1)))
    return out


def rel(p: Path) -> str:
    return str(Path(p).resolve().relative_to(ROOT))


def export_scene(compose, loops: dict[str, tuple[int, int]], outdir: Path, stem: str = "bg") -> dict:
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    report = {"plate": None, "orphans_fixed": 0}
    plate, meta, fixed = render(compose)
    report["orphans_fixed"] += fixed
    p = plate.save(outdir / f"{stem}.png")
    upscale(p, 3, outdir / f"{stem}@3x.png")
    report["plate"] = rel(p)
    report["meta"] = meta

    # ---- spicy / mild signs
    mild, _, fixed = render(compose, mild=True)
    report["orphans_fixed"] += fixed
    regs = regions(plate.b, mild.b)
    signs = []
    if regs:
        pm = mild.save(outdir / f"{stem}-mild.png")
        upscale(pm, 3, outdir / f"{stem}-mild@3x.png")
        report["plate_mild"] = rel(pm)
        for k, (x, y, w, h) in enumerate(regs):
            ps = plate.crop(x, y, w, h).save(outdir / f"signs/{k}-spicy.png", opaque=True)
            pmk = mild.crop(x, y, w, h).save(outdir / f"signs/{k}-mild.png", opaque=True)
            signs.append({"x": x, "y": y, "w": w, "h": h, "spicy": rel(ps), "mild": rel(pmk)})
    (outdir / "signs.json").write_text(json.dumps({"plate": rel(p), "base": "spicy", "regions": signs}, indent=1) + "\n")
    report["signs"] = signs

    # ---- loops
    anims = {}
    strips = {}
    for name, (n, fps) in loops.items():
        frames = [plate] + [render(compose, frames={name: k})[0] for k in range(1, n)]
        d = np.zeros_like(plate.b, dtype=bool)
        for f in frames[1:]:
            d |= f.b != plate.b
        if not d.any():
            raise RuntimeError(f"loop {name} does not change any pixel")
        ys, xs = np.nonzero(d)
        x, y, w, h = int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)
        strip = Canvas(w * n + 2 * (n - 1), h, "ink0")
        paths = []
        for k, f in enumerate(frames):
            strip.blit(f.crop(x, y, w, h), k * (w + 2), 0)
            paths.append(rel(f.crop(x, y, w, h).save(outdir / f"anim/{name}_{k}.png", opaque=True)))
        upscale(strip.image().convert("RGB"), 3, outdir / f"anim/{name}@3x.png")
        anims[name] = {"x": x, "y": y, "w": w, "h": h, "fps": fps, "frames": paths}
        strips[name] = (strip, x, y, w, h, n, fps)
    names = list(strips)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            A, B = anims[a], anims[b]
            if A["x"] < B["x"] + B["w"] and B["x"] < A["x"] + A["w"] and A["y"] < B["y"] + B["h"] and B["y"] < A["y"] + A["h"]:
                raise RuntimeError(f"loops {a} and {b} overlap: they could not play at once")
    (outdir / "anims.json").write_text(json.dumps({"plate": rel(p), "loops": anims}, indent=1) + "\n")
    report["anims"] = anims

    # ---- animated preview (all loops at once), 3x
    if strips:
        ticks = 24
        gif = []
        for t in range(ticks):
            cv = plate.copy()
            for name, (strip, x, y, w, h, n, fps) in strips.items():
                k = int(t * fps / 12) % n
                cv.blit(strip.crop(k * (w + 2), 0, w, h), x, y)
            gif.append(upscale(cv.image().convert("RGB"), 3))
        gif[0].save(outdir / "preview@3x.gif", save_all=True, append_images=gif[1:], duration=int(1000 / 12), loop=0)
        report["gif"] = rel(outdir / "preview@3x.gif")
    return report
