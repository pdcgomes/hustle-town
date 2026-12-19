import { createContext, useContext, useMemo, type CSSProperties } from 'react';
import { GLYPH_H, glyphPixels, textWidth } from './pixfont';

export const ScaleCtx = createContext<number>(1);
export const useScale = (): number => useContext(ScaleCtx);

const cache = new Map<string, string>();
const canvasOk = (): boolean => typeof document !== 'undefined' && !/jsdom/i.test(navigator.userAgent);

/** Draw `text` at native size with a 1 px ink shadow; returns a PNG data URL ('' if no canvas). */
function render(text: string, color: string, shadow: string): string {
  const key = `${text}|${color}|${shadow}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let url = '';
  if (canvasOk()) {
    const w = textWidth(text) + 1, h = GLYPH_H + 1;
    const c = document.createElement('canvas');
    c.width = Math.max(1, w); c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) {
      const px = glyphPixels(text);
      ctx.fillStyle = shadow; for (const [x, y] of px) ctx.fillRect(x + 1, y + 1, 1, 1);
      ctx.fillStyle = color; for (const [x, y] of px) ctx.fillRect(x, y, 1, 1);
      url = c.toDataURL();
    }
  }
  cache.set(key, url);
  return url;
}

/** Short pixel-font text. Native size × the board scale, nearest-neighbour. Falls back to a span without a canvas. */
export function PixelText({ text, color = '#f4e9c8', shadow = '#14081c', style, dataRef }: { text: string; color?: string; shadow?: string; style?: CSSProperties; dataRef?: string }) {
  const s = useScale();
  const url = useMemo(() => render(text, color, shadow), [text, color, shadow]);
  const w = textWidth(text) + 1;
  if (!url) return <span className="ptxt-fallback" data-ref={dataRef} style={{ color, ...style }}>{text}</span>;
  return <img className="ptxt" data-ref={dataRef} alt={text} src={url} draggable={false} style={{ width: w * s, height: (GLYPH_H + 1) * s, ...style }} />;
}
