import { describe, expect, it } from 'vitest';
import { content } from '@hustle/content';
import { parseArgs, runRange, seatsFor } from '../src/lib';
import { aggregate } from '../src/stats';

describe('sim', () => {
  const a = parseArgs(['--games', '12', '--seats', 'sharp,sharp,easy,easy', '--seed', '7']);
  it('is deterministic for the same args', () => {
    expect(JSON.stringify(runRange(a, 0, 12))).toBe(JSON.stringify(runRange(a, 0, 12)));
    expect(JSON.stringify(runRange(a, 6, 12))).toBe(JSON.stringify(runRange(a, 0, 12).slice(6)));
  });
  it('aggregates a report with every section', () => {
    const r = aggregate(runRange(a, 0, 12), (g) => content.goals.find((x) => x.id === g)?.family, content.config.maxWeeks);
    expect(r.games).toBe(12);
    expect(r.byKind.sharp!.seats).toBe(24);
    expect(r.bySeat).toHaveLength(4);
    expect(r.goals.length).toBeGreaterThan(5);
    expect(r.netWorthByWeek.length).toBeGreaterThan(3);
    expect(r.winWeek.p50).not.toBeNull();
  });
  it('rotates seat types per game when asked', () => {
    const b = parseArgs(['--seats', 'balanced,sharp,sharp,sharp', '--rotate', '--seed', '3']);
    const pos = new Set(Array.from({ length: 30 }, (_, i) => seatsFor(b, i).indexOf('balanced')));
    expect(pos.size).toBe(4);
  });
  it('--no-social turns deals and sabotage off, and the report counts them when on', () => {
    expect(a.social).toBe(true);
    const b = parseArgs(['--games', '12', '--seats', 'sharp,dealmaker,saboteur,easy', '--seed', '7', '--no-social']);
    expect(b.social).toBe(false);
    const fam = (g: string) => content.goals.find((x) => x.id === g)?.family;
    const off = aggregate(runRange(b, 0, 12), fam, content.config.maxWeeks);
    expect(off.social.dealsProposed).toBe(0);
    expect(off.social.interactionsLanded + off.social.interactionsBlocked).toBe(0);
    const on = aggregate(runRange({ ...b, social: true }, 0, 12), fam, content.config.maxWeeks);
    expect(on.social.dealsProposed).toBeGreaterThan(0);
    expect(on.social.dealsSettled).toBeGreaterThan(0);
    expect(on.social.interactionsLanded).toBeGreaterThan(0);
    expect(Object.keys(on.social.byKind)).toEqual(expect.arrayContaining(['dealmaker', 'saboteur']));
    expect(JSON.stringify(runRange(b, 0, 12))).not.toBe(JSON.stringify(runRange({ ...b, social: true }, 0, 12)));
  });
  it('rejects bad flags', () => {
    expect(() => parseArgs(['--seats', 'nope'])).toThrow();
  });
});
