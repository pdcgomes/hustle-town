// The per-address room-creation limit, as a pure function (the Limiter Durable Object keeps the window).
export interface Window { at: number; n: number }

/** Count one more creation in the window that started at `w.at`; a window older than `windowMs` starts afresh. */
export function windowHit(w: Window | null, now: number, limit: number, windowMs: number): { ok: boolean; window: Window; retryMs: number } {
  const cur = w && now - w.at < windowMs ? w : { at: now, n: 0 };
  if (cur.n >= limit) return { ok: false, window: cur, retryMs: cur.at + windowMs - now };
  return { ok: true, window: { at: cur.at, n: cur.n + 1 }, retryMs: 0 };
}
