import type { Row, Zone } from '@/titleChart/types';

/** Months read; how far from any higher top (months) or lower low (weeks) a turn stands. */
const LOOK = 300, TOP = 6, LOW = 3;
/** Closer than 3 %, two ceilings are one. */
const APART = 1.03;
const free = (l: Zone[], k = 1) => (z: Zone) => l.every((h) => z.lo > h.hi * k || z.hi * k < h.lo);

/** The old big tops over the price: nothing higher six months around, then left by 15 % or more. From the body to the wick, or hung from the body when other tops stopped just under it. Two at the same prices: the one that stood the longest. */
function tops(p: Row[], now: number): Zone[] {
  const n = p.length, found: { z: Zone; stood: number }[] = [];
  for (let i = n - 3; i > TOP; i--) {
    const wick = p[i][2];
    if (p.slice(i - TOP, i + TOP + 1).some((x) => x[2] > wick) || Math.min(...p.slice(i + 1, i + 37).map((x) => x[3])) > wick * 0.85) continue;
    const body = Math.max(...p.slice(i - 1, i + 2).map((x) => Math.max(x[1], x[4])));
    const shelf = p.filter((x, k) => Math.abs(k - i) > 2 && Math.abs(k - i) < 61 && x[2] >= body * 0.93 && x[2] <= wick && x[2] >= (p[k - 1]?.[2] ?? 0) && x[2] >= (p[k + 1]?.[2] ?? 0)).length > 1;
    const lo = shelf ? body * 0.93 : Math.max(Math.min(body, wick * 0.97), wick * 0.93), z: Zone = { lo, hi: shelf ? body : wick, id: `p${p[i][0].slice(0, 7)}`, src: 'c' };
    const after = p.findIndex((x, k) => k > i && x[2] > wick), before = p.slice(0, i).reduce((q, x, k) => (x[2] > wick ? k : q), -99);
    if (lo > now) found.push({ z, stood: Math.min(i - before, after < 0 ? 99 : after - i) });
  }
  const out: Zone[] = [];
  for (const { z } of found.sort((a, b) => b.stood - a.stood)) if (free(out, APART)(z)) out.push(z);
  return out;
}

/** A floor holds the lows this close to each other, and counts from this many rebounds on. */
const WIDE = 1.08, REBOUNDS = 3;
/** `up`: how far the price went from it, all its rebounds together. */
type Floor = Zone & { held: number; up: number };
/**
 * The old floors the price fell through, now 5 % or more over it, the ones it bounced from the most first. A rebound: the lowest of the three weeks on
 * each side, then 5 % more within two months. From the lowest to the highest of these lows.
 */
export function brokenFloors(w: Row[], now: number): Floor[] {
  const n = w.length, turns = w.flatMap((x, i) => (i >= LOW && i < n - LOW && x[3] > now * 1.05 && w.slice(i - LOW, i + LOW + 1).every((y) => y[3] >= x[3]) && Math.max(...w.slice(i, i + 9).map((y) => y[2])) >= x[3] * 1.05 ? [{ i, v: x[3], up: Math.max(...w.slice(i, i + 9).map((y) => y[2])) / x[3] - 1 }] : []));
  const all = turns.map(({ i, v }): Floor => {
    const on = turns.filter((t) => t.v >= v && t.v <= v * WIDE);
    return { lo: v, hi: Math.max(...on.map((t) => t.v), v * 1.03), id: `q${w[i][0].slice(0, 7)}`, src: 'c', turns: on.map((t) => ({ date: w[t.i][0], price: t.v })), held: on.length, up: on.reduce((q, t) => q + t.up, 0) };
  }), out: Floor[] = [];
  for (const z of all.filter((z) => z.held >= REBOUNDS).sort((a, b) => b.up - a.up)) if (free(out, APART)(z)) out.push(z);
  return out;
}

/**
 * What the price will meet on its way back up after a big fall. « Facile »: the closest, the old floor with the most
 * rebounds (three at least) and the highest top, the far target; « Complet »: up to five. A mark to read the chart, not a proof.
 */
export function ceilings(m: Row[], w: Row[], now: number, taken: Zone[], all: boolean): Zone[] {
  const clear = free(taken), low = brokenFloors(w, now).filter(clear), high = tops(m.slice(-LOOK), now).filter(clear).filter(free(low));
  const room = Math.max((all ? 5 : 3) - taken.filter((z) => z.hi >= now).length, 0), near = [...low, ...high].sort((a, b) => a.lo - b.lo);
  const peak = [...high].sort((a, b) => b.hi - a.hi)[0], first = [low[0], peak, ...near].filter((z): z is Floor => !!z);
  return [...new Set(first)].slice(0, room).map(({ lo, hi, id, src, turns }) => ({ lo, hi, id, src, ...(turns ? { turns } : {}) }));
}
