import { Btn, useMode } from '../ui';
import { useView } from '../view';
import { t } from '../text';
import { shortName } from '../board/pixfont';
import { Ico, TITLE, TitleScene, uiArt } from '../board/art';
import { useMenuVars, usePortraitPhone, useStageScale, useViewport } from '../board/hooks';
import { NATIVE_H, NATIVE_W } from '../board/scale';

export interface ResumeInfo { week: number; phase: string; names: string[]; over: boolean }
interface Props { resume: ResumeInfo | null; onResume: () => void; onNew: () => void; onOnline: () => void; onOptions: () => void }

/** The front door: Hustle Town by night, and the main menu bolted to the wall of City Hall. */
export function Title(p: Props) {
  const { text, fill } = useView();
  const s = useStageScale(fill);
  const portrait = usePortraitPhone();
  const vp = useViewport();
  const vars = useMenuVars();
  if (text) {
    return (
      <main className="screen" data-ref="screen:title">
        <h1>Hustle Town</h1>
        <Tagline />
        <MainMenu {...p} />
      </main>
    );
  }
  if (portrait) {
    // upright: the street across the top, then City Hall's wall for the rest of the screen, with its sign if there is room
    const z = vp.w / TITLE.scene.w, w = vp.w / (NATIVE_W - 246);
    const rest = vp.h - TITLE.scene.h * z;
    return (
      <div className="boardscreen px title" data-ref="screen:framed" style={vars}>
        <div className="titlecol">
          <div className="titleview" style={{ height: TITLE.scene.h * z }}><TitleScene s={z} /></div>
          <main className="titlewall" data-ref="screen:title" style={{ backgroundImage: `url(${uiArt('title/wall')})`, backgroundSize: `${60 * z}px ${40 * z}px` }}>
            {rest > 300 && <div className="hallsign" aria-hidden="true" style={{ height: 36 * w, backgroundImage: `url(${uiArt('title/front')})`, backgroundSize: `${NATIVE_W * w}px ${NATIVE_H * w}px`, backgroundPosition: `${-246 * w}px ${-22 * w}px` }} />}
            <MainMenu {...p} />
          </main>
        </div>
      </div>
    );
  }
  const m = TITLE.menu;
  return (
    <div className="boardscreen px title" data-ref="screen:framed" style={vars}>
      <div className="backdrop" style={{ ['--s' as string]: s }}>
        <div className="stage" data-ref="board:backdrop-art" data-scale={s} style={{ width: NATIVE_W * s, height: NATIVE_H * s, cursor: 'default' }}>
          <TitleScene s={s} />
          <main className="titlemenu" data-ref="screen:title" style={{ left: m.x * s, top: m.y * s, width: m.w * s, height: m.h * s }}><MainMenu {...p} /></main>
        </div>
      </div>
    </div>
  );
}

export function Tagline() {
  const mode = useMode();
  return <p className="tagline" data-ref="panel:hero">{t(mode, 'One winner. Everyone else gets paid in exposure.', 'One winner. Everyone else gets a participation sticker.')}</p>;
}

/** Two short names, or the first and how many more. */
const who = (n: string[]): string => (n.length === 2 && n.join('').length < 14 ? n.join(', ') : `${shortName(n[0] ?? '', 12)} +${n.length - 1}`);

function MainMenu({ resume, onResume, onNew, onOnline, onOptions }: Props) {
  const mode = useMode();
  const sub = (s: string) => <small>{s}</small>;
  return (
    <nav className="mainmenu" data-ref="panel:main-menu" aria-label="Main menu">
      {resume && (
        <Btn dataRef="button:resume" kind="primary" onClick={onResume}><Ico n="play" /><span>Continue{sub(`${resume.over ? t(mode, 'It’s over. Relive it', 'Finished game') : resume.week < 1 ? t(mode, 'Picking life goals', 'Picking goals') : `Week ${resume.week}`}: ${who(resume.names)}`)}</span></Btn>
      )}
      <Btn dataRef="button:new-game" {...(resume ? {} : { kind: 'primary' as const })} onClick={onNew}><Ico n="dice" /><span>New game{sub(t(mode, 'Same sofa, new grudge', 'Share one device'))}</span></Btn>
      <Btn dataRef="button:play-online" onClick={onOnline}><Ico n="globe" /><span>Play online{sub(t(mode, 'Ruin friends remotely', 'A device each'))}</span></Btn>
      <Btn dataRef="button:options" onClick={onOptions}><Ico n="gear" /><span>Options</span></Btn>
    </nav>
  );
}
