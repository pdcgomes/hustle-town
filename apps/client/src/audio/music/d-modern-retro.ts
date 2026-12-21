// Direction D, "Modern Retro": era voices (FM bass, keys and bells, a thick pulse lead) with a modern mix:
// four-on-the-floor, sidechain-style pump, wide reverb and delay. C major / A minor, 120 bpm, straight.
// Form: filtered intro (4) | A hook IV-V-iii-vi (8) | A with bells and chip arps (8) | B lift ending bVI-bVII-I (8) -> loop.
import { arp, bassline, beat, comp, mel, pads, type Song } from '../seq';
import { CHIP, FM, KITS } from '../voices';
import { bars, type Direction } from './util';

const base = {
  bpm: 120, swing: 0.05, swingUnit: 16 as const,
  kit: KITS.modern,
  drumBus: { gain: 1.0, rev: 0.06 },
  humanize: { ms: 1.5, vel: 0.04 },
  mix: {
    reverb: { decay: 2.4, wet: 1, tone: 0.55, predelay: 0.03 },
    delay: { beats: 0.75, feedback: 0.35, wet: 0.6, tone: 0.5 },
    comp: { threshold: -20, ratio: 3, attack: 0.008, release: 0.15 },
    pump: { depth: 0.55, release: 0.24 },
  },
  channels: {
    lead: { patch: CHIP.wide, gain: 0.5, rev: 0.28, dly: 0.22 },
    bell: { patch: FM.bell, gain: 0.17, pan: 0.3, rev: 0.35, dly: 0.3 },
    pad: { patch: FM.pad, gain: 0.13, rev: 0.4, pump: true, haas: 12 },
    ep: { patch: FM.epiano, gain: 0.2, pan: -0.2, rev: 0.2, pump: true },
    arp: { patch: CHIP.arp, gain: 0.6, pan: 0.35, dly: 0.3, pump: true },
    bass: { patch: FM.bass, gain: 0.32, pump: true },
  },
};

const BL = 36;
const OCT = 'R:2 8:2 R:2 8:2 R:2 8:2 R:2 8:2';
const OCT_ALT = 'R:2 8:2 R:2 8:2 R:2 8:2 5:2 8:2';
const PAD = { lo: 60, hi: 76, vel: 0.55 };
const STAB = { lo: 62, hi: 76, gate: 0.4, vel: 0.6 };
const K4 = 'x...x...x...x...';
const OH = '..x...x...x...x.';
const HAT = 'x..gx..gx..gx..g';
const SH = '.g.g.g.g.g.g.g.g';

const progI = 'Fmaj9 | G6 | Em7 | Am9';
const progA = 'Fmaj9 | G6 | Em7 | Am9 | Fmaj9 | G6 | Em7 A7 | Dm9 G13sus4';
const progB = 'Dm9 | Em7 | Fmaj9 | G13sus4 G13 | Abmaj9 | Bb69 | Cmaj9 | Cmaj9';

const hook = `
  E5:2 E5:1 G5:2 A5:1 >C6:2 B5:2 A5:2 G5:2 E5:2 |
  D5:2 D5:1 E5:2 G5:1 >B5:2 A5:4 G5:2 E5:2 |
  D5:2 E5:1 G5:2 B5:1 >D6:2 C6:2 B5:2 G5:2 E5:2 |
  >C6:6 B5:2 A5:4 r:2 E5:2 |
  E5:2 E5:1 G5:2 A5:1 >C6:2 B5:2 A5:2 G5:2 E5:2 |
  D5:2 D5:1 E5:2 G5:1 >B5:2 A5:4 G5:2 E5:2 |
  D5:2 E5:1 G5:2 B5:1 D6:2 >C#6:2 E6:2 G6:2 E6:2 |
  >F6:4 E6:2 D6:2 C6:2 A5:2 G5:4 |`;

const leadA = mel(hook);
const leadB = mel(`
  >C6:6 A5:2 F5:4 E5:4 | B5:6 G5:2 E5:4 D5:4 | A5:6 G5:2 E5:4 C5:4 | D5:2 F5:2 G5:2 A5:2 B5:2 D6:2 E6:2 F6:2 |
  C6:2 Eb6:2 >G6:8 F6:2 Eb6:2 | D6:2 F6:2 >G6:4 F6:2 D6:2 C6:4 | >E6:12 D6:2 C6:2 | B5:4 G5:4 E5:4 D5:4 |`);

const intro = {
  bars: 4,
  sweep: [280, 16000] as [number, number],
  notes: {
    pad: pads(progI, PAD),
    ep: comp(progI, '..x...x...x...x.', STAB),
    bass: bassline(progI, OCT, { lo: BL, gate: 0.7 }).filter((n) => n.step >= 32),
  },
  drums: beat({ k: K4, c: bars(4, [2, 3], '....x.......x...'), h: HAT, s: bars(4, [3], '........x.x.xxxx') }, 4),
};

const A = {
  bars: 8,
  notes: {
    lead: leadA,
    pad: pads(progA, { ...PAD, avoid: leadA }),
    ep: comp(progA, '..x...x...x...x.', { ...STAB, avoid: leadA }),
    bass: bassline(progA, OCT, { lo: BL, gate: 0.7, alt: [OCT_ALT] }),
  },
  drums: beat({ k: K4, c: '....x.......x...', oh: OH, h: HAT, cr: bars(8, [0], 'x') }, 8),
};

const A2 = {
  bars: 8,
  notes: {
    lead: leadA,
    bell: mel(hook, { shift: 12, vel: 0.4 }),
    pad: pads(progA, { ...PAD, avoid: leadA }),
    arp: arp(progA, 'x.xxx.xxx.xxx.xx', { lo: 67, octaves: 2, gate: 0.5, vel: 0.5 }),
    ep: comp(progA, '..x...x...x...x.', { ...STAB, avoid: leadA }),
    bass: bassline(progA, OCT, { lo: BL, gate: 0.7, alt: [OCT_ALT] }),
  },
  drums: beat({ k: K4, c: '....x.......x...', oh: OH, h: HAT, sh: SH, cr: bars(8, [0], 'x'), s: bars(8, [7], '........x.x.xxXX') }, 8),
};

const B = {
  bars: 8,
  notes: {
    lead: leadB,
    bell: mel('r:16 | r:16 | r:16 | r:16 | Eb6:16 | F6:16 | G6:16 | r:16', { vel: 0.45 }),
    pad: pads(progB, { ...PAD, avoid: leadB }),
    arp: arp(progB, 'xxxxxxxxxxxxxxxx', { lo: 67, octaves: 2, gate: 0.45, vel: 0.45, order: 'updown' }),
    ep: comp(progB, '..x...x...x...x.', { ...STAB, avoid: leadB }),
    bass: bassline(progB, OCT, { lo: BL, gate: 0.7, alt: [OCT_ALT] }),
  },
  drums: beat({ k: K4, c: '....x.......x...', oh: OH, h: HAT, sh: SH, cr: bars(8, [0, 4], 'x'), tl: bars(8, [7], '........x...x...'), th: bars(8, [7], '..........x...x.') }, 8),
};

const theme: Song = { ...base, id: 'D-theme', patterns: { intro, A, A2, B }, order: ['intro', 'A', 'A2', 'B'], loopFrom: 1 };

const sting: Song = {
  ...base, id: 'D-sting', loopFrom: null, order: ['s'],
  patterns: { s: {
    bars: 2,
    notes: {
      lead: mel('C6:2 Eb6:2 >G6:4 F6:2 D6:2 F6:2 G6:2 | >E6:12 r:4'),
      bell: mel('r:16 | E6:12 r:4', { shift: 12, vel: 0.4 }),
      pad: pads('Abmaj9 Bb69 | Cmaj9', PAD),
      ep: comp('Abmaj9 Bb69 | Cmaj9', ['..x...x...x...x.', 'X'], STAB),
      bass: bassline('Abmaj9 Bb69 | Cmaj9', ['>R:12 r:4', OCT], { lo: BL, gate: 0.7 }),
    },
    drums: beat({ k: [K4, 'x'], c: ['....x.......x...', ''], oh: [OH, ''], h: [HAT, ''], s: ['............xxXX', ''], cr: ['', 'X'] }, 2),
  } },
};

const jingle: Song = {
  ...base, id: 'D-jingle', loopFrom: null, order: ['j'],
  patterns: { j: {
    bars: 1,
    notes: {
      lead: mel('E5:2 E5:1 G5:2 A5:1 C6:2 B5:2 D6:2 >E6:4'),
      bell: mel('r:8 r:4 E7:4', { vel: 0.35 }),
      pad: pads('Fmaj9 Cmaj9', PAD),
      bass: bassline('Fmaj9 Cmaj9', 'R:2 8:2 R:2 8:2 >R:8', { lo: BL, gate: 0.7 }),
    },
    drums: beat({ k: 'x...x...x.......', c: '....x...', oh: '..x...x.', cr: '........x' }, 1),
  } },
};

export const D_MODERN_RETRO: Direction = {
  key: 'D',
  name: 'Modern Retro',
  blurb: 'Era sounds, today\u2019s mix: FM bass and keys, a fat pulse lead, four-on-the-floor with a sidechain pump and wide reverb.',
  spec: 'C major / A minor · 120 bpm · straight',
  theme, sting, jingle,
};
