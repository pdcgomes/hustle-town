import { createContext, useContext } from 'react';
import type { ReactNode, ButtonHTMLAttributes } from 'react';
import type { Mode } from './text';
import { useView } from './view';
import { SHIFT_MAX } from './planning';

export const ModeCtx = createContext<Mode>('spicy');
export const useMode = (): Mode => useContext(ModeCtx);

interface BtnProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'ref'> {
  dataRef: string; kind?: 'primary' | 'ghost' | 'danger' | 'chip'; wide?: boolean;
}
export function Btn({ dataRef, kind = 'ghost', wide, className, type = 'button', ...rest }: BtnProps) {
  return <button type={type} data-ref={dataRef} className={`btn ${kind}${wide ? ' wide' : ''}${className ? ' ' + className : ''}`} {...rest} />;
}

export function Panel({ dataRef, title, aside, children, className }: { dataRef: string; title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section data-ref={dataRef} className={`panel${className ? ' ' + className : ''}`}>
      {(title || aside) && <header className="panel-h"><h2>{title}</h2>{aside && <div className="aside">{aside}</div>}</header>}
      {children}
    </section>
  );
}

export function Bar({ value, max, tone }: { value: number; max: number; tone?: 'warn' }) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((value * 100) / max)));
  return <div className={`bar${tone ? ' ' + tone : ''}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>;
}

/** How many life goals someone has met. How many is public; which ones is not. */
export function GoalPips({ met, of }: { met: number; of: number }) {
  return <span className="goalpips" role="img" aria-label={`${met} of ${of} goals met`} data-ref={`pips:${met}/${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < met ? 'on' : ''} />)}</span>;
}

export function Seg<T extends string>({ dataRef, value, options, onChange }: { dataRef: string; value: T; options: { v: T; label: string; disabled?: boolean }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group" data-ref={dataRef}>
      {options.map((o) => (
        <button key={o.v} type="button" data-ref={`option:${o.v}`} aria-pressed={o.v === value} className={o.v === value ? 'on' : ''} disabled={o.disabled} onClick={() => onChange(o.v)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Dialog({ dataRef, title, children }: { dataRef: string; title: string; children: ReactNode }) {
  return (
    <div className={`scrim${useView().text ? '' : ' px'}`} data-ref={`dialog:${dataRef}`}>
      <div className="dialog" role="dialog" aria-label={title}><h2>{title}</h2>{children}</div>
    </div>
  );
}

/** Lets the board's menu reach the app-level controls (spicy/mild, new game, online) that live in the header of the text screens. */
export interface MenuApi { setMode?: (m: Mode) => void; actions: { ref: string; icon: string; label: string; run: () => void }[] }
export const MenuCtx = createContext<MenuApi>({ actions: [] });

/** Two to five of the same shift or module in one tap; what doesn't fit in the week is off. The row itself adds one. */
export function ShiftTimes({ most, dataRef, onPick, what = 'shifts' }: { most: number; dataRef: string; what?: 'shifts' | 'modules'; onPick: (n: number) => void }) {
  return (
    <span className="times" role="group" aria-label={`Several ${what} at once`}>
      {Array.from({ length: SHIFT_MAX - 1 }, (_, i) => i + 2).map((n) => (
        <button key={n} type="button" data-ref={`${dataRef} times:${n}`} aria-label={what === 'shifts' ? `Work ${n} shifts` : `Take ${n} modules`} disabled={n > most} onClick={() => onPick(n)}>×{n}</button>
      ))}
    </span>
  );
}
