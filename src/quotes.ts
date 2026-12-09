import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { fetchPricesBatch } from '@/services/priceService';

const AT_KEY = 'noobtrack-quotes-at';

/** Time of the last successful price refresh (ms), or null. */
export const lastQuotesAt = (): number | null => {
  const v = Number(localStorage.getItem(AT_KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
};

/** Updates the price of every held line (manual prices are kept). */
export async function refreshAllPrices(state: AppState, set: (fn: (p: AppState) => AppState) => void): Promise<{ ok: number; fail: number }> {
  const positions = computePositions(state);
  if (!positions.length) return { ok: 0, fail: 0 };
  const quoteMap = await fetchPricesBatch(positions.map((p) => ({ ticker: p.ticker })));
  let ok = 0;
  let fail = 0;
  for (const p of positions) {
    const q = quoteMap.get(p.ticker);
    if (q && typeof q.price === 'number' && q.price > 0) ok++;
    else fail++;
  }
  set((s) => ({
    ...s,
    holdings: s.holdings.map((h) => {
      const q = quoteMap.get(h.ticker);
      if (!q || typeof q.price !== 'number' || q.price <= 0 || h.manualPrice) return h;
      return { ...h, price: q.price, name: q.name || h.name };
    }),
  }));
  if (ok > 0) localStorage.setItem(AT_KEY, String(Date.now()));
  return { ok, fail };
}
