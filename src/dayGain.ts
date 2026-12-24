import type { ComputedPosition } from '@/positions';
import { cleanName, keyOf, type DayQuote } from '@/recap';
import { plural } from '@/format';

/**
 * Change of today's session on the lines whose daily move is known (lines priced by hand have none):
 * in euros and in % of what they were worth at the previous close.
 */
export function dayGain(positions: Pick<ComputedPosition, 'ticker' | 'envelopeId' | 'value'>[], daily: Map<string, DayQuote> | null, envelopeId?: string) {
  if (!daily) return null;
  let eur = 0, start = 0, count = 0;
  for (const p of positions) {
    if (envelopeId && p.envelopeId !== envelopeId) continue;
    const d = daily.get(keyOf(p));
    if (!d || !(p.value > 0)) continue;
    const before = p.value / (1 + d.pct / 100);
    eur += p.value - before; start += before; count++;
  }
  return count ? { eur, pct: start > 0 ? (eur / start) * 100 : 0, count } : null;
}

/** Euros won or lost today by each share or fund (the same one held in two accounts is counted once). */
export function gainByName(positions: Pick<ComputedPosition, 'ticker' | 'envelopeId' | 'value' | 'name'>[], daily: Map<string, DayQuote>): { name: string; pct: number; eur: number }[] {
  const out = new Map<string, { name: string; pct: number; eur: number }>();
  for (const p of positions) {
    const d = daily.get(keyOf(p));
    if (!d || !(p.value > 0)) continue;
    const name = cleanName(p.name), eur = p.value - p.value / (1 + d.pct / 100);
    out.set(name, { name, pct: d.pct, eur: (out.get(name)?.eur ?? 0) + eur });
  }
  return [...out.values()];
}

/** Names of the lines left out of today's change (no price of the day: unlisted fund, price typed by hand, quote not found). */
export function noQuoteToday(positions: Pick<ComputedPosition, 'ticker' | 'envelopeId' | 'value' | 'name'>[], daily: Map<string, DayQuote> | null): string[] {
  return daily ? positions.filter((p) => p.value > 0 && !daily.has(keyOf(p))).map((p) => cleanName(p.name)) : [];
}

/** « 2 lignes sans cours du jour : A, B. », added to the explanations of today's change; empty when every line has one. */
export const noQuoteText = (names: string[]): string => (names.length ? ` ${plural(names.length, 'ligne')} sans cours du jour, pas comptée${names.length > 1 ? 's' : ''} : ${names.join(', ')}.` : '');
