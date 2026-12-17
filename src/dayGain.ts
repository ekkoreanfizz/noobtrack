import type { ComputedPosition } from '@/positions';
import { keyOf, type DayQuote } from '@/recap';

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
