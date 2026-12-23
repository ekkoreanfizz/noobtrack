const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « 9 déc. » (day and month, no year). */
export const dayMonth = (iso: string): string => `${Number(iso.slice(8, 10))}\u00a0${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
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
export type CurvePeriod = '1m' | '6m' | '1y' | 'all';

/** First day a period is fully covered by a history starting on `first` (« 1 mois » from the 9th of December: the 9th of January). */
export function opensOn(period: CurvePeriod, first: string): string {
  if (period === 'all') return first;
  const d = new Date(`${first}T12:00:00Z`), day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + { '1m': 1, '6m': 6, '1y': 12 }[period]);
  // 31 January + 1 month: the last day of February, not the 3rd of March.
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

/** The period asked, or « Tout » while the history is shorter than it. */
export const openPeriod = (period: CurvePeriod, first: string, last: string): CurvePeriod => (first && opensOn(period, first) > last ? 'all' : period);
