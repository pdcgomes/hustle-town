import { Btn, useMode } from '../ui';
import { t } from '../text';

/** The privacy screen between players. Shows nothing about the game but the name. */
export function Pass({ who, why, bark, onReady }: { who: string; why: string; bark?: string | null; onReady: () => void }) {
  const mode = useMode();
  return (
    <main data-ref={`screen:pass who:${who}`} className="screen pass">
      <p className="eyebrow">{t(mode, 'Eyes off, everyone else.')}</p>
      <h1>Pass the device to <em>{who}</em></h1>
      <p className="muted">{why}</p>
      {bark && <p className="bark" data-ref="bark:game-start"><b>Chip:</b> {bark}</p>}
      <Btn dataRef="button:ready" kind="primary" wide onClick={onReady}>I'm {who}</Btn>
    </main>
  );
}
