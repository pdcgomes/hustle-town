import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { replay } from '../src';
import { opts } from './util';
import { playScript, type Golden, type Script } from './play';

const dir = new URL('./golden/', import.meta.url);
const players = (n: number) => opts(n).players;
const SCRIPTS: Script[] = [
  { name: 'two-player-sixteen-weeks', strategySeed: 11, opts: { seed: 'golden-one', mode: 'simultaneous', players: players(2) } },
  { name: 'three-player-short-game', strategySeed: 22, opts: { seed: 'golden-two', mode: 'simultaneous', players: players(3), config: { maxWeeks: 6 } } },
  { name: 'four-player-sequential', strategySeed: 33, opts: { seed: 'golden-three', mode: 'sequential', players: players(4), config: { maxWeeks: 10 } } },
];
// UPDATE_GOLDEN=1 re-plays each script with the current engine and rewrites the golden files.
const UPDATE = process.env.UPDATE_GOLDEN === '1';
const file = (name: string) => new URL(`${name}.json`, dir);

describe('golden replays', () => {
  for (const sc of SCRIPTS) {
    it(`${sc.name}: command log replays to the stored per-week hashes`, () => {
      if (UPDATE) {
        mkdirSync(dir, { recursive: true });
        writeFileSync(file(sc.name), JSON.stringify(playScript(sc), null, 1) + '\n');
      }
      expect(existsSync(file(sc.name)), `missing golden file ${sc.name}.json (run with UPDATE_GOLDEN=1)`).toBe(true);
      const g = JSON.parse(readFileSync(file(sc.name), 'utf8')) as Golden;
      const r = replay(g.opts, g.log);
      expect(r.hashes).toEqual(g.hashes);
      expect(r.state.phase).toBe('game-over');
      expect(r.state.winners?.length).toBeGreaterThan(0);
      expect(r.state.winners).toEqual(g.winners);
      expect(r.state.week).toBe(g.weeks);
      expect(r.events.filter((e) => e.e === 'cmd-rejected')).toEqual([]);
    });
  }
});
