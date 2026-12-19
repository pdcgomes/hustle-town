#!/usr/bin/env python3
"""gen_batch1.py: PixelLab prop block-ins for art batch 1 (palette forced, then snap.py + hand finish).

Auth: the network proxy injects the real key; this client only sends a placeholder. It never reads,
prints or stores a key. Prompts live in docs/art/prompts/batch1-props.json; every result lands in
docs/art/explorations/batch1/raw/<name>_<seed>.png with a sidecar .json (prompt, params, usage).

  python tools/art/gen_batch1.py balance
  python tools/art/gen_batch1.py gen beanbag [--seed 11]
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gen_r3 import http, PL, PL_H, b64file  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SPEC = json.loads((ROOT / "docs/art/prompts/batch1-props.json").read_text())
RAW = ROOT / "docs/art/explorations/batch1/raw"
SWATCH = ROOT / "docs/art/explorations/r3/refs/palette_swatch.png"


def balance():
    st, res = http("GET", "https://api.pixellab.ai/v2/balance", PL_H)
    print(st, json.dumps(res))


def gen(name: str, seed: int):
    p = SPEC["props"][name]
    body = {
        "description": SPEC["style"].format(subject=p["subject"]),
        "image_size": {"width": p["size"][0], "height": p["size"][1]},
        "text_guidance_scale": 8.0,
        "color_image": {"type": "base64", "base64": b64file(SWATCH), "format": "png"},
        "seed": seed,
        **SPEC["params"],
        **p.get("params", {}),
    }
    st, res = http("POST", f"{PL}/create-image-pixflux", PL_H, body)
    meta = {k: v for k, v in res.items() if k != "image"}
    print(st, json.dumps(meta)[:400])
    if st >= 300:
        return
    b = res["image"]["base64"]
    b = b.split(",", 1)[1] if b.startswith("data:") else b
    RAW.mkdir(parents=True, exist_ok=True)
    out = RAW / f"{name}_{seed}.png"
    Image.open(io.BytesIO(base64.b64decode(b))).save(out)
    shown = {k: v for k, v in body.items() if k != "color_image"}
    shown["color_image"] = "docs/art/explorations/r3/refs/palette_swatch.png (forced 54-colour palette)"
    (RAW / f"{name}_{seed}.json").write_text(json.dumps({"tool": "pixellab", "endpoint": "POST /v2/create-image-pixflux",
                                                          "params": shown, "response": meta}, indent=1) + "\n")
    print("saved", out.relative_to(ROOT))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["balance", "gen"])
    ap.add_argument("name", nargs="?")
    ap.add_argument("--seed", type=int, default=11)
    a = ap.parse_args()
    if a.cmd == "balance":
        return balance()
    gen(a.name, a.seed)


if __name__ == "__main__":
    main()
