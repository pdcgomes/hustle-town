// Feedback-mode hooks (docs/design/feedback-mode.md). The comment UI itself is not built yet.
/** Walk up from the element under (x, y) and return the `data-ref` chain, outermost first. */
export function refChainOf(el: Element | null): string[] {
  const chain: string[] = [];
  for (let n: Element | null = el; n; n = n.parentElement) {
    const r = n.getAttribute('data-ref');
    if (r) chain.unshift(r);
  }
  return chain;
}

export function hitTest(x: number, y: number): string[] {
  const el = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
  return refChainOf(el);
}

export const refPath = (chain: string[]): string => chain.join(' > ');

export const BUILD_ID: string = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
