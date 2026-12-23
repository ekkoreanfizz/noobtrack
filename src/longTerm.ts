import type { Candle } from '@/priceStats';

/*
 * Long-term reading of a title on its monthly candles, the way it is done by hand: a few wide horizontal zones where
 * the price turned for good, one big line under the lows and one over the highs, each drawn as a band.
 */

/** A turn of the price: the end of a candle body that no other passes for `dom` months on each side. */
interface Turn { i: number; at: number; top: boolean; body: number; wick: number; dom: number; size: number }
export interface BigZone { lo: number; hi: number; first: string; last: string; touches: number; flipped: boolean; score: number; contacts: { date: string; price: number }[] }
export interface BigLine { kind: 'support' | 'resistance'; from: { date: string; price: number }; perMonth: number; thick: number; touches: { date: string; price: number }[]; brokenAt: string | null; now: number; channel?: { up: number; touches: { date: string; price: number }[] } }

const LOOK = 300;
const month = (iso: string) => +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1;

/** Height of the prices, without the 3 % highest and lowest months. */
function height(pts: Candle[]): number {
  const c = pts.map((p) => p.close).sort((a, b) => a - b);
  return c[Math.floor(c.length * 0.97)] - c[Math.floor(c.length * 0.03)];
}

/** Yahoo's old months sometimes hold an impossible open or low (half the price, or zero): brought back to the candle's own prices. */
export function cleanMonths(pts: Candle[]): Candle[] {
  return pts.map((p, i) => {
    const prev = pts[i - 1]?.close ?? p.close, far = (v: number) => Math.abs(v / prev - 1);
    const open = p.open && !(far(p.open) > 0.35 && far(p.close) < 0.2) ? p.open : prev, lo = Math.min(open, p.close), hi = Math.max(open, p.close);
    return { ...p, open, low: p.low > lo * 0.6 ? Math.min(p.low, lo) : lo, high: p.high < hi * 1.6 ? Math.max(p.high, hi) : hi };
  });
}

function turns(pts: Candle[]): Turn[] {
  const n = pts.length, out: Turn[] = [];
  const hi = pts.map((p) => Math.max(p.open ?? p.close, p.close)), lo = pts.map((p) => Math.min(p.open ?? p.close, p.close));
  for (let i = 1; i < n - 1; i++) for (const top of [true, false]) {
    const v = top ? hi : lo, s = top ? 1 : -1, o = top ? lo : hi;
    let a = i, b = i;
    while (a > 0 && s * v[a - 1] <= s * v[i]) a--;
    while (b < n - 1 && s * v[b + 1] <= s * v[i]) b++;
    const dom = Math.min(a > 0 ? i - a : Math.max(i, 24), b < n - 1 ? b - i : Math.max(b - i, Math.min(12, n - 1 - i)));
    if (dom < 2) continue;
    const move = (x: number[]) => (top ? v[i] / Math.min(...x) : Math.max(...x) / v[i]) - 1;
    const size = Math.min(move(o.slice(Math.max(0, i - 18), i + 1)), move(o.slice(i, i + 19)));
    if (size < 0.1) continue;
    /* The tip of the turn is often on the month just before or after the one with the furthest body */
    const at = [i, i - 1, i + 1].sort((p, q) => (top ? pts[q].high - pts[p].high : pts[p].low - pts[q].low))[0];
    out.push({ i, at, top, body: v[i], wick: top ? pts[at].high : pts[at].low, dom, size });
  }
  return out;
}

/** An extreme: the tip of a monthly candle that no other tip passes for `dom` months on each side. This is what the eye sees first. */
interface Tip { i: number; top: boolean; v: number; dom: number }
function tips(pts: Candle[], min: number): Tip[] {
  const n = pts.length, out: Tip[] = [];
  for (let i = 1; i < n - 1; i++) for (const top of [true, false]) {
    const f = (p: Candle) => (top ? p.high : -p.low), v = f(pts[i]);
    let a = i, b = i;
    while (a > 0 && f(pts[a - 1]) <= v) a--;
    while (b < n - 1 && f(pts[b + 1]) <= v) b++;
    /* The last extreme has few months after it: it counts from the third on */
    const dom = Math.min(a > 0 ? i - a : 36, b < n - 1 ? b - i : Math.max(b - i, Math.min(12, (n - 1 - i) * 4)));
    if (dom >= min) out.push({ i, top, v: Math.abs(v), dom });
  }
  return out;
}

/**
 * The supports under the price (or ceilings above it), at most `max`, nearest first. By hand a zone is laid on the last
 * big tops and lows the price would meet on its way, as thick as 5 to 6 % of the height of the chart. An extreme counts in full
 * when its tip is inside, a little less when only its candle crosses the zone. Older ones weigh less.
 */
export function bigZones(monthly: Candle[], max = 3, above = false): BigZone[] {
  const pts = cleanMonths(monthly.slice(-LOOK)), n = pts.length;
  if (n < 36) return [];
  const last = pts[n - 1].close, tall = Math.max(...pts.map((p) => p.high)) - Math.min(...pts.map((p) => p.low));
  const all = tips(pts, 6).map((t) => {
    const ends = pts.slice(Math.max(0, t.i - 1), t.i + 2).map((p) => (t.top ? Math.max(p.open ?? p.close, p.close) : Math.min(p.open ?? p.close, p.close)));
    return { ...t, body: t.top ? Math.max(...ends) : Math.min(...ends) };
  });
  const found: { w: number; lo: number; hi: number; in: (Tip & { body: number })[] }[] = [];
  for (const c of all) for (const e of [c.v, c.body]) {
    const half = Math.min(Math.max(0.055 * tall, 0.06 * e), 0.3 * e) / 2, lo = e - half, hi = e + half;
    /* A floor glued to the price says nothing of where a fall would stop: 8 % under it at least */
    if (above ? e < last * 1.03 : e > last * 0.92) continue;
    const held: typeof all = [];
    let w = 0;
    for (const t of all) {
      if (held.length && t.i - held[held.length - 1].i < 5) continue;
      const tip = t.v >= lo && t.v <= hi, across = Math.max(t.v, t.body) >= lo && Math.min(t.v, t.body) <= hi;
      if (!tip && !across) continue;
      w += (tip ? 1 : 0.6) * Math.min(t.dom, 36) ** 0.7 * Math.exp((t.i - n + 1) / 120);
      held.push(t);
    }
    found.push({ lo, hi, in: held, w });
  }
  const best = Math.max(0, ...found.map((z) => z.w)), kept: typeof found = [];
  for (const z of found.sort((a, b) => b.w - a.w)) if (z.w >= 0.2 * best && kept.every((y) => z.lo > y.hi + 0.04 * tall || z.hi + 0.04 * tall < y.lo)) kept.push(z);
  return kept.sort((a, b) => (above ? a.lo - b.lo : b.hi - a.hi)).slice(0, max).map((z) => ({
    lo: z.lo, hi: z.hi, score: z.w, first: pts[z.in[0].i].date, last: pts[z.in[z.in.length - 1].i].date, touches: z.in.length, flipped: z.in.some((t) => t.top !== above),
    contacts: z.in.map((t) => ({ date: pts[t.i].date, price: t.v >= z.lo && t.v <= z.hi ? t.v : Math.min(Math.max(t.body, z.lo), z.hi) })),
  }));
}

/**
 * The big line under the lows (support) or over the highs (resistance), straight on a linear scale. It joins at least
 * two major turns a year apart, and no month closes beyond it. A resistance may have been passed since: `brokenAt`.
 */
export function bigLine(monthly: Candle[], kind: 'support' | 'resistance'): BigLine | null {
  const pts = cleanMonths(monthly.slice(-LOOK)), n = pts.length;
  if (n < 36) return null;
  const up = kind === 'resistance', s = up ? 1 : -1, last = pts[n - 1].close, thick = 0.045 * height(pts), x = pts.map((p) => month(p.date));
  const all = turns(pts).filter((t) => t.top === up && t.dom >= 8 && t.size >= 0.12);
  const found: { score: number; line: BigLine }[] = [];
  for (const a of all) for (const b of all) {
    if (b.i - a.i < 12) continue;
    const slope = (b.wick - a.wick) / (x[b.at] - x[a.at]), at = (i: number) => a.wick + slope * (x[i] - x[a.at]);
    let cut = -1, over = 0, run = 0;
    for (let i = a.i; i < n && cut < 0; i++) {
      if (s * (pts[i].close - at(i)) > thick) { over++; run++; } else run = 0;
      if (run === 3 || over > 4 || (run && i === n - 1)) cut = i - run + 1;
    }
    if (cut >= 0 && (!up || slope >= 0 || cut <= b.i + 2 || n - cut > 36)) continue;
    const now = at(n - 1);
    if (!up && (now < last * 0.35 || now > last * 1.02)) continue;
    if (up && (now > last * 2 || now < last * 0.4 || (cut < 0 && now < last * 0.98))) continue;
    const held: Turn[] = [];
    for (const t of all) if (t.i >= a.i && (cut < 0 || t.i < cut) && Math.abs(t.wick - at(t.at)) <= thick && (!held.length || t.i - held[held.length - 1].i >= 5)) held.push(t);
    if (held.length < 2) continue;
    const span = x[held[held.length - 1].i] - x[a.i];
    const score = held.reduce((q, t) => q + Math.min(t.dom, 36) * Math.min(t.size, 0.5), 0) * Math.min(span, 120) ** 0.5 * (held.length > 2 ? 1.5 : 1);
    found.push({ score, line: { kind, from: { date: pts[a.at].date, price: a.wick }, perMonth: slope, thick, touches: held.map((t) => ({ date: pts[t.at].date, price: t.wick })), brokenAt: cut < 0 ? null : pts[cut].date, now } });
  }
  /* A line held by four lows has proved itself: the nearest one to the price. Otherwise the most important one. */
  const proven = up ? [] : found.filter((f) => f.line.touches.length >= 4).sort((p, q) => q.line.now - p.line.now);
  return (proven[0] ?? found.sort((p, q) => q.score - p.score)[0])?.line ?? null;
}

/**
 * The trend of today: the line under the lows nearest to the price that at least two big lows hold, one of them being a
 * low that held 18 months. When the tops follow the same slope, its parallel over them makes a channel.
 */
export function trendLine(monthly: Candle[]): BigLine | null {
  const pts = cleanMonths(monthly.slice(-LOOK)), n = pts.length;
  if (n < 36) return null;
  const last = pts[n - 1].close, x = pts.map((p) => month(p.date)), low = tips(pts, 9).filter((t) => !t.top), high = tips(pts, 6).filter((t) => t.top);
  const found: { score: number; line: BigLine }[] = [];
  for (const a of low) for (const b of low) {
    if (b.i - a.i < 15 || b.v <= a.v || Math.max(a.dom, b.dom) < 18 || n - 1 - b.i > 96) continue;
    const slope = (b.v - a.v) / (x[b.i] - x[a.i]), at = (i: number) => a.v + slope * (x[i] - x[a.i]), now = at(n - 1);
    const reach = pts.slice(a.i), thick = 0.035 * (Math.max(...reach.map((p) => p.high)) - Math.min(...reach.map((p) => p.low)));
    if (now > last * 1.03 || now < last * 0.25) continue;
    if (reach.filter((p, i) => p.close < at(a.i + i) - thick).length > 1) continue;
    const held: Tip[] = [];
    for (const t of low) if (t.i >= a.i && Math.abs(t.v - at(t.i)) <= thick && (!held.length || t.i - held[held.length - 1].i >= 5)) held.push(t);
    const span = x[held[held.length - 1].i] - x[a.i];
    const line: BigLine = { kind: 'support', from: { date: pts[a.i].date, price: a.v }, perMonth: slope, thick, touches: held.map((t) => ({ date: pts[t.i].date, price: t.v })), brokenAt: null, now };
    found.push({ score: held.reduce((q, t) => q + Math.min(t.dom, 36) ** 0.5, 0) * Math.min(span, 96) ** 0.5 * (now / last) * (held.length > 2 ? 1 : 0.7), line });
    const lid = high.filter((t) => t.i >= a.i).map((t) => ({ t, d: t.v - at(t.i) })).sort((p, q) => q.d - p.d);
    for (const l of lid.slice(0, 2)) {
      if (now + l.d < last * 0.9 || now + l.d > last * 2.2) continue;
      const on = lid.filter((q) => Math.abs(q.d - l.d) <= thick * 1.5).map((q) => q.t).sort((p, q) => p.i - q.i).filter((t, i, r) => !i || t.i - r[i - 1].i >= 5);
      if (on.length > 1 && x[on[on.length - 1].i] - x[on[0].i] >= 18) { line.channel = { up: l.d, touches: on.map((t) => ({ date: pts[t.i].date, price: t.v })) }; break; }
    }
  }
  /* A line under half the price says little of today, unless its channel holds the tops too */
  return found.filter((f) => f.line.now > last * 0.4 || f.line.channel).sort((p, q) => q.score - p.score)[0]?.line ?? null;
}

/** Price of a line at a date. */
export const lineAt = (l: BigLine, iso: string) => l.from.price + l.perMonth * (month(iso) - month(l.from.date));

/** What a zone has already done: times it pushed the price back down or up, and the last time it was crossed for good. */
export interface Past { ceilings: number; floors: number; crossed: { date: string; up: boolean } | null; sinceCross: number; fromBelow: boolean }
export type Drawing = { role: 'arrivee' | 'secours' | 'obstacle'; zone: BigZone; past: Past; line?: undefined } | { role: 'tendance' | 'couvercle'; line: BigLine; zone?: undefined; past?: undefined };

/**
 * The visits of the price to a zone (2 % around it). It came from below and left below: the zone was a ceiling. From
 * above and back above: a floor. Out on the other side: crossed. Leaving by less than 5 % within a year does not count.
 */
export function zonePast(monthly: Candle[], z: { lo: number; hi: number }): Past {
  const pts = cleanMonths(monthly.slice(-LOOK)), n = pts.length, lo = z.lo * 0.98, hi = z.hi * 1.02, out: Past = { ceilings: 0, floors: 0, crossed: null, sinceCross: 0, fromBelow: false };
  for (let k = 0; k < n; k++) {
    if (pts[k].high < lo || pts[k].low > hi) continue;
    const a = k;
    while (k < n && pts[k].high >= lo && pts[k].low <= hi) k++;
    if (a) out.fromBelow = pts[a - 1].close < z.lo;
    if (!a || k === n) continue;
    const below = pts[a - 1].close < z.lo, left = pts[k].close < z.lo, after = pts.slice(k, k + 12).map((p) => p.close);
    if (below !== left) { out.crossed = { date: pts[k].date, up: below }; out.sinceCross = 0; continue; }
    if ((left ? 1 - Math.min(...after) / z.lo : Math.max(...after) / z.hi - 1) < 0.05) continue;
    if (left) out.ceilings++; else out.floors++;
    out.sinceCross++;
  }
  return out;
}

/**
 * What deserves to be drawn, at most 4 things, each answering one question: which way is it going (the trend, with its
 * channel when it has one), what holds it back, where would a fall stop, and where next.
 * A zone is kept only when it has already turned the price.
 */
export function reading(monthly: Candle[]): Drawing[] {
  if (monthly.length < 36) return [];
  const last = monthly[monthly.length - 1].close, out: Drawing[] = [], sup = trendLine(monthly) ?? bigLine(monthly, 'support'), res = bigLine(monthly, 'resistance');
  const proven = (above: boolean) => bigZones(monthly, 6, above).map((zone) => ({ zone, past: zonePast(monthly, zone) })).filter((z) => z.past.ceilings + z.past.floors > 0);
  /* The price came from below and is still inside: the zone is what it has to get through, not what holds it. */
  const all = proven(false), inside = all.find((z) => z.past.fromBelow && last <= z.zone.hi), [first, next] = all.filter((z) => z !== inside);
  if (first) out.push({ role: 'arrivee', ...first });
  if (next) out.push({ role: 'secours', ...next });
  if (sup) out.push({ role: 'tendance', line: sup });
  /* The top of the channel already says what holds it back. Otherwise the nearest ceiling, or else the line over the highs. */
  if (sup?.channel) {
    out.push({ role: 'couvercle', line: { ...sup, kind: 'resistance', from: { date: sup.from.date, price: sup.from.price + sup.channel.up }, touches: sup.channel.touches, now: sup.now + sup.channel.up } });
    return out;
  }
  const ceiling = inside ?? proven(true).find((z) => z.zone.lo < last * 1.6 && (!first || z.zone.lo > first.zone.hi));
  if (ceiling) out.push({ role: 'obstacle', ...ceiling });
  else if (res && (res.brokenAt || res.now < last * 1.6)) out.push({ role: 'couvercle', line: res });
  return out;
}
