import { store } from '@/store';
import type { AppState, Holding } from '@/types';
import { computePositions } from '@/positions';
import { isAutoQuoted, isManual, plausible } from '@/insurerQuotes';
import { fetchPricesBatch, fetchNativeBatch } from '@/services/priceService';
import { refreshFx, type FxRate } from '@/fx';
import { countryFromIsin, countryFromTicker, sectorFromYahoo } from '@/exposure';

const AT_KEY = 'noobtrack-quotes-at';

/** Time of the last successful price refresh (ms), or null. */
export const lastQuotesAt = (): number | null => {
  const v = Number(store.getItem(AT_KEY));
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
export async function refreshAllPrices(state: AppState, set: (fn: (p: AppState) => AppState) => void): Promise<{ ok: number; fail: number; missing: string[] }> {
  // Lines priced by hand or by the insurer's statement are not looked up on the stock exchange.
  const manual = (p: { ticker: string; envelopeId: string }) => state.holdings.some((h) => h.ticker === p.ticker && h.envelopeId === p.envelopeId && isManual(state, h));
  const positions = computePositions(state).filter((p) => !manual(p));
  if (!positions.length) return { ok: 0, fail: 0, missing: [] };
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
  // Lines whose price was not found, to show which ones ("2 introuvables" on hover).
  const missing: string[] = [];
  const holdingAt = (p: { ticker: string; envelopeId: string }) => state.holdings.find((h) => h.ticker === p.ticker && h.envelopeId === p.envelopeId);
  for (const p of eurPos) {
    const q = quoteMap.get(p.ticker);
    const h = holdingAt(p);
    if (q && typeof q.price === 'number' && q.price > 0 && (!h || plausible(state, h, q.price))) ok++; else { fail++; missing.push(`${p.name} (${p.ticker})`); }
  }
  for (const p of usdPos) {
    if (nativeMap.get(p.ticker)?.currency === 'USD') ok++; else { fail++; missing.push(`${p.name} (${p.ticker})`); }
  }
  set((s) => ({
    ...s,
    holdings: s.holdings.map((h) => {
      if (isManual(s, h)) return h;
      if (h.currency === 'USD') {
        const n = nativeMap.get(h.ticker.toUpperCase());
        const next = n && n.currency === 'USD' ? { ...h, priceCcy: n.price, name: h.name || n.name || h.name } : h;
        return usdHoldingAt(next, fx);
      }
      const q = quoteMap.get(h.ticker);
      if (!q || typeof q.price !== 'number' || q.price <= 0 || !plausible(s, h, q.price)) return h;
      // An insurer's support keeps the statement's name (the exchange's name is another share class's).
      return { ...h, price: q.price, name: isAutoQuoted(s, h) ? h.name : q.name || h.name };
    }),
  }));
  if (ok > 0) store.setItem(AT_KEY, String(Date.now()));
  void fillMissingExposure(state, set);
  return { ok, fail, missing };
}


/** "EPA:VIE" → "VIE" ; "VIE.PA" stays: what Yahoo's search understands. */
const searchKey = (h: Holding) => h.isin || (h.ticker.includes(':') ? h.ticker.split(':')[1] : h.ticker);

/**
 * Shares entered without sector or country: sector from Yahoo's search, country from the ISIN.
 * Fills only what is empty, never overwrites a choice; a few lines per refresh.
 */
export async function fillMissingExposure(state: AppState, set: (fn: (p: AppState) => AppState) => void): Promise<number> {
  const todo = state.holdings.filter((h) => h.type === 'Action' && (!h.sector || !h.country)).slice(0, 12);
  const found = new Map<string, { sector?: string; country?: string }>();
  for (const h of todo) {
    const country = h.country ? undefined : countryFromIsin(h.isin) ?? countryFromTicker(h.ticker);
    let sector: string | undefined;
    if (!h.sector) {
      try {
        const r = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: searchKey(h) }) });
        const j = await r.json();
        const list: { symbol?: string; sector?: string }[] = Array.isArray(j?.results) ? j.results : [];
        const bare = h.ticker.toUpperCase().replace(/^[A-Z]+:/, '');
        const hit = list.find((x) => x.symbol?.toUpperCase() === h.ticker.toUpperCase() || x.symbol?.toUpperCase().split('.')[0] === bare.split('.')[0]) ?? (h.isin ? list[0] : undefined);
        sector = sectorFromYahoo(hit?.sector);
      } catch { /* offline: next time */ }
    }
    if (sector || country) found.set(h.id, { ...(sector ? { sector } : {}), ...(country ? { country } : {}) });
  }
  if (found.size) set((p) => ({ ...p, holdings: p.holdings.map((h) => (found.has(h.id) ? { ...h, ...(h.sector ? {} : { sector: found.get(h.id)!.sector }), ...(h.country ? {} : { country: found.get(h.id)!.country }) } : h)) }));
  return found.size;
}
