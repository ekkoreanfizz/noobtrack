import type { Candle } from '@/priceStats';
import { pivots, settings } from '@/chartPatterns';

/**
 * More chart figures, by fixed rules on the closes (no AI, no advice): triangles, head and shoulders (and its
 * reverse), flags, the current consolidation zone and the compression of the moves.
 */
export interface Pt { date: string; close: number }
export interface Triangle { kind: 'symétrique' | 'ascendant' | 'descendant' | 'biseau montant' | 'biseau descendant'; from: string; to: string; hiAt: (iso: string) => number; loAt: (iso: string) => number; out: 'haut' | 'bas' | null }
export interface HeadShoulders { inverse: boolean; left: Pt; head: Pt; right: Pt; neck: number; confirmed: boolean }
export interface Flag { up: boolean; poleFrom: Pt; poleTo: Pt; from: string; to: string; lo: number; hi: number; polePct: number; out: boolean }
export interface Range { from: string; to: string; lo: number; hi: number; sessions: number; out: 'haut' | 'bas' | null }
export interface Compression { ratio: number; days: number }

const t = (iso: string) => new Date(`${iso}T12:00:00Z`).getTime() / 864e5;
const pt = (pts: Candle[], i: number): Pt => ({ date: pts[i].date, close: pts[i].close });
/** Straight line through points (least squares), as a function of the date. */
function fit(pts: Candle[], idx: number[]): { k: number; at: (iso: string) => number } {
  const xs = idx.map((i) => t(pts[i].date)), ys = idx.map((i) => pts[i].close);
  const mx = xs.reduce((s, x) => s + x, 0) / xs.length, my = ys.reduce((s, y) => s + y, 0) / ys.length;
  let sxy = 0, sxx = 0;
  xs.forEach((x, j) => { sxy += (x - mx) * (ys[j] - my); sxx += (x - mx) ** 2; });
  const k = sxx ? sxy / sxx : 0;
  return { k, at: (iso: string) => my + k * (t(iso) - mx) };
}

/**
 * Triangle: the last 2–3 highs and the last 2–3 lows (all within the last third of the series) on two lines that
 * close in: falling highs and rising lows = symmetric; flat highs (under 2 % a month) and rising lows = ascending;
 * falling highs and flat lows = descending; both lines going up (or down), the lows rising faster (or the highs
 * falling faster) = a rising (falling) wedge. Kept while the price is inside, or just out of it (the breakout).
 */
export function triangle(pts: Candle[]): Triangle | null {
  if (pts.length < 40) return null;
  const { w } = settings(pts.length);
  const start = Math.floor(pts.length * 2 / 3);
  const piv = pivots(pts, w).filter((p) => p.i >= start);
  const hi = piv.filter((p) => p.kind === 'high').slice(-3).map((p) => p.i), lo = piv.filter((p) => p.kind === 'low').slice(-3).map((p) => p.i);
  if (hi.length < 2 || lo.length < 2) return null;
  const H = fit(pts, hi), L = fit(pts, lo);
  const first = pts[Math.min(hi[0], lo[0])].date, last = pts[pts.length - 1];
  const ref = last.close, month = (k: number) => (k * 30) / ref;
  const flat = (k: number) => Math.abs(month(k)) < 0.02;
  const kind = H.k < 0 && L.k > 0 && !flat(H.k) && !flat(L.k) ? 'symétrique' : flat(H.k) && L.k > 0 && !flat(L.k) ? 'ascendant' : H.k < 0 && !flat(H.k) && flat(L.k) ? 'descendant'
    : H.k > 0 && L.k > H.k && !flat(H.k) ? 'biseau montant' : L.k < 0 && H.k < L.k && !flat(L.k) ? 'biseau descendant' : null;
  if (!kind) return null;
  const w0 = H.at(first) - L.at(first), w1 = H.at(last.date) - L.at(last.date);
  if (w0 <= 0 || w1 <= 0 || w1 > w0 * 0.7) return null;
  const out = last.close > H.at(last.date) * 1.01 ? 'haut' : last.close < L.at(last.date) * 0.99 ? 'bas' : null;
  return { kind, from: first, to: last.date, hiAt: H.at, loAt: L.at, out };
}

/**
 * Head and shoulders: the last three highs, the middle one at least 3 % above the two others, the shoulders within
 * 5 % of each other; the neck = the lower of the two lows between them. Reverse = the same on the lows.
 * Kept while forming (price between the neck and the head) or confirmed (past the neck, by less than the figure’s height).
 */
export function headShoulders(pts: Candle[]): HeadShoulders[] {
  if (pts.length < 40) return [];
  const { w } = settings(pts.length);
  const piv = pivots(pts, w), last = pts[pts.length - 1].close, out: HeadShoulders[] = [];
  for (const inverse of [false, true]) {
    const ext = piv.filter((p) => p.kind === (inverse ? 'low' : 'high')).map((p) => p.i).slice(-3);
    if (ext.length < 3) continue;
    const [a, b, c] = ext.map((i) => pts[i].close);
    const s = inverse ? -1 : 1;
    if (!(s * (b - a) > Math.abs(a) * 0.03 && s * (b - c) > Math.abs(c) * 0.03 && Math.abs(a / c - 1) <= 0.05)) continue;
    const between = (x: number, y: number) => pts.slice(x, y + 1).map((p) => p.close);
    const necks = [between(ext[0], ext[1]), between(ext[1], ext[2])].map((v) => (inverse ? Math.max(...v) : Math.min(...v)));
    const neck = inverse ? Math.max(...necks) : Math.min(...necks);
    const height = Math.abs(b - neck);
    const confirmed = inverse ? last > neck : last < neck;
    if (inverse ? last < b || last > neck + height : last > b || last < neck - height) continue;
    out.push({ inverse, left: pt(pts, ext[0]), head: pt(pts, ext[1]), right: pt(pts, ext[2]), neck, confirmed });
  }
  return out;
}

/**
 * Flag: a strong move (the pole: at least 10 % in 3 to 15 points, nearly straight) followed by a short pause (5 to 25 points) that gives
 * back less than half of it, in a narrow band. Looked for in the last 40 points.
 */
export function flag(pts: Candle[]): Flag | null {
  const n = pts.length;
  if (n < 30) return null;
  for (let end = n - 6; end >= Math.max(15, n - 40); end--) {
    for (let len = 3; len <= 15 && end - len >= 0; len++) {
      const a = pts[end - len].close, b = pts[end].close, move = b / a - 1;
      if (Math.abs(move) < 0.1) continue;
      const pole = pts.slice(end - len, end + 1).map((p) => p.close);
      if ((Math.max(...pole) - Math.min(...pole)) > Math.abs(b - a) * 1.15) continue;
      const up = move > 0;
      const pause = pts.slice(end + 1);
      if (pause.length < 5 || pause.length > 25) continue;
      const lo = Math.min(...pause.map((p) => p.close)), hi = Math.max(...pause.map((p) => p.close));
      const back = up ? (b - lo) / (b - a) : (hi - b) / (a - b);
      if (back > 0.5 || (hi - lo) / b > Math.abs(move) * 0.4) continue;
      const lastC = pts[n - 1].close;
      return { up, poleFrom: pt(pts, end - len), poleTo: pt(pts, end), from: pts[end + 1].date, to: pts[n - 1].date, lo, hi, polePct: move * 100, out: up ? lastC >= hi : lastC <= lo };
    }
  }
  return null;
}

/**
 * Consolidation zone: the longest run of recent points (at least 25 sessions, or 15 weeks or months) that stays in a band of at most 6 % (8 % on
 * weekly, 12 % on monthly points). If the last point just left it, it says by which side.
 */
export function consolidation(pts: Candle[], unitDays = 1): Range | null {
  const n = pts.length;
  if (n < 20) return null;
  const tol = unitDays >= 28 ? 0.12 : unitDays >= 7 ? 0.08 : 0.06;
  for (const endOff of [0, 1, 2]) {
    const end = n - 1 - endOff;
    let lo = Infinity, hi = -Infinity, k = 0;
    for (let i = end; i >= 0; i--) {
      const c = pts[i].close, nlo = Math.min(lo, c), nhi = Math.max(hi, c);
      if ((nhi - nlo) / ((nhi + nlo) / 2) > tol) break;
      lo = nlo; hi = nhi; k++;
    }
    if (k < (unitDays === 1 ? 25 : 15)) continue;
    const last = pts[n - 1].close;
    const out = endOff === 0 ? null : last > hi ? 'haut' : last < lo ? 'bas' : null;
    if (endOff > 0 && !out) continue;
    return { from: pts[end - k + 1].date, to: pts[end].date, lo, hi, sessions: k, out };
  }
  return null;
}

/**
 * Compression: the moves of the last 20 sessions against the usual ones (median of the 20-session spreads of the
 * year). Under 0.6 = the price moves much less than usual; a big move often follows, in either direction.
 */
export function compression(daily: Candle[]): Compression | null {
  if (daily.length < 260) return null;
  const r = daily.slice(1).map((p, i) => Math.log(p.close / daily[i].close));
  const sd = (a: number[]) => { const m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };
  const spreads: number[] = [];
  for (let e = r.length - 252; e <= r.length - 20; e += 5) spreads.push(sd(r.slice(e, e + 20)));
  spreads.sort((a, b) => a - b);
  const usual = spreads[Math.floor(spreads.length / 2)], now = sd(r.slice(-20));
  if (!usual) return null;
  const ratio = now / usual;
  return ratio < 0.6 ? { ratio, days: 20 } : null;
}

export interface Cup { inverse: boolean; left: Pt; bottom: Pt; right: Pt; handle: Pt | null; rim: number; depthPct: number; out: boolean }
/**
 * Cup with handle: two rims at the same level (within 5 %) at least 30 points apart, the left one a real high, a rounded bottom between them
 * (15 to 50 % lower, in the middle half of the cup, a third of the points in its lower half), then a handle: a dip
 * of 2 % up to a third of the cup, shorter than half of it. `out` = the price is back above the rims. Reverse = upside down.
 */
export function cupHandle(pts: Candle[]): Cup | null {
  const n = pts.length;
  if (n < 40) return null;
  let best: Cup | null = null, bestLen = 0;
  for (const inverse of [false, true]) {
    const v = pts.map((p) => (inverse ? -1 : 1) * Math.log(p.close));
    for (let R = n - 1; R >= n - 25 && R > 20; R--) {
      const handle = v.slice(R + 1), hLen = handle.length;
      for (let L = Math.max(0, R - 200); L <= R - 30; L++) {
        const len = R - L;
        if (len <= bestLen || Math.abs(v[L] - v[R]) > Math.log(1.05)) continue;
        const cup = v.slice(L, R + 1), rim = Math.max(v[L], v[R]);
        if (Math.max(...cup) > rim + 1e-9) continue;
        let B = L;
        for (let i = L; i <= R; i++) if (v[i] < v[B]) B = i;
        const depth = rim - v[B], pos = (B - L) / len;
        if (depth < Math.log(1 / 0.85) || depth > Math.log(2) || pos < 0.25 || pos > 0.75) continue;
        if (cup.filter((x) => x < v[B] + depth / 2).length < cup.length / 3) continue;
        if (L > 0 && Math.max(...v.slice(Math.max(0, L - 10), L)) > v[L]) continue;
        if (hLen > len / 2) continue;
        const body = handle.slice(0, -1);
        if (body.length && Math.max(...body) > rim + 1e-9) continue;
        const low = hLen ? Math.min(...handle) : rim, drop = rim - low;
        if (hLen < 3 || drop < 0.02 || drop > depth / 3) continue;
        const hi = hLen ? R + 1 + handle.indexOf(low) : -1;
        best = { inverse, left: pt(pts, L), bottom: pt(pts, B), right: pt(pts, R), handle: hi > 0 ? pt(pts, hi) : null, rim: pts[v[L] >= v[R] ? L : R].close, depthPct: (1 - Math.exp(-depth)) * 100, out: v[n - 1] > rim };
        bestLen = len;
      }
    }
  }
  return best;
}
