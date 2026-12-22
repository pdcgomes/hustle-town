import type { ReactNode } from 'react';
import { useView } from '../view';
import { uiArt } from './art';

/** Chip Shimmer has a comment: his face and a cream speech bubble; a plain quote in text mode. */
export function ChipSays({ dataRef, to, children }: { dataRef: string; to?: string | undefined; children: ReactNode }) {
  const who = to ? `Chip, to ${to}:` : 'Chip:';
  if (useView().text) return <p className="bark" data-ref={dataRef}><b>{who}</b> {children}</p>;
  return <div className="chipsays" data-ref={dataRef}><img src={uiArt('scene/chip')} alt="" draggable={false} /><p><b>{who}</b> {children}</p></div>;
}
