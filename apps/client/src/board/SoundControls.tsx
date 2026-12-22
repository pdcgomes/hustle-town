import { MUSIC_OPTIONS, setSound, sfx, useSound } from '../audio/player';
import { Seg } from '../ui';
import { Ico } from './art';

/** Music choice, effects on/off and volume. Kept per device, like the other view settings. */
export function SoundControls() {
  const s = useSound();
  return (
    <div className="soundctl" data-ref="panel:sound">
      <div className="row optrow"><span className="label"><Ico n="note" />Music</span><Seg dataRef="toggle:music" value={s.music} options={MUSIC_OPTIONS} onChange={(v) => setSound({ music: v })} /></div>
      <div className="row optrow"><span className="label"><Ico n="speaker" />Effects</span>
        <Seg dataRef="toggle:sfx" value={s.sfx ? 'on' : 'off'} options={[{ v: 'on', label: 'On' }, { v: 'off', label: 'Off' }]} onChange={(v) => { setSound({ sfx: v === 'on' }); sfx('tap'); }} /></div>
      <label className="row optrow"><span className="label"><Ico n="speaker" />Volume</span>
        <input type="range" min={0} max={1} step={0.05} value={s.vol} data-ref="field:volume" aria-label="Volume" onChange={(e) => setSound({ vol: Number(e.target.value) })} onPointerUp={() => sfx('tap')} /></label>
    </div>
  );
}
