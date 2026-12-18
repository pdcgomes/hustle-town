"""Round-3 generator test client (Retro Diffusion + PixelLab).

Auth: the network proxy injects the real keys; this script only ever sends the placeholder
'proxy-injected'. It never reads, prints or stores a key.

  python tools/art/gen_r3.py rd-cost  CHAR [--style rd_lite__default] [--n 1]
  python tools/art/gen_r3.py rd       CHAR [--style ...] [--n 1] [--seed S] [--tag t]
  python tools/art/gen_r3.py pl       CHAR [--endpoint create-image-bitforge] [--seed S] [--tag t]
  python tools/art/gen_r3.py balances

Every output lands in docs/art/explorations/r3/raw/<tool>_<char>[_tag]_<i>.png with a sidecar .json
holding the rendered prompt and the full parameter set (image inputs recorded by file name).
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SPEC = json.loads((ROOT / "docs/art/prompts/r3-characters.json").read_text())
RAW = ROOT / "docs/art/explorations/r3/raw"
REFS = ROOT / "docs/art/explorations/r3/refs"
RD = "https://api.retrodiffusion.ai"
PL = "https://api.pixellab.ai/v2"
RD_H = {"X-RD-Token": "proxy-injected", "Content-Type": "application/json"}
PL_H = {"Authorization": "Bearer proxy-injected", "Content-Type": "application/json"}

# canvas per character (native pixels): generous enough for props, tight enough to land near spec height
CANVAS = {"brad": (64, 88), "default": (64, 72)}
PL_CANVAS = {"brad": (56, 80), "default": (56, 64)}


def http(method: str, url: str, headers: dict, body: dict | None = None, timeout: int = 300):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        txt = e.read().decode(errors="replace")
        try:
            return e.code, json.loads(txt)
        except json.JSONDecodeError:
            return e.code, {"raw": txt[:2000]}


def b64file(p: Path) -> str:
    return base64.b64encode(p.read_bytes()).decode()


def prompt_for(char: str, tool: str) -> str:
    t, c = SPEC["template"], SPEC["characters"][char]
    frame = t["frame"].format(pose=c["pose"])
    p = t["prompt"].format(subject=c["subject"], frame=frame)
    if tool == "rd":
        w, h = CANVAS.get(char, CANVAS["default"])
        fill = round(100 * min(0.95, c["target_height"] / h))
        p += " " + t["retro_diffusion_suffix"].format(fill=fill)
    return p


def save(tool: str, char: str, tag: str, images: list[bytes], record: dict) -> list[Path]:
    RAW.mkdir(parents=True, exist_ok=True)
    out = []
    stem = f"{tool}_{char}" + (f"_{tag}" if tag else "")
    for i, data in enumerate(images):
        p = RAW / f"{stem}_{i}.png"
        Image.open(io.BytesIO(data)).save(p, optimize=True)
        out.append(p)
    (RAW / f"{stem}.json").write_text(json.dumps(record, indent=2) + "\n")
    return out


# ---------------- Retro Diffusion ----------------
def rd_payload(char: str, style: str, n: int, seed: int | None, cost_only: bool) -> tuple[dict, dict]:
    w, h = CANVAS.get(char, CANVAS["default"])
    payload = {
        "prompt": prompt_for(char, "rd"),
        "prompt_style": style,
        "width": w,
        "height": h,
        "num_images": n,
        "remove_bg": True,
        "input_palette": b64file(REFS / "palette_swatch.png"),
        "reference_images": [b64file(REFS / "brad_4x_white.png")],
    }
    if seed is not None:
        payload["seed"] = seed
    if cost_only:
        payload["check_cost"] = True
    shown = {k: v for k, v in payload.items() if k not in ("input_palette", "reference_images")}
    shown["input_palette"] = "refs/palette_swatch.png (54 master colours)"
    shown["reference_images"] = ["refs/brad_4x_white.png (Brad 42x73 at 4x nearest, on white)"]
    return payload, shown


def rd(args, cost_only=False):
    payload, shown = rd_payload(args.char, args.style, args.n, args.seed, cost_only)
    ver = args.api
    st, res = http("POST", f"{RD}/{ver}/inferences", RD_H, payload)
    meta = {k: v for k, v in res.items() if k not in ("base64_images", "output_images")}
    print(st, json.dumps(meta)[:800])
    if cost_only or st >= 300:
        return st, res
    if ver == "v2" and "task_id" in res:  # v2 is always async
        tid = res["task_id"]
        while True:
            time.sleep(3)
            st, task = http("GET", f"{RD}/v2/inferences/tasks/{tid}", RD_H)
            if task.get("status") in ("pending", "running"):
                continue
            if task.get("status") != "succeeded":
                print("FAILED", json.dumps(task)[:800])
                return st, task
            res = task["result"]
            meta = {k: v for k, v in res.items() if k not in ("base64_images", "output_images")}
            break
    imgs = [base64.b64decode(b) for b in res.get("base64_images", [])]
    rec = {"tool": "retro-diffusion", "endpoint": f"POST /{ver}/inferences", "character": args.char,
           "params": shown, "response": meta, "template": "docs/art/prompts/r3-characters.json"}
    for p in save("rd", args.char, args.tag, imgs, rec):
        print("saved", p.relative_to(ROOT))
    return st, res


# ---------------- PixelLab ----------------
def pl(args):
    w, h = SPEC["characters"][args.char].get("canvas") or PL_CANVAS.get(args.char, PL_CANVAS["default"])
    style_ref = REFS / ("brad_style_56x80.png" if args.char == "brad" else "brad_style_56x64.png")
    t = SPEC["template"]
    body = {
        "description": prompt_for(args.char, "pl"),
        "negative_description": t["negative"],
        "image_size": {"width": w, "height": h},
        "text_guidance_scale": args.guidance,
        "style_strength": args.style_strength,
        "style_image": {"type": "base64", "base64": b64file(style_ref), "format": "png"},
        "color_image": {"type": "base64", "base64": b64file(REFS / "palette_swatch.png"), "format": "png"},
        **t["pixellab_params"],
        **({"coverage_percentage": args.coverage} if args.coverage else {}),
    }
    if args.seed is not None:
        body["seed"] = args.seed
    if args.endpoint == "create-image-pixflux":  # no style-image support: palette + text only
        for k in ("style_image", "style_strength", "negative_description", "coverage_percentage"):
            body.pop(k, None)
    shown = {k: v for k, v in body.items() if k not in ("style_image", "color_image")}
    if "style_image" in body:
        shown["style_image"] = f"refs/{style_ref.name} (Brad at 1:1, native pixels)"
    shown["color_image"] = "refs/palette_swatch.png (forced 54-colour palette)"
    st, res = http("POST", f"{PL}/{args.endpoint}", PL_H, body)
    meta = {k: v for k, v in res.items() if k != "image"}
    print(st, json.dumps(meta)[:800])
    if st >= 300:
        return st, res
    b = res["image"]["base64"]
    b = b.split(",", 1)[1] if b.startswith("data:") else b
    rec = {"tool": "pixellab", "endpoint": f"POST /v2/{args.endpoint}", "character": args.char,
           "params": shown, "response": meta, "template": "docs/art/prompts/r3-characters.json"}
    for p in save("pl", args.char, args.tag, [base64.b64decode(b)], rec):
        print("saved", p.relative_to(ROOT))
    return st, res


def balances():
    print("RD", http("GET", f"{RD}/v1/inferences/credits", RD_H)[1])
    print("PL", http("GET", "https://api.pixellab.ai/v1/balance", PL_H)[1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["rd-cost", "rd", "pl", "balances", "prompt"])
    ap.add_argument("char", nargs="?")
    ap.add_argument("--style", default="rd_lite__default")
    ap.add_argument("--api", default="v1")
    ap.add_argument("--n", type=int, default=1)
    ap.add_argument("--seed", type=int)
    ap.add_argument("--tag", default="")
    ap.add_argument("--endpoint", default="create-image-bitforge")
    ap.add_argument("--guidance", type=float, default=8.0)
    ap.add_argument("--style-strength", type=int, default=15)
    ap.add_argument("--coverage", type=float)
    a = ap.parse_args()
    if a.cmd == "balances":
        return balances()
    if a.cmd == "prompt":
        print(prompt_for(a.char, "rd")); return
    {"rd-cost": lambda: rd(a, True), "rd": lambda: rd(a), "pl": lambda: pl(a)}[a.cmd]()


if __name__ == "__main__":
    sys.exit(main())
