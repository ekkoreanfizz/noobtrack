import type { Past, Row, Slant, Touch, Zone } from '@/titleChart/types';

/*
 * How a level holds, read on the monthly candles: what the price already did with it, its false breaks, and the top of
 * a channel. Rules checked against 21 channels drawn by hand.
 */
const LOOK = 300;
type Band = { lo: number; hi: number };

export const middle = (z: Band) => (z.lo + z.hi) / 2;
/** Time as a number of months, to follow a straight line. */
export const monthOf = (t: number) => { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth() + (d.getUTCDate() - 1) / 30.5; };
/** Price of a slanted line at a time. */
export const onLine = (l: Pick<Slant, 'from' | 'perMonth'>, t: number) => l.from.price + l.perMonth * (monthOf(t) - monthOf(Date.parse(l.from.date)));
/** From the lowest to the highest price of the last 25 years. */
export const tall = (m: Row[]) => { const p = m.slice(-LOOK); return Math.max(...p.map((x) => x[2])) - Math.min(...p.map((x) => x[3])); };

/** On which side of the price a zone lies. The price inside: what holds it when it came from above, what it has to get through when it came from below. */
export const isAbove = (z: Band, now: number, fromBelow: boolean) => z.lo > now || (z.hi >= now && fromBelow);

/** The visits of the price to a zone (2 % around it): a refusal counts when the price then moves 5 % away within a year. */
export function pastOf(m: Row[], z: Band): Past {
  const p = m.slice(-LOOK), n = p.length, lo = z.lo * 0.98, hi = z.hi * 1.02;
  const out: Past = { ceilings: 0, floors: 0, crossed: null, sinceCross: 0, fromBelow: false, ev: [] };
  for (let k = 0; k < n; k++) {
    if (p[k][2] < lo || p[k][3] > hi) continue;
    const a = k;
    while (k < n && p[k][2] >= lo && p[k][3] <= hi) k++;
    if (a) out.fromBelow = p[a - 1][4] < z.lo;
    if (!a || k === n) continue;
    const below = p[a - 1][4] < z.lo, left = p[k][4] < z.lo, after = p.slice(k, k + 12).map((x) => x[4]);
    if (below !== left) { out.crossed = { date: p[k][0], up: below, from: p[a][0] }; out.sinceCross = 0; continue; }
    if ((left ? 1 - Math.min(...after) / z.lo : Math.max(...after) / z.hi - 1) < 0.05) continue;
    if (left) out.ceilings++; else out.floors++;
    out.sinceCross++;
    out.ev.push({ top: left, a, b: k - 1 });
  }
  return out;
}

/** The big tops and lows inside a zone, in date order. */
export function contacts(m: Row[], z: Band): (Touch & { top: boolean })[] {
  const p = m.slice(-LOOK), out: (Touch & { top: boolean })[] = [];
  for (let i = 1; i < p.length; i++) for (const top of [true, false]) {
    const f = (x: Row) => (top ? x[2] : -x[3]), v = f(p[i]), wick = Math.abs(v), body = top ? Math.max(p[i][1], p[i][4]) : Math.min(p[i][1], p[i][4]);
    if (Math.max(wick, body) >= z.lo && Math.min(wick, body) <= z.hi && p.slice(Math.max(0, i - 6), i + 7).every((x) => f(x) <= v)) out.push({ date: p[i][0], price: wick, top });
  }
  return out;
}

export interface Refusal { date: string; top: boolean; oups: number; vol: number; rsi: number }
/** Each refusal of `pastOf` with its proofs: volume against the year before, momentum (RSI 10 months), false break. */
export function refusals(m: Row[], z: Band): Refusal[] {
  const p = m.slice(-LOOK);
  let g = 0, q = 0;
  const rsi = p.map((x, i) => {
    if (i) { const d = x[4] - p[i - 1][4], a = 1 / Math.min(i, 10); g += (Math.max(d, 0) - g) * a; q += (Math.max(-d, 0) - q) * a; }
    return g + q ? (100 * g) / (g + q) : 50;
  });
  return pastOf(m, z).ev.map(({ top, a, b }) => {
    const v = p.slice(Math.max(0, a - 12), a).map((x) => x[5]), mean = v.reduce((x, y) => x + y, 0) / (v.length || 1), visit = p.slice(a, b + 1), r = rsi.slice(Math.max(0, a - 1), b + 1);
    /* « Oups »: a wick a little beyond the zone, up to 8 %, but no close clearly out: a false break. */
    const out = top ? Math.max(...visit.map((x) => x[2])) / z.hi - 1 : 1 - Math.min(...visit.map((x) => x[3])) / z.lo;
    const closed = visit.some((x) => (top ? x[4] > z.hi * 1.02 : x[4] < z.lo * 0.98));
    return { date: p[a][0], top, oups: out > 0.005 && out < 0.08 && !closed ? out : 0, vol: mean ? Math.max(...visit.map((x) => x[5])) / mean : 0, rsi: top ? Math.max(...r) : Math.min(...r) };
  });
}

/** The last tops, when the price is close under them: at least two, three months apart or more. */
export function lastTops(m: Row[], now: number): Zone | null {
  const p = m.slice(-37, -1);
  if (p.length < 6) return null;
  const hi = Math.max(...p.map((x) => x[2])), lo = hi * 0.96;
  const t = p.flatMap((x, i) => (x[2] >= lo && p.slice(Math.max(0, i - 1), i + 2).every((y) => y[2] <= x[2]) ? [i] : []));
  return hi > now && hi / now < 1.15 && t.length > 1 && t[t.length - 1] - t[0] > 2 ? { lo, hi, id: 'h0', src: 'c' } : null;
}

/**
 * The last big top, mirror of `lastLow`: above everything for six months around, at most three years old, left by 15 %
 * or more, no month closed above it since, and close enough to matter today. A lonely top goes from its body to its
 * wick; when other tops stopped just under it, the zone hangs from its body (the wick is an excess) and holds them.
 */
export function lastHigh(m: Row[], now: number): Zone | null {
  const n = m.length;
  let best: Zone | null = null;
  for (let i = n - 3; i > n - 38 && i > 6; i--) {
    const wick = m[i][2], after = m.slice(i + 1);
    if (m.slice(i - 6, i + 7).some((x) => x[2] > wick) || after.some((x) => x[4] > wick) || Math.min(...after.map((x) => x[3])) > wick * 0.85) continue;
    const body = Math.max(...m.slice(i - 1, i + 2).map((x) => Math.max(x[1], x[4])));
    const others = m.map((x, k) => (k >= n - 48 && k < n - 1 && Math.abs(k - i) > 2 && x[2] >= body * 0.93 && x[2] <= wick && x[2] >= m[k - 1]?.[2] && x[2] >= m[k + 1][2] ? k : -1)).filter((k) => k >= 0);
    const shelf = others.filter((k, q) => !q || k - others[q - 1] > 2).length > 1;
    const lo = shelf ? body * 0.93 : Math.max(Math.min(body, wick * 0.97), wick * 0.93), hi = shelf ? body : wick;
    if (lo > now && lo < now * 1.35 && (!best || hi > best.hi)) best = { lo, hi, id: 'h1', src: 'c' };
  }
  return best;
}

/**
 * The old big tops the price went over for good, now under it: what refused it holds it on the way back. A top counts
 * when nothing beat it for a year around and it was then left by 15 % or more; same zone as `lastHigh`: from its body to
 * its wick, or hung from its body when other tops stopped just under it.
 */
export function oldTops(m: Row[], now: number): Zone[] {
  const p = m.slice(-LOOK), n = p.length, out: Zone[] = [];
  for (let i = n - 13; i > 12; i--) {
    const wick = p[i][2], after = p.slice(i + 1), over = after.findIndex((x) => x[4] > wick);
    if (wick >= now || over < 0 || p.slice(i - 12, i + 13).some((x) => x[2] > wick) || Math.min(...after.slice(0, over + 1).map((x) => x[3])) > wick * 0.85) continue;
    const body = Math.max(...p.slice(i - 1, i + 2).map((x) => Math.max(x[1], x[4])));
    const shelf = p.slice(i - 12, i + over + 1).filter((x, k) => Math.abs(k - 12) > 2 && x[2] >= body * 0.93 && x[2] <= wick).length > 1;
    const z: Zone = { lo: shelf ? body * 0.93 : Math.max(Math.min(body, wick * 0.97), wick * 0.93), hi: shelf ? body : wick, id: `t${p[i][0].slice(0, 4)}`, src: 'c' };
    if (out.every((h) => z.lo > h.hi || z.hi < h.lo)) out.push(z);
  }
  return out;
}

/** Widest zone drawn, as a share of its price: beyond, it no longer says where to look. */
const WIDE = 0.08;
/** A wide zone brought down to the part where the price turned the most (tops and lows, two months around), the closest to the price when several tie. */
export function tighten(m: Row[], z: Zone, now: number): Zone {
  const size = z.hi * WIDE;
  if (z.hi - z.lo <= size * 1.15 || (now >= z.lo && now <= z.hi)) return z;
  const p = m.slice(-LOOK), turns = p.flatMap((x, i) => {
    const near = p.slice(Math.max(0, i - 2), i + 3);
    return [...(near.every((y) => y[2] <= x[2]) ? [x[2]] : []), ...(near.every((y) => y[3] >= x[3]) ? [x[3]] : [])];
  }).filter((v) => v >= z.lo && v <= z.hi);
  const tops = [z.hi, z.lo + size, ...turns, ...turns.map((v) => v + size)].map((v) => Math.min(z.hi, Math.max(v, z.lo + size))), held = (hi: number) => turns.filter((v) => v <= hi + 1e-9 && v >= hi - size - 1e-9).length;
  const hi = tops.sort((a, b) => held(b) - held(a) || Math.abs(a - now) - Math.abs(b - now))[0];
  return { ...z, lo: hi - size, hi, whole: { lo: z.lo, hi: z.hi } };
}

/** A zone lost on a monthly close less than a year ago is a broken structure: it no longer holds the price. */
export function broken(m: Row[], z: Band): boolean {
  const p = m.slice(-14, -1).map((x) => x[4]), i = p.findIndex((v) => v > z.hi);
  return i >= 0 && p.slice(i).some((v) => v < z.lo * 0.97);
}

/** Closed under a zone (a full month) since a day, while the price was above it that day. */
export function brokenSince(m: Row[], z: Band, date: string): string | null {
  const k = m.findIndex((x) => x[0].slice(0, 7) >= date.slice(0, 7));
  return k > 0 && m[k - 1][4] >= z.lo ? m.slice(k, -1).find((x) => x[4] < z.lo)?.[0] ?? null : null;
}

/**
 * The last big low: under everything for six months around, at most two years old, left by 15 % or more, and no month
 * closed under it since. From its wick to its body.
 */
export function lastLow(m: Row[], now: number): Zone | null {
  const n = m.length;
  for (let i = n - 3; i > n - 26 && i > 6; i--) {
    const v = m[i][3], after = m.slice(i + 1);
    if (m.slice(i - 6, i + 7).some((x) => x[3] < v) || after.some((x) => x[4] < v) || Math.max(...after.map((x) => x[2])) < v * 1.15) continue;
    const body = Math.min(...m.slice(i - 1, i + 2).map((x) => Math.min(x[1], x[4]))), hi = Math.min(Math.max(body, v * 1.03), v * 1.07);
    return hi < now ? { lo: v, hi, id: 'b0', src: 'c' } : null;
  }
  return null;
}

/**
 * The top of the channel: the parallel to the band of the lows, set where the tops were truly refused. A top counts when
 * nothing beats it for six months around; its weight is how far the price fell back afterwards. Two or more tops at the
 * same distance win over a lonely one, months that closed above count against, and so do real tops left higher.
 */
export function channelTop(m: Row[], l: Slant): { up: number; thick: number; touches: Touch[] } | null {
  const n = m.length, base = m.map((x) => onLine(l, Date.parse(x[0]))), start = l.touches[0]?.date ?? l.from.date, i0 = Math.max(m.findIndex((x) => x[0] >= start), 0), height = tall(m);
  const tops = (min: number) => {
    const out: { i: number; d: number; w: number }[] = [];
    for (let i = 1; i < n - 1; i++) {
      let a = i, b = i;
      while (a > 0 && m[a - 1][2] < m[i][2]) a--;
      while (b < n - 1 && m[b + 1][2] <= m[i][2]) b++;
      if (Math.min(a > 0 ? i - a : 36, b < n - 1 ? b - i : Math.max(b - i, Math.min(12, (n - 1 - i) * 4))) < min) continue;
      const d = m[i][2] - base[i];
      if (d <= 0 || base[i] <= 0) continue;
      let low = d;
      for (let j = i + 1; j < Math.min(n, i + 30) && m[j][4] - base[j] <= d; j++) low = Math.min(low, m[j][3] - base[j]);
      out.push({ i, d, w: Math.min(1, (d - low) / d) ** 2 * (i < i0 ? 0.4 : 1) });
    }
    return out;
  };
  let all = tops(6);
  if (!all.some((t) => t.i >= i0)) all = tops(4);
  const seen = m.slice(i0).map((x, k) => x[4] - base[i0 + k]);
  let best: { s: number; d: number } | null = null;
  for (const { d } of all) {
    const s = all.reduce((q, t) => { const z = (t.d - d) / (0.12 * d); return q + (Math.abs(z) < 1 ? (1 - z * z) * t.w : 0) - (t.d > d * 1.12 ? 0.75 * t.w : 0); }, 0) - seen.filter((v) => v > d * 1.12).length / seen.length;
    if (!best || s > best.s) best = { s, d };
  }
  if (!best || best.d < height * 0.08) return null;
  const { d } = best, on = all.filter((t) => Math.abs(t.d / d - 1) < 0.12);
  /*
   * Without a real swing there is no channel: the price was refused at the top, came back to the lower half, then was
   * refused again, since the band began (Airbus: its old tops belong to the structure before 2020). Two tops of a same summit (Neurones 2024-2025) are one refusal only: the author draws no top there.
   */
  const gap = (i: number) => (m[i][3] - base[i]) / d;
  const since = on.filter((t) => t.i >= i0), swings = since.reduce<number[]>((q, { i }) => {
    const p = q[q.length - 1];
    if (p !== undefined && !m.slice(p, i + 1).some((_, k) => gap(p + k) <= 0.5)) return [...q.slice(0, -1), i];
    return [...q, i];
  }, []);
  if (swings.length < 2 || swings[swings.length - 1] - since[0].i < 15) return null;
  /* Nor on a ribbon much thinner than the price, unless it was refused again and again, nor where the price spent more than a year and a half above. */
  const past = m.filter((x, k) => k >= on[0].i && x[4] - base[k] > d * 1.12).length;
  if ((d < base[n - 1] * 0.38 && swings.length < 4) || past > 18) return null;
  /* A structure can break: no top once the last two months closed above it. */
  if (seen.slice(-2).every((v) => v > d * 1.03)) return null;
  const lo = Math.max(Math.min(...on.map((t) => t.d)), d * 0.9), hi = Math.min(Math.max(...on.map((t) => t.d)), d * 1.1);
  return { up: (lo + hi) / 2, thick: Math.max(height * 0.03, hi - lo), touches: on.map((t) => ({ date: m[t.i][0], price: m[t.i][2] })) };
}
