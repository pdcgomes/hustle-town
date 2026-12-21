import type { Song } from '../seq';

export interface Direction {
  key: 'A' | 'B' | 'C' | 'D';
  name: string;
  blurb: string;
  spec: string;
  theme: Song;
  sting: Song;
  jingle: Song;
}

/** A per-bar drum row that only plays in the listed bars. */
export function bars(n: number, at: number[], row: string): string[] {
  return Array.from({ length: n }, (_, i) => (at.includes(i) ? row : ''));
}
