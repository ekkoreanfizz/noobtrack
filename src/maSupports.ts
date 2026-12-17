import type { Candle } from '@/priceStats';
import { toWeekly } from '@/chartPatterns';

/**
 * Moving averages the price has bounced on again and again (« support historique » on its MM50 monthly, MM200 weekly,
 * MM200 daily), by fixed rules on the closes: a touch = the price comes from above to within 3 % of the average (or under
 * it by at most 3 %), a bounce = it then goes back at least `rise` above it within `wait` points without closing more than
 * 3 % under it, after a stay above it. Kept from 3 bounces (5 on the daily one), at least three times as many as the breaks.
 */
export interface MaSupport { id: string; label: string; short: string; bounces: number; breaks: number; first: string; last: string; avgNow: number; gapPct: number; dates: string[]; touchNow: boolean }

/** Last close of each month. */
export function toMonthly(pts: Candle[]): Candle[] {
  const out: Candle[] = [];
  for (const p of pts) {
    const m = p.date.slice(0, 7), last = out[out.length - 1];
    if (last && last.date.slice(0, 7) === m) out[out.length - 1] = { ...p, low: last.low > 0 && p.low > 0 ? Math.min(last.low, p.low) : p.low || last.low, high: Math.max(last.high, p.high) };
    else out.push({ ...p });
  }
  return out;
}
const smaOf = (c: number[], n: number) => c.map((_, i) => (i < n - 1 ? null : c.slice(i - n + 1, i + 1).reduce((s, x) => s + x, 0) / n));

export function bounces(pts: Candle[], n: number, rise: number, wait: number, minBounces = 3, above = Math.round(wait / 2), touch = { hi: 1.03, lo: 0.97, useLow: false }): Omit<MaSupport, 'id' | 'label' | 'short'> | null {
  const c = pts.map((p) => p.close), m = smaOf(c, n);
  const dates: string[] = [];
  let breaks = 0, i = n;
  while (i < c.length) {
    const a = m[i], prev = m[i - 1];
    if (a === null || prev === null) { i++; continue; }
    const low = touch.useLow && pts[i].low > 0 ? pts[i].low : c[i];
    const wasAbove = c[i - 1] > prev * 1.03 && i > above && c.slice(i - above, i).every((x, k) => m[i - above + k] !== null && x > m[i - above + k]!), near = low <= a * touch.hi && c[i] >= a * touch.lo;
    if (!wasAbove || !near) { i++; continue; }
    let j = i + 1, ok = false, broke = false;
    for (; j < Math.min(c.length, i + 1 + wait); j++) {
      const mj = m[j]!;
      if (c[j] < mj * 0.97) { broke = true; break; }
      if (c[j] >= mj * (1 + rise)) { ok = true; break; }
    }
    if (ok) dates.push(pts[i].date); else if (broke) breaks++;
    i = Math.max(ok ? j + 1 : j, i + 1);
  }
  const avgNow = m[m.length - 1];
  if (dates.length < minBounces || dates.length < breaks * 3 || avgNow === null) return null;
  // The last point (this month, this week or today) comes to the average right now.
  const lastLow = touch.useLow && pts[pts.length - 1].low > 0 ? pts[pts.length - 1].low : c[c.length - 1];
  const touchNow = lastLow <= avgNow * touch.hi && c[c.length - 1] >= avgNow * touch.lo;
  return { bounces: dates.length, breaks, first: dates[0], last: dates[dates.length - 1], avgNow, gapPct: (c[c.length - 1] / avgNow - 1) * 100, dates, touchNow };
}

/**
 * The averages that work as a support for this title (10 years of daily closes; `monthly` = all the history in monthly
 * candles when read). On the MM50 monthly the touch is read on the month’s low (within 5 %, the close no more than 10 % under):
 * checked on Nvidia (lows at 1.05, 1.03, 0.97 times its MM50 monthly in 2014, 2019 and 2022, each followed by a strong rise).
 */
export function maSupports(daily: Candle[], monthly?: Candle[]): MaSupport[] {
  const out: MaSupport[] = [];
  const add = (id: string, label: string, short: string, r: ReturnType<typeof bounces>) => { if (r) out.push({ id, label, short, ...r }); };
  add('mm50m', 'moyenne 50 mois (MM50 mensuelle)', 'MM50 mensuelle', bounces(monthly && monthly.length > daily.length / 21 ? monthly : toMonthly(daily), 50, 0.2, 12, 3, 6, { hi: 1.05, lo: 0.9, useLow: true }));
  add('mm200w', 'moyenne 200 semaines (MM200 hebdo)', 'MM200 semaines', bounces(toWeekly(daily), 200, 0.08, 20));
  add('mm200d', 'moyenne 200 jours', 'MM200 jours', bounces(daily, 200, 0.06, 60, 5));
  return out;
}

/** The MM50 monthly at each daily date (the value of its month), null before 50 months. */
export function mm50mByDate(daily: Candle[]): Map<string, number> {
  const mo = toMonthly(daily), m = smaOf(mo.map((p) => p.close), 50), byMonth = new Map<string, number>();
  mo.forEach((p, i) => { if (m[i] !== null) byMonth.set(p.date.slice(0, 7), m[i]!); });
  const out = new Map<string, number>();
  for (const p of daily) { const v = byMonth.get(p.date.slice(0, 7)); if (v !== undefined) out.set(p.date, v); }
  return out;
}
