import { buildFigures } from '@/components/analysis/chartFigures';
import { toWeekly } from '@/chartPatterns';
import { longChannel, type LongChannel } from '@/chartTrends';
import { cleanMonths, reading, type Drawing } from '@/longTerm';
import { sma, sma200w, type Candle } from '@/priceStats';
import type { ChartInput, Figure, Row, Unit } from '@/titleChart/types';
import { videoOf, type VideoDrawing } from '@/titleChart/videoZones';
import { pickZones } from '@/zonePick';

/** What the chart opens on for a unit: the first candle in sight and the figures of that stretch. */
export interface View { from: string; figs: Figure[] }
export const AVERAGES = { main: '', m20: 'Moyenne 20 jours', m50: 'Moyenne 50 jours', m200: 'Moyenne 200 jours', m200w: 'Moyenne 200 semaines', m50m: 'Moyenne 50 mois' };
export type Average = keyof typeof AVERAGES;

/** The highest and the lowest always hold the open and the close, whatever Yahoo sends. */
const row = (p: Candle): Row => { const o = p.open ?? p.close; return [p.date, o, Math.max(p.high || 0, p.close, o), Math.min(...[p.low, p.close, o].filter((x) => x > 0)), p.close, p.volume ?? 0]; };
const once = <T>(f: () => T) => { let v: { x: T } | null = null; return () => (v ??= { x: f() }).x; };
const perUnit = <T>(f: (u: Unit) => T) => { const m = new Map<Unit, T>(); return (u: Unit) => { if (!m.has(u)) m.set(u, f(u)); return m.get(u)!; }; };

/** The longest stretch up to today that holds a clean channel: the whole period, else a tenth less, down to 40 %. */
function longest(p: Candle[], log: boolean): LongChannel | null {
  for (let a = p; a.length >= p.length * 0.4 && a.length >= 60; a = a.slice(Math.round(p.length / 10))) { const c = longChannel(a, log); if (c) return c; }
  return null;
}

/** Everything the chart of a title reads, each part worked out only when it is first asked for. */
export function titleData({ symbol, unit: eu, daily, monthly, hourly }: ChartInput) {
  const months = cleanMonths(monthly ?? []), weeks = once(() => toWeekly(daily));
  const candles: Record<Unit, () => Candle[]> = { j: () => daily, s: weeks, m: () => months, h: () => hourly ?? [] };
  const rows = perUnit((u) => candles[u]().map(row));
  const units = (['h', 'j', 's', 'm'] as Unit[]).filter((u) => (u === 'h' ? !!hourly?.length : u === 'm' ? months.length > 11 : true));
  const longMean = months.length > 215 ? 200 : 50;
  /** Average of each candle: the last value known on its last day. */
  const average = (u: Unit, a: Average): (number | null)[] => {
    if (a === 'main' && u === 'm') return sma(months, longMean);
    if (a === 'm50m') { const v = sma(months, 50), by = new Map(months.map((p, i) => [p.date.slice(0, 7), v[i]])); return rows(u).map((x) => by.get(x[0].slice(0, 7)) ?? null); }
    const kind = a === 'main' ? (u === 's' ? 'm200' : 'm50') : a, vals = kind === 'm200w' ? sma200w(daily) : sma(daily, { m20: 20, m50: 50, m200: 200 }[kind]);
    const r = rows(u); let k = -1;
    return r.map((x, i) => {
      const end = u === 'm' ? `${x[0].slice(0, 7)}-31` : x[0].slice(0, 10);
      while (k + 1 < daily.length && daily[k + 1].date <= end) k++;
      /* Hours: one point a day, on its last candle. */
      return k < 0 || (u === 'h' && r[i + 1]?.[0].slice(0, 10) === x[0].slice(0, 10)) ? null : vals[k];
    });
  };
  const span = perUnit((u): Candle[] => (u === 'h' ? daily.slice(-126) : u === 'j' ? daily.slice(-252) : u === 's' ? toWeekly(daily.slice(-1260)) : months));
  const view = perUnit((u): View => {
    const h = rows('h'), monthAgo = h.length ? new Date(Date.parse(h[h.length - 1][0].slice(0, 10)) - 30 * 864e5).toISOString().slice(0, 10) : '';
    return { from: u === 'h' ? h.find((x) => x[0] >= monthAgo)?.[0] ?? '' : span(u)[0]?.date ?? '', figs: buildFigures(span(u), daily, eu, months.length ? months : undefined) };
  });
  const channels = new Map<string, LongChannel | null>();
  const channel = (u: Unit, log: boolean) => { const k = u + log; if (!channels.has(k)) channels.set(k, u === 's' || u === 'm' ? longest(span(u), log) : null); return channels.get(k)!; };
  const video: VideoDrawing | null = months.length ? videoOf(symbol) : null;
  return { symbol, eu, units, rows, average, view, channel, video, longMean, last: row(daily[daily.length - 1]), read: once((): Drawing[] => reading(months)), five: once(() => pickZones(months, 5, 0).map(({ lo, hi }) => ({ lo, hi }))) };
}
export type TitleData = ReturnType<typeof titleData>;
/** Months and weeks read the long term; days and hours the levels of the moment. */
export const isLong = (u: Unit) => u === 's' || u === 'm';
