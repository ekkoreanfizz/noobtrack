import type { Candle } from '@/priceStats';

export type Zone = 'europe' | 'us';

/** Monday of the week of this day (ISO dates). */
export function mondayOf(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
}

/** Change in % since Monday: the last close against the last close before the Monday of its week (Friday's, usually). */
export function changeSinceMonday(pts: Candle[]): { pct: number; from: string; to: string; monday: string } | null {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const monday = mondayOf(last.date);
  let i = pts.length - 1;
  while (i > 0 && pts[i].date >= monday) i--;
  if (pts[i].date >= monday) return null;
  return { pct: (last.close / pts[i].close - 1) * 100, from: pts[i].date, to: last.date, monday };
}
