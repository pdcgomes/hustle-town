#!/usr/bin/env python3
"""gen_map.py: PixelLab Pro Flash jobs from a prompt file, several at once.

The network proxy adds the real key; this client only sends a placeholder. A finished job is never re-run.
  python3 tools/art/gen_map.py <prompts.json> <outdir> <job> [<job> ...]   -> <outdir>/raw/<job>.png + .json, <outdir>/snapped/<job>.png
"""
import base64
import io
import json
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gen_bakeoff import ROOT, image_of, strip  # noqa: E402
from gen_r3 import PL, PL_H, b64file, http  # noqa: E402

PAL = sorted(set(re.findall(r"#[0-9A-Fa-f]{6}", (ROOT / "docs/art/palette.json").read_text())))
STYLE = ROOT / "docs/art/explorations/map/refs/style.png"


def img(p):
    return {"type": "base64", "base64": b64file(p), "format": "png"}


def run(spec, out, name):
    raw = out / "raw" / f"{name}.png"
    if raw.exists():
        return f"{name}: already done"
    j = spec["jobs"][name]
    body = {"description": j["text"] + " " + spec["style"], "seed": j.get("seed", 0)}
    if j["endpoint"].startswith("edit"):
        body |= {"image": img(ROOT / j["image"]), "method": "text", "no_background": False}
    else:
        w, h = j["size"]
        body |= {"image_size": {"width": w, "height": h}, "no_background": j.get("no_background", True),
                 "target_palette": {"name": "Hustle Town", "colors": PAL}}
        if j.get("style_ref"):
            ref = STYLE if j["style_ref"] is True else ROOT / j["style_ref"]
            sw, sh = Image.open(ref).size
            body["style_image"] = {"image": img(ref), "size": {"width": sw, "height": sh},
                                   "usage_description": "Match its painting style, shading and outlines only, not its subject."}
    st, res = http("POST", f"{PL}/{j['endpoint']}", PL_H, body)
    if st >= 300:
        return f"{name}: refused {st} {json.dumps(strip(res))[:600]}"
    bid = res.get("background_job_id")
    for _ in range(26):
        time.sleep(4)
        _, res = http("GET", f"{PL}/background-jobs/{bid}", PL_H)
        if res.get("status") in ("failed", "error"):
            return f"{name}: failed {json.dumps(strip(res))[:600]}"
        if res.get("status") == "completed":
            break
    b = image_of(res)
    if not b:
        return f"{name}: no image yet, job {bid} {json.dumps(strip(res))[:300]}"
    Image.open(io.BytesIO(base64.b64decode(b))).save(raw)
    raw.with_suffix(".json").write_text(json.dumps({"tool": "pixellab", "job": j, "style": spec["style"], "response": strip(res)}, indent=1) + "\n")
    subprocess.run([sys.executable, str(ROOT / "tools/art/snap.py"), str(raw), "-o", str(out / "snapped" / name), "--scale", "1", "--key", "none", "--preview", "6"], check=True, capture_output=True)
    return f"{name}: ok {Image.open(raw).size}"


if __name__ == "__main__":
    spec, out = json.loads(Path(sys.argv[1]).read_text()), Path(sys.argv[2])
    for d in ("raw", "snapped"):
        (out / d).mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(4) as ex:
        for r in ex.map(lambda n: run(spec, out, n), sys.argv[3:]):
            print(r)
    print(json.dumps(http("GET", f"{PL}/balance", PL_H)[1].get("subscription")))
