import type { Row, Zone } from '@/titleChart/types';

/** Months read, and how far apart two turns are. */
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

/** The old floors a month closed below since: at least two lows at the same prices, now over the price. */
function floors(p: Row[], now: number): Zone[] {
  const n = p.length, out: Zone[] = [];
  const lows = p.flatMap((x, i) => (i >= LOW && i < n - LOW && p.slice(i - LOW, i + LOW + 1).every((y) => y[3] >= x[3]) ? [i] : []));
  for (const i of [...lows].reverse()) {
    const lo = p[i][3], hi = lo * 1.05, after = p.slice(i + 1), out0 = after.findIndex((x) => x[4] < lo * 0.97), z: Zone = { lo, hi, id: `q${p[i][0].slice(0, 7)}`, src: 'c' };
    if (lo <= now || out0 < 0 || Math.max(...after.slice(0, out0 + 1).map((x) => x[2])) < lo * 1.15) continue;
    if (lows.some((k) => k !== i && Math.abs(k - i) > 2 && p[k][3] >= lo * 0.98 && p[k][3] <= hi) && free(out, APART)(z)) out.push(z);
  }
  return out;
}

/**
 * What the price will meet on its way back up after a big fall: its old tops and its broken floors. « Facile »: the two
 * closest and the highest top; « Complet »: up to five. A mark to read the chart, not a proof.
 */
export function ceilings(m: Row[], now: number, taken: Zone[], all: boolean): Zone[] {
  const p = m.slice(-LOOK), high = tops(p, now), known = taken.filter((z) => z.hi >= now), ok = free(taken);
  const l = [...high, ...floors(p, now).filter(free(high, APART))].filter(ok).sort((a, b) => a.lo - b.lo), peak = [...high].sort((a, b) => b.hi - a.hi)[0];
  const room = Math.max((all ? 5 : 3) - known.length, 0);
  if (l.length <= room) return l;
  return peak && l.includes(peak) && room ? [...l.filter((z) => z !== peak).slice(0, room - 1), peak] : l.slice(0, room);
}
