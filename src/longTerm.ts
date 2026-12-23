import type { Candle } from '@/priceStats';

/*
 * Long-term reading of a title on its monthly candles, the way it is done by hand: a few wide horizontal zones where
 * the price turned for good, one big line under the lows and one over the highs, each drawn as a band.
 */

/** A turn of the price: the end of a candle body that no other passes for `dom` months on each side. */
interface Turn { i: number; at: number; top: boolean; body: number; wick: number; dom: number; size: number }
export interface BigZone { lo: number; hi: number; first: string; last: string; touches: number; flipped: boolean; score: number; contacts: { date: string; price: number }[] }
export interface BigLine { kind: 'support' | 'resistance'; from: { date: string; price: number }; perMonth: number; thick: number; touches: { date: string; price: number }[]; brokenAt: string | null; now: number }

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

/**
 * The big supports under the price (or resistances above it), at most `max`. A zone is worth the size and the length of the turns it holds,
 * more when it was both a ceiling and a floor, less when the price spent years inside it.
 */
export function bigZones(monthly: Candle[], max = 3, above = false): BigZone[] {
  const pts = cleanMonths(monthly.slice(-LOOK)), n = pts.length;
  if (n < 36) return [];
  const last = pts[n - 1].close, H = height(pts), all = turns(pts), found: { s: number; lo: number; hi: number; in: Turn[] }[] = [];
  for (const c of new Set(all.flatMap((t) => [t.body, t.wick]))) {
    if (above ? c < last || c > last * 2.5 : c > last || c < last * 0.3) continue;
    const thick = Math.min(Math.max(0.08 * H, 0.05 * c), 0.15 * c);
    for (const k of [0.95, 0.5, 0.05]) {
      const lo = c - thick * k, hi = lo + thick, held: Turn[] = [];
      if (above ? lo < last : (lo + hi) / 2 > last) continue;
      const inside = (v: number) => v >= lo && v <= hi;
      let s = 0;
      for (const t of all) {
        if (!(inside(t.body) || inside(t.wick)) || (held.length && t.i - held[held.length - 1].i < 4)) continue;
        s += Math.min(t.dom, 36) ** 0.7 * Math.min(t.size, 0.5);
        held.push(t);
      }
      if (!held.length) continue;
      if (held.some((t) => t.top) && held.some((t) => !t.top)) s *= 1.5;
      found.push({ s: s / (1 + 0.25 * pts.filter((p) => inside(p.close)).length / 12), lo, hi, in: held });
    }
  }
  const out: typeof found = [];
  for (const z of found.sort((a, b) => b.s - a.s)) {
    if (out.every((y) => z.lo > y.hi * 1.1 || z.hi * 1.1 < y.lo)) out.push(z);
    if (out.length === max) break;
  }
  return out.sort((a, b) => b.hi - a.hi).map((z) => ({
    lo: z.lo, hi: z.hi, score: z.s, first: pts[z.in[0].i].date, last: pts[z.in[z.in.length - 1].i].date, touches: z.in.length, flipped: z.in.some((t) => t.top !== above),
    contacts: z.in.map((t) => (t.wick >= z.lo && t.wick <= z.hi ? { date: pts[t.at].date, price: t.wick } : { date: pts[t.i].date, price: t.body })),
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
 * What deserves to be drawn, at most 4 things, each answering one question: which way is it going (the line under the
 * lows), what holds it back (the line over the highs, or else a ceiling), where would a fall stop, and where next.
 * A zone is kept only when it has already turned the price at least twice.
 */
export function reading(monthly: Candle[]): Drawing[] {
  if (monthly.length < 36) return [];
  const last = monthly[monthly.length - 1].close, out: Drawing[] = [], sup = bigLine(monthly, 'support'), res = bigLine(monthly, 'resistance');
  const proven = (above: boolean, max = 3) => bigZones(monthly, max, above).map((zone) => ({ zone, past: zonePast(monthly, zone) })).filter((z) => z.past.ceilings + z.past.floors > 1);
  /* The price came from below and is still inside: the zone is what it has to get through, not what holds it. */
  const entering = (z: { zone: BigZone; past: Past }) => z.past.fromBelow && last <= z.zone.hi;
  /* The most important ones first; lesser ones only when fewer than two of these have proved themselves. */
  const holds = (z: { zone: BigZone; past: Past }) => !entering(z);
  const all = proven(false), big = all.filter(holds), under = big.length > 1 ? big : proven(false, 6).filter(holds), next = under.slice(1).sort((a, b) => b.zone.score - a.zone.score)[0];
  if (under[0]) out.push({ role: 'arrivee', ...under[0] });
  if (next) out.push({ role: 'secours', ...next });
  if (sup) out.push({ role: 'tendance', line: sup });
  /* What holds it back: the zone it is trying to get through, else the line over the highs, else the nearest ceiling. A lid far above says nothing about today. */
  const inside = all.find(entering), ceiling = proven(true).pop();
  if (inside) out.push({ role: 'obstacle', ...inside });
  else if (res && (res.brokenAt || res.now < last * 1.6)) out.push({ role: 'couvercle', line: res });
  else if (ceiling && ceiling.zone.lo < last * 1.6) out.push({ role: 'obstacle', ...ceiling });
  return out;
}
