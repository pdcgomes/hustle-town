import { useContext, type ReactNode } from 'react';
import { MenuCtx, Seg, useMode } from '../ui';
import { setView, useView } from '../view';
import { t } from '../text';
import { SoundControls } from '../board/SoundControls';
import { Ico } from '../board/art';

const Row = ({ n, label, children }: { n: string; label: string; children: ReactNode }) => <div className="row optrow"><span className="label"><Ico n={n} />{label}</span>{children}</div>;

/** Everything you can set on this device: jokes, music, effects, volume, how the game is drawn. The title's Options and MENU both show it. */
export function OptionsList({ onPlain }: { onPlain?: () => void }) {
  const mode = useMode();
  const view = useView();
  const { setMode } = useContext(MenuCtx);
  return (
    <div className="optlist" data-ref="panel:options">
      <SoundControls />
      {setMode && <Row n="chat" label="Jokes"><Seg dataRef="toggle:text-mode" value={mode} options={[{ v: 'spicy', label: 'Spicy' }, { v: 'mild', label: 'Mild' }]} onChange={setMode} /></Row>}
      <div className="opttoggles">
        <button type="button" className="btn ghost" data-ref="button:text-mode" aria-pressed={view.text} onClick={() => { setView({ text: !view.text }); onPlain?.(); }}><Ico n="text" />Text mode</button>
        <button type="button" className="btn ghost" data-ref="button:fill-screen" aria-pressed={view.fill} onClick={() => setView({ fill: !view.fill })}><Ico n="fill" />Fill screen</button>
      </div>
    </div>
  );
}

export function Options() {
  const mode = useMode();
  return (
    <main className="screen options" data-ref="screen:options">
      <OptionsList />
      <p className="muted small">{mode === 'spicy' ? 'Spicy: cheeky, never explicit.' : 'Mild: same town, family-friendly jokes.'} {t(mode, 'Text mode swaps the pixels for plain screens. No judgement.', 'Text mode shows plain screens without the pictures.')} All of it stays on this device.</p>
    </main>
  );
}
