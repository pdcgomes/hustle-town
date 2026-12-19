// Room codes and join links. Alphabet/clean/link helpers follow Alfama Fighter's `net/code.ts`; five characters here.
import { CODE_ALPHABET, CODE_RE } from './protocol';

export const CODE_LENGTH = 5;
export function newCode(rand: (n: number) => Uint32Array | number[]): string {
  const bytes = Array.from(rand(CODE_LENGTH));
  return bytes.map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}
export const isCode = (s: string): boolean => CODE_RE.test(s);
/** What was typed or pasted, as far as it can be a code. */
export const cleanCode = (s: string): string => [...s.toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join('').slice(0, CODE_LENGTH);
/** `…/#/r/CODE` (works on a static host; the Worker's `/r/CODE` redirects here). */
export const joinLink = (origin: string, code: string): string => `${origin.replace(/\/+$/, '')}/#/r/${code}`;
/** The code in a link's hash or path (`#/r/CODE`, `/r/CODE`, `?join=CODE`), if any. */
export function codeFromLocation(hash: string, pathname = '', search = ''): string | null {
  const m = /\/r\/([A-Za-z0-9]{5})\b/.exec(hash) ?? /\/r\/([A-Za-z0-9]{5})\b/.exec(pathname);
  const q = new URLSearchParams(search).get('join');
  const code = cleanCode(m?.[1] ?? q ?? '');
  return isCode(code) ? code : null;
}
