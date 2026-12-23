#!/usr/bin/env python3
"""title_mock.py: phone mock-ups of the title ideas (docs/art/explorations/title/): painted scene + our lettering + a Chip + the real menu.
  python3 tools/art/title_mock.py <menu.png> <out dir>      menu.png: the menu, 696 px wide (348 css px at x2)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ui_title as ut  # noqa: E402
from scene import Canvas  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "docs/art/explorations/title/raw"
W = 195                                # the scene on an upright phone, shown at x2


def load(n):
    return Image.open(SRC / f"{n}.png").convert("RGBA")


def chip(n):
    im = load(n)
    if n == "chip_1":                    # the painter left a white flare in the air beside his cheek
        a = np.array(im)
        flare = (a[..., :3].min(2) > 170) & (a[..., 3] > 0)
        flare[:, :53] = False; flare[:33] = False; flare[53:] = False
        a[flare] = 0
        im = Image.fromarray(a)
    return im.crop(im.getbbox())


def lettering(board, y, H):
    cv = Canvas(W, H, None)
    if board:
        ut.SIGN = (3, y, 189, 88)
        x, _, w, h = ut.SIGN
        cv.rect(x + 1, y, w - 2, h, "ink0"); cv.rect(x, y + 1, w, h - 2, "ink0")
        cv.rect(x + 1, y + 1, w - 2, h - 2, "gold2"); cv.hline(x + 2, y + 1, w - 4, "gold5"); cv.vline(x + 1, y + 2, h - 4, "gold4")
        cv.rect(x + 6, y + 6, w - 12, h - 12, "ink0"); cv.rect(x + 7, y + 7, w - 14, h - 14, "ink1")
        for j in range(y + 12, y + h - 8, 6):
            cv.hline(x + 7, j, w - 14, "ink2")
        for k, (bx, by) in enumerate(ut.bulbs_at()):
            ut.bulb(cv, bx, by, k % 2 == 0)
    top = y + (8 if board else 0)
    for word, col, yy in (("HUSTLE", ("neon2", "neon3", "neon4", "neon6"), top), ("TOWN", ("cyan2", "cyan3", "cyan4", "stone4"), top + 37)):
        cells = ut.cells_of(word, 0, yy)
        wide = max(c[2] + 5 * (max(i for i, _ in c[1]) + 1) for c in cells)
        for _, ink, lx, ly in ut.cells_of(word, (W - wide) // 2, yy):
            ut.neon_letter(cv, ink, lx, ly, *col)
    return cv


def as_image(cv):
    im = cv.image() if hasattr(cv, "image") else cv.to_image()
    return im.convert("RGBA")


def mock(scene, who, cx, board, y, UP, menu):
    """UP: rows of plain sky added above the painting; y: where the logo starts."""
    art, H = load(scene), 256 + UP
    if not board:                        # the searchlights would be cut off behind the letters
        a = np.array(art)
        for j in range(24):
            beam = (a[j, :, 0] > 120) & (a[j, :, 1] > 60); beam[126:] = False
            a[j, np.convolve(beam, np.ones(5), "same") > 0] = np.median(a[j, :40], axis=0)
        art = Image.fromarray(a)
    im = Image.new("RGBA", (W, H))
    top = np.median(np.array(art)[0:6], axis=(0, 1)).astype(int)
    im.paste(tuple(top.tolist()), (0, 0, W, UP + 1))
    im.paste(art.crop((0, 0, 196, 3)).resize((196, 6), 0), (0, UP - 4))
    im.paste(art, (0, UP))
    im.alpha_composite(as_image(lettering(board, y, H)))
    c = chip(who)
    im.alpha_composite(c, (cx, H - c.height))
    out = Image.new("RGBA", (780, 1688), "#0B0716")
    out.paste(im.resize((W * 4, H * 4), 0), (0, 0))
    d = ImageDraw.Draw(out)
    d.rectangle((0, H * 4, 780, 1688), fill="#1D1030"); d.rectangle((0, H * 4, 780, H * 4 + 3), fill="#F2B233"); d.rectangle((0, H * 4 + 4, 780, H * 4 + 11), fill="#6B3A12")
    out.paste(menu, ((780 - menu.width) // 2, H * 4 + (1688 - H * 4 - menu.height) // 2 + 6))
    return out.convert("RGB")


def pick(logo, menu, UP=66, cx=100):
    """Round 2: scene C with the first Chip on the right, one painted lettering each."""
    art, H = load("climb_1"), 256 + UP
    a = np.array(art)
    for j in range(24):                  # no searchlights behind the letters
        beam = (a[j, :, 0] > 120) & (a[j, :, 1] > 60); beam[126:] = False
        a[j, np.convolve(beam, np.ones(5), "same") > 0] = np.median(a[j, :40], axis=0)
    im = Image.new("RGBA", (W, H), tuple(np.median(a[0:6], axis=(0, 1)).astype(int).tolist()))
    im.paste(Image.fromarray(a), (0, UP))
    g = load(logo); g = g.crop(g.getbbox())
    im.alpha_composite(g, ((W - g.width) // 2, max(2, 48 - g.height // 2)))
    c = chip("chip_1")
    im.alpha_composite(c, (cx, H - c.height))
    out = Image.new("RGBA", (780, 1688), "#1D1030")
    out.paste(im.resize((W * 4, H * 4), 0), (0, 0))
    d = ImageDraw.Draw(out)
    d.rectangle((0, H * 4, 780, H * 4 + 3), fill="#F2B233"); d.rectangle((0, H * 4 + 4, 780, H * 4 + 11), fill="#6B3A12")
    out.paste(menu, ((780 - menu.width) // 2, H * 4 + (1688 - H * 4 - menu.height) // 2 + 6))
    return out.convert("RGB")


if __name__ == "__main__":
    menu, out = Image.open(sys.argv[1]).convert("RGB"), Path(sys.argv[2])
    if sys.argv[3:]:                     # round 2: the letterings
        ims = [pick(n, menu) for n in sys.argv[3:]]
        sheet = Image.new("RGB", (820 * len(ims) - 40, 1688), "#2A2233")
        for i, (n, m) in enumerate(zip(sys.argv[3:], ims)):
            m.save(out / f"{n}-on-title.png"); sheet.paste(m, (i * 820, 0))
        sheet.save(out / "lettering-options.png")
        raise SystemExit
    all_ = [mock("street_1", "chip_1", 52, True, 14, 40, menu), mock("studio_1", "chip_2", 50, True, 34, 36, menu), mock("climb_1", "chip_3", 8, False, 10, 62, menu)]
    for k, m in zip("abc", all_):
        m.save(out / f"title-{k}.png")
    sheet = Image.new("RGB", (780 * 3 + 80, 1688), "#2A2233")
    for i, m in enumerate(all_):
        sheet.paste(m, (i * 820, 0))
    sheet.save(out / "title-options.png")
