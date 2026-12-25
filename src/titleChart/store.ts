import { store } from '@/store';
import type { Alert, TitleStore } from '@/titleChart/types';
import type { Candle } from '@/priceStats';
import { reachedOn } from '@/titleChart/reached';

export { reachedOn };

/** Lines, alerts and zones changed by hand, per title: kept in this browser under `noobtrack-…`, so in `donnees` and the backup. */
export const DRAWN_KEY = 'noobtrack-traces';
/** Told after each change, for the list of the alerts. */
export const DRAWN_EVENT = 'noobtrack:traces';
type Book = Record<string, TitleStore>;

const readBook = (): Book => { try { const b = JSON.parse(store.getItem(DRAWN_KEY) ?? '{}'); return b && typeof b === 'object' ? b : {}; } catch { return {}; } };
/** Every title with something drawn on it, by symbol. */
export const allDrawn = (): Record<string, TitleStore> => readBook();
export function readDrawn(symbol: string): TitleStore {
  const s = readBook()[symbol];
  return { ...s, droites: s?.droites ?? [], alertes: s?.alertes ?? [] };
}
/** A title without anything left takes no room. */
export function writeDrawn(symbol: string, s: TitleStore): void {
  const b = readBook();
  if (s.droites.length || s.alertes.length || s.zones) b[symbol] = s; else delete b[symbol];
  try { store.setItem(DRAWN_KEY, JSON.stringify(b)); } catch { /* full: kept while the window is open */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DRAWN_EVENT));
}

/** Alerts reached in the last 7 days. */
export function ringing(symbol: string, daily: Candle[], today = new Date()): { alert: Alert; date: string }[] {
  const from = new Date(today.getTime() - 7 * 864e5).toISOString().slice(0, 10);
  return readDrawn(symbol).alertes.flatMap((alert) => { const date = reachedOn(alert, daily); return date && date >= from ? [{ alert, date }] : []; });
}
