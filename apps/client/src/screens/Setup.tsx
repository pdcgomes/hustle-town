import { useState } from 'react';
import { Btn, Panel, Seg, useMode } from '../ui';
import { MAX_HUMANS, MAX_SEATS, MIN_SEATS, randomSeed, type Seat, type Setup as SetupT } from '../session';
import { t } from '../text';
import type { GameLength } from '@hustle/content';
import { LENGTH_OPTIONS, lengthNote } from '../length';
import { NameButton } from '../board/art';
import { randomName } from '../names';
import { Tagline } from './Title';

/** New game: who sits where, and how long it goes on. The rest lives in Options (sound, jokes) or under More options (the seed). */
export function Setup({ onStart, onOnline }: { onStart: (s: SetupT) => void; onOnline: () => void }) {
  const mode = useMode();
  const [seats, setSeats] = useState<Seat[]>(() => {
    const you = randomName();
    return [{ name: you, bot: false }, { name: randomName([you]), bot: true, level: 'sharp' }];
  });
  const [length, setLength] = useState<GameLength>('standard');
  const [seed, setSeed] = useState(randomSeed());
  const setSeat = (i: number, patch: Partial<Seat>) => setSeats((a) => a.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const resize = (n: number) => setSeats((a) => (n < a.length ? a.slice(0, n) : [...a, { name: randomName(a.map((s) => s.name)), bot: true, level: 'sharp' as const }]));
  const humans = seats.filter((s) => !s.bot).length;

  return (
    <main data-ref="screen:setup" className="screen setup">
      <Tagline />
      <div className="setup-grid">
        <Panel dataRef="panel:new-game" title="Players" aside={
          <div className="stepper" data-ref="field:player-count">
            <Btn dataRef="button:fewer" aria-label="Fewer players" disabled={seats.length <= MIN_SEATS} onClick={() => resize(seats.length - 1)}>−</Btn>
            <b aria-live="polite">{seats.length}</b>
            <Btn dataRef="button:more" aria-label="More players" disabled={seats.length >= MAX_SEATS} onClick={() => resize(seats.length + 1)}>+</Btn>
          </div>}>
          <ul className="seats" data-ref="list:seats">
            {seats.map((s, i) => (
              <li key={i} data-ref={`seat:${i + 1}`} className="seat">
                <NameButton seat={i} dataRef={`button:new-name seat:${i + 1}`} onClick={() => setSeat(i, { name: randomName(seats.map((x) => x.name)) })} />
                <input aria-label={`Seat ${i + 1} name`} data-ref={`field:name seat:${i + 1}`} value={s.name} maxLength={20} onChange={(e) => setSeat(i, { name: e.target.value })} />
                <Seg dataRef={`toggle:seat-kind seat:${i + 1}`} value={s.bot ? 'bot' : 'human'}
                  options={[{ v: 'human', label: 'Human', disabled: s.bot && humans >= MAX_HUMANS }, { v: 'bot', label: 'Bot' }]} onChange={(v) => setSeat(i, { bot: v === 'bot', level: s.level ?? 'sharp' })} />
                {s.bot && <Seg dataRef={`toggle:bot-level seat:${i + 1}`} value={s.level ?? 'sharp'}
                  options={[{ v: 'easy', label: 'Easy' }, { v: 'sharp', label: 'Sharp' }]} onChange={(v) => setSeat(i, { level: v })} />}
              </li>
            ))}
          </ul>
          <div className="row onlinehint" data-ref="line:two-people">
            <span className="muted small">{t(mode, 'Two people to a device, with bots in the other seats. If there are more of you, play online.', 'Up to two people on one device, with bots in the other seats. For more people, play online.')}</span>
            <Btn dataRef="button:setup-online" onClick={onOnline}>Play online</Btn>
          </div>
        </Panel>

        <Panel dataRef="panel:length" title="Game length" className="setup-side">
          <div className="choices" role="group" data-ref="toggle:length">
            {LENGTH_OPTIONS.map((o) => (
              <button key={o.v} type="button" className="btn choice" data-ref={`option:${o.v}`} aria-pressed={o.v === length} onClick={() => setLength(o.v)}>
                <b>{o.label}</b><small {...(o.v === length ? { 'data-ref': 'line:length' } : {})}>{lengthNote(o.v)}</small>
              </button>
            ))}
          </div>
        </Panel>
      </div>
      <div className="bfoot">
        <details className="more" data-ref="panel:more-options">
          <summary>More options</summary>
          <div className="row" data-ref="field:seed">
            <label className="label" htmlFor="seed">Seed</label>
            <input id="seed" className="mono" value={seed} onChange={(e) => setSeed(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            <Btn dataRef="button:new-seed" onClick={() => setSeed(randomSeed())}>Shuffle</Btn>
          </div>
          <p className="muted small">{t(mode, 'Same seed, same town, same bad luck. Share it to replay a game.', 'Same seed, same town, same dice. Share it to replay a game.')}</p>
        </details>
        <Btn dataRef="button:start" kind="primary" wide onClick={() => onStart({ seed, seats, length })}>
          {humans === 0 ? 'Watch the bots' : 'Start game'}
        </Btn>
      </div>
    </main>
  );
}
