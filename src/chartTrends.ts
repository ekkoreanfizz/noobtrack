import type { Candle } from '@/priceStats';
import { sma } from '@/priceStats';
import { pivots } from '@/chartPatterns';

/**
 * Long-term trend lines and the short / medium / long trend, by fixed rules (no AI, no advice).
 * Lines are straight on the chart: a constant step in price from one point of the series to the next.
 */
export interface TrendLine { kind: 'support' | 'resistance'; from: { date: string; close: number }; to: { date: string; close: number }; slopePct: number; touches: number; broken: boolean; at: (iso: string) => number; nowLevel: number }
export type TrendState = 'haussière' | 'baissière' | 'neutre';
export interface Trend { label: string; days: number; state: TrendState; avg: number | null; gapPct: number | null }

const t = (iso: string) => new Date(`${iso}T12:00:00Z`).getTime() / 864e5;

/**
 * Rising support: from the lowest low of the series, the line to a later low that keeps every later low above it
 * (the least steep one). Falling resistance: from the highest high, the line to a later high that keeps every
 * later high under it. Kept when it spans at least a quarter of the series and slopes the right way.
 */
export function trendLines(pts: Candle[]): TrendLine[] {
  if (pts.length < 40) return [];
  const w = pts.length > 300 ? 6 : pts.length > 150 ? 5 : 4;
  const piv = pivots(pts, w);
  const tol = pts.length > 300 ? 0.03 : 0.02;
  const last = pts[pts.length - 1];
  const out: TrendLine[] = [];
  for (const kind of ['support', 'resistance'] as const) {
    const sup = kind === 'support';
    const ext = piv.filter((p) => p.kind === (sup ? 'low' : 'high')).map((p) => p.i);
    if (ext.length < 2) continue;
    const a = ext.reduce((b, i) => ((sup ? pts[i].close < pts[b].close : pts[i].close > pts[b].close) ? i : b), ext[0]);
    // Anchored far enough from the start point: a line drawn between two neighbours says nothing about the long term.
    const later = ext.filter((i) => i - a >= Math.max(w * 3, pts.length / 4));
    if (!later.length) continue;
    const slopeTo = (i: number) => (pts[i].close - pts[a].close) / (i - a);
    // The least steep line for a support (lowest slope keeps all later lows above), the highest one for a resistance.
    const b = later.reduce((best, i) => ((sup ? slopeTo(i) < slopeTo(best) : slopeTo(i) > slopeTo(best)) ? i : best), later[0]);
    const k = slopeTo(b);
    if (sup ? k <= 0 : k >= 0) continue;
    const index = new Map(pts.map((p, i) => [p.date, i]));
    const at = (iso: string) => pts[a].close + k * ((index.get(iso) ?? pts.length - 1) - a);
    const touches = ext.filter((i) => i >= a && Math.abs(pts[i].close / at(pts[i].date) - 1) <= tol).length;
    const nowLevel = at(last.date);
    const years = (t(last.date) - t(pts[a].date)) / 365.25;
    out.push({
      kind, from: { date: pts[a].date, close: pts[a].close }, to: { date: pts[b].date, close: pts[b].close },
      slopePct: nowLevel > 0 ? ((nowLevel / pts[a].close) ** (1 / years) - 1) * 100 : -100, touches, broken: sup ? last.close < nowLevel * (1 - tol) : last.close > nowLevel * (1 + tol), at, nowLevel,
    });
  }
  return out;
}

/** Short (20 days), medium (50) and long (200) trend: price above a rising average = up, under a falling one = down. */
export function trends(daily: Candle[]): Trend[] {
  const last = daily[daily.length - 1]?.close ?? null;
  return ([['Court terme', 20], ['Moyen terme', 50], ['Long terme', 200]] as const).map(([label, n]) => {
    const m = sma(daily, n);
    const now = m[m.length - 1] ?? null;
    const before = m[m.length - 1 - Math.max(5, Math.round(n / 4))] ?? null;
    if (now === null || before === null || last === null) return { label, days: n, state: 'neutre', avg: now, gapPct: null };
    const up = last > now && now > before, down = last < now && now < before;
    return { label, days: n, state: up ? 'haussière' : down ? 'baissière' : 'neutre', avg: now, gapPct: (last / now - 1) * 100 };
  });
}
