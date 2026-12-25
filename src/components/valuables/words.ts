import type { Valuable } from '@/types';
import { eur, fr } from '@/format';
import { currentValue, lastEstimate, paidTotal } from '@/valuables';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « mars », or « mars 2025 » in another year. */
export function priceMonth(iso: string, today = new Date()): string {
  const name = MONTHS[Number(iso.slice(5, 7)) - 1];
  return Number(iso.slice(0, 4)) === today.getFullYear() ? name : `${name} ${iso.slice(0, 4)}`;
}
export const priceDate = (v: Valuable): string => { const d = lastEstimate(v)?.date; return d ? `prix ${/^[ao]/.test(priceMonth(d)) ? 'd’' : 'de '}${priceMonth(d)}` : 'prix à indiquer'; };
export const gainPct = (v: Valuable): number | null => (v.purchasePrice > 0 ? ((currentValue(v) - paidTotal(v)) / paidTotal(v)) * 100 : null);
export const pctText = (p: number): string => `${p >= 0 ? '+' : '−'}${fr(Math.abs(p), 0)}\u00a0%`;
export const gainTone = (p: number | null): string => (p === null ? 'text-ink-faint' : p >= 0 ? 'text-gain' : 'text-accent-red');
/** Price of one, cents only when there are some. */
export const unitText = (n: number): string => eur(n, Number.isInteger(n) ? 0 : 2);
