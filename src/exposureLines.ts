import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { breakdown, exposureOf, isFund, UNKNOWN } from '@/exposure';
import { topItems, type RepItem } from '@/components/Repartition';
import { isCommodity } from '@/allocation';

import { OTHER_COUNTRIES, OTHER_SECTORS } from '@/fundNames';
export { OTHER_SECTORS };

/** Positions that have sectors and countries: all but gold and commodities (set apart, like cash). */
export function exposurePositions(positions: ComputedPosition[], holdings: Holding[]) {
  const holdingOf = (p: ComputedPosition) => holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
  const kept = positions.filter((p) => !isCommodity(holdingOf(p), p.name));
  const apart = positions.reduce((t, p) => t + p.value, 0) - kept.reduce((t, p) => t + p.value, 0);
  return { kept, total: kept.reduce((t, p) => t + p.value, 0), apart };
}
/** "(hors liquidités)" or "(hors liquidités, or et matières premières)" for the subtitles. */
export const outside = (apart: number) => (apart > 0.005 ? 'hors liquidités, or et matières premières' : 'hors liquidités');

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

/** Inside "Non détaillé par les fonds", the buckets read without their repeated "Autres pays". */
const BUCKET_SHORT: Record<string, string> = {
  'Autres pays développés': 'Pays développés', 'Autres pays émergents': 'Pays émergents',
  [OTHER_COUNTRIES]: 'Sans précision', 'Europe (pays non détaillés)': 'Europe',
};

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
  // "Autres pays" and "Autres pays (non détaillés)" say the same thing: one line.
  const bucketName = (n: string) => (n === 'Autres pays' ? OTHER_COUNTRIES : n);
  const bucketMap = new Map<string, { value: number; lines: Map<string, number> }>();
  for (const s of all.filter((x) => isCountryBucket(x.name))) {
    const k = bucketName(s.name);
    const e = bucketMap.get(k) ?? { value: 0, lines: new Map() };
    e.value += s.value;
    for (const l of lines.get(s.name) ?? []) e.lines.set(l.name, (e.lines.get(l.name) ?? 0) + l.value);
    bucketMap.set(k, e);
  }
  const buckets: RepItem[] = [...bucketMap].sort((a, b) => b[1].value - a[1].value).map(([label, e]) => ({
    label, short: BUCKET_SHORT[label], value: e.value, muted: true, note: 'Les fonds ne détaillent pas ces pays.',
    lines: [...e.lines].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
  }));
  const unknown = all.filter((s) => s.name === UNKNOWN).map((s) => ({ label: s.name, value: s.value, muted: true, lines: lines.get(s.name), note: 'Lignes sans pays renseigné.' }));
  // Several such buckets (one per kind of fund) → one grey line "Non détaillé" (pays que les fonds ne détaillent pas) that opens on them.
  const merged: RepItem[] = buckets.length > 1 ? [{
    label: 'Non détaillé', value: buckets.reduce((t, b) => t + b.value, 0), muted: true, children: buckets,
  }] : buckets.map((b) => ({ ...b, short: 'Non détaillé', note: `${BUCKET_SHORT[b.label] ?? b.label} : les fonds ne détaillent pas ces pays.` }));
  return topItems([...real, ...merged, ...unknown]);
}

/** Which lines the sectors and countries are shown for: all, the ETF and funds, or the shares held directly. */
export type LineKind = 'all' | 'etf' | 'stock';
/** Same split as the filter above the lines: a fund (ETF, fund, tracker…) or not. */
export const lineKind = (h: Pick<Holding, 'type'> | undefined): Exclude<LineKind, 'all'> => (isFund(h) ? 'etf' : 'stock');
/** The parts of an account's bar: like `lineKind`, with the SCPI on their own. */
export const mixKind = (h: Pick<Holding, 'type'> | undefined): 'stock' | 'etf' | 'scpi' => (h?.type === 'SCPI' ? 'scpi' : lineKind(h));
export const LINE_KIND_LABEL: Record<LineKind, string> = { all: 'toutes les lignes', etf: 'les ETF et fonds', stock: 'les actions (hors ETF et fonds)' };
