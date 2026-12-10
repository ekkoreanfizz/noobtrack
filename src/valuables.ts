import type { AppState, Valuable, ValuableCategory } from '@/types';

export const VALUABLE_CATEGORIES: ValuableCategory[] = ['Collection', 'Montre', 'Or / métal physique', 'Véhicule', 'Art', 'Autre'];

/** An estimate older than this is shown in orange, as a reminder to update it. */
export const STALE_DAYS = 183;

export const lastEstimate = (v: Valuable) => v.estimates[v.estimates.length - 1];
export const qty = (v: Valuable) => (v.quantity && v.quantity > 0 ? v.quantity : 1);
/** Value of one item. */
export const unitValue = (v: Valuable) => lastEstimate(v)?.value ?? 0;
/** Value of the whole line (one item × quantity). */
export const currentValue = (v: Valuable) => unitValue(v) * qty(v);
/** Total paid for the line. */
export const paidTotal = (v: Valuable) => (v.purchasePrice || 0) * qty(v);
export const isStale = (v: Valuable, today = new Date()) => {
  const d = lastEstimate(v)?.date;
  return !!d && (today.getTime() - new Date(`${d}T12:00:00`).getTime()) / 86400000 > STALE_DAYS;
};

/** Total estimated value and total paid (objects with no price paid count for 0). */
export function valuablesTotals(state: Pick<AppState, 'valuables'>) {
  const list = state.valuables ?? [];
  const value = list.reduce((s, v) => s + currentValue(v), 0);
  const paid = list.reduce((s, v) => s + paidTotal(v), 0);
  // Gain only over the objects whose price is known.
  const known = list.filter((v) => v.purchasePrice > 0);
  const gain = known.reduce((s, v) => s + currentValue(v) - paidTotal(v), 0);
  const gainBase = known.reduce((s, v) => s + paidTotal(v), 0);
  return { value, paid, gain, gainPct: gainBase > 0 ? (gain / gainBase) * 100 : null, count: list.length, items: list.reduce((s, v) => s + qty(v), 0) };
}

/** Adds an estimate (replaces the one of the same day). */
export function withEstimate(v: Valuable, date: string, value: number): Valuable {
  const others = v.estimates.filter((e) => e.date !== date);
  return { ...v, estimates: [...others, { date, value }].sort((a, b) => a.date.localeCompare(b.date)) };
}
