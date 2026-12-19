#!/usr/bin/env python3
"""gen_reset.py: art reset generator test (PixelLab pixflux/bitforge on the blockouts).

Auth: the network proxy injects the real key; this client only sends a placeholder. It never reads,
prints or stores a key. Jobs live in docs/art/prompts/reset-pixellab.json. Every result lands in
art/reset/raw/<job>.png with a sidecar .json (prompt, params, usage), then is snapped to the master
palette into art/reset/snapped/<job>.png (+ @3x) by tools/art/snap.py.

  python3 tools/art/gen_reset.py balance
  python3 tools/art/gen_reset.py run <job>          # one generation
  python3 tools/art/gen_reset.py snap <job>         # re-snap an existing raw
  python3 tools/art/gen_reset.py refs               # build the style/init reference crops
  python3 tools/art/gen_reset.py extreqs            # write docs/art/prompts/reset-{rd,gemini}-*.json
  python3 tools/art/gen_reset.py rd-cost <file>     # free Retro Diffusion price check (check_cost: true)

External request files hold {endpoint, method, headers (placeholder auth), body}. Run one with
  jq .body docs/art/prompts/reset-rd-board.json | curl -s -X POST https://api.retrodiffusion.ai/v2/inferences \
     -H 'Content-Type: application/json' -H 'X-RD-Token: proxy-injected' -d @-
(the proxy injects the real key; never paste a key into these files).
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gen_r3 import http, PL, PL_H  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SPEC_PATH = ROOT / "docs/art/prompts/reset-pixellab.json"
RESET = ROOT / "art/reset"
RAW, SNAP, REFS = RESET / "raw", RESET / "snapped", RESET / "refs"
SWATCH = ROOT / "docs/art/explorations/r3/refs/palette_swatch.png"


def b64(p: Path) -> str:
    return base64.b64encode(Path(p).read_bytes()).decode()


def refs():
    """Native club mockup (1920x1080 = 5x) and half-size crops for bitforge (max 200x200)."""
    REFS.mkdir(parents=True, exist_ok=True)
    club = Image.open(ROOT / "docs/art/explorations/pixel-club.png").convert("RGB")
    native = club.resize((384, 216), Image.NEAREST)
    native.save(REFS / "club-native.png")
    native.crop((0, 20, 192, 128)).save(REFS / "club-style-192x108.png")
    Image.open(RESET / "board-b-init-colour.png").crop((0, 0, 192, 108)).save(REFS / "board-b-init-colour-tl.png")
    print("refs ok")


def balance():
    st, res = http("GET", f"{PL}/balance", PL_H)
    print(st, json.dumps(res))


def run(job: str):
    spec = json.loads(SPEC_PATH.read_text())
    j = spec["jobs"][job]
    endpoint = j["endpoint"]
    body = {"description": spec["prompts"][j["prompt"]], **spec["params"], **j.get("params", {})}
    body["image_size"] = {"width": j["size"][0], "height": j["size"][1]}
    shown = dict(body)
    for key, src in (("init_image", j.get("init")), ("style_image", j.get("style")), ("color_image", SWATCH)):
        if src:
            body[key] = {"type": "base64", "base64": b64(ROOT / src), "format": "png"}
            shown[key] = str(Path(src).relative_to(ROOT)) if Path(src).is_absolute() else src
    st, res = http("POST", f"{PL}/{endpoint}", PL_H, body)
    meta = {k: v for k, v in res.items() if k != "image"}
    print(st, json.dumps(meta)[:400])
    if st >= 300:
        return
    b = res["image"]["base64"]
    b = b.split(",", 1)[1] if b.startswith("data:") else b
    RAW.mkdir(parents=True, exist_ok=True)
    out = RAW / f"{job}.png"
    Image.open(io.BytesIO(base64.b64decode(b))).save(out)
    (RAW / f"{job}.json").write_text(json.dumps({"tool": "pixellab", "endpoint": f"POST /v2/{endpoint}",
                                                 "params": shown, "response": meta}, indent=1) + "\n")
    print("saved", out.relative_to(ROOT))
    snap(job)


def snap(job: str):
    spec = json.loads(SPEC_PATH.read_text())
    j = spec["jobs"][job]
    SNAP.mkdir(parents=True, exist_ok=True)
    cmd = [sys.executable, str(ROOT / "tools/art/snap.py"), str(RAW / f"{job}.png"), "-o", str(SNAP / job),
           "--scale", "1", "--key", "none", "--preview", "3"]
    subprocess.run(cmd, check=True)
    # half-size bitforge results get a 2x nearest copy at native size for side-by-side review
    if tuple(j["size"]) != (384, 216):
        im = Image.open(SNAP / f"{job}.png")
        im.resize((im.width * 2, im.height * 2), Image.NEAREST).save(SNAP / f"{job}-x2.png")


EXT = {
    "board": {
        "init": "art/reset/board-b-scripted.png",
        "subject": ("night town board for a satirical life-sim: fourteen small shop and house facades in strict "
                    "front elevation like theatre flats, no side walls, no rooftops seen from above, no vanishing "
                    "point; streets, pavements and a central plaza drawn flat from above; glowing gold windows, "
                    "plum night sky, late-80s VGA adventure game look, chunky pixels, dark plum outlines"),
    },
    "room": {
        "init": "art/reset/bunker-colour.png",
        "subject": ("interior of a fortified fast-food joint in one-point perspective: flat frontal back wall with "
                    "three menu boards, deep fryer and grill on the back counter, steel service counter on the right, "
                    "sandbag walls, tiled floor whose lines converge on one vanishing point at the centre, ceiling "
                    "pipes and hanging lamps, plum shadows, gold key light from the upper left, late-80s VGA "
                    "adventure game look, chunky pixels"),
    },
}
KEEP = ("Keep the layout of the first image exactly: same horizon, vanishing point, outlines, footprints, "
        "heights and sign positions. Only paint surface and small detail. No text or letters anywhere.")


def extreqs():
    out = ROOT / "docs/art/prompts"
    club = REFS / "club-native.png"
    for subj, e in EXT.items():
        init = ROOT / e["init"]
        rd = {
            "about": f"Retro Diffusion request for the art-reset {subj} (not run: the account has no balance). "
                     "RD Plus, environment style (RD Plus has no 'background' style; environment is its scene style). "
                     "RD docs: do not write 'pixel art' in the prompt. strength: low = subtle restyle of the init.",
            "endpoint": "https://api.retrodiffusion.ai/v2/inferences", "method": "POST",
            "headers": {"Content-Type": "application/json", "X-RD-Token": "proxy-injected"},
            "inputs": {"input_image": e["init"], "input_palette": "docs/art/explorations/r3/refs/palette_swatch.png"},
            "alternatives": "rd_core__default (up to 9 reference_images: add art/reset/refs/club-native.png as style "
                            "reference), $0.10/image; rd_pro__default $0.26/image above 256 px.",
            "body": {"prompt": e["subject"] + ". " + KEEP, "prompt_style": "rd_plus__environment",
                     "width": 384, "height": 216, "num_images": 2, "seed": 11,
                     "input_image": b64(init), "strength": 0.4, "input_palette": b64(SWATCH)},
        }
        (out / f"reset-rd-{subj}.json").write_text(json.dumps(rd, indent=1) + "\n")
        gm = {
            "about": f"Gemini image request for the art-reset {subj} (not run: no key yet). Image 1 = locked "
                     "geometry (blockout / scripted plate), image 2 = approved style (club mockup, native 384x216). "
                     "Output is not pixel-native: snap with tools/art/snap.py --size 384x216, then clean up. Swap "
                     "the model id for the current Gemini image model if this one is retired.",
            "endpoint": "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image-preview:generateContent",
            "method": "POST",
            "headers": {"Content-Type": "application/json", "x-goog-api-key": "proxy-injected"},
            "inputs": [e["init"], "art/reset/refs/club-native.png"],
            "body": {
                "contents": [{"role": "user", "parts": [
                    {"text": ("Repaint the first image as finished 384x216 pixel art: " + e["subject"] + ". " + KEEP +
                              " Match the palette, outline weight and lighting of the second image. Hard-edged "
                              "square pixels on a 384x216 grid, no anti-aliasing, no gradients, no blur.")},
                    {"inline_data": {"mime_type": "image/png", "data": b64(init)}},
                    {"inline_data": {"mime_type": "image/png", "data": b64(club)}},
                ]}],
                "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": "16:9"}},
            },
        }
        (out / f"reset-gemini-{subj}.json").write_text(json.dumps(gm, indent=1) + "\n")
    print("wrote reset-rd-*.json, reset-gemini-*.json")


def rd_cost(path: str):
    req = json.loads(Path(path).read_text())
    body = dict(req["body"], check_cost=True)
    st, res = http("POST", req["endpoint"], {"X-RD-Token": "proxy-injected", "Content-Type": "application/json"}, body)
    print(st, json.dumps({k: v for k, v in res.items() if k != "base64_images"})[:600])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["balance", "run", "snap", "refs", "extreqs", "rd-cost"])
    ap.add_argument("job", nargs="?")
    a = ap.parse_args()
    {"balance": balance, "refs": refs, "extreqs": extreqs}.get(a.cmd, lambda: None)()
    if a.cmd == "rd-cost":
        rd_cost(a.job)
    if a.cmd == "run":
        run(a.job)
    elif a.cmd == "snap":
        snap(a.job)


if __name__ == "__main__":
    main()
