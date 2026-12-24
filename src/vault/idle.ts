import { store } from '@/store';

const MINUTES_KEY = 'noobtrack-verrou-minutes';
export const LOCK_CHOICES = [5, 15, 30, 60, 0];
/** Minutes without touching anything before the app locks itself (0: never). */
export const lockMinutes = (): number => { const raw = store.getItem(MINUTES_KEY), v = Number(raw); return raw !== null && LOCK_CHOICES.includes(v) ? v : 15; };
export const setLockMinutes = (m: number) => store.setItem(MINUTES_KEY, String(m));

/** A video being watched moves neither mouse nor keyboard here: the player has the focus. It counts for 2 hours at most. */
const VIDEO_MS = 2 * 3600_000;
const watching = () => document.hasFocus() && document.activeElement?.tagName === 'IFRAME';

export function startIdleLock(lock: () => void) {
  let last = Date.now();
  const touch = () => { last = Date.now(); };
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(e, touch, { passive: true, capture: true });
  // Checked against the clock: back from sleep, the time away counts.
  window.setInterval(() => {
    const m = lockMinutes(), quiet = Date.now() - last;
    if (m > 0 && quiet > (watching() ? Math.max(VIDEO_MS, m * 60_000) : m * 60_000)) lock();
  }, 10_000);
}
