import { eur0, niceTicks } from '@/format';

/**
 * Scale of a curve of amounts: 3 to 5 round figures, and room above and under the curve for the names of its highest and lowest
 * points. A few euros on a large amount must not look like a slope: the height is worth at least 0,2 % of it.
 */
export function amountScale(values: number[]): { domain: [number, number]; ticks: number[]; label: (v: number) => string } {
  const low = Math.min(...values), high = Math.max(...values);
  const span = Math.max(high - low, Math.max(Math.abs(low), Math.abs(high)) * 0.002, 1), mid = (low + high) / 2;
  const domain: [number, number] = [mid - span * 0.72, mid + span * 0.72];
  const ticks = niceTicks(domain[0], domain[1], 5).filter((v) => v >= domain[0] && v <= domain[1]);
  return { domain, ticks, label: (v) => eur0(v) };
}

/** The highest and the lowest rows of a curve (the last ones when several are equal), or null when it does not move. */
export function extremes<T extends { value: number }>(rows: T[]): { high: T; low: T } | null {
  if (rows.length < 2) return null;
  const high = rows.reduce((m, r) => (r.value >= m.value ? r : m)), low = rows.reduce((m, r) => (r.value <= m.value ? r : m));
  return high.value - low.value < 1 ? null : { high, low };
}

/** Scale of bars of amounts: round figures from zero (under it when a month is negative), and the width their names need. */
export function barScale(values: number[]): { domain: [number, number]; ticks: number[]; label: (v: number) => string; width: number } {
  const ticks = niceTicks(Math.min(0, ...values), Math.max(1, ...values), 4), label = (v: number) => eur0(v);
  return { domain: [ticks[0], ticks[ticks.length - 1]], ticks, label, width: 10 + 6.6 * Math.max(...ticks.map((t) => label(t).length)) };
}
