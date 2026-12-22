// Bitmap fonts from the art bible: Velvet 7 (F7) and Sign 5 (F5), exported by tools/art/export_fonts.py to art/fonts/.
import velvet from '../../../../art/fonts/velvet7.json';
import sign from '../../../../art/fonts/sign5.json';

export type FontId = 'F7' | 'F5';
export interface FontMeta { h: number; cap: number; leading: number; spacing: number; fallback: string; glyphs: Record<string, { x: number; w: number }> }

const urls = import.meta.glob('../../../../art/fonts/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const urlOf = (name: string): string => Object.entries(urls).find(([k]) => k.endsWith(`/${name}.png`))?.[1] ?? '';

export const FONTS: Record<FontId, { meta: FontMeta; url: string }> = {
  F7: { meta: velvet as unknown as FontMeta, url: urlOf('velvet7') },
  F5: { meta: sign as unknown as FontMeta, url: urlOf('sign5') },
};

const FOLD: Record<string, string> = { '’': "'", '‘': "'", '–': '-', '—': '-', '“': '"', '”': '"', '…': '.', '×': 'x', '·': '.', '−': '-', '\u00a0': ' ' };

/** Characters the font can draw (accents stripped, typographic marks folded, the rest becomes the fallback glyph). */
export function clean(text: string, font: FontId = 'F7'): string {
  const g = FONTS[font].meta.glyphs;
  const has = (c: string) => !!(g[c] ?? g[c.toUpperCase()]);
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').split('').map((c) => (has(c) ? c : has(FOLD[c] ?? '') ? FOLD[c]! : FONTS[font].meta.fallback)).join('');
}

export interface Placed { ch: string; x: number; sx: number; w: number }
/** Glyph placement for a (cleaned) string: dest x, source x in the atlas, width. */
export function layout(text: string, font: FontId = 'F7'): Placed[] {
  const { glyphs, spacing } = FONTS[font].meta;
  let x = 0;
  return clean(text, font).split('').map((ch) => {
    const gl = glyphs[ch] ?? glyphs[ch.toUpperCase()] ?? glyphs[FONTS[font].meta.fallback]!;
    const p = { ch, x, sx: gl.x, w: gl.w };
    x += gl.w + spacing;
    return p;
  });
}

/** Width in native pixels (no trailing gap). */
export function textWidth(text: string, font: FontId = 'F7'): number {
  const l = layout(text, font);
  const last = l[l.length - 1];
  return last ? last.x + last.w : 0;
}

/** The first of these that fits `max` native px (names and titles are shortened by whole words, never mid-word); else the last one, cut. */
export function firstFit(options: string[], max: number, font: FontId = 'F7'): string {
  return options.find((o) => textWidth(o, font) <= max) ?? fitText(options[options.length - 1] ?? '', max, font);
}

/** A player's name for tight spots: the whole name if it is short, else its first word, else cut to `max` letters. */
export function shortName(name: string, max = 12): string {
  if (name.length <= max) return name;
  const first = name.split(' ')[0]!;
  return first.length <= max ? first : `${first.slice(0, max - 1)}.`;
}

/** Longest prefix of `text` (ending in "." if cut) that fits `max` native px. */
export function fitText(text: string, max: number, font: FontId = 'F7'): string {
  if (textWidth(text, font) <= max) return text;
  let s = text;
  while (s.length > 1 && textWidth(s + '.', font) > max) s = s.slice(0, -1);
  return s.trimEnd() + '.';
}
