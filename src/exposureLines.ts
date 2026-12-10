import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { breakdown, exposureOf, UNKNOWN } from '@/exposure';
import { topItems, type RepItem } from '@/components/Repartition';

import { OTHER_SECTORS } from '@/fundNames';
export { OTHER_SECTORS };

/** Lines invested in each sector or country, biggest first (an ETF counts for its share only). */
export function linesBy(positions: ComputedPosition[], holdings: Holding[], axis: 'sectors' | 'countries') {
  const m = new Map<string, Map<string, number>>();
  for (const p of positions) {
    const h = holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
    for (const [k, pct] of Object.entries(exposureOf(h)[axis])) {
      if (!m.has(k)) m.set(k, new Map());
      const e = m.get(k)!;
      e.set(p.name, (e.get(p.name) ?? 0) + (p.value * pct) / 100);
    }
  }
  return new Map([...m].map(([k, v]) => [k, [...v].map(([name, value]) => ({ name, value })).filter((l) => l.value > 0.005).sort((a, b) => b.value - a.value)]));
}

/** Every sector (no "Autres" group: there are a dozen at most), each with the lines behind it. */
export function sectorItems(positions: ComputedPosition[], holdings: Holding[]): RepItem[] {
  const lines = linesBy(positions, holdings, 'sectors');
  const all = breakdown(positions, holdings, 'sectors').filter((s) => s.value > 0.005)
    .map((s) => ({ label: s.name, value: s.value, muted: s.name === UNKNOWN || s.name === OTHER_SECTORS, lines: lines.get(s.name) }));
  // Real sectors by size, then "Autres secteurs", then "Non renseigné".
  const rank = (i: RepItem) => (i.label === UNKNOWN ? 2 : i.label === OTHER_SECTORS ? 1 : 0);
  return all.sort((a, b) => rank(a) - rank(b) || b.value - a.value);
}

/** Buckets the ETF pages don't break down ("Autres pays développés", "Europe (pays non détaillés)"…). */
export const isCountryBucket = (c: string) => /^Autres pays|non détaill/i.test(c);

/**
 * Countries: the biggest real ones, the small ones in "Autres (n)", then the buckets the ETFs
 * don't detail (grey, kept out of "Autres" so it isn't an "Autres" inside "Autres"), then "Non renseigné".
 */
export function countryItems(positions: ComputedPosition[], holdings: Holding[]): RepItem[] {
  const lines = linesBy(positions, holdings, 'countries');
  const all = breakdown(positions, holdings, 'countries').filter((s) => s.value > 0.005);
  const real = all.filter((s) => s.name !== UNKNOWN && !isCountryBucket(s.name)).map((s) => ({ label: s.name, value: s.value, lines: lines.get(s.name) }));
  const buckets = all.filter((s) => isCountryBucket(s.name)).sort((a, b) => b.value - a.value)
    .map((s) => ({ label: s.name, value: s.value, muted: true, lines: lines.get(s.name), note: 'Les ETF ne détaillent pas ces pays.' }));
  const unknown = all.filter((s) => s.name === UNKNOWN).map((s) => ({ label: s.name, value: s.value, muted: true, lines: lines.get(s.name), note: 'Lignes sans pays renseigné.' }));
  // Several such buckets (one per kind of fund) → one grey line that opens on them.
  const merged: RepItem[] = buckets.length > 1 ? [{
    label: `Pays non détaillés (${buckets.length})`, value: buckets.reduce((t, b) => t + b.value, 0), muted: true, children: buckets,
  }] : buckets;
  return topItems([...real, ...merged, ...unknown]);
}
