#!/usr/bin/env python3
"""ui_window.py: the centre window (a location visit) and the idle panel, native 384x216 board space.

House style (art-direction "Outlines: UI"): ink0 outline with 2 px chamfered corners, a gold bevel lit
from the upper left (gold5 top/left, gold3 bottom/right, a gold1 inner line), ink1 body, and four corner
studs (ink0 rivet, gold6 head, gold8 glint). Wells (vignette, menu) are ink0-rimmed recesses. The speech
bubble is cream paper (stone3) with an ink0 outline and a tail; its text is ink1 without a shadow (the one
exception to "text gets an ink0 shadow": dark text on paper). Done is a raised gold plate.

Layout (relative to the window, 270x106; board.json holds absolute rects):
  title     4,4    262x11   location name (Velvet 7, gold6), keeper name right (Sign 5)
  vignette  4,16   112x51   room at 1/3 stage scale (vignettes.py)
  portrait  68,16  48x51    keeper bust, inside the vignette, bottom-aligned (the keeper in their room)
  bubble    4,65   112x37   tail (3 px) on top, over the vignette's last two rows, pointing at the keeper;
                            body from row 3, rows 4-34 clear: 3 lines of Velvet 7 from row 4, 104 px wide
  menu      120,16 146x60   6 rows at 10 px leading: label left, cost (cyan) / pay (green) and hours right
  done      120,82 146x20   raised gold plate, blank: the client writes DONE or BACK on it
Idle panel (200x76): title (week left, whose plan right), hours bar, 6 turn slots, goals, headline, Chip.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import archkit as ak  # noqa: E402
import fonts  # noqa: E402
from scene import Canvas  # noqa: E402

WIN_SIZE = (270, 106)
WIN_REL = {
    "title": (4, 4, 262, 11),
    "vignette": (4, 16, 112, 51),
    "portrait": (68, 16, 48, 51),
    "bubble": (4, 65, 112, 37),
    "menu": (120, 16, 146, 60),
    "done": (120, 82, 146, 20),
}
IDLE_SIZE = (200, 76)
IDLE_REL = {
    "week": (4, 4, 110, 11),        # title bar, left: WEEK 3 OF 16
    "player": (114, 4, 82, 11),     # title bar, right: whose plan it is
    "hours": (31, 19, 136, 5),      # bar interior; fill from the left (cyan2, cyan4 top row)
    "turns": (4, 29, 88, 13),       # 6 slots, 13x13 at a 15 px pitch, left to right in turn order
    "goals": (100, 29, 96, 13),
    "headline": (4, 47, 192, 10),
    "chip": (4, 59, 192, 10),
}
MENU_ROW = 10
BUBBLE_TAIL = 3
BUBBLE_TEXT_W = 104


# ============================================================================== chrome
def frame(cv: Canvas, x, y, w, h, title=True):
    """The window body: chamfered ink0 outline, gold bevel, ink1 fill, corner studs, title bar."""
    x1, y1 = x + w - 1, y + h - 1
    cv.rect(x + 2, y, w - 4, h, "ink0"); cv.rect(x, y + 2, w, h - 4, "ink0"); cv.rect(x + 1, y + 1, w - 2, h - 2, "ink0")
    cv.rect(x + 2, y + 2, w - 4, h - 4, "ink1")
    # bevel ring 1: lit top/left, shaded bottom/right, chamfer pixels
    cv.hline(x + 2, y + 1, w - 4, "gold5"); cv.vline(x + 1, y + 2, h - 4, "gold5")
    cv.hline(x + 2, y1 - 1, w - 4, "gold3"); cv.vline(x1 - 1, y + 2, h - 4, "gold3")
    cv.px(x + 1, y + 1, "gold6"); cv.px(x1 - 1, y1 - 1, "gold2")
    cv.px(x1 - 1, y + 1, "gold4"); cv.px(x + 1, y1 - 1, "gold4")
    # ring 2: a thin inner line one step down
    cv.hline(x + 3, y + 2, w - 6, "gold2"); cv.vline(x + 2, y + 3, h - 6, "gold2")
    cv.hline(x + 3, y1 - 2, w - 6, "gold1"); cv.vline(x1 - 2, y + 3, h - 6, "gold1")
    if title:
        tx, ty, tw, th = 4, 4, w - 8, 11
        cv.rect(x + tx, y + ty, tw, th, "ink2")
        cv.hline(x + tx, y + ty, tw, "ink3")
        cv.hline(x + tx, y + ty + th - 1, tw, "gold2")
        # rivets on the title plate's ends
        for rx in (x + tx + 1, x + tx + tw - 2):
            cv.px(rx, y + ty + 5, "gold4")
    # corner studs
    for (cx, cy) in ((x + 2, y + 2), (x1 - 2, y + 2), (x + 2, y1 - 2), (x1 - 2, y1 - 2)):
        cv.rect(cx - 1, cy - 1, 3, 3, "ink0"); cv.px(cx, cy, "gold6")
    cv.px(x + 2, y + 2, "gold7")


def well(cv: Canvas, x, y, w, h, fill="ink2"):
    """Recessed area: ink0 rim just outside the rect, shadow row/col on the inside top/left."""
    cv.rect(x - 1, y - 1, w + 2, h + 2, "ink0")
    cv.rect(x, y, w, h, fill)
    cv.hline(x, y, w, "ink1"); cv.vline(x, y, h, "ink1")


def bubble(cv: Canvas, x, y, w, h, tail_x, tail="up"):
    """Speech bubble with its tail inside the rect: tail rows on top (tail='up') pointing at tail_x."""
    t = BUBBLE_TAIL
    by, bh = (y + t, h - t) if tail == "up" else (y, h - t)
    cv.rect(x + 2, by, w - 4, bh, "ink0"); cv.rect(x, by + 2, w, bh - 4, "ink0"); cv.rect(x + 1, by + 1, w - 2, bh - 2, "ink0")
    cv.rect(x + 2, by + 1, w - 4, bh - 2, "stone3"); cv.rect(x + 1, by + 2, w - 2, bh - 4, "stone3")
    cv.hline(x + 2, by + 1, w - 4, "stone4"); cv.vline(x + 1, by + 2, bh - 4, "stone4")
    cv.hline(x + 2, by + bh - 2, w - 4, "stone2"); cv.vline(x + w - 2, by + 2, bh - 4, "stone2")
    if tail == "up":
        # a short wedge leaning right: base 7 px on the top edge, apex at (tail_x, y)
        for j in range(t + 1):
            yy = by - j
            x0 = tail_x - 5 + j * 2
            x1 = tail_x + 1
            cv.hline(x0 - 1, yy, x1 - x0 + 3, "ink0")
            if j < t and x1 - x0 + 1 > 0:
                cv.hline(x0, yy, x1 - x0 + 1, "stone3")
        cv.hline(tail_x - 4, by + 1, 6, "stone3")
        cv.px(tail_x - 4, by + 1, "stone4")


def bubble_text(cv: Canvas, x, y, w, h, lines):
    tx, ty = x + 4, y + BUBBLE_TAIL + 1
    for k, ln in enumerate(lines[:3]):
        cv.text(ln, tx, ty + k * 10, "ink1", None, "F7")


def wrap(s: str, width=BUBBLE_TEXT_W, font="F7"):
    out, cur = [], ""
    for word in s.split():
        c = (cur + " " + word).strip()
        if fonts.text_width(c, font) <= width:
            cur = c
        else:
            out.append(cur)
            cur = word
    out.append(cur)
    return out


def button(cv: Canvas, x, y, w, h, label="DONE", pressed=False):
    """Raised gold plate: 2 px of thickness below the face; pressed drops the face onto it. label=None leaves
    it blank (the shipped plates: the client writes its own label)."""
    d = 2 if not pressed else 0
    cv.rect(x + 1, y, w - 2, h, "ink0"); cv.rect(x, y + 1, w, h - 2, "ink0")
    fy = y + (2 - d)
    fh = h - 2 - (2 - d) + (0 if d else 0)
    cv.rect(x + 1, y + h - 3, w - 2, 2, "gold2")                     # thickness / edge
    cv.rect(x + 1, fy + 1, w - 2, fh - 2 if d else fh - 1, "gold4")
    cv.hline(x + 2, fy + 1, w - 4, "gold6"); cv.vline(x + 1, fy + 2, fh - 4, "gold5")
    cv.vline(x + w - 2, fy + 2, fh - 4, "gold3")
    if d:
        cv.hline(x + 1, y + h - 4, w - 2, "gold3")
    if not label:
        return
    tw = fonts.text_width(label, "F7")
    cv.text(label, x + (w - tw) // 2, fy + (fh - 7) // 2, "gold8", "ink0", "F7")


def menu_row_hover(cv: Canvas, x, y, w):
    """Highlight bar under a hovered/selected menu row (10 px tall), gold pointer at the left."""
    cv.rect(x, y, w, MENU_ROW, "ink3")
    cv.hline(x, y, w, "ink4")
    cv.stamp(x + 1, y + 2, ["K...", "gK..", "ggK.", "gK..", "K..."], {"K": "gold6", "g": "gold7"})


def menu_rows(cv: Canvas, x, y, w, rows, hover=0):
    """rows: (label, meta [(text, colour)], enabled). Label at x+7, metas right-aligned."""
    for k, (label, metas, ok) in enumerate(rows):
        ry = y + k * MENU_ROW
        if k == hover:
            menu_row_hover(cv, x, ry, w)
        col = ("stone4" if k == hover else "stone3") if ok else "ink5"
        cv.text(label, x + 7, ry + 1, col, "ink0", "F7")
        rx = x + w - 2
        for text, c in reversed(metas):
            tw = fonts.text_width(text, "F7")
            rx -= tw
            cv.text(text, rx, ry + 1, c if ok else "ink5", "ink0", "F7")
            rx -= 5


def turn_slot(cv: Canvas, x, y, active=False):
    cv.rect(x, y, 13, 13, "gold5" if active else "ink2")
    if active:
        cv.hline(x, y, 13, "gold7")
    cv.rect(x + 1, y + 1, 11, 11, "ink1")
    cv.hline(x + 1, y + 1, 11, "ink0")


def window_chrome(w=WIN_SIZE[0], h=WIN_SIZE[1]) -> Canvas:
    """window/frame.png: the frame, title plate and wells. Vignette, portrait, bubble, menu rows and
    the Done button are drawn over it by the client."""
    cv = Canvas(w, h, None)
    frame(cv, 0, 0, w, h)
    vx, vy, vw, vh = WIN_REL["vignette"]
    well(cv, vx, vy, vw, vh, "ink0")
    mx, my, mw, mh = WIN_REL["menu"]
    well(cv, mx, my, mw, mh, "ink2")
    for k in range(1, mh // MENU_ROW):                                   # faint row rules
        cv.hline(mx + 6, my + k * MENU_ROW - 1, mw - 8, "ink1")
    return cv


def idle_chrome(w=IDLE_SIZE[0], h=IDLE_SIZE[1]) -> Canvas:
    cv = Canvas(w, h, None)
    frame(cv, 0, 0, w, h)
    hx, hy, hw, hh = IDLE_REL["hours"]
    cv.rect(hx - 1, hy - 1, hw + 2, hh + 2, "ink0"); cv.rect(hx, hy, hw, hh, "ink2"); cv.hline(hx, hy, hw, "ink1")
    tx, ty, tw, th = IDLE_REL["turns"]
    for i in range(6):
        turn_slot(cv, tx + i * 15, ty)
    cv.hline(4, 44, w - 8, "gold1"); cv.hline(4, 45, w - 8, "ink0")
    return cv


def nine_slice() -> Canvas:
    """window/nine.png: a 24x24 9-slice of the same frame (8 px corners) for any other panel size."""
    cv = Canvas(24, 24, None)
    frame(cv, 0, 0, 24, 24, title=False)
    return cv


def paste(dst: Canvas, src: Canvas, x, y):
    m = src.b >= 0
    sub = dst.b[y:y + src.h, x:x + src.w]
    sub[m] = src.b[m]


if __name__ == "__main__":
    from scene import upscale
    out = Path(__file__).resolve().parents[2] / "art/board/window"
    out.mkdir(parents=True, exist_ok=True)
    for name, c in (("frame", window_chrome()), ("idle", idle_chrome()), ("nine", nine_slice())):
        ak.deorphan(c)
        c.save(out / f"{name}.png")
    print("window ok")
