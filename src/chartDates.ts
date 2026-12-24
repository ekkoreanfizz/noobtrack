const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « 9 déc. » (day and month, no year). */
export const dayMonth = (iso: string): string => `${Number(iso.slice(8, 10))}\u00a0${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
/** « 1er décembre » (month in full, no year). */
export const dayFr = (iso: string): string => `${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))}\u00a0${MONTHS_LONG[Number(iso.slice(5, 7)) - 1]}`;
/** « déc. 26 » (month and the year's two last digits). */
export const monthYear = (iso: string): string => `${MONTHS[Number(iso.slice(5, 7)) - 1]}\u00a0${iso.slice(2, 4)}`;

/**
 * Labels under a curve from `first` to `last`: the day when it covers 3 months or less (otherwise
 * every label of a short history reads the same month), the month and year beyond.
 */
export function axisDate(first: string, last: string): (iso: string) => string {
  const days = (Date.parse(last) - Date.parse(first)) / 86400000;
  return Number.isFinite(days) && days <= 92 ? dayMonth : monthYear;
}

/**
 * Words for the period of a curve: when the history starts after the period's start (« 1 an » with
 * 3 weeks recorded), the real start date, so the figure next to it is not read as a year's change.
 */
export function periodWords(words: string, wanted: string | null, start: string): string {
  return !start || (wanted !== null && start <= wanted) ? words : `depuis le ${dayMonth(start)}`;
}

/**
 * Dates to label under a curve longer than 3 months: the first point of each month, every 2nd, 3rd… month so
 * there are at most `max` (left to recharts, a month could show twice). Undefined for a short curve.
 */
export function monthTicks(dates: string[], max = 8): string[] | undefined {
  if (dates.length < 2 || axisDate(dates[0], dates[dates.length - 1]) === dayMonth) return undefined;
  const firsts = dates.filter((d, i) => i > 0 && d.slice(0, 7) !== dates[i - 1].slice(0, 7));
  const step = Math.ceil(firsts.length / max) || 1;
  return firsts.filter((_, i) => i % step === 0);
}

/** Periods of the bands' curves. */
export type CurvePeriod = '1w' | '1m' | '6m' | '1y' | 'all';

/** First day a period is fully covered by a history starting on `first` (« 1 mois » from the 9th of December: the 9th of January). */
export function opensOn(period: CurvePeriod, first: string): string {
  if (period === 'all') return first;
  const d = new Date(`${first}T12:00:00Z`), day = d.getUTCDate();
  if (period === '1w') { d.setUTCDate(day + 7); return d.toISOString().slice(0, 10); }
  d.setUTCMonth(d.getUTCMonth() + { '1m': 1, '6m': 6, '1y': 12 }[period]);
  // 31 January + 1 month: the last day of February, not the 3rd of March.
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

/** The period asked, or « Tout » while the history is shorter than it. */
export const openPeriod = (period: CurvePeriod, first: string, last: string): CurvePeriod => (first && opensOn(period, first) > last ? 'all' : period);

/** A recorded day as a number, for an axis where the days sit at their real distance (two recorded days can be a week apart). */
export const dayMs = (iso: string): number => Date.parse(`${iso}T12:00:00Z`);
export const msDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * Props of the time axis of a curve whose rows have `t: dayMs(date)`: the days at their real distance, and evenly
 * spaced labels (whole days up to 3 months, the first of a month beyond).
 */
export function timeAxis(first: string, last: string, max = 6) {
  const a = dayMs(first), b = dayMs(last), days = Math.round((b - a) / 864e5), label = axisDate(first, last);
  const ticks: number[] = [];
  if (label === dayMonth) {
    const step = Math.max(1, Math.ceil(days / max));
    for (let n = days; n >= 0; n -= step) ticks.unshift(b - n * 864e5);
    ticks.sort((x, y) => x - y);
  } else {
    const months: number[] = [], d = new Date(a);
    for (d.setUTCDate(1), d.setUTCMonth(d.getUTCMonth() + 1); d.getTime() <= b; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.getTime());
    const step = Math.ceil(months.length / 8) || 1;
    ticks.push(...months.filter((_, i) => i % step === 0));
  }
  return { dataKey: 't', type: 'number' as const, scale: 'time' as const, domain: [a, b] as [number, number], ticks, tickFormatter: (t: number) => label(msDay(t)) };
}
