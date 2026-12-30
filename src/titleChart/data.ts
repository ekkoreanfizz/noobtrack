import { buildFigures } from '@/components/analysis/chartFigures';
import { toWeekly } from '@/chartPatterns';
import { longChannel, type LongChannel } from '@/chartTrends';
import { cleanMonths, reading, type Drawing } from '@/longTerm';
import { rsi, sma, type Candle } from '@/priceStats';
import { RSI_N } from '@/titleChart/rsiPane';
import type { ChartInput, Figure, Row, Unit } from '@/titleChart/types';
import { readsAsFund } from '@/titleChart/fundZones';
import { bandOf, drawingOf, standing, type VideoBand, type VideoDrawing } from '@/titleChart/videoZones';
import { calmLows, calmZones } from '@/titleChart/excess';
import { pickZones } from '@/zonePick';

/** What the chart opens on for a unit: the first candle in sight and the figures of that stretch. */
export interface View { from: string; figs: Figure[] }
/** Averages of the last candles, whatever a candle stands for, as on other charts. */
export const AVERAGES = [10, 30, 100, 200] as const;
export type Average = (typeof AVERAGES)[number];

/** The highest and the lowest always hold the open and the close, whatever Yahoo sends. */
const row = (p: Candle): Row => { const o = p.open ?? p.close; return [p.date, o, Math.max(p.high || 0, p.close, o), Math.min(...[p.low, p.close, o].filter((x) => x > 0)), p.close, p.volume ?? 0]; };
const once = <T>(f: () => T) => { let v: { x: T } | null = null; return () => (v ??= { x: f() }).x; };
const perUnit = <T>(f: (u: Unit) => T) => { const m = new Map<Unit, T>(); return (u: Unit) => { if (!m.has(u)) m.set(u, f(u)); return m.get(u)!; }; };

/** The longest stretch up to today that holds a clean channel: the whole period, else a tenth less, down to 40 %. */
function longest(p: Candle[]): LongChannel | null {
  for (let a = p; a.length >= p.length * 0.4 && a.length >= 60; a = a.slice(Math.round(p.length / 10))) { const c = longChannel(a); if (c) return c; }
  return null;
}

/** Everything the chart of a title reads, each part worked out only when it is first asked for. */
export function titleData(input: ChartInput) {
  const { symbol, unit: eu, daily, monthly, hourly, alone, splits = [] } = input;
  const months = cleanMonths(monthly ?? []), weeks = once(() => toWeekly(daily));
  const candles: Record<Unit, () => Candle[]> = { j: () => daily, s: weeks, m: () => months, h: () => hourly ?? [] };
  const rows = perUnit((u) => candles[u]().map(row));
  const units = (['h', 'j', 's', 'm'] as Unit[]).filter((u) => (u === 'h' ? !!hourly?.length : u === 'm' ? months.length > 11 : true));
  /** The months without their downward excesses: where a support starts and holds. */
  const calm = once(() => calmLows(rows('m')));
  const average = (u: Unit, n: Average) => sma(candles[u](), n), mood = (u: Unit, n = RSI_N) => rsi(candles[u](), n);
  const span = perUnit((u): Candle[] => (u === 'h' ? daily.slice(-126) : u === 'j' ? daily.slice(-252) : u === 's' ? toWeekly(daily.slice(-1260)) : months));
  const view = perUnit((u): View => {
    const h = rows('h'), monthAgo = h.length ? new Date(Date.parse(h[h.length - 1][0].slice(0, 10)) - 30 * 864e5).toISOString().slice(0, 10) : '';
    return { from: u === 'h' ? h.find((x) => x[0] >= monthAgo)?.[0] ?? '' : span(u)[0]?.date ?? '', figs: buildFigures(span(u), daily, eu, months.length ? months : undefined) };
  });
  const channels = new Map<Unit, LongChannel | null>();
  const channel = (u: Unit) => { if (!channels.has(u)) channels.set(u, isLong(u) ? longest(span(u)) : null); return channels.get(u)!; };
  const last = row(daily[daily.length - 1]);
  /** The zones a hand would draw, best first; `under`: only those below a price. */
  const drawn = (max: number, under?: number) => calmZones(pickZones(months, max, 0, under).map(({ lo, hi }) => ({ lo, hi })), rows('m').slice(-300), calm().slice(-300), last[4]);
  const video: VideoDrawing | null = months.length && !alone ? standing(drawingOf(symbol, splits), months) : null;
  /** His band under the lows, which can come from an older video than his zones. */
  const band: VideoBand | null = months.length && !alone ? bandOf(symbol, months, splits) : null;
  return { fund: readsAsFund(symbol, input.fund), input, symbol, eu, units, rows, average, mood, view, channel, video, band, last, read: once((): Drawing[] => reading(months)), calm, floors: once(() => drawn(3, last[4])), five: once(() => drawn(5)) };
}
export type TitleData = ReturnType<typeof titleData>;
/** The same title read without the videos: what the app draws alone. */
export const aloneData = (d: TitleData) => titleData({ ...d.input, alone: true });
/** Months and weeks read the long term; days and hours the levels of the moment. */
export const isLong = (u: Unit) => u === 's' || u === 'm';
