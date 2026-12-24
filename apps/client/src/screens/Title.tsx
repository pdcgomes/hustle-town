import { Btn, useMode } from '../ui';
import { useView } from '../view';
import { t } from '../text';
import { shortName } from '../board/pixfont';
import { Ico, TITLE, TitleScene } from '../board/art';
import { useMenuVars, usePortraitPhone, useStageScale, useViewport } from '../board/hooks';
import { NATIVE_H, NATIVE_W } from '../board/scale';

export interface ResumeInfo { week: number; phase: string; names: string[]; over: boolean }
interface Props { resume: ResumeInfo | null; onResume: () => void; onNew: () => void; onOnline: () => void; onOptions: () => void; onHelp: () => void }

/** The front door: the town on its hill at dusk, Chip, and the main menu. */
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
    // upright: the hill stands on the menu, the lettering hangs from the top
    return (
      <div className="boardscreen px title" data-ref="screen:framed" style={vars}>
        <div className="titlecol" style={{ background: TITLE.tall.sky }}>
          <div className="titleview"><TitleScene s={vp.w / 195} tall /></div>
          <main className="titlewall" data-ref="screen:title"><MainMenu {...p} /></main>
        </div>
      </div>
    );
  }
  const m = TITLE.wide.menu;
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
  return <p className="tagline" data-ref="panel:hero">{t(mode, "One of you gets rich. The rest stay at Mum's.")}</p>;
}

/** Two short names, or the first and how many more. */
const who = (n: string[]): string => (n.length === 2 && n.join('').length < 14 ? n.join(', ') : `${shortName(n[0] ?? '', 12)} +${n.length - 1}`);

function MainMenu({ resume, onResume, onNew, onOnline, onOptions, onHelp }: Props) {
  const mode = useMode();
  const sub = (s: string) => <small>{s}</small>;
  return (
    <nav className="mainmenu" data-ref="panel:main-menu" aria-label="Main menu">
      {resume && (
        <Btn dataRef="button:resume" kind="primary" onClick={onResume}><Ico n="play" /><span>Continue{sub(`${resume.over ? t(mode, 'It’s over. Relive it', 'Finished game') : resume.week < 1 ? t(mode, 'Picking life goals', 'Picking goals') : `Week ${resume.week}`}: ${who(resume.names)}`)}</span></Btn>
      )}
      <Btn dataRef="button:new-game" {...(resume ? {} : { kind: 'primary' as const })} onClick={onNew}><Ico n="dice" /><span>New game{sub(t(mode, 'Everyone on one sofa', 'Share one device'))}</span></Btn>
      <Btn dataRef="button:play-online" onClick={onOnline}><Ico n="globe" /><span>Play online{sub(t(mode, 'Ruin friends remotely', 'A device each'))}</span></Btn>
      <div className="mainpair">
        <Btn dataRef="button:how-to-play" onClick={onHelp}><Ico n="help" /><span>How to play{sub('New here? Read this')}</span></Btn>
        <Btn dataRef="button:options" onClick={onOptions}><Ico n="gear" /><span>Options</span></Btn>
      </div>
    </nav>
  );
}
