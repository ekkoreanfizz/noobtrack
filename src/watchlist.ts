import type { Candle } from '@/priceStats';
import { sma } from '@/priceStats';
import type { LineDividend } from '@/dividendStats';
import { store } from '@/store';

/** « Ma watchlist »: titles followed without owning them, kept in this browser (`noobtrack-…`, so in the backup). */
export interface WatchItem { symbol: string; name: string; isin?: string; type?: string; added: string; peers?: { ticker: string; name: string; suggested?: boolean }[]; peersAuto?: boolean | 2 | 3 }
export const WATCH_KEY = 'noobtrack-watchlist';
export function savedWatch(): WatchItem[] { try { const v = JSON.parse(store.getItem(WATCH_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
/** Told to the page that holds the list in memory (`detail`: the whole list), which would write its own over it. */
export const WATCH_CHANGED = 'noobtrack-watch-changed';
export function savePeers(symbol: string, peers: NonNullable<WatchItem['peers']>): void {
  const next = savedWatch().map((i) => (i.symbol === symbol ? { ...i, peers, peersAuto: 3 as const } : i));
  try { store.setItem(WATCH_KEY, JSON.stringify(next)); } catch { /* full: kept while the page is open */ }
  window.dispatchEvent(new CustomEvent(WATCH_CHANGED, { detail: next }));
}

/** A followed title as a « line » with no shares, for the sheet (« Cours et risque »). */
export const asLine = (w: WatchItem, price: number): LineDividend => ({
  key: `watch|${w.symbol}`, envelopeId: 'watch', ticker: w.symbol, name: w.name, kind: w.type ?? 'Action', qty: 0, value: 0, cost: 0, avgCost: 0, price,
  toEur: 1, perShare12: 0, yieldPct: null, yocPct: null, years: [], thisYear: 0, noCutYears: 0, cutYear: null, growthPct: null, received: 0, totalReturnPct: null,
  netFactor: 1, payoutRatio: null, tags: [],
});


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
