import { Btn, useMode } from '../ui';
import { PassArt } from '../board/art';
import { ChipSays } from '../board/Chip';
import { PLAYER_COLOURS } from '../board/Token';
import { useView } from '../view';
import { t } from '../text';

/** The privacy screen between players: their pawn in the spotlight, everyone else blindfolded. Shows nothing about the game but the name. */
export function Pass({ who, seat = 0, why, bark, onReady }: { who: string; seat?: number; why: string; bark?: string | null; onReady: () => void }) {
  const mode = useMode();
  const colour = useView().text ? undefined : { color: PLAYER_COLOURS[seat % 6] };
  return (
    <main data-ref={`screen:pass who:${who}`} className="screen pass">
      <PassArt seat={seat} />
      <p className="eyebrow">{t(mode, 'Eyes off, everyone else.')}</p>
      <h1>Pass the device to <em style={colour}>{who}</em></h1>
      <p className="muted">{why}</p>
      {bark && <ChipSays dataRef="bark:game-start">{bark}</ChipSays>}
      <Btn dataRef="button:ready" kind="primary" wide onClick={onReady}>I'm {who}</Btn>
    </main>
  );
}
