import type { Row, Zone } from '@/titleChart/types';
import { lastHigh, lastTops } from '@/titleChart/zones';

/** Gold and silver, read like a fund. */
const METALS = new Set(['GC=F', 'SI=F']);
export const readsAsFund = (symbol: string, fund?: boolean) => !!fund || METALS.has(symbol);
/** A low counts when it is the lowest of the three weeks on each side. */
const SIDE = 3;

/**
 * The supports of an index fund, of gold and of silver: their last weekly lows that no week has closed below since, the
 * closest to the price first. From the wick to the body, 1.5 to 5 % thick. They fall less than a share and come back
 * less far: the zones of the months, made for shares, are left much too low.
 */
export function weeklyLows(w: Row[], now: number, max: number): Zone[] {
  const out: Zone[] = []; let held = Infinity;
  for (let i = w.length - 1; i >= SIDE; i--) {
    const [date, open, , lo, close] = w[i];
    if (i < w.length - SIDE && lo <= held && lo < now && w.slice(i - SIDE, i + SIDE + 1).every((x) => x[3] >= lo)) out.push({ lo, hi: Math.min(Math.max(open, close, lo * 1.015), lo * 1.05), id: `e${date}`, src: 'c' });
    held = Math.min(held, close);
  }
  const kept: Zone[] = [];
  for (const z of out.sort((a, b) => b.hi - a.hi)) if (kept.length < max && kept.every((k) => z.hi < k.lo)) kept.push(z);
  return kept;
}

/** The zones of a fund: what stops the price above, and its weekly lows, `max` of them and never more than `all` zones. */
export function fundZones(w: Row[], m: Row[], now: number, max: number, all: number): Zone[] {
  const lows = weeklyLows(w, now, max), tops: Zone[] = [];
  for (const z of [lastTops(m, now), lastHigh(m, now)]) if (z && [...lows, ...tops].every((h) => z.lo > h.hi || z.hi < h.lo)) tops.push(z);
  return [...lows.slice(0, all - tops.length), ...tops];
}
