/**
 * « Cours et risque » of a line, from its daily candles (Yahoo, /api/historique): where the price stands
 * on 52 weeks, how much it moves, its worst fall, the 20/50-day averages, the RSI, the volume, and a
 * fixed-rule reading of the last big move. No AI, no advice: every sentence comes from the rules below.
 */
import { nextTry } from '@/again';
import { readPart, writePart } from '@/keptCloses';
import { dayOf, type ClosesInfo } from '@/lineCloses';

/** `open`: missing in answers kept from an older server. */
export interface Candle { date: string; open?: number; close: number; high: number; low: number; volume: number | null }
export type CandleResults = Record<string, { currency: string | null; points: Candle[] } | { error: string }>;

const YEAR = 252;
const HALF_HOUR = 30 * 60 * 1000;
const cache = new Map<string, { at: number; p: Promise<CandleResults> }>();
/** Candles of these tickers over 5 years (one request per set, kept 30 minutes). */
/** Daily candles (5 years, or 10 for the long averages); the last one is the live price during the session. Kept `maxAge` (30 min by default). */
export function fetchCandles(tickers: string[], maxAge = HALF_HOUR, range: '5y' | '10y' | 'max' | 'heures' | 'jours' = '5y'): Promise<CandleResults> {
  const list = [...new Set(tickers)].sort();
  const key = `${range}:${list.join(',')}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < maxAge) return hit.p;
  // The server reads 12 tickers per request: more are asked in several requests.
  const chunks: string[][] = [];
  for (let i = 0; i < list.length; i += 12) chunks.push(list.slice(i, i + 12));
  const p = Promise.all(chunks.map((c) => fetch('/api/historique', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers: c, range }) })
    .then(async (r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return ((await r.json()).results ?? {}) as CandleResults; })))
    .then((parts) => Object.assign({}, ...parts) as CandleResults);
  const mine = { at: Date.now(), p }, drop = () => { if (cache.get(key) === mine) cache.delete(key); };
  // Nothing read: not kept, the next one asks again.
  p.then((r) => { if (Object.values(r).every((x) => 'error' in x)) drop(); }, drop);
  cache.set(key, mine);
  return p;
}

/** Candles as kept on this computer: columns, three times smaller. */
export interface Columns { ccy: string | null; d: string[]; o: (number | undefined)[]; c: number[]; h: number[]; l: number[]; v: (number | null)[] }
export const toColumns = (ccy: string | null, p: Candle[]): Columns => ({ ccy, d: p.map((x) => x.date), o: p.map((x) => x.open), c: p.map((x) => x.close), h: p.map((x) => x.high), l: p.map((x) => x.low), v: p.map((x) => x.volume) });
export const toCandles = (k: Columns): Candle[] => k.d.map((date, i) => ({ date, open: k.o[i] ?? undefined, close: k.c[i], high: k.h[i], low: k.l[i], volume: k.v[i] }));

/** Readings already kept: several cards of a sheet share one. */
const written = new WeakSet<Promise<CandleResults>>();

/** The candles of a title's sheet: the last ones known at once, then the new ones when they are read (tried again after a failure). Returns what stops it. */
export function watchCandles(symbol: string, range: '10y' | 'max', to: { got: (points: Candle[], currency: string | null, info: ClosesInfo) => void; failed: () => void }): () => void {
  let live = true, timer: ReturnType<typeof setTimeout> | undefined;
  const read = async (n: number) => {
    const hit = cache.get(`${range}:${symbol}`), name = `cours|${range}|${symbol}`;
    const kept = hit && Date.now() - hit.at < HALF_HOUR ? null : await readPart<Columns>(name);
    const before = kept && kept.value.d.length ? { pts: toCandles(kept.value), ccy: kept.value.ccy } : null;
    const old = kept && dayOf(kept.at) < dayOf(Date.now()) ? dayOf(kept.at) : null;
    if (!live) return;
    if (before && !n) to.got(before.pts, before.ccy, { old, failed: false });
    if (kept && before && Date.now() - kept.at < HALF_HOUR) return;
    try {
      const x = (await fetchCandles([symbol], undefined, range))[symbol];
      if (!x || !('points' in x) || !x.points.length) throw new Error('aucun cours');
      // The same prices again (market closed): the drawings stay as they are.
      const same = !!before && before.ccy === x.currency && JSON.stringify(toColumns(before.ccy, before.pts)) === JSON.stringify(toColumns(x.currency, x.points));
      const reading = cache.get(`${range}:${symbol}`)?.p;
      if (reading && !written.has(reading)) { written.add(reading); void writePart(name, toColumns(x.currency, x.points)); }
      if (live) to.got(same ? before!.pts : x.points, x.currency, { old: null, failed: false });
    } catch {
      if (!live) return;
      if (before) to.got(before.pts, before.ccy, { old, failed: true }); else to.failed();
      const wait = nextTry(n);
      if (wait) timer = setTimeout(() => void read(n + 1), wait);
    }
  };
  void read(0);
  return () => { live = false; clearTimeout(timer); };
}

export const lastYear = (pts: Candle[]) => pts.slice(-YEAR);

/** Simple moving average of the closes (null before n days). */
export function sma(pts: Candle[], n: number): (number | null)[] {
  let sum = 0;
  return pts.map((p, i) => {
    sum += p.close;
    if (i >= n) sum -= pts[i - n].close;
    return i >= n - 1 ? sum / n : null;
  });
}

/** RSI over n days (Wilder), null until there are enough days. */
export function rsi(pts: Candle[], n = 14): (number | null)[] {
  const out: (number | null)[] = pts.map(() => null);
  if (pts.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) { const d = pts[i].close - pts[i - 1].close; if (d > 0) gain += d; else loss -= d; }
  gain /= n; loss /= n;
  out[n] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = n + 1; i < pts.length; i++) {
    const d = pts[i].close - pts[i - 1].close;
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

const returns = (pts: Candle[]) => pts.slice(1).map((p, i) => (p.close / pts[i].close - 1) * 100);

/** Highest and lowest close on 52 weeks, and how far the last close is from the high. */
export function range52(pts: Candle[]) {
  const y = lastYear(pts);
  if (y.length < 2) return null;
  const closes = y.map((p) => p.close);
  const high = Math.max(...closes), low = Math.min(...closes), last = closes[closes.length - 1];
  return { high, low, last, fromHigh: (last / high - 1) * 100, position: high > low ? (last - low) / (high - low) : 1 };
}

/** Worst fall from a peak to a later low on the last year, with its dates. */
export function maxDrawdown(pts: Candle[]) {
  const y = lastYear(pts);
  let peak = y[0], best = { pct: 0, from: y[0]?.date ?? '', to: y[0]?.date ?? '' };
  for (const p of y) {
    if (p.close > peak.close) peak = p;
    const dd = (p.close / peak.close - 1) * 100;
    if (dd < best.pct) best = { pct: dd, from: peak.date, to: p.date };
  }
  return best;
}

export type RiskLabel = 'Calme' | 'Agitée' | 'Très agitée';
/** Yearly volatility (spread of daily moves × √252): under 20 % calm, 20–35 % agitated, above very agitated. */
export function riskOf(pts: Candle[]): { label: RiskLabel; vol: number; avgMove: number } | null {
  const r = returns(lastYear(pts));
  if (r.length < 40) return null;
  const mean = r.reduce((s, x) => s + x, 0) / r.length;
  const sd = Math.sqrt(r.reduce((s, x) => s + (x - mean) ** 2, 0) / (r.length - 1));
  const vol = sd * Math.sqrt(YEAR);
  const avgMove = r.reduce((s, x) => s + Math.abs(x), 0) / r.length;
  return { label: vol < 20 ? 'Calme' : vol < 35 ? 'Agitée' : 'Très agitée', vol, avgMove };
}
export const RISK_HINT = 'D’après l’ampleur des mouvements de chaque jour sur 1 an (volatilité) : moins de 20 % par an = calme, de 20 à 35 % = agitée, plus de 35 % = très agitée.';

/** Change of the close over the last n sessions (null if the history is shorter). */
export function changeOver(pts: Candle[], sessions: number): number | null {
  if (pts.length <= sessions) return null;
  return (pts[pts.length - 1].close / pts[pts.length - 1 - sessions].close - 1) * 100;
}

/** Big moves of the last 6 months: at least 3 % and twice the usual daily move. */
export function bigMoves(pts: Candle[]): { index: number; pct: number }[] {
  const r = returns(pts);
  const recent = r.slice(-YEAR);
  if (recent.length < 40) return [];
  const sd = Math.sqrt(recent.reduce((s, x) => s + x * x, 0) / recent.length);
  const out: { index: number; pct: number }[] = [];
  for (let i = Math.max(0, r.length - 126); i < r.length; i++) if (Math.abs(r[i]) >= Math.max(3, 2 * sd)) out.push({ index: i + 1, pct: r[i] });
  return out;
}

export interface Reading {
  date: string; pct: number;
  sma20: 'au-dessus' | 'passé au-dessus' | 'en dessous' | 'passé en dessous' | null;
  sma50: 'au-dessus' | 'en dessous' | null;
  broke: 'plus bas' | 'plus haut' | null; level: number | null;
  rsi: number | null; volumeRatio: number | null;
  sentence: string;
}

/** Fixed-rule reading of the session at `i` (a big move). */
export function readingAt(pts: Candle[], i: number): Reading {
  const p = pts[i], prev = pts[i - 1];
  const m20 = sma(pts, 20), m50 = sma(pts, 50), r = rsi(pts);
  const pct = (p.close / prev.close - 1) * 100;
  let sma20: Reading['sma20'] = null;
  if (m20[i] !== null && m20[i - 1] !== null) {
    const now = p.close >= m20[i]!, before = prev.close >= m20[i - 1]!;
    sma20 = now === before ? (now ? 'au-dessus' : 'en dessous') : now ? 'passé au-dessus' : 'passé en dessous';
  }
  const sma50: Reading['sma50'] = m50[i] === null ? null : p.close >= m50[i]! ? 'au-dessus' : 'en dessous';
  const win = pts.slice(Math.max(0, i - 20), i);
  const low20 = win.length >= 10 ? Math.min(...win.map((x) => x.low)) : null;
  const high20 = win.length >= 10 ? Math.max(...win.map((x) => x.high)) : null;
  const broke: Reading['broke'] = low20 !== null && p.close < low20 ? 'plus bas' : high20 !== null && p.close > high20 ? 'plus haut' : null;
  const level = broke === 'plus bas' ? low20 : broke === 'plus haut' ? high20 : null;
  const vols = win.map((x) => x.volume).filter((v): v is number => v !== null);
  const volumeRatio = p.volume !== null && vols.length >= 10 ? p.volume / (vols.reduce((s, v) => s + v, 0) / vols.length) : null;
  const rsiV = r[i];
  return { date: p.date, pct, sma20, sma50, broke, level, rsi: rsiV, volumeRatio, sentence: sentenceOf({ pct, sma20, sma50, broke, rsi: rsiV, volumeRatio }) };
}

/** The sentence: the strongest fact first, then whether the volume backs it, always « à confirmer ». */
export function sentenceOf(x: Pick<Reading, 'pct' | 'sma20' | 'sma50' | 'broke' | 'rsi' | 'volumeRatio'>): string {
  const heavy = x.volumeRatio !== null && x.volumeRatio >= 1.5;
  const light = x.volumeRatio !== null && x.volumeRatio < 0.8;
  const vol = heavy ? ' avec un volume élevé' : light ? ' avec peu de volume' : '';
  const down = x.pct < 0;
  let s: string;
  if (x.broke === 'plus bas') s = `Cassure du plus bas de 20 séances${vol} : signal de faiblesse`;
  else if (x.broke === 'plus haut') s = `Sortie par le haut des 20 dernières séances${vol} : signal de force`;
  else if (x.sma20 === 'passé en dessous') s = `Repasse sous sa moyenne de 20 jours${vol} : la tendance courte faiblit`;
  else if (x.sma20 === 'passé au-dessus') s = `Repasse au-dessus de sa moyenne de 20 jours${vol} : la tendance courte se redresse`;
  else s = `${down ? 'Forte baisse' : 'Forte hausse'}${vol}, ${x.sma50 === 'au-dessus' ? 'mais le cours reste au-dessus de sa moyenne de 50 jours' : x.sma50 === 'en dessous' ? 'et le cours reste sous sa moyenne de 50 jours' : 'sans cassure nette'}`;
  if (x.rsi !== null && x.rsi <= 30) s += ' ; le titre est proche de « survendu » (RSI bas)';
  else if (x.rsi !== null && x.rsi >= 70) s += ' ; le titre est proche de « suracheté » (RSI haut)';
  return `${s}. À confirmer à la clôture des prochains jours.`;
}

/** Were these orders really passed on their date? Not when a price is more than 8 % away from that day's close (the average cost of a bank, typed later). */
export function datedOrders(orders: { date: string; px: number }[], pts: { date: string; close: number }[]): boolean {
  return orders.every((o) => { let c: number | null = null; for (const p of pts) { if (p.date > o.date) break; c = p.close; } return c === null || Math.abs(o.px / c - 1) <= 0.08; });
}

/**
 * The same money in an ETF MSCI World, on the same dates: each buy (and sell) of the line is replayed
 * on the ETF at that day's close. Returns the % gain of each on the money still invested.
 */
export function versusFund(orders: { date: string; side: 'buy' | 'sell'; amount: number; qty: number }[], lineValue: number, fund: { date: string; close: number }[]): { line: number; fund: number; diff: number } | null {
  if (!orders.length || fund.length < 2) return null;
  const closeAt = (d: string) => { let c: number | null = null; for (const f of fund) { if (f.date > d) break; c = f.close; } return c ?? fund[0].close; };
  let units = 0, held = 0, invested = 0;
  for (const o of [...orders].sort((a, b) => a.date.localeCompare(b.date))) {
    if (o.side === 'buy') { units += o.amount / closeAt(o.date); held += o.qty; invested += o.amount; }
    else if (held > 0) { const share = Math.min(1, o.qty / held); units *= 1 - share; invested *= 1 - share; held -= o.qty; }
  }
  if (invested <= 0) return null;
  const fundValue = units * fund[fund.length - 1].close;
  return { line: (lineValue / invested - 1) * 100, fund: (fundValue / invested - 1) * 100, diff: fundValue - lineValue };
}

/**
 * 200-week moving average, day by day: the mean of the last 200 weekly closes (the current week counts with
 * its latest close). Null until 200 weeks of prices exist (about 4 years).
 */
export function sma200w(pts: Candle[], weeks = 200): (number | null)[] {
  const weekOf = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  const closes: number[] = [];
  let cur = '', sum = 0;
  return pts.map((p) => {
    const w = weekOf(p.date);
    if (w !== cur) { cur = w; closes.push(p.close); sum += p.close; if (closes.length > weeks) sum -= closes[closes.length - weeks - 1]; }
    else { sum += p.close - closes[closes.length - 1]; closes[closes.length - 1] = p.close; }
    return closes.length >= weeks ? sum / weeks : null;
  });
}
