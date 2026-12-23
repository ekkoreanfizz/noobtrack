import type { Candle } from '@/priceStats';
import { rsi, sma } from '@/priceStats';

/**
 * Chart figures found on the closes, by fixed rules (no AI, no advice): long-term supports and resistances,
 * the trend channel of the period, double tops and bottoms, the 50/200-day crossing, the gap to the record high.
 * Over long periods the series is first turned into weekly closes, so only the levels that count remain.
 */
/** `flipped`: the zone changed role, an old resistance now under the price or an old support now above it. */
export interface Level { kind: 'support' | 'resistance'; price: number; lo: number; hi: number; touches: number; first: string; last: string; gapPct: number; flipped: boolean; contacts: { date: string; price: number }[] }
export interface Channel { up: boolean; slopePct: number; r2: number; from: string; to: string; a: number; b: number; hi: number; lo: number; posPct: number }
export interface Double { kind: 'top' | 'bottom'; p1: { date: string; close: number }; p2: { date: string; close: number }; neck: number; confirmed: boolean }
export interface Cross { kind: 'hausse' | 'baisse'; date: string; sessionsAgo: number }

const t = (iso: string) => new Date(`${iso}T12:00:00Z`).getTime() / 864e5;

/** One candle a week: open of its first session, last close, highest and lowest (the current week counts with its latest close). */
export function toWeekly(pts: Candle[]): Candle[] {
  const out: Candle[] = [];
  let cur = '';
  for (const p of pts) {
    const d = new Date(`${p.date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const w = d.toISOString().slice(0, 10);
    if (w !== cur) { cur = w; out.push({ ...p }); } else {
      const last = out[out.length - 1];
      out[out.length - 1] = { ...p, open: last.open, high: Math.max(last.high, p.high), low: Math.min(last.low, p.low), volume: (last.volume ?? 0) + (p.volume ?? 0) || null };
    }
  }
  return out;
}

/** Local highs and lows: the highest (lowest) close of a window of `w` points on each side. */
export function pivots(pts: Candle[], w: number): { i: number; kind: 'high' | 'low' }[] {
  const out: { i: number; kind: 'high' | 'low' }[] = [];
  for (let i = w; i < pts.length - w; i++) {
    let hi = true, lo = true;
    for (let j = i - w; j <= i + w; j++) {
      if (j === i) continue;
      if (pts[j].close >= pts[i].close) hi = false;
      if (pts[j].close <= pts[i].close) lo = false;
    }
    if (hi) out.push({ i, kind: 'high' }); else if (lo) out.push({ i, kind: 'low' });
  }
  return out;
}

/** Height of an ordinary candle: the mean true range of the last 52 (`pct`: as a share of the price). Without highs and lows, the closes stand in. */
export function typicalRange(pts: Candle[], pct = false): number {
  const from = Math.max(1, pts.length - 52);
  let sum = 0;
  for (let i = from; i < pts.length; i++) {
    const p = pts[i], prev = pts[i - 1].close, hi = Math.max(p.high ?? p.close, prev), lo = Math.min(p.low || p.close, prev);
    sum += (hi - lo) / (pct ? p.close : 1);
  }
  return sum / Math.max(1, pts.length - from);
}

/** Window by the length of the series: wider on long periods. */
export const settings = (n: number) => ({ w: n > 300 ? 6 : n > 150 ? 5 : 4 });

/**
 * Pivots (highs and lows together) that fit in one zone, as thick as an ordinary candle; kept when met at least twice.
 * Thicker zones hold more often, but so do zones put anywhere: backtested on 62 series, about one candle is enough.
 */
function groups(pts: Candle[]): { c: number; idx: number[] }[] {
  const { w } = settings(pts.length), thick = typicalRange(pts);
  let left = pivots(pts, w).map((p) => ({ i: p.i, c: pts[p.i].close })).sort((a, b) => a.c - b.c);
  const out: { c: number; idx: number[] }[] = [];
  // The most met zone first; what lies right against it belongs to it rather than to a second zone glued on.
  for (;;) {
    const best = left.map((p) => left.filter((q) => q.c >= p.c && q.c <= p.c + thick)).sort((a, b) => b.length - a.length)[0];
    if (!best || best.length < 2) return out;
    const lo = best[0].c, hi = best[best.length - 1].c, c = (lo + hi) / 2;
    out.push({ c, idx: best.map((p) => p.i) });
    left = left.filter((q) => Math.abs(q.c - c) > thick * 1.1);
  }
}

/**
 * A zone, with its edges on the real turns: from the wicks to the closes of its contacts. A wick far away (more than
 * half an ordinary candle beyond the closes) is an accident and does not stretch it; at least a quarter of a candle thick.
 */
function toLevel(pts: Candle[], g: { c: number; idx: number[] }, kind: Level['kind']): Level {
  const s = [...g.idx].sort((a, b) => a - b), cs = s.map((i) => pts[i].close), thick = typicalRange(pts);
  const top = (i: number) => pts[i].close > pts[i - 1].close, tip = (i: number) => (top(i) ? pts[i].high : pts[i].low) || pts[i].close;
  const from = Math.min(...cs), to = Math.max(...cs);
  const edges = [...cs, ...s.map(tip).filter((v) => v >= from - thick / 2 && v <= to + thick / 2)];
  let lo = Math.min(...edges), hi = Math.max(...edges);
  if (hi - lo < thick / 4) { const c = (lo + hi) / 2; lo = c - thick / 8; hi = c + thick / 8; }
  const last = pts[pts.length - 1].close;
  return {
    kind, flipped: top(s[0]) === (kind === 'support'), price: g.c, lo, hi, touches: s.length, first: pts[s[0]].date, last: pts[s[s.length - 1]].date,
    gapPct: (g.c / last - 1) * 100, contacts: s.map((i) => ({ date: pts[i].date, price: Math.min(hi, Math.max(lo, tip(i))) })),
  };
}

/** The nearest zone above (resistance) and below (support) the last close. */
export function levels(pts: Candle[]): Level[] {
  if (pts.length < 30) return [];
  const last = pts[pts.length - 1].close;
  const strong = groups(pts);
  const above = strong.filter((g) => g.c > last * 1.002).sort((a, b) => a.c - b.c)[0];
  const below = strong.filter((g) => g.c < last * 0.998).sort((a, b) => b.c - a.c)[0];
  return [...(above ? [toLevel(pts, above, 'resistance')] : []), ...(below ? [toLevel(pts, below, 'support')] : [])];
}

/**
 * The big supports of a long period (weekly closes): zones below the price where it turned on a large scale, at most
 * `max`. A turn counts by its size: how far the close stood from it on both sides within half a year, 8 % at least.
 * Kept: 2 turns or more in one zone, one of them a rebound, at most 50 % below the price.
 */
export function majorSupports(pts: Candle[], max = 3): Level[] {
  if (pts.length < 100) return [];
  const last = pts[pts.length - 1].close, thick = typicalRange(pts), half = 26;
  const size = (i: number, low: boolean) => {
    const far = (a: Candle[]) => (a.length ? (low ? Math.max(...a.map((p) => p.close)) / pts[i].close : pts[i].close / Math.min(...a.map((p) => p.close))) - 1 : 0);
    return Math.min(far(pts.slice(Math.max(0, i - half), i)), far(pts.slice(i + 1, i + half + 1)));
  };
  let left = pivots(pts, 6).map((p) => ({ i: p.i, low: p.kind === 'low', c: pts[p.i].close, s: size(p.i, p.kind === 'low') })).filter((p) => p.s >= 0.08);
  const out: Level[] = [];
  while (out.length < max) {
    const best = left.map((p) => left.filter((q) => q.c >= p.c && q.c <= p.c + thick))
      .filter((g) => { const c = (Math.min(...g.map((q) => q.c)) + Math.max(...g.map((q) => q.c))) / 2; return g.length > 1 && g.some((q) => q.low) && c + thick / 2 < last && c > last / 2; })
      .sort((a, b) => b.reduce((s, q) => s + q.s, 0) - a.reduce((s, q) => s + q.s, 0))[0];
    if (!best) break;
    const c = (Math.min(...best.map((q) => q.c)) + Math.max(...best.map((q) => q.c))) / 2;
    out.push(toLevel(pts, { c, idx: best.map((q) => q.i) }, 'support'));
    left = left.filter((q) => Math.abs(q.c - c) > thick * 1.5);
  }
  return out.sort((a, b) => b.price - a.price);
}

/** The other big zones of the period (the most met first, at most `max`), the nearest ones left out. */
export function otherZones(pts: Candle[], max = 3): Level[] {
  if (pts.length < 30) return [];
  const near = levels(pts).map((l) => l.price);
  const last = pts[pts.length - 1].close;
  return groups(pts).filter((g) => !near.includes(g.c) && g.idx.length >= 3).sort((a, b) => b.idx.length - a.idx.length).slice(0, max)
    .map((g) => toLevel(pts, g, g.c > last ? 'resistance' : 'support'));
}

/**
 * Trend channel of the whole period: a straight line through the log of the closes (it reads as a steady % a year),
 * kept only when the price follows it well (r² ≥ 0.6). The channel is the largest gap above and below it.
 */
export function channel(pts: Candle[]): Channel | null {
  if (pts.length < 30) return null;
  const xs = pts.map((p) => t(p.date)), ys = pts.map((p) => Math.log(p.close));
  const n = xs.length, mx = xs.reduce((s, x) => s + x, 0) / n, my = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  if (!sxx || !syy) return null;
  const a = sxy / sxx, b = my - a * mx, r2 = (sxy * sxy) / (sxx * syy);
  const slopePct = (Math.exp(a * 365.25) - 1) * 100;
  if (r2 < 0.6 || Math.abs(slopePct) < 2) return null;
  const res = ys.map((y, i) => y - (a * xs[i] + b));
  const hi = Math.max(...res), lo = Math.min(...res);
  const posPct = hi > lo ? ((res[n - 1] - lo) / (hi - lo)) * 100 : 50;
  return { up: a > 0, slopePct, r2, from: pts[0].date, to: pts[n - 1].date, a, b, hi, lo, posPct };
}

/** The channel's two lines at a date. */
export const channelAt = (c: Channel, iso: string) => { const m = c.a * t(iso) + c.b; return { up: Math.exp(m + c.hi), dn: Math.exp(m + c.lo) }; };

/**
 * Double top (bottom): the last two highs (lows) within 3 % of each other, at least 4 points apart, with a dip
 * (rise) of at least 5 % between them. Kept while it still holds: forming (price between the neck and the tops)
 * or confirmed (price under the neck); dropped once the price goes 1 % beyond the tops.
 */
export function doubles(pts: Candle[]): Double[] {
  if (pts.length < 30) return [];
  const { w } = settings(pts.length);
  const piv = pivots(pts, w);
  const last = pts[pts.length - 1].close;
  const out: Double[] = [];
  for (const kind of ['top', 'bottom'] as const) {
    const ext = piv.filter((p) => p.kind === (kind === 'top' ? 'high' : 'low'));
    if (ext.length < 2) continue;
    const [i1, i2] = [ext[ext.length - 2].i, ext[ext.length - 1].i];
    const c1 = pts[i1].close, c2 = pts[i2].close;
    if (i2 - i1 < 4 || Math.abs(c2 / c1 - 1) > 0.03) continue;
    const between = pts.slice(i1, i2 + 1).map((p) => p.close);
    const neck = kind === 'top' ? Math.min(...between) : Math.max(...between);
    const ref = (c1 + c2) / 2;
    if (kind === 'top' ? neck > ref * 0.95 : neck < ref * 1.05) continue;
    if (kind === 'top' ? last > Math.max(c1, c2) * 1.01 : last < Math.min(c1, c2) * 0.99) continue;
    // Gone too far past the neck (more than the height of the figure): it is over, not worth showing.
    const height = Math.abs(ref - neck);
    if (kind === 'top' ? last < neck - height : last > neck + height) continue;
    out.push({ kind, p1: { date: pts[i1].date, close: c1 }, p2: { date: pts[i2].date, close: c2 }, neck, confirmed: kind === 'top' ? last < neck : last > neck });
  }
  return out;
}

/** Last crossing of the 50-day average over (or under) the 200-day one, on daily closes. */
export function maCross(daily: Candle[]): Cross | null {
  const m50 = sma(daily, 50), m200 = sma(daily, 200);
  for (let i = daily.length - 1; i > 0; i--) {
    const a0 = m50[i - 1], b0 = m200[i - 1], a1 = m50[i], b1 = m200[i];
    if (a0 === null || b0 === null || a1 === null || b1 === null) break;
    if (a0 < b0 && a1 >= b1) return { kind: 'hausse', date: daily[i].date, sessionsAgo: daily.length - 1 - i };
    if (a0 > b0 && a1 <= b1) return { kind: 'baisse', date: daily[i].date, sessionsAgo: daily.length - 1 - i };
  }
  return null;
}

/** How far the last close is under the highest close of the series (0 = at its record). */
export function recordGap(pts: Candle[]): { high: number; date: string; pct: number } | null {
  if (!pts.length) return null;
  let h = pts[0];
  for (const p of pts) if (p.close > h.close) h = p;
  return { high: h.close, date: h.date, pct: (pts[pts.length - 1].close / h.close - 1) * 100 };
}

/** RSI over 10 days on the daily closes (the last value, and the series). */
export const rsi10 = (daily: Candle[]) => rsi(daily, 10);

/**
 * Why a title deserves a look today, in a few words (empty = nothing special): within 3 % of a long-term
 * support or resistance (weekly closes over the series), a 50/200 crossing in the last 20 sessions,
 * an RSI 10 days under 30 or over 70, or a session with at least twice the usual volume.
 */
export function watchSignals(daily: Candle[]): string[] {
  if (daily.length < 60) return [];
  const out: string[] = [];
  for (const l of levels(toWeekly(daily))) if (Math.abs(l.gapPct) <= 3) out.push(`${l.kind === 'support' ? 'proche d’un support' : 'proche d’une résistance'} (${l.price.toFixed(2).replace('.', ',')})`);
  const c = maCross(daily);
  if (c && c.sessionsAgo <= 20) out.push(c.kind === 'hausse' ? 'moyenne 50 j passée au-dessus de la 200 j' : 'moyenne 50 j passée sous la 200 j');
  const r = rsi10(daily).at(-1);
  if (typeof r === 'number' && r < 30) out.push(`RSI 10 j à ${Math.round(r)} : survendu`);
  if (typeof r === 'number' && r > 70) out.push(`RSI 10 j à ${Math.round(r)} : suracheté`);
  const v = volumeSpike(daily);
  if (v) out.push(`volume ${v.ratio.toFixed(1).replace('.', ',')}× la normale (${v.up ? 'en hausse' : 'en baisse'})`);
  return out;
}

/** Last session’s volume against the mean of the 20 before it; kept from 2 times (and the day’s direction). */
export function volumeSpike(daily: Candle[]): { ratio: number; up: boolean } | null {
  const n = daily.length;
  if (n < 22) return null;
  const v = daily[n - 1].volume, prev = daily.slice(n - 21, n - 1).map((p) => p.volume ?? 0).filter((x) => x > 0);
  if (!v || prev.length < 15) return null;
  const ratio = v / (prev.reduce((a, b) => a + b, 0) / prev.length);
  return ratio >= 2 ? { ratio, up: daily[n - 1].close >= daily[n - 2].close } : null;
}
