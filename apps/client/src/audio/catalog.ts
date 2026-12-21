// Everything the audio engine can play, as one list (the mood board and checks read this).
import { A_FM_CLASSIC } from './music/a-fm-classic';
import { B_CHIP_FUNK } from './music/b-chip-funk';
import { C_LOUNGE_HUSTLE } from './music/c-lounge-hustle';
import { D_MODERN_RETRO } from './music/d-modern-retro';
import type { Direction } from './music/util';
import { renderCue, renderSong, type Rendered } from './render';
import { songSteps, stepSeconds, type Song } from './seq';
import { buildSfx, type Sfx, SFX_CHIP, SFX_FM, SFX_MIX } from './sfx';

export const DIRECTIONS: Direction[] = [A_FM_CLASSIC, B_CHIP_FUNK, C_LOUNGE_HUSTLE, D_MODERN_RETRO];
export const SFX_FLAVOURS = [
  { key: 'fm', name: 'FM bloop', blurb: 'Rounded FM mallets, keys, glassy bells and soft noise. Friendly, a bit plush.', list: SFX_FM },
  { key: 'chip', name: 'Crunchy chip', blurb: 'Pulse waves, fast arpeggios and LFSR noise. Snappy and loud-mouthed.', list: SFX_CHIP },
] as const;

export type ItemKind = 'theme' | 'sting' | 'jingle' | 'sfx';
export interface Item { id: string; ref: string; kind: ItemKind; group: string; title: string; render: (tempo?: number) => Promise<Rendered> }

export function songLength(s: Song, tempo = 1): { intro: number; body: number } {
  const { intro, body } = songSteps(s);
  const sps = stepSeconds(s, tempo);
  return { intro: intro * sps, body: body * sps };
}

const sfxItem = (flavour: string, x: Sfx): Item => ({
  id: `sfx-${flavour}-${x.id}`, ref: `sfx:${flavour}:${x.id}`, kind: 'sfx', group: flavour, title: x.name,
  render: () => renderCue(x.len, (ctx, mix) => buildSfx(ctx, mix, x), SFX_MIX),
});

export const ITEMS: Item[] = [
  ...DIRECTIONS.flatMap((d) => [
    { id: `music-${d.key}-theme`, ref: `music:${d.key}-theme`, kind: 'theme' as const, group: d.key, title: 'Town theme', render: (tempo = 1) => renderSong(d.theme, { tempo }) },
    { id: `music-${d.key}-sting`, ref: `music:${d.key}-sting`, kind: 'sting' as const, group: d.key, title: 'Week results sting', render: () => renderSong(d.sting, { kind: 'cue' }) },
    { id: `music-${d.key}-jingle`, ref: `music:${d.key}-jingle`, kind: 'jingle' as const, group: d.key, title: 'Location jingle', render: () => renderSong(d.jingle, { kind: 'cue' }) },
  ]),
  ...SFX_FLAVOURS.flatMap((f) => f.list.map((x) => sfxItem(f.key, x))),
];
