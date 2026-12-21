import { useState } from 'react';
import { usePortraitPhone } from './hooks';

const KEY = 'hustle.rotateHint';
const dismissed = (): boolean => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } };

/** A small, dismissible nudge on a phone held upright: the board is landscape, so turning the phone makes it bigger. */
export function RotateHint() {
  const portrait = usePortraitPhone();
  const [off, setOff] = useState(dismissed);
  if (!portrait || off) return null;
  const close = () => { setOff(true); try { localStorage.setItem(KEY, 'off'); } catch { /* private mode */ } };
  return (
    <div className="rotate-hint" data-ref="hint:rotate" role="note">
      <span className="rotate-icon" aria-hidden="true">⟳</span> Sideways = bigger board
      <button type="button" className="rotate-x" data-ref="button:dismiss-hint" aria-label="Hide this tip" onClick={close}>✕</button>
    </div>
  );
}
