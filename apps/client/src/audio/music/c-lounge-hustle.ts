// Direction C, "Lounge Hustle": FM rhodes and vibes, a muted FM horn, walking upright bass, brushes and ride.
// Bb major, 132 bpm, swung 8ths. Form: intro (2) | A (8) | A with vibes doubling (8) | B bridge through IV and a II-V to vi (8) -> loop.
import { bassline, beat, comp, mel, type Song } from '../seq';
import { FM, KITS } from '../voices';
import { bars, type Direction } from './util';

const base = {
  bpm: 132, swing: 0.3, swingUnit: 8 as const,
  kit: KITS.jazz,
  drumBus: { gain: 1.5, rev: 0.18 },
  humanize: { ms: 5, vel: 0.08 },
  mix: { reverb: { decay: 2.0, wet: 1, tone: 0.4, predelay: 0.02 }, delay: { beats: 2 / 3, feedback: 0.2, wet: 0.3 }, comp: { threshold: -18, ratio: 2.2 } },
  channels: {
    horn: { patch: FM.horn, gain: 0.36, pan: -0.05, rev: 0.3, dly: 0.08 },
    vibes: { patch: FM.vibes, gain: 0.36, pan: 0.25, rev: 0.32, trem: { beats: 0.5, depth: 0.3 } },
    ep: { patch: FM.rhodes, gain: 0.3, pan: -0.2, rev: 0.25, trem: { beats: 0.5, depth: 0.35 } },
    bass: { patch: FM.upright, gain: 0.7, rev: 0.05 },
  },
};

const BL = 38;
const WALK = ['R:4 3:4 5:4 a:4', 'R:4 a:4 R:4 a:4'];
const WALK_ALT = ['R:4 5:4 8:4 a:4', 'R:4 5:4 R:4 a:4'];
const EP = { lo: 57, hi: 71, vel: 0.6 };
const COMP2 = ['x--...x----.....', '..x-..x---....x-'];
const COMP1 = ['x-----....x-....', '...x-.....x---..'];
const RIDE = 'x...x.x.x...x.x.';

const progA = 'Bbmaj7 G7b9 | Cm7 F7 | Dm7 G7 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Ab7 | Dm7 G7b9 | Cm7 F7';
const progB = 'Fm7 | Bb7 | Ebmaj7 | Ab13 | Am7b5 | D7b9 | Gm7 C7 | Cm7 F7';

const head = `
  r:2 F5:1 G5:1 >Bb5:2 D6:2 C#6:1 D6:1 B5:2 Ab5:2 F5:2 |
  Eb5:3 r:1 G5:2 Bb5:2 A5:2 F5:2 Eb5:2 C5:2 |
  r:2 F5:1 A5:1 >C6:2 F6:2 E6:1 F6:1 D6:2 B5:2 G5:2 |
  Bb5:2 G5:2 Eb5:2 C5:2 Eb5:1 E5:1 F5:2 A5:2 C6:2 |
  >C6:3 Ab5:1 F5:2 Eb5:2 D5:2 F5:2 Ab5:2 C6:2 |
  Bb5:4 G5:2 D6:2 C6:2 Gb5:2 Eb5:2 C5:2 |
  D5:1 F5:1 A5:2 C6:2 >D6:2 B5:2 Ab5:2 F5:2 D5:2 |`;

const drumsA = (fill: boolean) => beat({
  r: RIDE, hp: '....x.......x...', k: 'g...g...g...g...',
  s: fill ? ['......g.......g.', '..........g.....', '......g.......g.', '..........g.....', '......g.......g.', '..........g.....', '......g.......g.', '....g...g.g.x.x.'] : ['......g.......g.', '..........g.....'],
  cr: bars(8, [0], 'x'),
}, 8);

const intro = {
  bars: 2,
  notes: {
    ep: comp('Cm9 | F13', COMP1, EP),
    bass: bassline('Cm9 | F13', 'R:4 5:4 8:4 a:4', { lo: BL }),
  },
  drums: beat({ r: RIDE, hp: '....x.......x...', k: 'g...g...g...g...', s: ['', '........g.g.x.x.'] }, 2),
};

const hornA = mel(head + ' Eb5:4 r:12');
const vibesFill = mel('r:16 | r:16 | r:16 | r:16 | r:16 | r:16 | r:16 | r:4 G5:2 Bb5:2 D6:2 C6:2 A5:2 F5:2');
const hornA2 = mel(head + ' Eb5:4 r:2 C5:1 D5:1 Eb5:2 F5:2 A5:2 C6:2');
const vibesB = mel(`
  >Ab5:6 G5:2 F5:4 Eb5:4 | D5:2 F5:2 Ab5:2 C6:2 >D6:8 | D6:6 C6:2 Bb5:4 G5:4 | F5:2 Ab5:2 C6:2 Eb6:2 >Gb6:8 |
  Eb6:6 C6:2 A5:4 G5:4 | F#5:2 A5:2 C6:2 Eb6:2 >D6:8 | Bb5:4 G5:2 D5:2 E5:2 G5:2 Bb5:2 D6:2 | >Eb6:4 D6:2 C6:2 A5:2 F5:2 Eb5:2 C5:2 |`);

const A = {
  bars: 8,
  notes: {
    horn: hornA,
    vibes: vibesFill,
    ep: comp(progA, COMP2, { ...EP, avoid: [...hornA, ...vibesFill] }),
    bass: bassline(progA, WALK, { lo: BL, alt: WALK_ALT }),
  },
  drums: drumsA(false),
};

const A2 = {
  bars: 8,
  notes: {
    horn: hornA2,
    vibes: mel(head + ' Eb5:4 r:12', { shift: 12, vel: 0.42 }),
    ep: comp(progA, COMP2, { ...EP, avoid: hornA2 }),
    bass: bassline(progA, WALK, { lo: BL, alt: WALK_ALT }),
  },
  drums: drumsA(true),
};

const B = {
  bars: 8,
  notes: {
    vibes: vibesB,
    horn: comp(progB, ['x---------------'], { lo: 60, hi: 72, max: 2, vel: 0.4, gate: 0.95, avoid: vibesB }),
    ep: comp(progB, [...COMP1, ...COMP1, ...COMP1, COMP2[0], COMP2[1]], { ...EP, avoid: vibesB }),
    bass: bassline(progB, WALK, { lo: BL, alt: WALK_ALT }),
  },
  drums: beat({ r: RIDE, hp: '....x.......x...', k: 'g...g...g...g...', s: ['..g.......g.....', '......g.....g...'], cr: bars(8, [0], 'x'), tl: bars(8, [7], '..............x.'), th: bars(8, [7], '............x...') }, 8),
};

const theme: Song = { ...base, id: 'C-theme', patterns: { intro, A, A2, B }, order: ['intro', 'A', 'A2', 'B'], loopFrom: 1 };

const stingHorn = mel('r:2 F5:1 G5:1 >Bb5:2 D6:2 C6:2 Eb6:2 A5:2 C6:2 | >D6:12 r:4');
const sting: Song = {
  ...base, id: 'C-sting', loopFrom: null, order: ['s'],
  patterns: { s: {
    bars: 2,
    notes: {
      horn: stingHorn,
      vibes: mel('r:16 | D6:12 r:4', { shift: 12, vel: 0.45 }),
      ep: comp('Cm7 F7 | Bb69', ['x--...x----.....', 'X-----------'], { ...EP, avoid: stingHorn }),
      bass: bassline('Cm7 F7 | Bb69', ['>R:12 r:4', 'R:4 a:4 R:4 a:4'], { lo: BL }),
    },
    drums: beat({ r: [RIDE, ''], hp: ['....x.......x...', ''], s: ['..........g.x.x.', ''], k: ['g...g...g...g...', 'x'], cr: ['', 'x'] }, 2),
  } },
};

const jingle: Song = {
  ...base, id: 'C-jingle', loopFrom: null, order: ['j'],
  patterns: { j: {
    bars: 1,
    notes: {
      vibes: mel('r:2 F5:1 G5:1 Bb5:2 D6:2 C#6:1 D6:1 >F6:6'),
      ep: comp('Ebmaj9 Bb69', 'x-----..x-------', EP),
      bass: bassline('Ebmaj9 Bb69', 'R:4 5:4 >R:8', { lo: BL }),
    },
    drums: beat({ r: 'x...x.x.x.......', hp: '....x...' }, 1),
  } },
};

export const C_LOUNGE_HUSTLE: Direction = {
  key: 'C',
  name: 'Lounge Hustle',
  blurb: 'Swagger in a cheap suit: FM rhodes and vibes, a muted FM horn, walking bass and brushes. Jazzy, sly, still sunny.',
  spec: 'Bb major · 132 bpm · swung 8ths',
  theme, sting, jingle,
};
