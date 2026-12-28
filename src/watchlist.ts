import type { Candle } from '@/priceStats';
import { sma } from '@/priceStats';

/** « Ma watchlist »: titles followed without owning them, kept in this browser (`noobtrack-…`, so in the backup). */
export interface WatchItem { symbol: string; name: string; isin?: string; type?: string; added: string; peers?: { ticker: string; name: string; suggested?: boolean }[]; peersAuto?: boolean | 2 }
export const WATCH_KEY = 'noobtrack-watchlist';

export interface WatchStats { yearPct: number | null; vsMm200: number | null; yieldPct: number | null }

/** Change over 1 year, distance to the 200-day average (%), dividends of the last 12 months ÷ price. */
export function watchStats(pts: Candle[] | undefined, dividends: { date: string; amount: number }[] | undefined, price: number | null, today = new Date()): WatchStats {
  const last = pts?.length ? pts[pts.length - 1] : null;
  const p = price ?? last?.close ?? null;
  let yearPct: number | null = null, vsMm200: number | null = null, yieldPct: number | null = null;
  if (pts && pts.length > 1 && p) {
    const ago = new Date(today); ago.setFullYear(ago.getFullYear() - 1);
    const iso = ago.toISOString().slice(0, 10);
    const base = [...pts].reverse().find((x) => x.date <= iso);
    if (base) yearPct = (p / base.close - 1) * 100;
    const m = sma(pts, 200).at(-1);
    if (m) vsMm200 = (p / m - 1) * 100;
  }
  if (dividends && p) {
    const ago = new Date(today); ago.setFullYear(ago.getFullYear() - 1);
    const iso = ago.toISOString().slice(0, 10);
    const sum = dividends.filter((d) => d.date > iso).reduce((s, d) => s + d.amount, 0);
    yieldPct = (sum / p) * 100;
  }
  return { yearPct, vsMm200, yieldPct };
}
