import type { Candle } from '@/priceStats';
import { sma } from '@/priceStats';
import { pivots, typicalRange } from '@/chartPatterns';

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

/** Trend over 20, 50 and 200 sessions (about 1 month, 2 and a half, 10): price above a rising average = up, under a falling one = down. */
export function trends(daily: Candle[]): Trend[] {
  const last = daily[daily.length - 1]?.close ?? null;
  return ([['1 mois', 20], ['2 mois et demi', 50], ['10 mois', 200]] as const).map(([label, n]) => {
    const m = sma(daily, n);
    const now = m[m.length - 1] ?? null;
    const before = m[m.length - 1 - Math.max(5, Math.round(n / 4))] ?? null;
    if (now === null || before === null || last === null) return { label, days: n, state: 'neutre', avg: now, gapPct: null };
    const up = last > now && now > before, down = last < now && now < before;
    return { label, days: n, state: up ? 'haussière' : down ? 'baissière' : 'neutre', avg: now, gapPct: (last / now - 1) * 100 };
  });
}

/**
 * Long-term channel: two parallel straight lines, each in the middle of a band as thick as one ordinary candle.
 * `lo`/`hi`: the lines at the two ends; `loBand`/`hiBand`: the bands' [outer, inner] edges at the two ends;
 * `excess`: the worst close of each spike left out of the drawing; `log`: straight on a logarithmic scale; `tops`/`bottoms`: contacts.
 */
export interface LongChannel {
  up: boolean; flat: boolean; log: boolean; from: string; to: string; lo: [number, number]; hi: [number, number];
  loBand: [[number, number], [number, number]]; hiBand: [[number, number], [number, number]];
  excess: { date: string; close: number; up: boolean }[]; slopePct: number; tops: number; bottoms: number; posPct: number;
}

const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

/**
 * Crashes and bubbles that did not last: closes far from the median of the year around them (4 robust standard
 * deviations). The last 13 candles are never left out: nobody can tell yet whether the move will last.
 */
function spikes(y: number[]): number[] {
  const half = 26, d = y.map((v, i) => v - median(y.slice(Math.max(0, i - half), i + half + 1)));
  const s = 1.4826 * median(d.map(Math.abs));
  return d.map((v, i) => (s > 0 && i < y.length - 13 && Math.abs(v) > 4 * s ? Math.sign(v) : 0));
}

/**
 * Long-term channel, drawn as by hand: one line on the big highs, its parallel on the big lows. Every slope given by
 * two highs (or two lows) a quarter of the period apart is tried; the pair kept has the most contacts, spread in
 * time, for the least height. Each band has at least 2 contacts and at most 3 % of the closes beyond it; short-lived
 * excesses count for nothing. None clean enough = null. `log`: worked out in %, for a logarithmic scale.
 */
export function longChannel(pts: Candle[], log = false): LongChannel | null {
  const n = pts.length;
  if (n < 60) return null;
  const y = pts.map((p) => (log ? Math.log(p.close) : p.close));
  const out = spikes(pts.map((p) => Math.log(p.close)));
  const w = Math.max(6, Math.floor(n / 40)), apart = n * 0.08, spread = Math.max(...y) - Math.min(...y);
  const band = log ? typicalRange(pts, true) : typicalRange(pts);
  // A price that stays put (suspended title) counts once: each of its candles would otherwise be a high and a low.
  const ends = (sign: 1 | -1) => y.flatMap((v, i) => (!out[i] && v !== y[i - 1] && y.slice(Math.max(0, i - w), i + w + 1).every((x, j) => out[Math.max(0, i - w) + j] || sign * x <= sign * v) ? [i] : []));
  const highs = ends(1), lows = ends(-1);
  const contacts = (at: number[], d: number[], level: number) => {
    let c = 0, prev = -Infinity;
    for (const i of at) if (Math.abs(d[i] - level) <= band / 2 && i - prev >= apart) { c++; prev = i; }
    return c;
  };
  /** The middle of the highs (lows) met around a line, rather than the single most extreme one. */
  const settle = (at: number[], d: number[], level: number) => median(at.map((i) => d[i]).filter((v) => Math.abs(v - level) <= band / 2));
  let best: { score: number; k: number; lo: number; hi: number; tops: number; bottoms: number } | null = null;
  for (const at of [highs, lows]) for (const a of at) for (const b of at) {
    if (b - a < n * 0.25) continue;
    const k = (y[b] - y[a]) / (b - a), d = y.map((v, i) => v - k * i), kept = d.filter((_, i) => !out[i]);
    const few = (beyond: (v: number) => boolean) => kept.filter(beyond).length <= n * 0.03;
    const his = [...new Set(highs.map((i) => settle(highs, d, d[i])))].filter((h) => few((v) => v > h + band / 2));
    const los = [...new Set(lows.map((i) => settle(lows, d, d[i])))].filter((l) => few((v) => v < l - band / 2));
    for (const hi of his) for (const lo of los) {
      const h = hi - lo;
      if (h <= band * 2) continue;
      const tops = contacts(highs, d, hi), bottoms = contacts(lows, d, lo);
      if (tops < 2 || bottoms < 2) continue;
      const score = Math.min(tops, 3) + Math.min(bottoms, 3) + 0.25 * (tops + bottoms) - (3 * h) / spread;
      if (!best || score > best.score) best = { score, k, lo, hi, tops, bottoms };
    }
  }
  if (!best || best.score < 4) return null;
  const { k, lo, hi, tops, bottoms } = best;
  const back = (v: number) => (log ? Math.exp(v) : v);
  const line = (b: number): [number, number] => [back(b), back(b + k * (n - 1))];
  // On a normal scale a steep channel can start below zero: it only makes sense on a logarithmic one.
  if (line(lo - band / 2)[0] <= 0 || line(lo - band / 2)[1] <= 0) return null;
  const mid = line((lo + hi) / 2), years = (t(pts[n - 1].date) - t(pts[0].date)) / 365.25;
  const slopePct = ((mid[1] / mid[0]) ** (1 / years) - 1) * 100;
  const excess: LongChannel['excess'] = [];
  let prev = -Infinity;
  y.forEach((v, i) => {
    const up = v - k * i > hi + band / 2;
    if (!out[i] || (!up && v - k * i >= lo - band / 2)) return;
    const e = { date: pts[i].date, close: pts[i].close, up }, l = excess[excess.length - 1];
    if (l && i - prev <= 8 && l.up === up) { if (up ? e.close > l.close : e.close < l.close) excess[excess.length - 1] = e; } else excess.push(e);
    prev = i;
  });
  return {
    up: k > 0, flat: Math.abs(slopePct) < 2, log, from: pts[0].date, to: pts[n - 1].date, lo: line(lo), hi: line(hi),
    loBand: [line(lo - band / 2), line(lo + band / 2)], hiBand: [line(hi + band / 2), line(hi - band / 2)], excess,
    slopePct, tops, bottoms, posPct: ((y[n - 1] - k * (n - 1) - lo) / (hi - lo)) * 100,
  };
}
