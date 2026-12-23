import { createContext, useContext, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { FONTS, layout, textWidth, type FontId } from './pixfont';

export const ScaleCtx = createContext<number>(1);
export const useScale = (): number => useContext(ScaleCtx);

/** Palette steps used by board text (art bible ramps). */
export const COL = {
  ink0: '#0B0716', ink1: '#1B0B2A', ink2: '#2A0F3D', ink5: '#733186', gold6: '#FFC83D', gold7: '#FFE27E', gold8: '#FFF6C8',
  cyan2: '#0E7380', cyan4: '#19E3D8', cyan5: '#9DFFF2', neon3: '#E8218C', neon4: '#FF4FB0', neon5: '#FF8FC8',
  green2: '#7BE0A3', coral2: '#E03A50', coral3: '#FF5A6E', stone1: '#9C8798', stone2: '#D2BCB0', stone3: '#FFF1D6', stone4: '#FFFFFF',
};

export const canvasOk = (): boolean => typeof document !== 'undefined' && typeof navigator !== 'undefined' && !/jsdom/i.test(navigator.userAgent);

const atlases = new Map<FontId, Promise<HTMLImageElement | null>>();
function loadAtlas(f: FontId): Promise<HTMLImageElement | null> {
  let p = atlases.get(f);
  if (!p) {
    p = new Promise((res) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = FONTS[f].url;
    });
    atlases.set(f, p);
  }
  return p;
}
const tinted = new Map<string, HTMLCanvasElement>();
function tint(f: FontId, img: HTMLImageElement, colour: string): HTMLCanvasElement {
  const k = `${f}|${colour}`;
  let c = tinted.get(k);
  if (!c) {
    c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d')!;
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = colour; x.fillRect(0, 0, c.width, c.height);
    tinted.set(k, c);
  }
  return c;
}

const cache = new Map<string, string>();
/** Draw text at native size (optional 1 px shadow down-right); resolves to a PNG data URL ('' without a canvas). */
export async function renderText(text: string, font: FontId, colour: string, shadow: string | null): Promise<string> {
  const key = `${font}|${text}|${colour}|${shadow}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let url = '';
  if (canvasOk()) {
    const img = await loadAtlas(font);
    if (img) {
      const h = FONTS[font].meta.h;
      const c = document.createElement('canvas');
      c.width = Math.max(1, textWidth(text, font) + 1); c.height = h + 1;
      const ctx = c.getContext('2d');
      if (ctx) {
        const L = layout(text, font);
        const draw = (col: string, o: number) => { const t = tint(font, img, col); for (const g of L) ctx.drawImage(t, g.sx, 0, g.w, h, g.x + o, o, g.w, h); };
        if (shadow) draw(shadow, 1);
        draw(colour, 0);
        url = c.toDataURL();
      }
    }
  }
  cache.set(key, url);
  return url;
}

/** Short pixel-font text (Velvet 7 or Sign 5), crisp at the board scale. Falls back to a span without a canvas. */
export function PixelText({ text, font = 'F7', color = COL.stone3, shadow = COL.ink0, style, dataRef }: { text: string; font?: FontId; color?: string; shadow?: string | null; style?: CSSProperties; dataRef?: string }) {
  const s = useScale();
  const key = `${font}|${text}|${color}|${shadow}`;
  const [url, setUrl] = useState<string>(cache.get(key) ?? '');
  useEffect(() => {
    let live = true;
    void renderText(text, font, color, shadow).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [key, text, font, color, shadow]);
  const w = textWidth(text, font) + 1, h = FONTS[font].meta.h + 1;
  const u = cache.get(key) ?? url;
  const box = useMemo<CSSProperties>(() => ({ width: w * s, height: h * s, ...style }), [w, h, s, style]);
  if (!canvasOk()) return <span className="ptxt-fallback" data-ref={dataRef} style={{ color, ...style }}>{text}</span>;
  return u ? <img className="ptxt" data-ref={dataRef} alt={text} src={u} draggable={false} style={box} /> : <span className="ptxt" data-ref={dataRef} role="img" aria-label={text} style={box} />;
}
