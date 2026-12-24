// Menu artwork (art/ui/, drawn by tools/art/ui_menus.py and ui_title.py). Decoration only: text mode shows none of it.
import type { CSSProperties, ReactNode } from 'react';
import doc from '../../../../art/ui/title/title.json';
import { useView } from '../view';
import { useMode } from '../ui';

const urls = import.meta.glob(['../../../../art/ui/{icon,pawn,scene,title}/*.png', '!**/*@*'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const byName = new Map(Object.entries(urls).map(([k, v]) => [k.slice(k.indexOf('/art/ui/') + 8, -4), v]));
export const uiArt = (name: string): string => byName.get(name) ?? '';

/** Native sizes of the scenes, so the layout knows their shape before they load. */
export const SCENES = { pass: [264, 72], winner: [264, 92], masthead: [167, 13], scores: [240, 26], online: [264, 56] } as const;
export type SceneName = keyof typeof SCENES;
export const PAWN = { w: 28, h: 36 };
/** Podium steps in the winner scene: where a pawn's 28x36 box goes. */
const PODIUM = [[118, 24], [79, 31], [157, 35]] as const;

const at = (x: number, y: number, w: number, h: number, W: number, H: number): CSSProperties => ({ position: 'absolute', left: `${(x * 100) / W}%`, top: `${(y * 100) / H}%`, width: `${(w * 100) / W}%`, height: `${(h * 100) / H}%` });

/** A picture strip, as wide as its box allows up to the board's own scale. Children sit on top of it. */
export function Art({ name, children }: { name: SceneName; children?: ReactNode }) {
  const { text } = useView();
  if (text) return null;
  const [w, h] = SCENES[name];
  return <div className={`artstrip art-${name}`} data-ref={`art:${name}`} aria-hidden="true" style={{ aspectRatio: `${w} / ${h}`, width: `min(100%, calc(var(--a) * ${w}px))` }}><img src={uiArt(`scene/${name}`)} alt="" draggable={false} />{children}</div>;
}

/** A one-colour 13x12 glyph for a button or a row. */
export function Ico({ n }: { n: string }) {
  return useView().text ? null : <img className="ico" src={uiArt(`icon/${n}`)} alt="" aria-hidden="true" draggable={false} />;
}

/** The player's pawn, big. */
export function BigPawn({ seat, wear, style }: { seat: number; wear?: 'crown' | 'shades' | 'blind'; style?: CSSProperties }) {
  if (useView().text) return null;
  return <span className="bigpawn" aria-hidden="true" style={style}><img src={uiArt(`pawn/p${seat % 6}`)} alt="" draggable={false} />{wear && <img src={uiArt(`pawn/${wear}`)} alt="" draggable={false} style={wear === 'crown' ? { top: '-13%' } : undefined} />}</span>;
}

/** The portrait next to a name: tap it for another name. */
export function NameButton({ seat, dataRef, onClick }: { seat: number; dataRef: string; onClick: () => void }) {
  const text = useView().text;
  return <button type="button" className={text ? 'btn' : 'namebtn'} data-ref={dataRef} aria-label="New random name" title="New random name" onClick={onClick}>{text ? 'New name' : <><BigPawn seat={seat} /><Ico n="dice" /></>}</button>;
}

export const PassArt = ({ seat }: { seat: number }) => <Art name="pass"><BigPawn seat={seat} style={at(118, 27, 28, 36, 264, 72)} /></Art>;

/** Podium for the top three, best first; everyone who won wears a crown. */
export function WinnerArt({ seats, winners }: { seats: number[]; winners: number[] }) {
  return <Art name="winner">{seats.slice(0, 3).map((s, i) => <BigPawn key={s} seat={s} {...(winners.includes(s) ? { wear: 'crown' as const } : {})} style={at(PODIUM[i]![0], PODIUM[i]![1], 28, 36, 264, 92)} />)}</Art>;
}

// ------------------------------------------------------------------ the title scene
export const TITLE = doc;
const T = 'title/';
/** Hustle Town at dusk, in layers (title_scene.py): the hill, its lights, the lettering and Chip. The wide picture is a fixed 384x216; the tall one stands on
 *  the menu below it, with the lettering held at the top, so any phone shows both. `s` = CSS px per native px. */
export function TitleScene({ s, tall = false }: { s: number; tall?: boolean }) {
  const d = tall ? doc.tall : doc.wide;
  const up = (y: number, h: number) => d.h - y - h;                  // distance from the picture's bottom edge
  const at = (x: number, y: number, w: number, h: number): CSSProperties => ({ left: x * s, bottom: up(y, h) * s, width: w * s, height: h * s });
  const img = (n: string, style: CSSProperties, cls = '') => <img className={`tl ${cls}`} src={uiArt(T + n)} alt="" draggable={false} style={style} />;
  const logo: CSSProperties = { left: d.logo.x * s, top: d.logo.y * s, width: doc.logo.w * s, height: doc.logo.h * s };
  const patch = at(0, d.hill, doc.patch.w, doc.patch.h);
  return (
    <div className="titleart" data-ref="art:title" aria-hidden="true" style={tall ? { background: doc.tall.sky } : undefined}>
      {img(tall ? 'tall' : 'wide', at(0, 0, d.w, d.h))}
      {img('off-a', patch, 'lights')}
      {img('off-b', patch, 'lights late')}
      {img('off-neon', patch, 'flicker')}
      {img('logo', logo)}
      {img('logo-off', logo, 'flicker late')}
      {img('chip', at(d.chip.x, d.h - doc.chip.h, doc.chip.w, doc.chip.h))}
    </div>
  );
}
