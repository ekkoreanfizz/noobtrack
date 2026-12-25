import type { Candle } from '@/priceStats';
import { cleanMonths } from '@/longTerm';
import { BASE, MEAN, ONE, SCALE, TWO } from '@/zoneWeights';

/*
 * Which horizontal zones would be drawn by hand on a monthly chart. Every extreme of the price gives a candidate; each
 * one is described by 27 numbers (how big the turns inside are, how old, how far from the price…) and rated from 0 to 1
 * with weights learned on charts drawn by hand (`zoneWeights.ts`). The best ones that do not overlap are kept.
 */

interface Tip { i: number; top: boolean; v: number; body: number; dom: number }
export interface Picked { lo: number; hi: number; p: number; tips: { date: string; price: number; top: boolean }[] }

const LOOK = 300;

/** Extremes of the candles, with the months they dominate on each side (3 at least). */
function tipsOf(pts: Candle[]): Tip[] {
  const n = pts.length, out: Tip[] = [];
  for (let i = 1; i < n - 1; i++) for (const top of [false, true]) {
    const f = (p: Candle) => (top ? p.high : -p.low), v = f(pts[i]);
    let a = i, b = i;
    while (a > 0 && f(pts[a - 1]) <= v) a--;
    while (b < n - 1 && f(pts[b + 1]) <= v) b++;
    const dom = Math.min(a > 0 ? i - a : 36, b < n - 1 ? b - i : Math.max(b - i, Math.min(12, (n - 1 - i) * 4)));
    if (dom < 3) continue;
    const ends = pts.slice(i - 1, i + 2).flatMap((p) => [p.open ?? p.close, p.close]);
    out.push({ i, top, v: Math.abs(v), body: top ? Math.max(...ends) : Math.min(...ends), dom });
  }
  return out;
}

const half = (e: number, tall: number) => Math.min(Math.max(0.055 * tall, 0.06 * e), 0.3 * e) / 2;

/** Rating of a zone from its features: linear and pairwise terms, brought between 0 and 1. */
function rate(x: number[]): number {
  const z = x.map((v, i) => (v - MEAN[i]) / SCALE[i]);
  let s = BASE, k = 0;
  for (let i = 0; i < z.length; i++) s += ONE[i] * z[i];
  for (let i = 0; i < z.length; i++) for (let j = i; j < z.length; j++) s += TWO[k++] * z[i] * z[j];
  return 1 / (1 + Math.exp(-s));
}

/** The zones worth drawing, best first: `max` at most, each rated `min` or more (the best one is always kept). `under`: only those that start below this price. */
export function pickZones(monthly: Candle[], max = 3, min = 0.15, under = Infinity): Picked[] {
  const pts = cleanMonths(monthly.slice(-LOOK)), n = pts.length;
  if (n < 36) return [];
  const highs = pts.map((p) => p.high), lows = pts.map((p) => p.low), top = Math.max(...highs), low = Math.min(...lows), tall = top - low;
  const last = pts[n - 1].close, tips = tipsOf(pts), recent = pts.slice(-200), mean = recent.reduce((s, p) => s + p.close, 0) / recent.length;
  if (!(tall > 0)) return [];
  const levels: number[] = [];
  for (const e of tips.flatMap((t) => [t.v, t.body, (t.v + t.body) / 2]).sort((a, b) => a - b)) if (!levels.length || Math.abs(e - levels[levels.length - 1]) > 0.006 * tall) levels.push(e);
  const rated = levels.map((e) => {
    const h = half(e, tall), lo = e - h, hi = e + h;
    /* Index 0: the lows inside the zone, 1: the tops */
    const best = [0, 0], sum = [0, 0], dom = [0, 0], age = [1, 1];
    let count = 0, prev = -9;
    for (const t of tips) {
      const tip = t.v >= lo && t.v <= hi;
      if (!tip && !(Math.max(t.v, t.body) >= lo && Math.min(t.v, t.body) <= hi)) continue;
      const k = t.top ? 1 : 0, part = tip ? 1 : 0.5, w = part * Math.min(t.dom, 48) ** 0.7 * Math.exp(-(n - 1 - t.i) / 120);
      best[k] = Math.max(best[k], w); sum[k] += w; dom[k] = Math.max(dom[k], part * Math.min(t.dom, 60)); age[k] = Math.min(age[k], (n - 1 - t.i) / n);
      if (t.i - prev >= 5) { count++; prev = t.i; }
    }
    let inside = 0, touched = n, below = n;
    pts.forEach((p, i) => { if (p.low <= hi && p.high >= lo) { inside++; touched = n - 1 - i; } if (p.close < lo) below = n - 1 - i; });
    const near = Math.min(...tips.filter((t) => t.dom >= 9).map((t) => Math.abs(t.v - e)), tall), gap = last - e;
    const x = [e < last ? 1 : 0, gap / tall, Math.abs(gap) / tall, (gap / tall) ** 2, gap / last, Math.abs(gap) / last, best[1], best[0], sum[1], sum[0], dom[1] / 36, dom[0] / 36, age[1], age[0],
      Math.min(count, 8) / 8, inside / n, Math.min(below, 120) / 120, Math.min(touched, 120) / 120, (e - low) / tall, (top - e) / tall, (n - 1 - highs.indexOf(top)) / n, Math.abs(e - mean) / tall, n / 300, last / top,
      best[0] > 0 && best[1] > 0 ? 1 : 0, near / tall, h / tall];
    return { e, p: rate(x) };
  });
  /* A hand draws one wide zone over several close levels: each level is rated with its neighbours, then moved to their middle */
  const near = (a: number, b: number, reach: number) => Math.exp(-(((a - b) / (reach * tall)) ** 2) / 2);
  const grouped = rated.map(({ e }) => {
    let all = 0, sum = 0, weight = 0, middle = 0;
    for (const o of rated) { const w = near(o.e, e, 0.02), m = near(o.e, e, 0.03) * o.p; all += w; sum += w * o.p; weight += m; middle += m * o.e; }
    return { e: middle / weight, p: sum / all };
  }).sort((a, b) => b.p - a.p);
  const kept: { e: number; lo: number; hi: number; p: number }[] = [];
  for (const { e, p } of grouped) {
    if (kept.length === max || (kept.length && p < min)) break;
    const h = half(e, tall);
    if (e - h <= under && kept.every((y) => Math.abs(y.e - e) > 0.07 * tall)) kept.push({ e, lo: e - h, hi: e + h, p });
  }
  /* Two close zones share the room between them instead of overlapping */
  const byPrice = [...kept].sort((a, b) => a.e - b.e);
  byPrice.forEach((z, i) => { const up = byPrice[i + 1]; if (up && up.lo < z.hi) { const m = (up.lo + z.hi) / 2; z.hi = m; up.lo = m; } });
  return kept.map((z) => ({
    lo: z.lo, hi: z.hi, p: z.p,
    tips: tips.filter((t) => t.dom >= 6 && Math.max(t.v, t.body) >= z.lo && Math.min(t.v, t.body) <= z.hi).filter((t, i, r) => !i || t.i - r[i - 1].i >= 5)
      .map((t) => ({ date: pts[t.i].date, price: t.v >= z.lo && t.v <= z.hi ? t.v : Math.min(Math.max(t.body, z.lo), z.hi), top: t.top })),
  }));
}
