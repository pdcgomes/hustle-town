// board.json (art lead's schema) + the images it names, inlined at build time. Code depends only on the schema.
import raw from '../../../../art/board/board.json';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Stop { ring: number; id: string; x: number; y: number; door: { x: number; y: number }; hit: Rect }
export interface BoardData {
  size: [number, number]; image: string; imageMild?: string;
  hud: Rect; clock?: Rect;
  window: Rect & { title: Rect; vignette: Rect; portrait: Rect; bubble: Rect; menu: Rect; done: Rect };
  idle: Record<string, Rect>;
  path: { closed: boolean; points: [number, number][] };
  stops: Stop[];
}

export const BOARD = raw as unknown as BoardData;

const imgs = import.meta.glob('../../../../art/board/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const vignettes = import.meta.glob('../../../../art/locations/*/vignette.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const keepers = import.meta.glob('../../../../art/keepers/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const byBase = (m: Record<string, string>): Map<string, string> => new Map(Object.entries(m).map(([k, v]) => [k.slice(k.indexOf('/art/') + 5), v]));
const imgMap = byBase(imgs), vigMap = byBase(vignettes), keepMap = byBase(keepers);

export const boardImage = (b: BoardData, mild: boolean): string => imgMap.get(`board/${(mild && b.imageMild) || b.image}`) ?? imgMap.get(`board/${b.image}`) ?? '';
export const vignetteOf = (id: string): string | undefined => vigMap.get(`locations/${id}/vignette.png`);
export type KeeperFrame = 'portrait' | 'mouth1' | 'mouth2' | 'blink';
export const keeperFrame = (id: string, f: KeeperFrame): string | undefined => keepMap.get(`keepers/${id}/${f}.png`);
