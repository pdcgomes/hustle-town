#!/usr/bin/env python3
"""reset_sheet.py: art/sheets/reset-compare@3x.png, the art-reset comparison sheet (review only).

Rows: board layout options (blockouts), board render (batch 1 vs PixelLab raw/snapped), the reset board
(scripted plate, generator composite, staged), the PixelLab strength ladder, and the room camera test.
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import blockout as bo  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
R = ROOT / "art/reset"
K, CW, CH, GAP, LAB = 3, 384, 216, 8, 12
BG = bo.P("ink0")

ROWS = [
    ("BOARD LAYOUT OPTIONS (GREYBOX, ONE PROJECTION, 14 STOPS, 4 TOKENS, HUD, PANEL)", [
        ("A  TWO STREETS + PLAN BAND", R / "board-a-guides@3x.png"),
        ("B  RING + PLAZA PANEL (RENDERED BELOW)", R / "board-b-guides@3x.png"),
        ("C  DOCKED PLAN PANEL", R / "board-c-guides@3x.png")]),
    ("BOARD: BATCH 1 VS PIXELLAB PIXFLUX ON THE SCRIPTED PLATE (INIT 240)", [
        ("BATCH 1 BOARD", ROOT / "art/town/board.png"),
        ("PIXELLAB RAW", R / "raw/board_pf_scr240.png"),
        ("PIXELLAB SNAPPED", R / "snapped/board_pf_scr240.png")]),
    ("BOARD B: THE RESET", [
        ("SCRIPTED PLATE (BIBLE KIT, NO GENERATOR)", R / "board-b-scripted.png"),
        ("FINAL: PIXELLAB TEXTURE IN LOCKED FACADES", R / "board-b-final.png"),
        ("STAGED: STOPS, 6 TOKENS, HUD, PLAZA PANEL", R / "board-b-staged.png")]),
    ("PIXELLAB LADDER: FLAT INIT 60 / SCRIPTED INIT 180 / BITFORGE + CLUB STYLE (HALF RES, X2)", [
        ("PIXFLUX FLAT COLOUR INIT 60", R / "snapped/board_pf_col60.png"),
        ("PIXFLUX SCRIPTED INIT 180", R / "snapped/board_pf_scr180.png"),
        ("BITFORGE 192X108 INIT 240 STYLE 30", R / "snapped/board_bf_tl240-x2.png")]),
    ("ROOM CAMERA TEST: BURGER BUNKER", [
        ("BLOCKOUT + GUIDES (VP 192,88  STAGE Y156)", R / "bunker-guides@3x.png"),
        ("BATCH 1 BUNKER", ROOT / "art/locations/burger-bunker/bg.png"),
        ("PIXELLAB GREY INIT 120 (RAW = SNAPPED)", R / "snapped/room_pf_120.png")]),
]


def label(s: str, w: int, col) -> Image.Image:
    im = Image.new("RGB", (w, LAB), BG)
    bo.text(im, s, 0, 3, col, "F5", bo.P("ink2"))
    return im.resize((w * K, LAB * K), Image.NEAREST)


def cell(p: Path) -> Image.Image:
    im = Image.open(p).convert("RGB")
    if im.width == CW * K:
        return im
    return im.resize((CW * K, CH * K), Image.NEAREST)


def main():
    cols = 3
    W = (GAP + cols * (CW + GAP)) * K
    H = (GAP + len(ROWS) * (LAB + LAB + CH + GAP)) * K
    sheet = Image.new("RGB", (W, H), BG)
    y = GAP * K
    for title, cells in ROWS:
        sheet.paste(label(title, W // K - GAP, bo.P("gold6")), (GAP * K, y))
        y += LAB * K
        for i, (cap, p) in enumerate(cells):
            x = (GAP + i * (CW + GAP)) * K
            sheet.paste(label(cap, CW, bo.P("stone3")), (x, y))
            sheet.paste(cell(p), (x, y + LAB * K))
        y += (LAB + CH + GAP) * K
    out = ROOT / "art/sheets/reset-compare@3x.png"
    sheet.save(out, optimize=True)
    print(out.relative_to(ROOT), sheet.size)


if __name__ == "__main__":
    main()
