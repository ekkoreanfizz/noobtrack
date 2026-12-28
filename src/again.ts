/** After a reading that failed, the screen that is still open tries again by itself, less and less often, then stops. */
const AGAIN = [5e3, 15e3, 30e3, 60e3];
/** Time to wait after the n-th failure (from 0), null when it stops. */
export const nextTry = (n: number): number | null => AGAIN[n] ?? null;
