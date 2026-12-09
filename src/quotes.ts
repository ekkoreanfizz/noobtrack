import type { AppState, Holding } from '@/types';
import { computePositions } from '@/positions';
import { fetchPricesBatch, fetchNativeBatch } from '@/services/priceService';
import { refreshFx, type FxRate } from '@/fx';

const AT_KEY = 'noobtrack-quotes-at';

/** Time of the last successful price refresh (ms), or null. */
export const lastQuotesAt = (): number | null => {
  const v = Number(localStorage.getItem(AT_KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
};

/** Euro price of a line quoted in dollars, at the given rate. */
export const usdHoldingAt = (h: Holding, fx: FxRate | null): Holding =>
  h.currency === 'USD' && h.priceCcy && fx && !h.manualPrice ? { ...h, price: +(h.priceCcy / fx.usd).toFixed(4) } : h;

/** Revalues the lines quoted in dollars at a new rate (prices in dollars unchanged). */
export function applyFx(state: AppState, fx: FxRate | null): AppState {
  if (!fx || !state.holdings.some((h) => h.currency === 'USD')) return state;
  return { ...state, holdings: state.holdings.map((h) => usdHoldingAt(h, fx)) };
}

/** Updates the price of every held line (manual prices are kept) and the dollar rate. */
export async function refreshAllPrices(state: AppState, set: (fn: (p: AppState) => AppState) => void): Promise<{ ok: number; fail: number }> {
  const positions = computePositions(state);
  if (!positions.length) return { ok: 0, fail: 0 };
  const isUsd = (ticker: string, env: string) => state.holdings.some((h) => h.ticker === ticker && h.envelopeId === env && h.currency === 'USD');
  const usdPos = positions.filter((p) => isUsd(p.ticker, p.envelopeId));
  const eurPos = positions.filter((p) => !isUsd(p.ticker, p.envelopeId));
  const [fx, quoteMap, nativeMap] = await Promise.all([
    usdPos.length ? refreshFx(true) : Promise.resolve(null),
    eurPos.length ? fetchPricesBatch(eurPos.map((p) => ({ ticker: p.ticker }))) : Promise.resolve(new Map()),
    usdPos.length ? fetchNativeBatch(usdPos.map((p) => p.ticker)) : Promise.resolve(new Map()),
  ]);
  let ok = 0;
  let fail = 0;
  for (const p of eurPos) {
    const q = quoteMap.get(p.ticker);
    if (q && typeof q.price === 'number' && q.price > 0) ok++; else fail++;
  }
  for (const p of usdPos) {
    if (nativeMap.get(p.ticker)?.currency === 'USD') ok++; else fail++;
  }
  set((s) => ({
    ...s,
    holdings: s.holdings.map((h) => {
      if (h.manualPrice) return h;
      if (h.currency === 'USD') {
        const n = nativeMap.get(h.ticker.toUpperCase());
        const next = n && n.currency === 'USD' ? { ...h, priceCcy: n.price, name: h.name || n.name || h.name } : h;
        return usdHoldingAt(next, fx);
      }
      const q = quoteMap.get(h.ticker);
      if (!q || typeof q.price !== 'number' || q.price <= 0) return h;
      return { ...h, price: q.price, name: q.name || h.name };
    }),
  }));
  if (ok > 0) localStorage.setItem(AT_KEY, String(Date.now()));
  return { ok, fail };
}
