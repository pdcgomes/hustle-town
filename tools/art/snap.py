#!/usr/bin/env python3
"""snap.py: snap any image onto Hustle Town's native pixel grid and master palette.

Pipeline (each step can be tuned or skipped):
  1. alpha     binarise transparency (alpha >= --alpha-threshold is opaque); optionally key out a flat
               background colour (--key auto|#RRGGBB|none) for generators that ignore remove-bg
  2. quantise  every opaque pixel to the nearest master-palette colour in OKLab (no dithering)
  3. grid      detect the integer pixel scale and offset of upscaled art, or resample to a requested
               native size (--size WxH / --height H) by block mode ("mode", default) or nearest
  4. orphans   replace isolated pixels (no 8-neighbour of the same colour, and >= 6 of the 8
               neighbours share one colour) with that colour; strip lone opaque specks and fill pin-holes in the alpha mask.
               bright orphans (glints) are kept unless --no-glints; --keep-orphans skips the step
  5. reduce    optionally merge the rarest colours into their nearest neighbours (--reduce N)
  6. crop      trim to the opaque bounding box plus --pad pixels (optional)
  7. write     <out>.png at native size + <out>@<k>x.png integer-upscaled preview

  python tools/art/snap.py in.png -o out/name [--size 56x64 | --height 60] [--scale auto|N]
         [--palette docs/art/palette.json] [--preview 6] [--crop --pad 1] [--max-colours 24] [--reduce 24] [--keep-orphans]

Prints a one-line JSON report (scale found, colours, off-palette %, orphans fixed, size, height).
"""
from __future__ import annotations

import argparse
import json
import math
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PALETTE = ROOT / "docs/art/palette.json"


# ---------------------------------------------------------------- palette / colour science
def load_palette(path: Path) -> np.ndarray:
    data = json.loads(Path(path).read_text())
    cols = data["colors"] if isinstance(data, dict) else data
    return np.array([[int(h.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)] for h in cols], dtype=np.uint8)


def srgb_to_oklab(rgb: np.ndarray) -> np.ndarray:
    c = rgb.astype(np.float64) / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    m1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929],
                   [0.2119034982, 0.6806995451, 0.1073969566],
                   [0.0883024619, 0.2817188376, 0.6299787005]])
    m2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468],
                   [1.9779984951, -2.4285922050, 0.4505937099],
                   [0.0259040371, 0.7827717662, -0.8086757660]])
    lms = np.cbrt(c @ m1.T)
    return lms @ m2.T


def quantise(rgb: np.ndarray, pal: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Return (palette index per pixel, distance in OKLab) for an (..., 3) uint8 array."""
    flat = rgb.reshape(-1, 3)
    uniq, inv = np.unique(flat, axis=0, return_inverse=True)
    lab_u, lab_p = srgb_to_oklab(uniq), srgb_to_oklab(pal)
    d = ((lab_u[:, None, :] - lab_p[None, :, :]) ** 2).sum(-1)
    idx_u = d.argmin(1)
    dist_u = np.sqrt(d[np.arange(len(uniq)), idx_u])
    inv = inv.reshape(-1)
    return idx_u[inv].reshape(rgb.shape[:-1]), dist_u[inv].reshape(rgb.shape[:-1])


# ---------------------------------------------------------------- grid
def detect_scale(idx: np.ndarray, max_scale: int = 16, need: float = 0.85) -> tuple[int, int, int]:
    """Find the largest k such that >= `need` of colour transitions fall on one k-aligned grid.

    Works on the quantised index map (-1 = transparent). Returns (k, x_offset, y_offset)."""
    def axis(a: np.ndarray) -> tuple[int, int]:
        edges = np.nonzero((a[:, 1:] != a[:, :-1]).any(0))[0] + 1  # column positions with a change
        if len(edges) < 4:
            return 1, 0
        best = (1, 0)
        for k in range(2, max_scale + 1):
            counts = np.bincount(edges % k, minlength=k)
            off = int(counts.argmax())
            if counts[off] / len(edges) >= need:
                best = (k, off)
        return best

    def agreement(k: int, ox: int, oy: int) -> float:
        h, w = idx.shape
        sub = idx[oy:oy + (h - oy) // k * k, ox:ox + (w - ox) // k * k]
        if sub.size == 0:
            return 0.0
        blocks = sub.reshape(sub.shape[0] // k, k, sub.shape[1] // k, k).transpose(0, 2, 1, 3).reshape(-1, k * k)
        centre = blocks[:, (k // 2) * k + k // 2][:, None]
        return float((blocks == centre).mean())

    kx, ox = axis(idx)
    ky, oy = axis(idx.T)
    k = math.gcd(kx, ky) if kx != ky else kx
    if k > 1:
        return k, ox % k, oy % k
    # noisy input: transitions are polluted, so test each k by how uniform its blocks are
    best = (1, 0, 0)
    for k in range(2, max_scale + 1):
        score, ox, oy = max((agreement(k, ox, oy), ox, oy) for ox in range(k) for oy in range(k))
        if score >= need:
            best = (k, ox, oy)
    return best


def resample(idx: np.ndarray, out_w: int, out_h: int, mode: str, x0: float = 0, y0: float = 0,
             sx: float | None = None, sy: float | None = None) -> np.ndarray:
    h, w = idx.shape
    sx = sx or (w - x0) / out_w
    sy = sy or (h - y0) / out_h
    out = np.full((out_h, out_w), -1, dtype=np.int64)
    for j in range(out_h):
        ya, yb = y0 + j * sy, y0 + (j + 1) * sy
        for i in range(out_w):
            xa, xb = x0 + i * sx, x0 + (i + 1) * sx
            if mode == "nearest":
                yy, xx = int((ya + yb) / 2), int((xa + xb) / 2)
                out[j, i] = idx[min(h - 1, yy), min(w - 1, xx)]
                continue
            block = idx[int(math.floor(ya)):max(int(math.floor(ya)) + 1, int(math.ceil(yb))),
                        int(math.floor(xa)):max(int(math.floor(xa)) + 1, int(math.ceil(xb)))]
            vals = block.ravel()
            opaque = vals[vals >= 0]
            # transparent wins only if it covers at least half the block (keeps outlines from eroding)
            if len(opaque) * 2 < len(vals) or len(opaque) == 0:
                out[j, i] = -1
            else:
                out[j, i] = Counter(opaque.tolist()).most_common(1)[0][0]
    return out


# ---------------------------------------------------------------- clean-up
N8 = [(-1, -1), (0, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (0, 1), (1, 1)]


def clean_orphans(idx: np.ndarray, pal_lab: np.ndarray, keep_glints: bool) -> int:
    h, w = idx.shape
    fixed = 0
    src = idx.copy()
    for y in range(h):
        for x in range(w):
            c = src[y, x]
            nb = [src[y + dy, x + dx] if 0 <= x + dx < w and 0 <= y + dy < h else -1 for dx, dy in N8]
            if c in nb:
                continue
            dom, dom_n = Counter(nb).most_common(1)[0]
            if dom_n < 6:
                continue  # sits in a busy pattern (chain, dither, AA step): deliberate, leave it
            if c >= 0 and keep_glints:
                nb_l = [pal_lab[n][0] for n in nb if n >= 0]
                if nb_l and pal_lab[c][0] > max(nb_l) + 0.08:
                    continue  # brighter than everything around it: a deliberate glint
            opaque_nb = [n for n in nb if n >= 0]
            if c >= 0 and len(opaque_nb) <= 1:
                idx[y, x] = -1  # lone speck in the void
            elif c < 0 and len(opaque_nb) >= 7:
                idx[y, x] = Counter(opaque_nb).most_common(1)[0][0]  # pin-hole
            elif c >= 0:
                idx[y, x] = Counter(nb).most_common(1)[0][0]
            else:
                continue
            fixed += 1
    return fixed


def reduce_colours(idx: np.ndarray, pal_lab: np.ndarray, n: int) -> int:
    """Merge the least-used colour into its nearest surviving neighbour (OKLab) until <= n remain."""
    merged = 0
    while True:
        vals, counts = np.unique(idx[idx >= 0], return_counts=True)
        if len(vals) <= n:
            return merged
        victim = vals[counts.argmin()]
        rest = vals[vals != victim]
        target = rest[((pal_lab[rest] - pal_lab[victim]) ** 2).sum(-1).argmin()]
        idx[idx == victim] = target
        merged += 1


def key_background(rgb: np.ndarray, alpha: np.ndarray, key: str, tol: float = 0.04) -> None:
    if key == "none":
        return
    if key == "auto":
        corners = [tuple(rgb[0, 0]), tuple(rgb[0, -1]), tuple(rgb[-1, 0]), tuple(rgb[-1, -1])]
        col, n = Counter(corners).most_common(1)[0]
        if n < 3 or not alpha[0, 0]:
            return
        col = np.array(col)
    else:
        col = np.array([int(key.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)])
    d = np.sqrt(((srgb_to_oklab(rgb) - srgb_to_oklab(col[None, None, :].astype(np.uint8))) ** 2).sum(-1))
    # flood from the border so interior pixels of the same colour survive
    h, w = alpha.shape
    seen = np.zeros_like(alpha, dtype=bool)
    stack = [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
    while stack:
        x, y = stack.pop()
        if not (0 <= x < w and 0 <= y < h) or seen[y, x] or d[y, x] > tol:
            continue
        seen[y, x] = True
        alpha[y, x] = False
        stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]


# ---------------------------------------------------------------- main
def snap(src: Path, out: Path, palette: Path = DEFAULT_PALETTE, size: str | None = None,
         height: int | None = None, scale: str = "auto", mode: str = "mode", alpha_threshold: int = 128,
         key: str = "auto", keep_glints: bool = True, crop: bool = False, pad: int = 1,
         preview: int = 6, max_colours: int | None = None, orphans: bool = True,
         reduce: int | None = None) -> dict:
    pal = load_palette(palette)
    pal_lab = srgb_to_oklab(pal)
    im = Image.open(src).convert("RGBA")
    a = np.asarray(im)
    rgb, alpha = a[..., :3].copy(), a[..., 3] >= alpha_threshold
    key_background(rgb, alpha, key)
    idx, dist = quantise(rgb, pal)
    off_palette = float((dist[alpha] > 0.02).mean()) if alpha.any() else 0.0
    idx = np.where(alpha, idx, -1)

    report = {"src": str(src), "in_size": list(im.size), "off_palette_in": round(off_palette, 3)}
    if size or height:
        if height:  # scale so the opaque bbox lands on `height` rows
            ys = np.nonzero((idx >= 0).any(1))[0]
            f = (ys[-1] - ys[0] + 1) / height
            ow, oh = max(1, round(idx.shape[1] / f)), max(1, round(idx.shape[0] / f))
        else:
            ow, oh = (int(v) for v in size.lower().split("x"))
        idx = resample(idx, ow, oh, mode)
        report["grid"] = f"resampled to {ow}x{oh} ({mode})"
    else:
        k, ox, oy = detect_scale(idx) if scale == "auto" else (int(scale), 0, 0)
        if k > 1:
            ow, oh = (idx.shape[1] - ox) // k, (idx.shape[0] - oy) // k
            idx = resample(idx, ow, oh, mode, ox, oy, k, k)
        report["grid"] = f"scale {k}"
    report["orphans_fixed"] = clean_orphans(idx, pal_lab, keep_glints) if orphans else 0
    if reduce:
        report["colours_merged"] = reduce_colours(idx, pal_lab, reduce)
    if crop and (idx >= 0).any():
        ys, xs = np.nonzero(idx >= 0)
        y0, y1 = max(0, ys.min() - pad), min(idx.shape[0], ys.max() + 1 + pad)
        x0, x1 = max(0, xs.min() - pad), min(idx.shape[1], xs.max() + 1 + pad)
        idx = idx[y0:y1, x0:x1]

    rgba = np.zeros(idx.shape + (4,), dtype=np.uint8)
    rgba[idx >= 0, :3] = pal[idx[idx >= 0]]
    rgba[idx >= 0, 3] = 255
    native = Image.fromarray(rgba, "RGBA")
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    stem = out.with_suffix("") if out.suffix == ".png" else out
    native.save(f"{stem}.png", optimize=True)
    native.resize((native.width * preview, native.height * preview), Image.NEAREST).save(f"{stem}@{preview}x.png", optimize=True)
    ys = np.nonzero((idx >= 0).any(1))[0]
    n_col = len(np.unique(idx[idx >= 0]))
    report.update({"out": f"{stem}.png", "size": [native.width, native.height],
                   "height": int(ys[-1] - ys[0] + 1) if len(ys) else 0, "colours": n_col})
    if max_colours and n_col > max_colours:
        report["warn"] = f"{n_col} colours > {max_colours}"
    return report


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src", type=Path)
    ap.add_argument("-o", "--out", type=Path, required=True, help="output stem (writes STEM.png and STEM@Nx.png)")
    ap.add_argument("--palette", type=Path, default=DEFAULT_PALETTE)
    ap.add_argument("--size", help="force native size WxH (resample)")
    ap.add_argument("--height", type=int, help="resample so the opaque figure is H px tall")
    ap.add_argument("--scale", default="auto", help="'auto' to detect the pixel scale, or an integer")
    ap.add_argument("--mode", choices=["mode", "nearest"], default="mode")
    ap.add_argument("--alpha-threshold", type=int, default=128)
    ap.add_argument("--key", default="auto", help="background key: auto, none or #RRGGBB")
    ap.add_argument("--no-glints", action="store_true", help="treat bright orphans as noise too")
    ap.add_argument("--keep-orphans", action="store_true", help="skip orphan clean-up (hand-placed art)")
    ap.add_argument("--crop", action="store_true")
    ap.add_argument("--pad", type=int, default=1)
    ap.add_argument("--preview", type=int, default=6)
    ap.add_argument("--max-colours", type=int, help="warn above this many colours")
    ap.add_argument("--reduce", type=int, help="merge rarest colours until at most N remain")
    a = ap.parse_args()
    r = snap(a.src, a.out, a.palette, a.size, a.height, a.scale, a.mode, a.alpha_threshold, a.key,
             not a.no_glints, a.crop, a.pad, a.preview, a.max_colours, not a.keep_orphans, a.reduce)
    print(json.dumps(r))


if __name__ == "__main__":
    main()
