// Test helper: a table with one person at it, played for real through a turn screen.
import { useState } from 'react';
import type { GameState, PlayerState } from '@hustle/engine';
import { newSession, play, run, type Session } from '../src/session';
import { TurnScreen } from '../src/screens/TurnScreen';

/** Week 1, goals picked; `over` changes the person at the table. */
export function table(seed: string, over: Partial<PlayerState> = {}): Session {
  let s = newSession({ seed, seats: [{ name: 'Hu', bot: false }, { name: 'Bo', bot: true, level: 'sharp' }] });
  const g = s.state.players[0]!.offered;
  for (let a = 0; a < 5 && s.state.phase === 'goal-draft'; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) if (s.state.phase === 'goal-draft') try { s = play(s, { t: 'pick-goals', p: 'p1', goals: [g[a]!, g[b]!, g[c]!] }); } catch { /* two of a family */ }
  const state: GameState = { ...s.state, players: s.state.players.map((p) => (p.id === 'p1' ? { ...p, ...over, stats: { ...p.stats, ...(over.stats ?? {}) } } : p)) };
  return { ...s, state };
}
/** The newest state of the table a `Live` is showing, and how often its week was ended. */
export const now: { s: Session; ended: number } = { s: null as never, ended: 0 };
export function Live({ start }: { start: Session }) {
  const [s, setS] = useState(start);
  const [ended, setEnded] = useState(0);
  now.s = s; now.ended = ended;
  return <TurnScreen state={s.state} me={s.state.players[0]!} events={s.events} bots={s.botLevels} error={null} onHandOver={() => {}} onDeal={() => {}}
    onAct={(steps) => setS(steps.reduce((x, step) => run(x, { t: 'act', p: 'p1', step }), s))} onEnd={() => setEnded((n) => n + 1)} />;
}
export const me = (): PlayerState => now.s.state.players[0]!;
