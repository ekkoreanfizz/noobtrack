// Served by the local Vite API (see server/localApi.ts).
const QUOTES_ENDPOINT = '/api/stock-quotes';

export interface PriceQuote {
  ticker: string;
  isin?: string | null;
  price: number | null;
  currency?: string | null;
  name?: string | null;
  resolvedSymbol?: string | null;
  nativePrice?: number | null;
  nativeCurrency?: string | null;
  /** Change since the previous session's close, in %, and time of the price. */
  changePercent?: number | null;
  marketTime?: string | null;
  error?: string;
}

interface RawQuote {
  ticker: string;
  isin?: string | null;
  price: number | null;
  change?: number | null;
  changePercent?: number | null;
  currency?: string | null;
  name?: string | null;
  resolvedSymbol?: string | null;
  nativePrice?: number | null;
  nativeCurrency?: string | null;
  marketTime?: string | null;
  error?: string;
}

async function postQuotes(payload: Record<string, unknown>): Promise<RawQuote[]> {
  const resp = await fetch(QUOTES_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) return [];
  const json = await resp.json();
  return (json.quotes ?? []) as RawQuote[];
}

function pickUsable(q: RawQuote | undefined): PriceQuote | null {
  if (!q || typeof q.price !== 'number' || q.price <= 0) return null;
  // The server puts every price in euros; without an exchange rate it leaves the listing currency: no price then,
  // rather than pence or Swiss francs taken for euros. (An index has no currency, or one the server does not know.)
  if (q.currency && q.currency !== 'EUR') return null;
  return q;
}

/**
 * Look up a live price by ticker using a strict European fallback.
 * The edge function probes, in order: `${ticker}.PA`, `${ticker}.AS`, `${ticker}.DE`, `${ticker}`.
 * The first result in euros (or converted to euros) is kept; any symbol ending in `.IL` is
 * rejected. The user's ticker is never overwritten.
 */
export async function fetchPriceByTicker(ticker: string): Promise<PriceQuote | null> {
  const clean = ticker.trim().toUpperCase();
  if (!clean) return null;
  const quotes = await postQuotes({ tickers: [clean] });
  const best = quotes[0];
  console.log('[PRICE FETCH]', clean, best?.resolvedSymbol ?? clean, best?.price ?? null, best?.currency ?? '');
  return pickUsable(best);
}

/**
 * Look up a live price by ISIN, optionally using the user's ticker as a hint
 * to disambiguate multi-listed securities. Only the price and name are applied;
 * the caller's ticker is never modified.
 */
export async function fetchPriceByIsin(isin: string, tickerHint?: string): Promise<PriceQuote | null> {
  const cleanIsin = isin.trim().toUpperCase();
  if (!cleanIsin) return null;
  const hint = tickerHint?.trim().toUpperCase() || undefined;
  const quotes = await postQuotes({ isins: [cleanIsin], isinTickers: hint ? [hint] : [] });
  const best = quotes[0];
  console.log('[PRICE FETCH]', cleanIsin, best?.resolvedSymbol ?? '(isin)', best?.price ?? null, best?.currency ?? '');
  return pickUsable(best);
}

/**
 * Batch refresh: fetch live prices for many positions at once. Each position
 * may have a ticker, an ISIN, or both. Returns a map keyed by ticker so the
 * caller can update holdings without touching the user-entered ticker.
 */
export async function fetchPricesBatch(
  positions: Array<{ ticker: string; isin?: string | null; /** Yahoo's own symbol, taken as is: « EL » is Estée Lauder, never looked up as « EL.PA » first. */ exact?: boolean }>,
): Promise<Map<string, PriceQuote>> {
  const tickers: string[] = [];
  const nativeTickers: string[] = [];
  const isins: string[] = [];
  const isinTickers: string[] = [];
  const byIsinOnly = new Set<string>();
  for (const p of positions) {
    const t = p.ticker.trim().toUpperCase();
    // An insurer's support has its ISIN as ticker: looked up by ISIN only (Yahoo has no such symbol).
    const isinOnly = /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(t);
    if (t && !isinOnly) (p.exact ? nativeTickers : tickers).push(t);
    if (isinOnly) byIsinOnly.add(t);
    const i = (p.isin ?? (isinOnly ? t : '')).trim().toUpperCase();
    if (i) { isins.push(i); isinTickers.push(t); }
  }
  if (tickers.length === 0 && nativeTickers.length === 0 && isins.length === 0) return new Map();
  const quotes = await postQuotes({ tickers, isins, isinTickers, ...(nativeTickers.length ? { nativeTickers } : {}) });
  const out = new Map<string, PriceQuote>();
  for (const q of quotes) {
    const usable = pickUsable(q);
    if (!usable) continue;
    // Looked up by ISIN, the server answers with the symbol it found (« CW8.PA »): the line is known by its ISIN.
    const isin = q.isin?.toUpperCase() ?? '';
    if (byIsinOnly.has(isin)) {
      if (!q.currency || q.currency === 'EUR') out.set(isin, usable);
      continue;
    }
    const key = q.ticker || isin;
    if (key) out.set(key, usable);
  }
  console.log('[PRICE FETCH] batch', positions.length, '->', out.size, 'usable');
  return out;
}

/**
 * Lines quoted in dollars: fetch each symbol as typed (no euro listing probe)
 * and keep the exchange's own price. Map keyed by ticker.
 */
export async function fetchNativeBatch(tickers: string[]): Promise<Map<string, { price: number; currency: string; name?: string | null; changePercent?: number | null; marketTime?: string | null; resolvedSymbol?: string | null }>> {
  const clean = [...new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))];
  const out = new Map<string, { price: number; currency: string; name?: string | null; changePercent?: number | null; marketTime?: string | null; resolvedSymbol?: string | null }>();
  if (!clean.length) return out;
  const quotes = await postQuotes({ nativeTickers: clean });
  for (const q of quotes) {
    if (q.ticker && typeof q.nativePrice === 'number' && q.nativePrice > 0 && q.nativeCurrency) {
      out.set(q.ticker.toUpperCase(), { price: q.nativePrice, currency: q.nativeCurrency, name: q.name, changePercent: q.changePercent, marketTime: q.marketTime, resolvedSymbol: q.resolvedSymbol });
    }
  }
  return out;
}
