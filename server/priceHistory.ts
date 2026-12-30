import { said } from '../src/said';
import { toYahooSymbol } from './stockQuotes';
import { askYahoo } from './yahooAsk';
import { daysOf, FEW, fillMonths, isFuture, monthsOf } from './futuresHistory';
import { zoneDay } from './zoneDay';

/**
 * POST /api/historique { tickers: string[], range?: '1y' | '2y' | '5y' | '10y' | 'max' | 'heures' | 'jours' }
 * ('max' = all the history Yahoo has, in monthly candles: Yahoo answers monthly for it anyway;
 *  'heures' = hourly candles, about 3 years, dated 'YYYY-MM-DDTHH:00' at the exchange;
 *  'jours' = all the daily candles, for the backtest of the figures)
 * Daily candles of each line, for « Cours et risque » (52 weeks, risk, averages, RSI, volume):
 *   → { results: { [ticker]: { currency, points: [{ date, open, close, high, low, volume }] } | { error } } }
 */
const SYMBOL_RE = /^[A-Za-z0-9^.=:_-]{1,20}$/;
const HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
const RANGES = new Set(['1y', '2y', '5y', '10y', 'max', 'heures', 'jours']);
const MAX = 12;

export interface Candle { date: string; open: number; close: number; high: number; low: number; volume: number | null }

/** Candles out of a chart answer; days without a close are left out. `monthly`: the live point Yahoo adds joins its month. */
export function parseCandles(data: unknown, monthly = false): { currency: string | null; points: Candle[] } {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = (data as any)?.chart?.result?.[0];
  const ts: number[] = result?.timestamp ?? [];
  const q = result?.indicators?.quote?.[0] ?? {};
  // The day at the exchange: Yahoo dates a month from its first day at midnight there, summer time included.
  const day = zoneDay(result?.meta?.exchangeTimezoneName || 'UTC');
  const points: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const c = q.close?.[i];
    if (typeof c !== 'number' || !(c > 0)) continue;
    const o = typeof q.open?.[i] === 'number' && q.open[i] > 0 ? q.open[i] : c;
    const h = typeof q.high?.[i] === 'number' && q.high[i] > 0 ? q.high[i] : c;
    const l = typeof q.low?.[i] === 'number' && q.low[i] > 0 ? q.low[i] : c;
    const v = typeof q.volume?.[i] === 'number' && q.volume[i] > 0 ? q.volume[i] : null;
    const date = day(ts[i] * 1000);
    const point = { date, open: +o.toFixed(4), close: +c.toFixed(4), high: +h.toFixed(4), low: +l.toFixed(4), volume: v };
    const prev = points[points.length - 1];
    if (monthly && prev && prev.date.slice(0, 7) === date.slice(0, 7)) {
      points[points.length - 1] = { ...prev, close: point.close, high: Math.max(prev.high, point.high), low: Math.min(prev.low, point.low), volume: Math.max(prev.volume ?? 0, v ?? 0) || null };
      continue;
    }
    // Yahoo can repeat the last day (live point): keep the latest one.
    if (points.length && points[points.length - 1].date === date) points[points.length - 1] = point; else points.push(point);
  }
  // Yahoo often leaves the last session without a close, while its live price is there: that session is kept.
  const { regularMarketPrice: live, regularMarketTime: time } = result?.meta ?? {};
  const last = points[points.length - 1], today = typeof time === 'number' ? day(time * 1000) : '';
  if (!monthly && last && typeof live === 'number' && live > 0 && today > last.date) points.push({ date: today, open: +live.toFixed(4), close: +live.toFixed(4), high: +live.toFixed(4), low: +live.toFixed(4), volume: null });
  return { currency: typeof result?.meta?.currency === 'string' ? result.meta.currency : null, points };
}

/** Hourly candles, dated from the hour at the exchange; Yahoo's half hours (New York opens at 9:30) join their hour. */
export function parseHours(data: unknown): { currency: string | null; points: Candle[] } {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = (data as any)?.chart?.result?.[0];
  const ts: number[] = result?.timestamp ?? [], q = result?.indicators?.quote?.[0] ?? {};
  const hour = zoneDay(result?.meta?.exchangeTimezoneName || 'UTC', true);
  const points: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const v = [q.open?.[i], q.high?.[i], q.low?.[i], q.close?.[i]];
    if (!v.every((x) => typeof x === 'number' && x > 0)) continue;
    const [open, high, low, close] = v.map((x: number) => +x.toFixed(4)), volume = q.volume?.[i] || null;
    const date = hour(ts[i] * 1000), prev = points[points.length - 1];
    if (prev?.date === date) points[points.length - 1] = { ...prev, close, high: Math.max(prev.high, high), low: Math.min(prev.low, low), volume: (prev.volume ?? 0) + (volume ?? 0) || null };
    else points.push({ date, open, high: Math.max(open, high, close), low: Math.min(open, low, close), close, volume });
  }
  return { currency: typeof result?.meta?.currency === 'string' ? result.meta.currency : null, points };
}

/** Weekdays of the last 40 days without a daily candle (closed days included: nothing is found for them). */
export function missingDays(points: Candle[]): string[] {
  const first = points[0]?.date, last = points[points.length - 1]?.date, out: string[] = [];
  if (!first || !last) return out;
  for (let t = Math.max(Date.parse(first), Date.parse(last) - 40 * 864e5) + 864e5; t < Date.parse(last); t += 864e5) {
    const d = new Date(t), iso = d.toISOString().slice(0, 10);
    if (d.getUTCDay() % 6 && !/-(01-01|12-25)$/.test(iso)) out.push(iso);
  }
  const have = new Set(points.map((p) => p.date));
  return out.filter((d) => !have.has(d));
}

/** Yahoo sometimes forgets a session in the daily candles of a European fund while its hours are there: that day is made from them. */
export function fillDays(points: Candle[], hours: Candle[]): Candle[] {
  const holes = new Set(missingDays(points)), made = new Map<string, Candle>();
  for (const h of hours) {
    const date = h.date.slice(0, 10), d = made.get(date);
    if (!holes.has(date)) continue;
    made.set(date, d ? { ...d, close: h.close, high: Math.max(d.high, h.high), low: Math.min(d.low, h.low) } : { ...h, date, volume: null });
  }
  return made.size ? [...points, ...made.values()].sort((a, b) => (a.date < b.date ? -1 : 1)) : points;
}

/** The hours of a title that misses days, kept 6 hours: the same holes are asked for by several pages. */
const hoursKept = new Map<string, { at: number; points: Candle[] }>();
async function withoutHoles(host: string, symbol: string, points: Candle[]): Promise<Candle[]> {
  if (!missingDays(points).length) return points;
  let hit = hoursKept.get(symbol);
  if (!hit || Date.now() - hit.at > 6 * 36e5) {
    try {
      const r = await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1h&range=3mo`, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36', Accept: 'application/json' } });
      if (!r.ok) return points;
      hit = { at: Date.now(), points: parseHours(await r.json()).points };
      hoursKept.set(symbol, hit);
    } catch { return points; }
  }
  return fillDays(points, hit.points);
}

/** A commodity: its months are made from its days. Without days, the longer of the weeks and of Yahoo's months, completed by the hours; its days then come from the hours too. */
async function fetchFuture(symbol: string, range: string): Promise<{ currency: string | null; points: Candle[] }> {
  const got = await fetchOne(symbol, range === 'max' ? 'jours' : range);
  if (range === 'heures') return got;
  if (got.points.length >= FEW) return range === 'max' ? { ...got, points: monthsOf(got.points) } : got;
  const read = (r: string) => fetchOne(symbol, r).then((x) => x.points, () => [] as Candle[]);
  const [hours, weeks, months] = await Promise.all([read('heures'), range === 'max' ? read('semaines') : [], range === 'max' ? read('max') : []]), days = daysOf(hours);
  if (range !== 'max') return days.length > got.points.length ? { ...got, points: days } : got;
  const fromWeeks = monthsOf(weeks);
  return { ...got, points: fillMonths(fromWeeks.length > months.length ? fromWeeks : months, monthsOf(days)) };
}

async function fetchOne(symbol: string, range: string): Promise<{ currency: string | null; points: Candle[] }> {
  let last: Error | null = null;
  for (const host of HOSTS) {
    // 'range=max' gives quarters for the oldest indices (S&P 500): with dates instead, Yahoo keeps the months.
    const span = range === 'semaines' ? `interval=1wk&period1=0&period2=${Math.ceil(Date.now() / 1000)}` : range === 'max' || range === 'jours' ? `interval=${range === 'max' ? '1mo' : '1d'}&period1=0&period2=${Math.ceil(Date.now() / 1000)}` : range === 'heures' ? 'interval=1h&range=730d' : `interval=1d&range=${range}`;
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?${span}`;
    try {
      const { ok, status, data } = await askYahoo(url);
      if (!ok) { last = new Error(`HTTP ${status}`); continue; }
      const out = range === 'heures' ? parseHours(data) : parseCandles(data, range === 'max');
      if (out.points.length) return range === 'heures' || range === 'max' || range === 'semaines' ? out : { ...out, points: await withoutHoles(host, symbol, out.points) };
      last = new Error('aucun cours');
    } catch (e) {
      last = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw last ?? new Error('échec');
}

export async function handlePriceHistory(input: unknown): Promise<{ status: number; json: unknown }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body = (input ?? {}) as any;
  const tickers: string[] = Array.isArray(body?.tickers) ? body.tickers.filter((t: unknown) => typeof t === 'string' && SYMBOL_RE.test(t)).slice(0, MAX) : [];
  const range = RANGES.has(body?.range) ? body.range : '1y';
  if (!tickers.length) return { status: 400, json: { error: 'tickers attendus' } };
  const out: Record<string, { currency: string | null; points: Candle[] } | { error: string }> = {};
  await Promise.all(tickers.map(async (t) => {
    try { const s = toYahooSymbol(t); out[t] = await (isFuture(s) ? fetchFuture : fetchOne)(s, range); } catch (e) { out[t] = { error: said(e, 'échec') }; }
  }));
  return { status: 200, json: { results: out } };
}
