const QUOTES_ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/stock-quotes`;
const AUTH = `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`;

export interface PriceQuote {
  ticker: string;
  isin?: string | null;
  price: number | null;
  currency?: string | null;
  name?: string | null;
  resolvedSymbol?: string | null;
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
  error?: string;
}

async function postQuotes(payload: Record<string, unknown>): Promise<RawQuote[]> {
  const resp = await fetch(QUOTES_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: AUTH },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) return [];
  const json = await resp.json();
  return (json.quotes ?? []) as RawQuote[];
}

function pickUsable(q: RawQuote | undefined): PriceQuote | null {
  if (!q || typeof q.price !== 'number' || q.price <= 0) return null;
  // Reject any quote still denominated in USD — the edge function should have
  // converted it to EUR, but guard against stale cached responses.
  if (q.currency === 'USD') return null;
  return q;
}

/**
 * Look up a live price by ticker using a strict European fallback.
 * The edge function probes, in order: `${ticker}.DE`, `${ticker}.PA`, `${ticker}`.
 * The first result denominated in EUR is kept; any symbol ending in `.IL` or
 * quoted in USD is rejected. The user's ticker is never overwritten.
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
  positions: Array<{ ticker: string; isin?: string | null }>,
): Promise<Map<string, PriceQuote>> {
  const tickers: string[] = [];
  const isins: string[] = [];
  const isinTickers: string[] = [];
  for (const p of positions) {
    const t = p.ticker.trim().toUpperCase();
    if (t) tickers.push(t);
    const i = (p.isin ?? '').trim().toUpperCase();
    if (i) { isins.push(i); isinTickers.push(t); }
  }
  if (tickers.length === 0 && isins.length === 0) return new Map();
  const quotes = await postQuotes({ tickers, isins, isinTickers });
  const out = new Map<string, PriceQuote>();
  for (const q of quotes) {
    const usable = pickUsable(q);
    if (!usable) continue;
    const key = q.ticker || q.isin || '';
    if (key) out.set(key, usable);
  }
  console.log('[PRICE FETCH] batch', positions.length, '->', out.size, 'usable');
  return out;
}
