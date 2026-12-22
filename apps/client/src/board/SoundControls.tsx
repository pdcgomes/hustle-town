import { MUSIC_OPTIONS, setSound, sfx, useSound } from '../audio/player';
import { Seg } from '../ui';

/** Music choice only: the start screen, where space is tight. */
export function MusicChoice() {
  const s = useSound();
  return <div className="row"><span className="label">Music</span><Seg dataRef="toggle:music" value={s.music} options={MUSIC_OPTIONS} onChange={(v) => setSound({ music: v })} /></div>;
}

/** Music choice, effects on/off and volume. Kept per device, like the other view settings. */
export function SoundControls() {
  const s = useSound();
  return (
    <div className="soundctl" data-ref="panel:sound">
      <MusicChoice />
      <div className="row"><span className="label">Effects</span>
        <Seg dataRef="toggle:sfx" value={s.sfx ? 'on' : 'off'} options={[{ v: 'on', label: 'On' }, { v: 'off', label: 'Off' }]} onChange={(v) => { setSound({ sfx: v === 'on' }); sfx('tap'); }} /></div>
      <label className="row"><span className="label">Volume</span>
        <input type="range" min={0} max={1} step={0.05} value={s.vol} data-ref="field:volume" aria-label="Volume" onChange={(e) => setSound({ vol: Number(e.target.value) })} onPointerUp={() => sfx('tap')} /></label>
    </div>
  );
}
