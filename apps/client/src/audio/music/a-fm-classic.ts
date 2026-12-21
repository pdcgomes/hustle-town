// Direction A, "FM Classic": OPL2 FM all the way. F major, 112 bpm, light 16th shuffle.
// Form: intro (2) | A hook (8) | A again with organ + stabs (8) | B lyrical bridge on brass (8) -> loop to A.
import { bassline, beat, comp, join, mel, type Song } from '../seq';
import { FM, KITS } from '../voices';
import { bars, type Direction } from './util';

const base = {
  bpm: 112, swing: 0.16, swingUnit: 16 as const,
  kit: KITS.fm,
  drumBus: { gain: 1.1, rev: 0.1 },
  mix: { reverb: { decay: 1.6, wet: 0.9, tone: 0.45 }, delay: { beats: 0.75, feedback: 0.28, wet: 0.5 }, comp: { threshold: -18, ratio: 2.5 } },
  channels: {
    lead: { patch: FM.lead, gain: 0.34, rev: 0.22, dly: 0.14 },
    brass: { patch: FM.brass, gain: 0.32, pan: -0.1, rev: 0.25, dly: 0.1 },
    stab: { patch: FM.stab, gain: 0.2, pan: 0.2, rev: 0.2 },
    ep: { patch: FM.epiano, gain: 0.26, pan: -0.25, rev: 0.18 },
    organ: { patch: FM.organ, gain: 0.12, pan: 0.3, rev: 0.25 },
    bell: { patch: FM.bell, gain: 0.2, pan: 0.25, rev: 0.3, dly: 0.2 },
    bass: { patch: FM.bass, gain: 0.55 },
  },
};

const EP = { lo: 57, hi: 72 };
const FUNK = 'x-.x-.x-..x-.x-.';
const BASS1 = 'R:3 8:1 r:2 R:2 r:1 5:1 8:2 5:2 a:2';
const BASS2 = 'R:3 8:1 r:2 5:2 R:3 8:1 r:2 5:2';
const BL = 34;

const KICK = 'x......x..x.....';
const SNARE = '....x..g....x..g';
const HAT = 'x.xgx.xgx.xgx.xg';

const progA = 'Fmaj7 | Am7 D7 | Gm7 | C7sus4 C7 | Fmaj7 | Am7 D7b9 | Gm7 C7 | F6 C7';
const progA2 = 'Fmaj7 | Am7 D7 | Gm7 | C7sus4 C7 | Fmaj7 | Am7 D7b9 | Gm7 C7 | Cm7 F7';
const progB = 'Bbmaj7 | Am7 | Gm7 | F/A | Bbmaj7 | Bdim7 | C7sus4 | C7';

const hookBars = `
  r:2 C5:1 D5:1 F5:2 A5:2 G5:1 F5:1 G5:2 A5:4 |
  C6:2 A5:1 G5:1 E5:2 r:1 F#5:2 A5:1 C6:2 r:4 |
  r:2 Bb4:1 C5:1 D5:2 F5:2 G5:1 F5:1 D5:2 F5:4 |
  G5:2 F5:1 G5:1 Bb5:2 A5:1 G5:1 E5:2 G5:2 Bb5:2 A5:2 |
  r:2 C5:1 D5:1 F5:2 A5:2 G5:1 F5:1 G5:2 A5:4 |
  C6:2 A5:1 G5:1 E5:2 r:1 F#5:2 A5:1 C6:1 >Eb6:3 D6:2 |
  D6:2 Bb5:1 A5:1 G5:2 F5:2 E5:2 G5:2 Bb5:1 A5:1 G5:2 |`;

const leadA = mel(hookBars + ' F5:3 r:13');
const leadA2 = mel(hookBars + ' F5:3 r:5 A5:2 C6:2 Eb6:2 D6:2');
const brassB = mel(`
  D6:6 C6:2 A5:4 F5:4 | C6:6 A5:2 G5:4 E5:4 | Bb5:6 A5:2 F5:4 D5:4 | A5:8 G5:2 F5:2 E5:2 F5:2 |
  D5:2 F5:2 A5:2 C6:2 D6:4 C6:2 A5:2 | >F6:6 D6:2 B5:4 Ab5:4 | G5:6 F5:2 G5:2 Bb5:2 C6:4 | G5:2 A5:2 Bb5:2 B5:2 >C6:6 r:2 |`);

const intro = {
  bars: 2,
  notes: {
    ep: comp('Gm9 | C13sus4 C13', FUNK, EP),
    bass: bassline('Gm9 | C13sus4 C13', [BASS1, BASS2], { lo: BL }),
    stab: comp('Gm9 | C13sus4 C13', ['................', 'X-....x-..X-....'], { lo: 62, hi: 77 }),
  },
  drums: beat({ k: KICK, s: [SNARE, '....x.......xgXX'], h: [HAT, 'x.xgx.xgx.xg....'], tl: ['', '.............x..'] }, 2),
};

const A = {
  bars: 8,
  notes: {
    lead: leadA,
    ep: comp(progA, FUNK, { ...EP, avoid: leadA }),
    bass: bassline(progA, [BASS1, BASS2], { lo: BL }),
    stab: join([7, comp('F6 C7', '......x-..X---..', { lo: 62, hi: 77 })]),
  },
  drums: beat({ k: KICK, s: SNARE, h: HAT, cr: bars(8, [0], 'x'), oh: bars(8, [7], '..............x.') }, 8),
};

const A2 = {
  bars: 8,
  notes: {
    lead: leadA2,
    bell: mel(hookBars + ' F5:3 r:13', { shift: 12, vel: 0.45 }).filter((n) => n.step >= 64),
    ep: comp(progA2, FUNK, { ...EP, avoid: leadA2 }),
    organ: comp(progA2, 'x-------x-------', { lo: 60, hi: 76, gate: 0.98, vel: 0.6, avoid: leadA2 }),
    bass: bassline(progA2, [BASS1, BASS2], { lo: BL }),
    stab: comp(progA2, ['................', '......x-...X-...'], { lo: 62, hi: 77, avoid: leadA2 }),
  },
  drums: beat({ k: KICK, s: [SNARE, SNARE, SNARE, SNARE, SNARE, SNARE, SNARE, '....x...x.x.xxXX'], h: HAT, cr: bars(8, [0], 'x'), oh: bars(8, [3], '..............x.') }, 8),
};

const B = {
  bars: 8,
  notes: {
    brass: brassB,
    ep: comp(progB, 'x------.x-----x-', { ...EP, avoid: brassB }),
    organ: comp(progB, 'x---------------', { lo: 60, hi: 76, gate: 0.98, vel: 0.65, avoid: brassB }),
    bass: bassline(progB, 'R:6 5:2 8:4 5:2 a:2', { lo: BL }),
  },
  drums: beat({
    k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', oh: '..............x.',
    cr: bars(8, [0, 4], 'x'), tl: bars(8, [7], '.........x.x....'), th: bars(8, [7], '........x.x.....'),
  }, 8),
};

const theme: Song = { ...base, id: 'A-theme', patterns: { intro, A, A2, B }, order: ['intro', 'A', 'A2', 'B'], loopFrom: 1 };

const stingLead = mel('r:2 C5:1 D5:1 F5:2 A5:2 G5:2 Bb5:2 D6:2 E6:2 | >F6:12 r:4');
const sting: Song = {
  ...base, id: 'A-sting', loopFrom: null, order: ['s'],
  patterns: { s: {
    bars: 2,
    notes: {
      lead: stingLead,
      bell: mel('r:16 | F6:12 r:4', { vel: 0.5 }),
      ep: comp('Gm7 C7 | Fmaj9', ['x-.x-.x-..x-.x-.', 'X-----------....'], { ...EP, avoid: stingLead }),
      stab: comp('Gm7 C7 | Fmaj9', ['..........x-..x-', 'X-----------....'], { lo: 62, hi: 77, avoid: stingLead }),
      bass: bassline('Gm7 C7 | Fmaj9', ['>R:12 r:4', BASS2], { lo: BL }),
    },
    drums: beat({ k: ['x......x..x.....', 'x...............'], s: ['....x.......xgxx', ''], h: ['x.xgx.xgx.xgx.xg', '................'], cr: ['', 'X'] }, 2),
  } },
};

const jingle: Song = {
  ...base, id: 'A-jingle', loopFrom: null, order: ['j'],
  patterns: { j: {
    bars: 1,
    notes: {
      lead: mel('C5:1 D5:1 F5:2 A5:2 G5:1 F5:1 G5:2 >A5:6'),
      bell: mel('r:8 A6:8', { vel: 0.4 }),
      ep: comp('Bbmaj7 Fmaj9', 'x-.x----x-------', EP),
      bass: bassline('Bbmaj7 Fmaj9', ['R:16', 'R:3 8:1 r:4 R:8'], { lo: BL }),
    },
    drums: beat({ k: 'x.......x.......', h: 'x.xgx.xg........', cr: '........x.......' }, 1),
  } },
};

export const A_FM_CLASSIC: Direction = {
  key: 'A',
  name: 'FM Classic',
  blurb: 'Straight out of a 1991 sound card: OPL2 FM e-piano, bouncy FM bass, brass stabs and a whistle-able lead.',
  spec: 'F major · 112 bpm · 16th shuffle',
  theme, sting, jingle,
};
