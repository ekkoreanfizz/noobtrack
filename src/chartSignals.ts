import type { Candle } from '@/priceStats';
import { pivots, type Level } from '@/chartPatterns';
import { rsi10 } from '@/chartPatterns';

/**
 * Signals read on the closes, by fixed rules (no AI, no advice): divergence between the price and the RSI 10 days,
 * the pull-back on a zone just broken, and the gaps between two sessions not yet filled.
 */
export interface Pt { date: string; close: number }
export interface Divergence { bearish: boolean; p1: Pt; p2: Pt; rsi1: number; rsi2: number }
export interface PullBack { up: boolean; level: number; breakDate: string }
export interface Gap { up: boolean; date: string; lo: number; hi: number }

/**
 * Divergence: the last two highs (lows) of the closes within the last 120 sessions; the price makes a higher high
 * (lower low) but the RSI 10 days a lower one (higher one) by at least 3 points. Daily closes only.
 */
export function divergence(daily: Candle[]): Divergence | null {
  if (daily.length < 60) return null;
  const pts = daily.slice(-120), r = rsi10(daily).slice(-120);
  const piv = pivots(pts, 4);
  for (const bearish of [true, false]) {
    const ext = piv.filter((p) => p.kind === (bearish ? 'high' : 'low')).slice(-2);
    if (ext.length < 2) continue;
    const [a, b] = ext;
    const ra = r[a.i], rb = r[b.i];
    if (ra === null || rb === null || b.i < pts.length - 30) continue;
    const priceOk = bearish ? pts[b.i].close > pts[a.i].close : pts[b.i].close < pts[a.i].close;
    const rsiOk = bearish ? rb < ra - 3 : rb > ra + 3;
    if (priceOk && rsiOk) return { bearish, p1: { date: pts[a.i].date, close: pts[a.i].close }, p2: { date: pts[b.i].date, close: pts[b.i].close }, rsi1: ra, rsi2: rb };
  }
  return null;
}

/**
 * Pull-back: in the last 30 points the price closed through a zone (from below a resistance to above it, or the
 * reverse for a support) and went at least 4 % past it, then came back within 2 % of it without closing back on the other side.
 */
export function pullBack(pts: Candle[], zones: Level[]): PullBack | null {
  const n = pts.length;
  if (n < 40) return null;
  const last = pts[n - 1].close;
  for (const z of zones) {
    for (let i = Math.max(1, n - 30); i < n - 2; i++) {
      const before = pts[i - 1].close, now = pts[i].close;
      const up = before <= z.hi && now > z.hi, down = before >= z.lo && now < z.lo;
      if (!up && !down) continue;
      const after = pts.slice(i);
      const left = up ? after.some((p) => p.close > z.hi * 1.04) : after.some((p) => p.close < z.lo * 0.96);
      const held = up ? after.every((p) => p.close >= z.lo) : after.every((p) => p.close <= z.hi);
      const near = up ? last <= z.hi * 1.02 && last >= z.lo : last >= z.lo * 0.98 && last <= z.hi;
      if (left && held && near) return { up, level: up ? z.hi : z.lo, breakDate: pts[i].date };
    }
  }
  return null;
}

/** Gaps of the last year of daily points: the low of a session above the high of the day before (or the reverse), of at least 1 %, not filled since. The 3 most recent. */
export function gaps(daily: Candle[]): Gap[] {
  const pts = daily.slice(-252), out: Gap[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (!(a.high > 0 && b.low > 0) || a.high === a.low || b.high === b.low) continue;
    const up = b.low > a.high * 1.01, down = b.high < a.low * 0.99;
    if (!up && !down) continue;
    const lo = up ? a.high : b.high, hi = up ? b.low : a.low;
    const later = pts.slice(i + 1);
    const filled = up ? later.some((p) => p.low <= lo) : later.some((p) => p.high >= hi);
    if (!filled) out.push({ up, date: b.date, lo, hi });
  }
  return out.slice(-3);
}

