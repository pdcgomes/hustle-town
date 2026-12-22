#!/usr/bin/env python3
"""webfont.py: Velvet 7 as a real webfont, regular and bold (art/fonts/velvet7-{400,700}.woff2).

Every glyph is the bitmap in fonts.py traced to merged outlines (no seams between pixels), so the text of the menus,
the board window and the speech bubble is the same face the art uses. One font pixel = 1/10 em: at `font-size: 20px`
a font pixel is exactly 2 CSS px. The bold cut is a 1 px double strike, with hand-drawn rows where that would close a counter.

Covers printable ASCII, Latin-1 and Latin Extended-A letters (accents are composed from marks), curly quotes, dashes,
ellipsis, middle dot, arrows, dots, stars, ticks and the maths signs the UI uses. Anything else falls back to the next font.

  pip install fonttools brotli
  python3 tools/art/webfont.py            # writes the two .woff2 files
  python3 tools/art/webfont.py --proof    # also art/sheets/velvet7-proof@3x.png
"""
from __future__ import annotations

import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fonts  # noqa: E402
from fontTools.fontBuilder import FontBuilder  # noqa: E402
from fontTools.pens.ttGlyphPen import TTGlyphPen  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "art" / "fonts"
PX, UPM, CAP = 100, 1000, 7          # units per font pixel, em, cap height in pixels
ASC, DESC = 800, 200                 # one row of air above the caps, two rows of descender

# glyphs the bitmap atlas does not have: (rows, first row's distance above the cap line)
WEB: dict[str, list[str]] = {
    '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
    '@': ['.####.', '#....#', '#.##.#', '#.##.#', '#.###.', '#.....', '.####.'],
    ';': ['..', '..', '.#', '..', '..', '..', '.#', '#.'],
    '=': ['....', '....', '####', '....', '####'],
    '<': ['...#', '..#.', '.#..', '#...', '.#..', '..#.', '...#'],
    '>': ['#...', '.#..', '..#.', '...#', '..#.', '.#..', '#...'],
    '[': ['##', '#.', '#.', '#.', '#.', '#.', '##'],
    ']': ['##', '.#', '.#', '.#', '.#', '.#', '##'],
    '{': ['..#', '.#.', '.#.', '#..', '.#.', '.#.', '..#'],
    '}': ['#..', '.#.', '.#.', '..#', '.#.', '.#.', '#..'],
    '\\': ['#..', '#..', '.#.', '.#.', '.#.', '..#', '..#'],
    '|': ['#'] * 8,
    '^': ['..#..', '.#.#.', '#...#'],
    '_': ['....'] * 7 + ['####'],
    '`': ['#.', '.#'],
    '~': ['.....', '.....', '.#..#', '#.##.'],
    '’': ['.#', '.#', '#.'], '‘': ['.#', '#.', '#.'], '‚': ['..'] * 6 + ['.#', '#.'],
    '”': ['.#.#', '.#.#', '#.#.'], '“': ['.#.#', '#.#.', '#.#.'], '„': ['....'] * 6 + ['.#.#', '#.#.'],
    '–': ['....', '....', '....', '####'], '—': ['......', '......', '......', '######'], '−': ['....', '....', '....', '####'],
    '…': ['.....'] * 6 + ['#.#.#'],
    '·': ['..', '..', '##', '##'], '•': ['...', '...', '###', '###', '###'],
    '→': ['......', '...#..', '....#.', '######', '....#.', '...#..'], '←': ['......', '..#...', '.#....', '######', '.#....', '..#...'],
    '↑': ['..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..', '..#..'], '↓': ['..#..', '..#..', '..#..', '..#..', '#.#.#', '.###.', '..#..'],
    '×': ['.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'], '÷': ['.....', '..#..', '.....', '#####', '.....', '..#..'],
    '±': ['.....', '..#..', '#####', '..#..', '.....', '.....', '#####'], '≈': ['.....', '.#..#', '#.##.', '.....', '.#..#', '#.##.'],
    '≥': ['#...', '.##.', '...#', '.##.', '#...', '....', '####'], '≤': ['...#', '.##.', '#...', '.##.', '...#', '....', '####'],
    '●': ['......', '.####.', '######', '######', '######', '######', '.####.'],
    '○': ['......', '.####.', '#....#', '#....#', '#....#', '#....#', '.####.'],
    '★': ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '#.....#'],
    '☆': ['...#...', '..#.#..', '###.###', '.#...#.', '..#.#..', '.#.#.#.', '#.....#'],
    '✓': ['.......', '......#', '.....##', '#...##.', '##.##..', '.###...', '..#....'],
    '✕': ['.....', '#...#', '##.##', '.###.', '.###.', '##.##', '#...#'],
    '⟳': ['.###.#', '#...##', '#..###', '#.....', '#....#', '#....#', '.####.'],
    '▲': ['.....', '.....', '..#..', '.###.', '.###.', '#####', '#####'], '▼': ['.....', '.....', '#####', '#####', '.###.', '.###.', '..#..'],
    '▶': ['#....', '###..', '####.', '#####', '####.', '###..', '#....'], '◀': ['....#', '..###', '.####', '#####', '.####', '..###', '....#'],
    '♪': ['..##.', '..#.#', '..#.#', '..#..', '###..', '###..', '.#...'], '♥': ['.....', '##.##', '#####', '#####', '.###.', '..#..'],
    '€': ['..###', '.#...', '####.', '.#...', '####.', '.#...', '..###'], '£': ['..##.', '.#..#', '.#...', '###..', '.#...', '.#...', '#####'],
    '¥': ['#...#', '.#.#.', '..#..', '#####', '..#..', '#####', '..#..'], '¢': ['..#..', '.###.', '#.#..', '#.#..', '#.#..', '.###.', '..#..'],
    '§': ['.###', '#...', '.##.', '#..#', '.##.', '...#', '###.'], '°': ['.#.', '#.#', '.#.'],
    '©': ['.####.', '#....#', '#.##.#', '#.#..#', '#.##.#', '#....#', '.####.'],
    '¡': ['#', '.', '#', '#', '#', '#', '#'], '¿': ['..#.', '....', '..#.', '.#..', '#...', '#..#', '.##.'],
    '«': ['.....', '.....', '.#.#.', '#.#..', '.#.#.'], '»': ['.....', '.....', '#.#..', '.#.#.', '#.#..'],
    'ß': ['.##.', '#..#', '#..#', '#.#.', '#..#', '#..#', '#.#.'],
    'Æ': ['.######', '#..#...', '#..#...', '#######', '#..#...', '#..#...', '#..####'], 'æ': ['.......', '.......', '.##.##.', '...#..#', '.######', '#..#...', '.###.##'],
    'Œ': ['.######', '#..#...', '#..#...', '#..####', '#..#...', '#..#...', '.######'], 'œ': ['.......', '.......', '.##.##.', '#..#..#', '#..####', '#..#...', '.##.###'],
    'Ø': ['.###.', '#..##', '#..##', '#.#.#', '##..#', '##..#', '.###.'], 'ø': ['....', '...#', '.##.', '#.##', '#..#', '##.#', '.##.', '#...'],
    'Ł': ['.#...', '.#...', '.##..', '.#...', '##...', '.#...', '.####'], 'ł': ['.#.', '.#.', '.##', '.#.', '##.', '.#.', '..#'],
    'Đ': ['.###.', '.#..#', '.#..#', '###.#', '.#..#', '.#..#', '.###.'], 'đ': ['...#.', '..###', '.###.', '#..#.', '#..#.', '#..#.', '.###.'],
    'Þ': ['#....', '####.', '#...#', '#...#', '####.', '#....', '#....'], 'þ': ['#...', '#...', '###.', '#..#', '#..#', '#..#', '###.', '#...', '#...'],
    'Ð': ['.###.', '.#..#', '.#..#', '###.#', '.#..#', '.#..#', '.###.'], 'ð': ['.#.#', '..#.', '.#.#', '.###', '#..#', '#..#', '.##.'],
    'ı': ['.', '.', '#', '#', '#', '#', '#'], '\u0237': ['..', '..', '.#', '.#', '.#', '.#', '.#', '.#', '#.'],
    '\ufffd': ['#####', '#...#', '#.#.#', '#..##', '#.#.#', '#...#', '#####'],
}
# combining marks, drawn just above the letter ('' = below it)
MARKS = {
    '\u0300': ['#.', '.#'], '\u0301': ['.#', '#.'], '\u0302': ['.#.', '#.#'], '\u0303': ['.#.#', '#.#.'], '\u0308': ['#.#'], '\u030a': ['.#.', '#.#', '.#.'],
    '\u030c': ['#.#', '.#.'], '\u0306': ['#..#', '.##.'], '\u0304': ['###'], '\u0307': ['#'], '\u030b': ['.#.#', '#.#.'],
}
BELOW = {'\u0327': ['.#', '#.'], '\u0328': ['#.', '.#'], '\u0326': ['.#', '#.']}

# bold: these letters lose a counter to the double strike, so they are drawn by hand
BOLD: dict[str, list[str]] = {
    'M': ['##...##', '###.###', '#######', '##.#.##', '##...##', '##...##', '##...##'], 'W': ['##...##', '##...##', '##...##', '##.#.##', '#######', '###.###', '##...##'],
    'N': ['##..##', '###.##', '######', '##.###', '##..##', '##..##', '##..##'], 'm': ['........', '........', '#######.', '##.##.##', '##.##.##', '##.##.##', '##.##.##'],
    'w': ['.......', '.......', '##...##', '##...##', '##.#.##', '#######', '.##.##.'], 'e': ['.....', '.....', '.###.', '##.##', '#####', '##...', '.####'],
    'a': ['.....', '.....', '.###.', '...##', '.####', '##.##', '.####'], 's': ['.....', '.....', '.####', '##...', '.###.', '...##', '####.'],
    'K': ['##..##', '##.##.', '####..', '###...', '####..', '##.##.', '##..##'], 'k': ['##...', '##...', '##.##', '####.', '###..', '####.', '##.##'],
    'X': ['##..##', '##..##', '.####.', '..##..', '.####.', '##..##', '##..##'], 'x': ['.....', '.....', '##.##', '##.##', '.###.', '##.##', '##.##'],
    '$': ['..##..', '.#####', '####..', '.####.', '..####', '#####.', '..##..'], '&': ['.##...', '####..', '####..', '.##...', '####.#', '##.##.', '.###.#'],
    '#': ['.##.##.', '.##.##.', '#######', '.##.##.', '#######', '.##.##.', '.##.##.'], '%': ['##..##', '##.##.', '...##.', '..##..', '.##...', '.##.##', '##..##'],
    '2': ['.###.', '##.##', '...##', '..##.', '.##..', '##...', '#####'], '3': ['####.', '...##', '...##', '.###.', '...##', '...##', '####.'],
    '5': ['#####', '##...', '##...', '####.', '...##', '...##', '####.'], '7': ['#####', '...##', '...##', '..##.', '.##..', '.##..', '.##..'],
    '?': ['.###.', '##.##', '...##', '..##.', '.##..', '.....', '.##..'], '"': ['##.##', '##.##'], '…': ['........'] * 6 + ['##.##.##'],
    '”': ['.##.##', '.##.##', '##.##.'], '“': ['.##.##', '##.##.', '##.##.'], '*': fonts.F7['*'], '+': ['......', '..##..', '..##..', '######', '..##..', '..##..'],
    '●': WEB['●'], '○': WEB['○'], '★': WEB['★'], '☆': WEB['☆'], '✕': WEB['✕'], '✓': WEB['✓'], '⟳': WEB['⟳'], '·': WEB['·'], '@': WEB['@'], '©': WEB['©'], '×': WEB['×'], '♪': WEB['♪'],
    '\ufffd': WEB['\ufffd'],
}


def strike(rows: list[str]) -> list[str]:
    """1 px double strike to the right."""
    w = len(rows[0])
    return [''.join('#' if (x < w and r[x] == '#') or (x and r[x - 1] == '#') else '.' for x in range(w + 1)) for r in rows]


def base_rows(ch: str) -> list[str] | None:
    return fonts.F7.get(ch) or WEB.get(ch)


def cut(ch: str, bold: bool) -> list[str] | None:
    rows = base_rows(ch)
    if rows is None or not bold or not any('#' in r for r in rows):
        return rows
    return BOLD.get(ch) or strike(rows)


def cells(ch: str, bold: bool) -> tuple[set[tuple[int, int]], int] | None:
    """Ink cells (x, y) with y = rows above the baseline, plus the width; accents composed."""
    rows = cut(ch, bold)
    if rows is not None:
        return {(x, CAP - 1 - y) for y, r in enumerate(rows) for x, c in enumerate(r) if c == '#'}, len(rows[0])
    d = unicodedata.normalize('NFD', ch)
    if len(d) != 2 or d == ch:
        return None
    mark = MARKS.get(d[1]) or BELOW.get(d[1])
    letter = {'i': 'ı', 'j': '\u0237'}.get(d[0], d[0]) if d[1] in MARKS else d[0]
    got = cells(letter, bold) if mark else None
    if not got:
        return None
    ink, w = set(got[0]), got[1]
    mark = strike(mark) if bold else mark
    mw = len(mark[0])
    if d[1] in BELOW:
        lo = min(y for _, y in ink)
        x0 = (w - mw) // 2
        ink |= {(x0 + x, lo - 1 - y) for y, r in enumerate(mark) for x, c in enumerate(r) if c == '#'}
    else:
        top = max(y for _, y in ink)
        gap = 2 if letter not in 'bdfhklt' and not letter.isupper() else 1   # tight over capitals: they already touch the line above
        if letter.isupper():
            gap = 1 if len(mark) > 1 else 2
        x0 = (w - mw) // 2
        if x0 < 0:                                                          # a mark wider than its letter (ï, î)
            ink = {(x - x0, y) for x, y in ink}
            w, x0 = mw, 0
        ink |= {(x0 + x, top + gap + len(mark) - 1 - y) for y, r in enumerate(mark) for x, c in enumerate(r) if c == '#'}
    return ink, w


def outlines(ink: set[tuple[int, int]]) -> list[list[tuple[int, int]]]:
    """Boundary loops of the cell set, ink on the right-hand side (TrueType winding); collinear points dropped."""
    nxt: dict[tuple[int, int], list[tuple[int, int]]] = {}
    for x, y in ink:
        for a, b, n in (((x, y), (x, y + 1), (x - 1, y)), ((x, y + 1), (x + 1, y + 1), (x, y + 1)), ((x + 1, y + 1), (x + 1, y), (x + 1, y)), ((x + 1, y), (x, y), (x, y - 1))):
            if n not in ink:
                nxt.setdefault(a, []).append(b)
    loops = []
    while nxt:
        start = min(nxt)
        loop, cur, prev = [], start, None
        while True:
            outs = nxt[cur]
            if prev is not None and len(outs) > 1:                           # two cells meet at a corner: turn right, so each keeps its own loop
                dx, dy = cur[0] - prev[0], cur[1] - prev[1]
                outs.sort(key=lambda q: (q[0] - cur[0], q[1] - cur[1]) != (dy, -dx))
            b = outs.pop(0)
            if not outs:
                del nxt[cur]
            loop.append(cur)
            prev, cur = cur, b
            if cur == start:
                break
        n = len(loop)
        keep = [p for i, p in enumerate(loop) if not ((loop[i - 1][0] == p[0] == loop[(i + 1) % n][0]) or (loop[i - 1][1] == p[1] == loop[(i + 1) % n][1]))]
        loops.append(keep)
    return loops


def charset() -> list[str]:
    extra = [chr(c) for c in range(0xA1, 0x180)]
    out = [c for c in [*fonts.F7, *WEB, *extra] if c not in ('\u0237', '\ufffd')]
    return sorted({c for c in out if cells(c, False)})


def build(bold: bool) -> Path:
    chars = charset()
    names, cmap, glyphs, metrics = ['.notdef'], {}, {}, {}

    def add(name: str, ch: str) -> None:
        ink, w = cells(ch, bold)
        pen = TTGlyphPen(None)
        for loop in outlines(ink):
            pen.moveTo((loop[0][0] * PX, loop[0][1] * PX))
            for x, y in loop[1:]:
                pen.lineTo((x * PX, y * PX))
            pen.closePath()
        glyphs[name] = pen.glyph()
        metrics[name] = ((w + 1) * PX, min((x for x, _ in ink), default=0) * PX)

    add('.notdef', '\ufffd')
    for c in chars:
        n = f'u{ord(c):04X}'
        names.append(n)
        cmap[ord(c)] = n
        add(n, c)
    cmap[0xA0], cmap[0x202F] = cmap[0x20], cmap[0x20]
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ASC, descent=-DESC)
    style = 'Bold' if bold else 'Regular'
    fb.setupNameTable({'familyName': 'Velvet 7', 'styleName': style, 'uniqueFontIdentifier': f'HustleTown-Velvet7-{style}', 'fullName': f'Velvet 7 {style}', 'psName': f'Velvet7-{style}', 'version': 'Version 1.000'})
    fb.setupOS2(sTypoAscender=ASC, sTypoDescender=-DESC, sTypoLineGap=0, usWinAscent=ASC + 300, usWinDescent=DESC, sxHeight=5 * PX, sCapHeight=CAP * PX, usWeightClass=700 if bold else 400, fsSelection=0x20 if bold else 0x40)
    fb.setupPost(isFixedPitch=0)
    fb.font['head'].macStyle = 1 if bold else 0
    fb.font['head'].created = fb.font['head'].modified = 3849000000                # fixed, so a rebuild is byte-identical
    fb.font.recalcTimestamp = False
    fb.font.flavor = 'woff2'
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"velvet7-{700 if bold else 400}.woff2"
    fb.save(path)
    print(path.name, len(chars), 'glyphs', path.stat().st_size, 'bytes')
    return path


def proof() -> None:
    """A specimen drawn from the same cells, for review."""
    from scene import Canvas, upscale
    cv = Canvas(400, 268, 'ink1')
    lines = ['ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz 0123456789', '$2,580 · week 5 of 12 · 85% · S5 8B 2Z O0 1lI', '“Rent’s up 25%.” Again… – — − × ÷ ± ≥ ≤ → ← ● ○ ★ ☆ ✓ ✕ ⟳ ♪ ♥',
             'ÀÉÎÕÜÅÇŠŽØÆŒ àéîõüåçšžøæœ ñ ł ß ď ő ş', '#@&%*()[]{}<>=+/\\|~^_;:!?¡¿«»€£¥¢§°©']
    y = 8
    for b in (False, True):
        for ln in lines:
            x = 6
            for ch in ln:
                got = cells(ch, b) or cells('\ufffd', b)
                for cx, cy in got[0]:
                    cv.px(x + cx, y + 7 - cy, 'gold7' if b else 'stone3')
                x += got[1] + 1
            y += 15
        y += 8
    import textwrap
    text = 'The town sorts out who was bluffing. Week 5: rent is $285, the bank pays 0.01%, and 25 of you want the same 2 jobs. Alex clocks in at Burger Bunker for 8 hours and comes home with $92 and a smell that qualifies as a tenant.'
    for ln in textwrap.wrap(text, 74):
        x = 6
        for ch in ln:
            got = cells(ch, False)
            for cx, cy in got[0]:
                cv.px(x + cx, y + 7 - cy, 'stone3')
            x += got[1] + 1
        y += 12
    upscale(cv.image(), 3, OUT.parent / 'sheets' / 'velvet7-proof@3x.png')


if __name__ == '__main__':
    build(False)
    build(True)
    if '--proof' in sys.argv:
        proof()
