import { usePortraitPhone } from './hooks';

/** Shown under the board when a phone is held upright: the board is landscape, so turning the phone makes it much bigger. */
export function RotateHint() {
  if (!usePortraitPhone()) return null;
  return (
    <div className="rotate-hint" data-ref="hint:rotate" role="note">
      <span className="rotate-icon" aria-hidden="true">⟳</span> Turn your phone sideways for a bigger board
    </div>
  );
}
