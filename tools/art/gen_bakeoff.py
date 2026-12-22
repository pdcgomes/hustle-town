#!/usr/bin/env python3
"""gen_bakeoff.py: the image-model bake-off (docs/art/prompts/bakeoff-pixellab.json).

The network proxy adds the real key; this client only sends a placeholder and never reads or stores one.
Results go to docs/art/explorations/bakeoff/raw/<job>.png + .json, snapped to our palette in ../snapped/.

  python3 tools/art/gen_bakeoff.py balance
  python3 tools/art/gen_bakeoff.py run <job> [<job> ...]    # each job spends generations; never re-runs a finished one
"""
from __future__ import annotations

import base64
import io
import json
import subprocess
import sys
import time
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gen_r3 import http, PL, PL_H, b64file  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SPEC = json.loads((ROOT / "docs/art/prompts/bakeoff-pixellab.json").read_text())
OUT = ROOT / "docs/art/explorations/bakeoff"
SWATCH = ROOT / "docs/art/explorations/r3/refs/palette_swatch.png"


def image_of(res: dict) -> str | None:
    """First base64 image in a response, wherever the endpoint puts it."""
    if isinstance(res, dict):
        if isinstance(res.get("base64"), str):
            return res["base64"].split(",", 1)[-1]
        res = list(res.values())
    if isinstance(res, list):
        for v in res:
            if isinstance(v, (dict, list)) and (b := image_of(v)):
                return b
    return None


def strip(v):
    """The response without its image data, for the sidecar."""
    if isinstance(v, dict):
        return {k: ("<image>" if k == "base64" else strip(x)) for k, x in v.items()}
    return [strip(x) for x in v] if isinstance(v, list) else v


def run(job: str):
    raw = OUT / "raw" / f"{job}.png"
    if raw.exists():
        print(job, "already done"); return
    j = SPEC["jobs"][job]
    body = {"description": SPEC["prompts"][j["prompt"]], "image_size": dict(zip(("width", "height"), j["size"])), **j.get("params", {})}
    shown = dict(body)
    if j.get("palette"):
        body["color_image"] = {"type": "base64", "base64": b64file(SWATCH), "format": "png"}; shown["color_image"] = "palette_swatch.png"
    if j.get("init"):
        body["init_image"] = {"type": "base64", "base64": b64file(ROOT / j["init"]), "format": "png"}; shown["init_image"] = j["init"]
    if j.get("hex_palette"):
        pal = json.loads((ROOT / "docs/art/palette.json").read_text())
        import re
        body["target_palette"] = {"name": "Hustle Town", "colors": sorted(set(re.findall(r"#[0-9A-Fa-f]{6}", json.dumps(pal))))}
        shown["target_palette"] = "docs/art/palette.json"
    st, res = http("POST", f"{PL}/{j['endpoint']}", PL_H, body)
    print(job, st, json.dumps(strip(res))[:500])
    if st >= 300:
        return
    bid = res.get("background_job_id")
    for _ in range(40):
        if not bid or image_of(res):
            break
        time.sleep(5)
        _, res = http("GET", f"{PL}/background-jobs/{bid}", PL_H)
        if res.get("status") in ("failed", "error"):
            print(json.dumps(strip(res))[:800]); return
    b = image_of(res)
    if not b:
        print(job, "no image:", json.dumps(strip(res))[:800]); return
    raw.parent.mkdir(parents=True, exist_ok=True)
    Image.open(io.BytesIO(base64.b64decode(b))).save(raw)
    raw.with_suffix(".json").write_text(json.dumps({"tool": "pixellab", "endpoint": j["endpoint"], "params": shown, "response": strip(res)}, indent=1) + "\n")
    (OUT / "snapped").mkdir(exist_ok=True)
    subprocess.run([sys.executable, str(ROOT / "tools/art/snap.py"), str(raw), "-o", str(OUT / "snapped" / job), "--scale", "1", "--key", "none", "--preview", "6"], check=True)


if __name__ == "__main__":
    if sys.argv[1:2] == ["run"]:
        for name in sys.argv[2:]:
            run(name)
    print("balance", json.dumps(http("GET", f"{PL}/balance", PL_H)[1]))
