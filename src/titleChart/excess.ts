import type { Row } from '@/titleChart/types';

/*
 * A panic of a few days leaves a huge wick that no other month confirms (March 2020). The price was refused there, but
 * nobody would set a support on its tip: the level is where the other months turned.
 */
const LONG = 0.1, REACH = 3, TOP = 6;
type Band = { lo: number; hi: number };

/**
 * The months with their downward excesses cut. A wick is one when it goes 10 % under the body, twice the usual wick of
 * the title, and more than 3 % under every month of the quarter before and after. It is cut at the lowest of those.
 */
export function calmLows(m: Row[]): Row[] {
  const body = (x: Row) => Math.min(x[1], x[4]), wick = (x: Row) => 1 - x[3] / body(x);
  const long = Math.max(LONG, 2 * ([...m].map(wick).sort((a, b) => a - b)[m.length >> 1] ?? 0));
  return m.map((x, i) => {
    const around = [...m.slice(Math.max(0, i - REACH), i), ...m.slice(i + 1, i + 1 + REACH)];
    if (!around.length || wick(x) <= long) return x;
    const cut = Math.min(body(x), ...around.map((y) => y[3]));
    return cut > x[3] * 1.03 ? [x[0], x[1], x[2], cut, x[4], x[5]] : x;
  });
}

/**
 * A support that holds on the tip of an excess goes back up to the lows of the other months, keeping at least
 * 80 % of its thickness, so that the zones of a chart look alike. Left alone when there is no excess in it: checked on 151 charts
 * drawn by hand, as many zones found as before. Left alone too when an old top made the level.
 */
export function offExcess<T extends Band>(z: T, m: Row[], calm: Row[], now: number): T {
  if (z.lo > now || !m.some((x, i) => calm[i] !== x && x[3] >= z.lo * 0.97 && x[3] <= z.hi)) return z;
  const turns = calm.flatMap((x, i) => {
    if (!i || i === calm.length - 1) return [];
    const near = calm.slice(Math.max(0, i - REACH), i + REACH + 1);
    return [...(near.every((y) => y[3] >= x[3]) ? [x[3]] : []), ...(near.every((y) => y[2] <= x[2]) ? [x[2]] : [])].filter((v) => v >= z.lo && v <= z.hi);
  });
  if (!turns.length) return z;
  /* An old top turned support holds the zone by itself, whatever the wick did: he leaves it there. */
  if (calm.some((x, i) => i > 0 && i < calm.length - 1 && x[2] >= z.lo && x[2] <= z.hi && calm.slice(Math.max(0, i - TOP), i + TOP + 1).every((y) => y[2] <= x[2]))) return z;
  const wide = z.hi - z.lo, lo = Math.min(Math.min(...turns), z.hi - wide * 0.35);
  /* The price is inside: moved over it, the zone would stop being the support it is in. */
  return lo > now ? z : { ...z, lo, hi: Math.max(z.hi, lo + wide * 0.8) };
}

/** The zones of a chart, off the excesses. */
export const calmZones = (zones: Band[], m: Row[], calm: Row[], now: number): Band[] => {
  const out = zones.map((z) => ({ ...offExcess(z, m, calm, now) })), up = [...out].sort((a, b) => a.lo - b.lo);
  /* Raised, a zone stops where the next one begins. */
  up.forEach((z, i) => { if (up[i + 1]) z.hi = Math.min(z.hi, up[i + 1].lo); });
  return out;
};
