// Direction B, "Chip Funk": two pulses, a stepped triangle and LFSR noise, played like a funk band. D major, 108 bpm, swung 16ths.
// Form: intro (2) | A hook (8) | A with 16th arps (8) | B bridge, vi-II9-IV with a borrowed iv (8) -> loop to A.
import { arp, bassline, beat, comp, mel, type Song } from '../seq';
import { CHIP, KITS } from '../voices';
import { bars, type Direction } from './util';

const base = {
  bpm: 108, swing: 0.2, swingUnit: 16 as const,
  kit: KITS.chip,
  drumBus: { gain: 0.85, rev: 0.05 },
  mix: { reverb: { decay: 0.9, wet: 0.6, tone: 0.6 }, delay: { beats: 0.75, feedback: 0.25, wet: 0.45, tone: 0.7 }, comp: { threshold: -18, ratio: 2.5 } },
  channels: {
    lead: { patch: CHIP.lead, gain: 0.62, rev: 0.12, dly: 0.16 },
    harm: { patch: CHIP.sq12, gain: 0.85, pan: 0.3, rev: 0.12 },
    arp: { patch: CHIP.arp, gain: 0.85, pan: -0.3, dly: 0.12 },
    bass: { patch: CHIP.tri, gain: 0.42 },
  },
};

const BASS = 'R:2 8:1 R:1 r:2 R:2 8:2 r:1 R:1 5:2 7:2';
const BL = 40;
const HARM = { lo: 62, hi: 76, asArp: true, gate: 0.7 };
const KICK = 'x.....x...x..x..';
const SNARE = '....x....g..x..g';
const HAT = 'xgxgxgxgxgxgxgxg';

const progA = 'Gmaj7 | F#m7 | Em7 | A7sus4 A7 | Gmaj7 | F#m7 | Em7 | A7sus4 A7';
const progB = 'Bm7 | E9 | Gmaj7 | F#m7 | Bm7 | E9 | Gm6 | A7sus4 A7';

const hook = `
  r:1 F#5:1 A5:1 >B5:2 A5:1 F#5:2 D5:1 E5:1 F#5:2 r:2 A5:2 |
  ~:2 r:2 E5:1 F#5:1 r:1 A5:2 C#6:1 B5:2 A5:2 F#5:2 |
  r:1 E5:1 G5:1 >A5:2 G5:1 E5:2 B4:1 D5:1 E5:2 r:2 G5:2 |
  ~:2 r:1 E5:1 G5:1 A5:1 r:2 >C#6:2 r:1 B5:1 A5:1 G5:1 F#5:2 |
  r:1 F#5:1 A5:1 >B5:2 A5:1 F#5:2 D5:1 E5:1 F#5:2 r:2 A5:2 |
  ~:2 r:2 E5:1 F#5:1 r:1 A5:2 C#6:1 B5:2 A5:2 F#5:2 |
  r:1 E5:1 G5:1 >A5:2 G5:1 E5:2 B4:1 D5:1 E5:2 r:2 G5:2 |`;

const intro = {
  bars: 2,
  notes: {
    bass: bassline('Gmaj7 | A7sus4 A7', BASS, { lo: BL }),
    harm: comp('Gmaj7 | A7sus4 A7', ['', 'x-------x-----x-'], HARM),
  },
  drums: beat({ k: KICK, s: [SNARE, '....x.......xxXX'], h: [HAT, 'xgxgxgxgxgxg....'] }, 2),
};

const A = {
  bars: 8,
  notes: {
    lead: mel(hook + ' ~:2 r:1 E5:1 G5:1 A5:1 B5:1 C#6:1 >E6:4 r:4'),
    harm: comp(progA, '..x-..x-..x-.x-.', HARM),
    bass: bassline(progA, BASS, { lo: BL }),
  },
  drums: beat({ k: KICK, s: SNARE, h: HAT, cr: bars(8, [0], 'x'), oh: bars(8, [3, 7], '..............x.') }, 8),
};

const A2 = {
  bars: 8,
  notes: {
    lead: mel(hook + ' ~:2 r:1 E5:1 G5:1 A5:1 B5:1 C#6:1 E6:2 D6:2 C#6:2 >A5:2'),
    harm: comp(progA, '..x-..x-..x-.x-.', HARM),
    arp: arp(progA, 'xgxgxgxgxgxgxgxg', { lo: 69, octaves: 2, gate: 0.6, vel: 0.55 }),
    bass: bassline(progA, BASS, { lo: BL }),
  },
  drums: beat({ k: KICK, s: [SNARE, SNARE, SNARE, SNARE, SNARE, SNARE, SNARE, '....x...x.xxXXXX'], h: HAT, cr: bars(8, [0], 'x'), oh: bars(8, [1, 3, 5], '..............x.') }, 8),
};

const B = {
  bars: 8,
  notes: {
    lead: mel(`
      >D6:6 C#6:2 B5:4 A5:2 F#5:2 | G#5:6 F#5:2 E5:4 B5:2 D6:2 | B5:6 A5:2 F#5:4 D5:2 E5:2 | A5:3 C#6:3 E6:2 r:2 C#6:2 A5:2 E5:2 |
      >D6:6 C#6:2 B5:4 A5:2 F#5:2 | G#5:6 F#5:2 E5:4 B5:2 D6:2 | >D6:6 Bb5:2 G5:4 E5:4 | D6:2 E6:2 D6:2 A5:2 C#6:2 E6:2 >G6:2 E6:2 |`),
    harm: comp(progB, 'x-------x-----x-', { ...HARM, gate: 0.9 }),
    arp: arp(progB, 'xxxxxxxxxxxxxxxx', { lo: 66, octaves: 2, gate: 0.5, vel: 0.5, order: 'updown' }),
    bass: bassline(progB, 'R:3 R:1 r:2 8:2 R:2 5:2 7:2 8:2', { lo: BL }),
  },
  drums: beat({ k: 'x.....x.x.....x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', oh: '......x.......x.', cr: bars(8, [0, 4], 'x'), tl: bars(8, [7], '........x.x.....'), th: bars(8, [7], '............x.x.') }, 8),
};

const theme: Song = { ...base, id: 'B-theme', patterns: { intro, A, A2, B }, order: ['intro', 'A', 'A2', 'B'], loopFrom: 1 };

const sting: Song = {
  ...base, id: 'B-sting', loopFrom: null, order: ['s'],
  patterns: { s: {
    bars: 2,
    notes: {
      lead: mel('r:1 E5:1 G5:1 B5:2 A5:1 G5:2 A5:1 C#6:1 E6:2 G6:2 E6:2 | >F#6:12 r:4'),
      harm: comp('Em7 A7 | Dmaj9', ['..x-..x-..x-.x-.', 'X-----------'], HARM),
      arp: arp('Em7 A7 | Dmaj9', ['', 'xxxxxxxxxxxx'], { lo: 74, octaves: 2, gate: 0.5, vel: 0.45 }),
      bass: bassline('Em7 A7 | Dmaj9', ['>R:12 r:4', BASS], { lo: BL }),
    },
    drums: beat({ k: [KICK, 'x'], s: ['....x.......xxXX', ''], h: [HAT, ''], cr: ['', 'X'] }, 2),
  } },
};

const jingle: Song = {
  ...base, id: 'B-jingle', loopFrom: null, order: ['j'],
  patterns: { j: {
    bars: 1,
    notes: {
      lead: mel('r:1 F#5:1 A5:1 >B5:2 A5:1 F#5:1 A5:1 >D6:8'),
      harm: comp('Gmaj7 Dmaj7', '..x-..x-x-------', HARM),
      bass: bassline('Gmaj7 Dmaj7', 'R:2 8:1 R:1 r:2 R:2 >R:8', { lo: BL }),
    },
    drums: beat({ k: 'x.....x.x.......', s: '....x...........', h: 'xgxgxgxg........', cr: '........x' }, 1),
  } },
};

export const B_CHIP_FUNK: Direction = {
  key: 'B',
  name: 'Chip Funk',
  blurb: 'Pulse-wave lead, triangle slap-bass and noise drums, swung like a funk band: punchy and bright, a little sweaty.',
  spec: 'D major · 108 bpm · swung 16ths',
  theme, sting, jingle,
};
