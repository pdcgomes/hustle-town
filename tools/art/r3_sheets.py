"""Build the round-3 comparison sheet and lineup.

  python tools/art/r3_sheets.py

Writes docs/art/explorations/r3/compare.png (every cell at the same native scale, x3) and
docs/art/explorations/r3/lineup.png (384x216 game frame, x4; lineup_1x.png is the native frame).
"""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

from pixmap import ROOT, colour, render, round2_sprites, text, text_width, upscale

R3 = ROOT / "docs/art/explorations/r3"
HAND, SNAP, RAW = R3 / "hand", R3 / "snapped", R3 / "raw"
SPEC_H, BRAD_H = 60, 73


def rgba(name: str) -> tuple[int, int, int, int]:
    return colour(name) + (255,)


def fill(img, x, y, w, h, name):
    img.paste(rgba(name), (x, y, x + w, y + h))


def dotted(img, x0, x1, y, name, step=2):
    for x in range(x0, x1, step):
        img.putpixel((x, y), rgba(name))


def paste_on_floor(img, spr: Image.Image, cx: int, floor: int):
    b = spr.getchannel("A").getbbox()
    spr = spr.crop(b)
    img.alpha_composite(spr, (cx - spr.width // 2, floor - spr.height))
    return spr.height, len(spr.getcolors(4096)) - 1  # minus transparent


def load(p: Path) -> Image.Image | None:
    return Image.open(p).convert("RGBA") if p.exists() else None


def compare():
    r2 = round2_sprites()
    rows = [
        ("BRAD", "73 GAG", render(*r2["bradIdle"]), "brad"),
        ("CHIP", "60", load(HAND / "chip.png"), "chip"),
        ("GIG GOBLIN", "60", load(HAND / "gig.png"), "gig"),
        ("INFLUENCER", "60", load(HAND / "influencer.png"), "influencer"),
        ("CRYPTO BRO", "60", load(HAND / "crypto.png"), "crypto"),
    ]
    cols = [("HAND", "PIXELLED"), ("RETRO", "DIFFUSION"), ("PIXELLAB A", "BRAD STYLE REF"), ("PIXELLAB B", "PALETTE ONLY")]
    LW, CW, CH, TOP = 58, 74, 96, 34
    W = LW + CW * len(cols) + 4
    PORT_H = 78
    H = TOP + CH * len(rows) + PORT_H + 14
    img = Image.new("RGBA", (W, H), rgba("ink1"))
    text(img, "HUSTLE TOWN  R3 CHARACTERS: HAND VS GENERATORS", 4, 3, "stone3")
    text(img, "ALL CELLS NATIVE 1:1 AND SNAPPED TO THE MASTER PALETTE. DOTS: 60 SPEC + 73 BRAD. H = HEIGHT  C = COLOURS", 4, 13, "ink6", font="F5")
    for i, (a, b) in enumerate(cols):
        x = LW + i * CW
        text(img, a, x + 2, 21, "gold6", font="F5")
        text(img, b, x + 2, 27, "ink6", font="F5")
    for r, (name, spec, hand, key) in enumerate(rows):
        y0 = TOP + r * CH
        floor = y0 + CH - 12
        fill(img, 0, y0, W, 1, "ink2")
        text(img, name, 3, y0 + 4, "stone3", font="F5")
        text(img, "SPEC " + spec, 3, y0 + 11, "ink6", font="F5")
        for i in range(len(cols)):
            x = LW + i * CW
            fill(img, x, y0 + 1, CW - 2, CH - 2, "ink0" if i % 2 else "ink1")
            fill(img, x, floor, CW - 2, 1, "ink3")
            dotted(img, x, x + CW - 2, floor - SPEC_H, "ink4")
            dotted(img, x + 1, x + CW - 2, floor - BRAD_H, "ink3")
        cells = [hand, None, load(SNAP / f"pl_{key}_0.png"), load(SNAP / f"pl_{key}_pixflux_0.png")]
        for i, spr in enumerate(cells):
            x = LW + i * CW
            if i == 1:
                for k, line in enumerate(["NOT RUN", "API REFUSED", "THE FREE", "CREDITS:", "INSUFFICIENT", "BALANCE"]):
                    text(img, line, x + 4, y0 + 24 + k * 7, "coral3" if k == 0 else "ink6", font="F5")
                continue
            if spr is None:
                continue
            h, n = paste_on_floor(img, spr, x + CW // 2 - 1, floor)
            text(img, f"H{h} C{n}", x + 2, floor + 3, "ink6", font="F5", shadow=None)
    # portraits band
    y0 = TOP + CH * len(rows)
    fill(img, 0, y0, W, 1, "ink2")
    text(img, "PORTRAITS 48X51", 3, y0 + 4, "stone3", font="F5")
    text(img, "HAND: CHIP R2 + 3 NEW", 3, y0 + 11, "ink6", font="F5")
    ports = [render(*round2_sprites()["chipPortrait"])] + [load(HAND / f"{k}_portrait.png") for k in ("gig", "influencer", "crypto")]
    x = 4
    for p in ports:
        fill(img, x, y0 + 20, 50, 53, "ink2")
        img.alpha_composite(p, (x + 1, y0 + 21))
        x += 53
    plp = load(SNAP / "pl_influencer_portrait_pixflux_0.png")
    if plp:
        x += 8
        text(img, "PIXELLAB B TEST", x, y0 + 4, "gold6", font="F5")
        fill(img, x, y0 + 20, 50, 53, "ink2")
        img.alpha_composite(plp, (x + 1 + (48 - plp.width) // 2, y0 + 21))
    out = upscale(img, 3)
    out.save(R3 / "compare.png", optimize=True)
    return out.size


def lineup():
    r2 = round2_sprites()
    W, H = 384, 216
    img = Image.new("RGBA", (W, H), rgba("ink1"))
    # club backdrop: wall, a velvet rope rail, floor bands
    fill(img, 0, 0, W, 108, "ink1")
    fill(img, 0, 100, W, 8, "ink2")
    fill(img, 0, 206, W, 10, "ink2")
    fill(img, 0, 206, W, 1, "gold3")
    fill(img, 0, 100, W, 1, "gold3")
    text(img, "R3 LINEUP: EVERYONE ON ONE SCALE", 4, 3, "stone3")
    order = ["chip", "gig", "brad", "influencer", "crypto"]
    xs = [44, 108, 186, 262, 330]
    before = {"chip": render(*r2["chipIdle"]), "gig": render(*r2["gig"]), "brad": render(*r2["bradIdle"]),
              "influencer": render(*r2["influencer"]), "crypto": render(*r2["crypto"])}
    after = {k: load(HAND / f"{k}.png") for k in ("chip", "gig", "influencer", "crypto")}
    after["brad"] = before["brad"]
    text(img, "BEFORE  R2", 4, 14, "ink6", font="F5")
    text(img, "AFTER  R3 SPEC", 4, 112, "gold6", font="F5")
    for floor, label_y in ((100, None), (206, None)):
        dotted(img, 0, W, floor - SPEC_H, "ink4", 3)
        dotted(img, 1, W, floor - BRAD_H, "ink3", 3)
    text(img, "60", W - 12, 206 - SPEC_H - 6, "ink6", font="F5", shadow=None)
    text(img, "73", W - 12, 206 - BRAD_H - 6, "ink6", font="F5", shadow=None)
    names = {"chip": "CHIP", "gig": "GIG GOBLIN", "brad": "BRAD", "influencer": "INFLUENCER", "crypto": "CRYPTO BRO"}
    for k, x in zip(order, xs):
        paste_on_floor(img, before[k], x, 100)
        paste_on_floor(img, after[k], x, 206)
        t = names[k]
        text(img, t, x - text_width(t, "F5") // 2, 209, "stone3", font="F5", shadow="ink0")
    img.save(R3 / "lineup_1x.png", optimize=True)
    upscale(img, 4).save(R3 / "lineup.png", optimize=True)
    return img.size


if __name__ == "__main__":
    print("compare", compare())
    print("lineup", lineup())
