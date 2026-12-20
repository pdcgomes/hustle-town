// Speech-bubble text: wrap to a pixel width, then page into groups of N lines. Pure, so tests can drive it with a fake measure.
export type Measure = (s: string) => number;

export function wrapLines(text: string, maxW: number, measure: Measure): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (measure(next) <= maxW || !cur) {
      // a single over-long word is split by characters so nothing is cut
      if (!cur && measure(word) > maxW) {
        let chunk = '';
        for (const ch of word) { if (chunk && measure(chunk + ch) > maxW) { out.push(chunk); chunk = ch; } else chunk += ch; }
        cur = chunk;
      } else cur = next;
    } else { out.push(cur); cur = word; }
  }
  if (cur) out.push(cur);
  return out;
}

/** Pages of at most `perPage` lines each. Empty text gives one empty page. */
export function paginate(lines: string[], perPage = 3): string[][] {
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  return pages.length ? pages : [[]];
}

export const pagesFor = (text: string, maxW: number, measure: Measure, perPage = 3): string[][] => paginate(wrapLines(text, maxW, measure), perPage);
