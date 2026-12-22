import { cpus } from 'node:os';
import { GAME_LENGTHS, isGameLength } from '@hustle/content';
import { rng } from '@hustle/engine';
import { PERSONAS, type BotKind } from '@hustle/bots';
import { playGame, type GameRec } from './play';

const KINDS: string[] = ['easy', 'sharp', ...PERSONAS];
export interface Args { games: number; players: number; seats: BotKind[]; seed: string; json: boolean; rotate: boolean; workers: number; mode: 'simultaneous' | 'sequential'; config: Record<string, unknown>; /** deals and sabotage (off with --no-social) */ social: boolean }

export function parseArgs(argv: string[]): Args {
  const a: Args = { games: 200, players: 4, seats: ['sharp'], seed: '1', json: false, rotate: false, workers: Math.max(1, Math.min(8, cpus().length)), mode: 'simultaneous', config: {}, social: true };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]!, nx = () => argv[++i] ?? '';
    if (k === '--') continue;
    else if (k === '--games') a.games = Number(nx());
    else if (k === '--players') a.players = Number(nx());
    else if (k === '--seed') a.seed = nx();
    else if (k === '--seats') a.seats = nx().split(',') as BotKind[];
    else if (k === '--json') a.json = true;
    else if (k === '--rotate') a.rotate = true;
    else if (k === '--workers') a.workers = Math.max(1, Number(nx()));
    else if (k === '--config') for (const kv of nx().split(',')) { const [n, v] = kv.split('='); a.config[n!] = Number(v); }
    else if (k === '--length') { const l = nx(); if (!isGameLength(l)) throw new Error(`unknown length ${l}`); Object.assign(a.config, GAME_LENGTHS[l]); }
    else if (k === '--head') a.config.headStart = JSON.parse(nx());
    else if (k === '--sequential') a.mode = 'sequential';
    else if (k === '--no-social') a.social = false;
    else throw new Error(`unknown flag ${k}`);
  }
  for (const s of a.seats) if (!KINDS.includes(s)) throw new Error(`unknown seat type ${s} (use ${KINDS.join(', ')})`);
  if (!(a.games >= 1) || !(a.players >= 1 && a.players <= 6)) throw new Error('bad --games/--players');
  return a;
}

/** Seat layout for game i: the --seats list cycled to N players; --rotate shuffles it deterministically per game. */
export function seatsFor(a: Args, i: number): BotKind[] {
  const base = Array.from({ length: a.players }, (_, k) => a.seats[k % a.seats.length]!);
  if (!a.rotate) return base;
  const out = [...base];
  const r = rng(a.seed, '', i, 'rotate');
  for (let k = out.length - 1; k > 0; k--) { const j = r.next() % (k + 1); [out[k], out[j]] = [out[j]!, out[k]!]; }
  return out;
}
export const runRange = (a: Args, from: number, to: number): GameRec[] => {
  const out: GameRec[] = [];
  for (let i = from; i < to; i++) out.push(playGame({ seed: `${a.seed}-${i}`, seats: seatsFor(a, i), mode: a.mode, config: a.config, social: a.social }));
  return out;
};

