/** No import here: also read by the evening check of the .exe (server/evening.ts). */
interface AlertLike { v: number; up: boolean; d: string }
interface DayLike { date: string; close: number; high: number; low: number }

/** The day an alert was reached (its own day aside: only its close counts then), null while it waits. */
export function reachedOn(a: AlertLike, daily: DayLike[]): string | null {
  return daily.find((p) => p.date >= a.d && (a.up ? (p.date > a.d ? p.high : p.close) >= a.v : (p.date > a.d ? p.low : p.close) <= a.v))?.date ?? null;
}
