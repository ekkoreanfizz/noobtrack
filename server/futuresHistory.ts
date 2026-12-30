import type { Candle } from './priceHistory';

/**
 * Candles of a commodity (`=F` symbols). Yahoo leaves out about one month in nine of their monthly candles, and has no daily ones
 * for cocoa: the months are made from the days (or from the weeks), the days from the hours.
 */
export const isFuture = (symbol: string) => symbol.endsWith('=F');
/** Fewer daily candles than this: Yahoo does not really have them. */
export const FEW = 30;

/** Candles joined by the key of their date, in order. */
function join(points: Candle[], key: (date: string) => string): Candle[] {
  const out: Candle[] = [];
  for (const p of points) {
    const date = key(p.date), last = out[out.length - 1];
    if (last?.date !== date) { out.push({ ...p, date }); continue; }
    out[out.length - 1] = { ...last, close: p.close, high: Math.max(last.high, p.high), low: Math.min(last.low, p.low), volume: (last.volume ?? 0) + (p.volume ?? 0) || null };
  }
  return out;
}

export const monthsOf = (points: Candle[]) => join(points, (d) => `${d.slice(0, 7)}-01`);
export const daysOf = (hours: Candle[]) => join(hours, (d) => d.slice(0, 10));

/** Months put together: those of `sure` replace or complete the others, except its first one, which may have started midway. */
export function fillMonths(months: Candle[], sure: Candle[]): Candle[] {
  const month = (m: Candle) => m.date.slice(0, 7), all = new Map(months.map((m) => [month(m), m]));
  sure.forEach((m, i) => { if (i || !all.has(month(m))) all.set(month(m), m); });
  return [...all.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}
