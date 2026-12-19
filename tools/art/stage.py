#!/usr/bin/env python3
"""stage.py: review previews for art batch 1 (not shipped as game art).

  staged@3x.png per room: the plate + a mock HUD (11 px) + the approved r3 sprites on their marks
                          + a dialogue panel over y 158-214 with the keeper's first greeting
  art/town/staged@3x.png: the board with the mock HUD
  art/sheets/batch1.png / batch1@3x.png: contact sheet (plates, mild plates, loops, sign patches)
Previews with characters are written at 3x only: the r3 sprites are approved art, not part of this gate.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import fonts  # noqa: E402
from scene import Canvas, from_image, upscale  # noqa: E402
from archkit import panel, deorphan  # noqa: E402
from pixmap import round2_sprites, render  # noqa: E402

ROOT = HERE.parents[1]
ART = ROOT / "art"
R3 = ROOT / "docs/art/explorations/r3/hand"
LOC = {l["id"]: l for l in json.loads((ROOT / "packages/content/data/locations.json").read_text())}


def hud(cv: Canvas, title: str):
    cv.rect(0, 0, 384, 11, "ink0"); cv.hline(0, 10, 384, "ink3")
    cv.text(title, 5, 1, "neon5", "neon0", font="F7")
    x = 262
    cv.ellipse(x + 3, 5, 3.5, 3.5, "gold4"); cv.ellipse(x + 3, 4.6, 3, 3, "gold6"); cv.px(x + 2, 3, "gold8")
    x = cv.text("$420", x + 9, 1, "green2", "green0", font="F7")
    x += 10
    for j, r in enumerate(["#####", ".#c#.", "..#..", ".#c#.", "#####"]):
        for i, ch in enumerate(r):
            if ch != ".":
                cv.px(x + i, 3 + j, "gold6" if ch == "c" else "cyan4")
    x = cv.text("14 hrs", x + 8, 1, "cyan4", "cyan1", font="F7")
    cv.text("WK 3", x + 9, 3, "stone1", None)


def wrap(s: str, width: int) -> list[str]:
    out, line = [], ""
    for w in s.split():
        t = (line + " " + w).strip()
        if fonts.text_width(t, "F7") <= width:
            line = t
        else:
            out.append(line)
            line = w
    return out + [line]


def dialogue(cv: Canvas, name: str, line: str):
    bx, by, bw, bh = 8, 165, 368, 47
    cv.rect(bx - 2, by - 2, bw + 4, bh + 4, "ink0")
    cv.rect(bx - 1, by - 1, bw + 2, bh + 2, "gold5"); cv.hline(bx - 1, by - 1, bw + 2, "gold7"); cv.hline(bx - 1, by + bh, bw + 2, "gold3")
    cv.rect(bx, by, bw, bh, "ink1"); cv.hline(bx, by, bw, "ink3"); cv.vline(bx, by, bh, "ink2")
    cv.checker(bx + 1, by + bh - 4, bw - 1, 4, "ink1", "ink0")
    tw = fonts.text_width(name.upper(), "F5") + 8
    cv.rect(bx + 6, by - 8, tw + 2, 9, "ink0"); cv.rect(bx + 7, by - 7, tw, 8, "neon2"); cv.hline(bx + 7, by - 7, tw, "neon4")
    cv.text(name.upper(), bx + 11, by - 5, "stone4", "neon0")
    for i, l in enumerate(wrap(line, bw - 20)[:4]):
        cv.text(l, bx + 8, by + 6 + i * 10, "stone3", "ink0", font="F7")


def sprite_png(path: Path) -> Canvas:
    return from_image(Image.open(path))


def place(cv: Canvas, spr: Canvas, x: int, feet_y: int, flip=False):
    ys = [y for y in range(spr.h) if (spr.b[y] >= 0).any()]
    cv.blit(spr, x - spr.w // 2, feet_y - ys[-1], flip=flip)


def staged_room(rid: str, cast: list[tuple]):
    cv = from_image(Image.open(ART / "locations" / rid / "bg.png"))
    for spr, x, feet, flip in cast:
        place(cv, spr, x, feet, flip)
    hud(cv, LOC[rid]["name"]["spicy"])
    k = LOC[rid]["keeper"]
    dialogue(cv, k["name"]["spicy"], k["greeting"][0]["spicy"])
    upscale(cv.image().convert("RGB"), 3, ART / "locations" / rid / "staged@3x.png")


def sheet():
    """Contact sheet: every shipped 1x image, labelled in Sign 5. Itself on-palette and orphan-free."""
    pad, lab = 8, 9
    tiles = [("TOWN BOARD (SPICY)", ART / "town/board.png"), ("TOWN BOARD (MILD)", ART / "town/board-mild.png"),
             ("MUMS BASEMENT", ART / "locations/moms-basement/bg.png"), ("BURGER BUNKER", ART / "locations/burger-bunker/bg.png"),
             ("CLUB VELVET HANGOVER", ART / "locations/club-velvet-hangover/bg.png"), (None, None)]
    cols, tw, th = 2, 384, 216
    rows = (len(tiles) + 1) // 2
    strips_h = 150
    W = pad + cols * (tw + pad)
    H = pad + rows * (th + lab + pad) + strips_h
    cv = Canvas(W, H, "ink1")
    for k, (name, path) in enumerate(tiles):
        x = pad + (k % cols) * (tw + pad)
        y = pad + (k // cols) * (th + lab + pad)
        if name is None:
            # the last cell: loops and sign swaps
            yy = y
            cv.text("LOOPS (FRAME 0 = PLATE)", x, yy, "gold6", "ink0")
            yy += lab
            for d in ("town", "locations/moms-basement", "locations/burger-bunker", "locations/club-velvet-hangover"):
                data = json.loads((ART / d / "anims.json").read_text())["loops"]
                xx = x
                for nm, a in data.items():
                    for fp in a["frames"]:
                        s = from_image(Image.open(ROOT / fp))
                        cv.blit(s, xx, yy)
                        xx += s.w + 2
                    xx += 6
                yy += max(a["h"] for a in data.values()) + 4
            continue
        cv.text(name, x, y, "stone3", "ink0")
        cv.rect(x - 1, y + lab - 1, tw + 2, th + 2, "ink0")
        cv.blit(from_image(Image.open(path)), x, y + lab)
    # sign swaps
    y = pad + rows * (th + lab + pad)
    cv.text("SIGN SWAPS: SPICY / MILD", pad, y, "gold6", "ink0")
    y += lab
    x = pad
    row_h = 0
    for d in ("town", "locations/moms-basement", "locations/burger-bunker", "locations/club-velvet-hangover"):
        regs = json.loads((ART / d / "signs.json").read_text())["regions"]
        for r in regs:
            a = from_image(Image.open(ROOT / r["spicy"]))
            b = from_image(Image.open(ROOT / r["mild"]))
            if x + a.w > W - pad:
                x = pad
                y += row_h + 6
                row_h = 0
            row_h = max(row_h, a.h * 2 + 5)
            cv.rect(x - 1, y - 1, a.w + 2, a.h * 2 + 5, "ink0")
            cv.blit(a, x, y)
            cv.blit(b, x, y + a.h + 3)
            x += a.w + 8
    cv = cv.crop(0, 0, W, y + row_h + pad)  # trim the unused tail
    deorphan(cv)
    p = cv.save(ART / "sheets/batch1.png")
    upscale(p, 3, ART / "sheets/batch1@3x.png")
    return p


def main():
    spr = {n: (render(r, l)) for n, (r, l) in round2_sprites().items()}
    brad = from_image(spr["bradIdle"])
    gig = sprite_png(R3 / "gig.png")
    infl = sprite_png(R3 / "influencer.png")
    crypto = sprite_png(R3 / "crypto.png")
    staged_room("club-velvet-hangover", [(brad, 327, 160, False), (gig, 232, 160, False)])
    staged_room("moms-basement", [(infl, 150, 157, False)])
    staged_room("burger-bunker", [(crypto, 180, 162, False)])
    cv = from_image(Image.open(ART / "town/board.png"))
    hud(cv, "Hustle Town")
    upscale(cv.image().convert("RGB"), 3, ART / "town/staged@3x.png")
    print("sheet", sheet())


if __name__ == "__main__":
    main()
