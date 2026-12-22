// board.json (art lead's schema) + the images it names, inlined at build time. Code depends only on the schema.
import raw from '../../../../art/board/board.json';
import moves from '../../../../art/board/anim/anim.json';
import rawTall from '../../../../art/board/tall/board.json';
import tallMoves from '../../../../art/board/tall/anim/anim.json';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Stop { ring: number; id: string; x: number; y: number; door: { x: number; y: number }; hit: Rect }
export interface BoardData {
  size: [number, number]; image: string; imageMild?: string;
  hud: Rect; clock?: Rect;
  window: Rect & { title: Rect; vignette: Rect; portrait: Rect; bubble: Rect; menu: Rect; done: Rect };
  idle: Rect & Record<'week' | 'player' | 'hours' | 'turns' | 'goals' | 'headline' | 'chip', Rect>;
  path: { closed: boolean; points: [number, number][] };
  stops: Stop[];
}

export const BOARD = raw as unknown as BoardData;
/** What a map needs to be walked on and tapped; the wide board and the tall one (phones held upright) both fit it. */
export type TownMap = Pick<BoardData, 'size' | 'image' | 'imageMild' | 'clock' | 'path' | 'stops'>;
/** The phone-shaped town (board_tall.py). `safe`: the part every phone shows, the rest is grass and trees. `room`: where a location opens, over the park. */
export const TALL = rawTall as unknown as TownMap & { clock: Rect; safe: Rect; room: Rect };

const imgs = import.meta.glob(['../../../../art/board/*.png', '../../../../art/board/tall/*.png', '!**/*@3x.png'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const chrome = import.meta.glob('../../../../art/board/{window,clock}/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const vignettes = import.meta.glob(['../../../../art/locations/*/vignette.png', '../../../../art/locations/*/vignette-mild.png'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const keepers = import.meta.glob(['../../../../art/keepers/*/portrait.png', '../../../../art/keepers/*/mouth1.png', '../../../../art/keepers/*/mouth2.png', '../../../../art/keepers/*/blink.png'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const byBase = (m: Record<string, string>): Map<string, string> => new Map(Object.entries(m).map(([k, v]) => [k.slice(k.indexOf('/art/') + 5), v]));
const chromeMap = byBase(chrome);
const imgMap = byBase(imgs), vigMap = byBase(vignettes), keepMap = byBase(keepers);

export const boardImage = (b: TownMap, mild: boolean): string => imgMap.get(`board/${(mild && b.imageMild) || b.image}`) ?? imgMap.get(`board/${b.image}`) ?? '';
export const vignetteOf = (id: string, mild = false): string | undefined =>
  (mild ? vigMap.get(`locations/${id}/vignette-mild.png`) : undefined) ?? vigMap.get(`locations/${id}/vignette.png`);
export type KeeperFrame = 'portrait' | 'mouth1' | 'mouth2' | 'blink';
export const keeperFrame = (id: string, f: KeeperFrame): string | undefined => keepMap.get(`keepers/${id}/${f}.png`);

export type WinArt = 'frame' | 'bubble' | 'done' | 'done-down' | 'idle' | 'row-hover' | 'turn-slot' | 'turn-slot-active';
export const winArt = (n: WinArt): string => chromeMap.get(`board/window/${n}.png`) ?? '';
/** Things that move on the map: strips of frames stacked top to bottom, each with its own running order (board_paint.py). */
export interface MoveLayer { name: string; x: number; y: number; w: number; h: number; frames: number; order: number[]; ms: number }
const strips = byBase(import.meta.glob(['../../../../art/board/anim/*.png', '../../../../art/board/tall/anim/*.png'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>);
const withArt = (m: unknown, dir: string): (MoveLayer & { src: string })[] => (m as { layers: MoveLayer[] }).layers.map((l) => ({ ...l, src: strips.get(`${dir}/${l.name}.png`) ?? '' }));
const MOVES = withArt(moves, 'board/anim'), TALL_MOVES = withArt(tallMoves, 'board/tall/anim');
export const movesOf = (m: TownMap) => (m === TALL ? TALL_MOVES : MOVES);

/** Week clock overlay (hand + number) for weeks 1–24. */
export const clockImage = (week: number): string => chromeMap.get(`board/clock/week-${String(Math.max(1, Math.min(24, week))).padStart(2, '0')}.png`) ?? '';
