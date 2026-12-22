import { useState } from 'react';
import { Btn, Panel, Seg, useMode } from '../ui';
import { DEFAULT_NAMES, MAX_SEATS, MIN_SEATS, randomSeed, type Seat, type Setup as SetupT } from '../session';
import { t, type Mode } from '../text';
import type { GameLength } from '@hustle/content';
import { LENGTH_OPTIONS, lengthNote, weeksOf } from '../length';
import { MusicChoice } from '../board/SoundControls';

export interface ResumeInfo { week: number; phase: string; names: string[]; over: boolean }

export function Setup({ onStart, onResume, resume, onMode, onOnline }: {
  onStart: (s: SetupT) => void; onResume: () => void; resume: ResumeInfo | null; onMode: (m: Mode) => void; onOnline?: () => void;
}) {
  const mode = useMode();
  const [seats, setSeats] = useState<Seat[]>([
    { name: DEFAULT_NAMES[0]!, bot: false }, { name: DEFAULT_NAMES[1]!, bot: true, level: 'sharp' },
  ]);
  const [length, setLength] = useState<GameLength>('standard');
  const [seed, setSeed] = useState(randomSeed());
  const setSeat = (i: number, patch: Partial<Seat>) => setSeats((a) => a.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const resize = (n: number) => setSeats((a) => (n < a.length ? a.slice(0, n) : [...a, ...DEFAULT_NAMES.slice(a.length, n).map((name) => ({ name, bot: true, level: 'sharp' as const }))]));
  const humans = seats.filter((s) => !s.bot).length;

  return (
    <main data-ref="screen:setup" className="screen setup">
      <p className="tagline" data-ref="panel:hero">{t(mode, `${weeksOf(length)} weeks. One winner. Everyone else gets paid in exposure.`, `${weeksOf(length)} weeks. One winner. Everyone else gets a participation sticker.`)}</p>

      <div className="setup-grid">
        <Panel dataRef="panel:new-game" title={resume ? 'Or start a new one' : 'New game'}>
          <div className="row" data-ref="field:player-count">
            <span className="label">Players</span>
            <div className="stepper">
              <Btn dataRef="button:fewer" aria-label="Fewer players" disabled={seats.length <= MIN_SEATS} onClick={() => resize(seats.length - 1)}>−</Btn>
              <b aria-live="polite">{seats.length}</b>
              <Btn dataRef="button:more" aria-label="More players" disabled={seats.length >= MAX_SEATS} onClick={() => resize(seats.length + 1)}>+</Btn>
            </div>
          </div>

          <ul className="seats" data-ref="list:seats">
            {seats.map((s, i) => (
              <li key={i} data-ref={`seat:${i + 1}`} className="seat">
                <input aria-label={`Seat ${i + 1} name`} data-ref={`field:name seat:${i + 1}`} value={s.name} maxLength={20} onChange={(e) => setSeat(i, { name: e.target.value })} />
                <Seg dataRef={`toggle:seat-kind seat:${i + 1}`} value={s.bot ? 'bot' : 'human'}
                  options={[{ v: 'human', label: 'Human' }, { v: 'bot', label: 'Bot' }]} onChange={(v) => setSeat(i, { bot: v === 'bot', level: s.level ?? 'sharp' })} />
                {s.bot && <Seg dataRef={`toggle:bot-level seat:${i + 1}`} value={s.level ?? 'sharp'}
                  options={[{ v: 'easy', label: 'Easy' }, { v: 'sharp', label: 'Sharp' }]} onChange={(v) => setSeat(i, { level: v })} />}
              </li>
            ))}
          </ul>
        </Panel>

        <div className="setup-side">
          {resume && (
            <Panel dataRef="panel:resume" title="Game in progress">
              <p className="muted small">{resume.over ? 'Finished' : `Week ${resume.week}`} · {resume.names.join(', ')}</p>
              <Btn dataRef="button:resume" kind="primary" wide onClick={onResume}>Resume game</Btn>
            </Panel>
          )}

          <div className="row">
            <span className="label">Length</span>
            <Seg dataRef="toggle:length" value={length} options={LENGTH_OPTIONS} onChange={setLength} />
          </div>
          <p className="muted small" data-ref="line:length">{lengthNote(length)}</p>
          <div className="row">
            <span className="label">Text</span>
            <Seg dataRef="toggle:text-mode" value={mode} options={[{ v: 'spicy', label: 'Spicy' }, { v: 'mild', label: 'Mild' }]} onChange={onMode} />
          </div>
          <p className="muted small">{mode === 'spicy' ? 'Cheeky. Never explicit.' : 'Same town, family-friendly jokes.'}</p>
          <MusicChoice />

          <Btn dataRef="button:start" kind={resume ? undefined : 'primary'} wide onClick={() => onStart({ seed, seats, length })}>
            {humans === 0 ? 'Watch the bots' : 'Start game'}
          </Btn>
          {onOnline && (
            <div data-ref="panel:online" className="setup-online">
              <Btn dataRef="button:play-online" wide onClick={onOnline}>Play online</Btn>
              <p className="muted small">{t(mode, 'Everyone on their own phone, bots for the empty chairs.', 'Everyone on their own device.')}</p>
            </div>
          )}

          <details className="more" data-ref="panel:more-options">
            <summary>More options</summary>
            <div className="row" data-ref="field:seed">
              <label className="label" htmlFor="seed">Seed</label>
              <input id="seed" className="mono" value={seed} onChange={(e) => setSeed(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
              <Btn dataRef="button:new-seed" onClick={() => setSeed(randomSeed())}>Shuffle</Btn>
            </div>
            <p className="muted small">Same seed, same town, same dice. Share it to replay a game.</p>
          </details>
        </div>
      </div>
    </main>
  );
}
