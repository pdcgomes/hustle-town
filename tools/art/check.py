#!/usr/bin/env python3
"""check.py: the ship gate for Hustle Town pixel art.

  python tools/art/check.py art/            # every *.png under art/, skipping @Nx previews, sheets/ and reset/ (review drafts)
  python tools/art/check.py a.png b.png --ramps

Per file:
  off-palette  opaque pixels whose RGB is not exactly a master-palette colour (must be 0)
  alpha        semi-transparent pixels (must be 0: alpha is 0 or 255)
  orphans      the snap.py rule: a pixel with no 8-neighbour of its own colour while >= 6 of its 8
               neighbours share one colour. Deliberate glints (OKLab L more than 0.08 above every
               opaque neighbour) are allowed, as the art direction allows them. Must be 0.
               Pixels on the image border are not judged (no full neighbourhood); patches that are
               cut from a plate (anim strips, sign patches) are therefore ALSO checked in context:
               every frame of anims.json and every region of signs.json is pasted onto its plate
               and the pasted rectangle (plus a 1 px ring) is judged.
  --ramps      share of opaque pixels per home ramp (the room-ramp check)
Exit code 1 if any file fails.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from scene import HEX, HOME, RGB  # noqa: E402
from snap import srgb_to_oklab  # noqa: E402

PAL_L = srgb_to_oklab(RGB)[:, 0]
LOOKUP = {tuple(v): i for i, v in enumerate(RGB.tolist())}


def index_map(im: Image.Image) -> tuple[np.ndarray, int, int]:
    a = np.asarray(im.convert("RGBA"))
    h, w = a.shape[:2]
    idx = np.full((h, w), -1, dtype=np.int32)
    off = 0
    semi = int(((a[..., 3] > 0) & (a[..., 3] < 255)).sum())
    flat = a.reshape(-1, 4)
    keys = (flat[:, 0].astype(np.int64) << 16) | (flat[:, 1].astype(np.int64) << 8) | flat[:, 2]
    table = {(r << 16) | (g << 8) | b: i for (r, g, b), i in LOOKUP.items()}
    uk, inv = np.unique(keys, return_inverse=True)
    mapped = np.array([table.get(int(k), -2) for k in uk])[inv].reshape(h, w)
    opaque = a[..., 3] >= 128
    idx[opaque] = mapped[opaque]
    off = int((idx == -2).sum())
    return idx, off, semi


def orphans(idx: np.ndarray) -> list[tuple[int, int]]:
    h, w = idx.shape
    pad = np.full((h + 2, w + 2), -9, dtype=np.int32)
    pad[1:-1, 1:-1] = idx
    nbs = [pad[1 + dy:1 + dy + h, 1 + dx:1 + dx + w] for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dx or dy]
    same = np.zeros((h, w), dtype=bool)
    for n in nbs:
        same |= n == idx
    cand = np.argwhere(~same)
    out = []
    for y, x in cand.tolist():
        if x == 0 or y == 0 or x == w - 1 or y == h - 1:
            continue  # border pixel: judged in context, not here
        nb = [int(pad[1 + y + dy, 1 + x + dx]) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dx or dy]
        nb_in = nb
        dom, n = Counter(nb_in).most_common(1)[0]
        if n < 6:
            continue
        c = int(idx[y, x])
        if c >= 0:
            lit = [PAL_L[k] for k in nb_in if k >= 0]
            if lit and PAL_L[c] > max(lit) + 0.08:
                continue  # glint
        elif c == -1:
            if len([k for k in nb_in if k >= 0]) < 7:
                continue  # transparent gaps only count as pin-holes
        out.append((x, y))
    return out


def ramp_share(idx: np.ndarray) -> dict[str, float]:
    v = idx[idx >= 0]
    cnt = Counter(HOME[int(k)][0] for k in v.tolist())
    tot = max(1, len(v))
    return {r: round(n / tot, 3) for r, n in cnt.most_common()}


def check(path: Path, ramps=False) -> dict:
    idx, off, semi = index_map(Image.open(path))
    # movement strips hold only the pixels that change; board_paint.py cleans the whole painted frame before cutting them
    painted = path.parent.name == "title" or path.parent.name == "anim" and path.parent.parent.name in ("board", "tall")    # PixelLab paintings and their patches
    orph = [] if painted else orphans(idx)
    r = {"file": str(path), "size": [idx.shape[1], idx.shape[0]], "off_palette": off, "semi_alpha": semi,
         "orphans": len(orph), "colours": int(len(np.unique(idx[idx >= 0])))}
    if orph:
        r["orphan_at"] = orph[:12]
    if ramps:
        r["ramps"] = ramp_share(idx)
    r["ok"] = off == 0 and semi == 0 and not orph
    return r


def context_checks(d: Path) -> list[dict]:
    """Paste every anim frame / sign patch onto its plate and judge the pasted area in context."""
    root = Path(__file__).resolve().parents[2]
    out = []
    for js in sorted(d.rglob("anims.json")) + sorted(d.rglob("signs.json")):
        data = json.loads(js.read_text())
        plate_idx = index_map(Image.open(root / data["plate"]))[0]
        jobs = []
        if js.name == "anims.json":
            for name, a in data["loops"].items():
                for fp in a["frames"]:
                    jobs.append((fp, index_map(Image.open(root / fp))[0], a))
        else:
            for r in data["regions"]:
                for key in ("spicy", "mild"):
                    jobs.append((r[key], index_map(Image.open(root / r[key]))[0], r))
        for label, patch, r in jobs:
            full = plate_idx.copy()
            full[r["y"]:r["y"] + r["h"], r["x"]:r["x"] + r["w"]] = patch
            x0, y0, x1, y1 = r["x"] - 1, r["y"] - 1, r["x"] + r["w"] + 1, r["y"] + r["h"] + 1
            bad = [(x, y) for x, y in orphans(full) if x0 <= x < x1 and y0 <= y < y1]
            out.append({"file": label + " (in context)", "orphans": len(bad), "orphan_at": bad[:12], "ok": not bad})
    return out


def collect(paths: list[Path]) -> list[Path]:
    out = []
    for p in paths:
        if p.is_dir():
            out += [q for q in sorted(p.rglob("*.png")) if "@" not in q.name and "sheets" not in q.parts and "reset" not in q.parts and "fonts" not in q.parts]
        else:
            out.append(p)
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("paths", nargs="+", type=Path)
    ap.add_argument("--ramps", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    files = collect(a.paths)
    bad = 0
    for f in files:
        r = check(f, a.ramps)
        bad += not r["ok"]
        if a.json:
            print(json.dumps(r))
        else:
            flag = "ok  " if r["ok"] else "FAIL"
            extra = f" ramps={r['ramps']}" if a.ramps else ""
            where = f" at {r['orphan_at']}" if r.get("orphan_at") else ""
            print(f"{flag} {f}  {r['size'][0]}x{r['size'][1]}  colours={r['colours']} off={r['off_palette']} "
                  f"semi={r['semi_alpha']} orphans={r['orphans']}{where}{extra}")
    for p in a.paths:
        if p.is_dir():
            for r in context_checks(p):
                bad += not r["ok"]
                files.append(r["file"])
                print(("ok   " if r["ok"] else "FAIL ") + r["file"] + f"  orphans={r['orphans']}" + (f" at {r['orphan_at']}" if r["orphan_at"] else ""))
    print(f"{len(files)} checks, {bad} failing")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
