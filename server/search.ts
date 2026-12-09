/**
 * Search a security by name, ticker or ISIN (Yahoo Finance search).
 *   POST /api/search { q } → { results: [{ symbol, name, exchange, type, sector? }] }
 * `sector` is Yahoo's sector of a share (English), when Yahoo gives one.
 */
export async function handleSearch(body: unknown): Promise<{ status: number; json: unknown }> {
  const q = String((body as { q?: unknown } | null)?.q ?? '').trim();
  if (q.length < 2 || q.length > 60) return { status: 200, json: { results: [] } };
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0&lang=fr-FR&region=FR`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const resp = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' } });
    if (!resp.ok) return { status: 502, json: { error: `recherche indisponible (${resp.status})` } };
    const data = await resp.json();
    const quotes: Array<{ symbol?: string; quoteType?: string; exchDisp?: string; exchange?: string; shortname?: string; longname?: string; sector?: string }> = data?.quotes ?? [];
    const results = quotes
      .filter((x) => x.symbol && (x.quoteType === 'EQUITY' || x.quoteType === 'ETF' || x.quoteType === 'MUTUALFUND'))
      .map((x) => ({ symbol: x.symbol!, name: x.longname ?? x.shortname ?? x.symbol!, exchange: x.exchDisp ?? x.exchange ?? '', type: x.quoteType === 'EQUITY' ? 'Action' : x.quoteType === 'ETF' ? 'ETF' : 'Fonds', ...(x.quoteType === 'EQUITY' && x.sector ? { sector: x.sector } : {}) }));
    // European listings first (the app targets PEA / CTO in euros).
    const eu = /\.(PA|AS|DE|MI|MC|BR|LS|F|SW)$/;
    results.sort((a, b) => Number(eu.test(b.symbol)) - Number(eu.test(a.symbol)));
    return { status: 200, json: { results } };
  } catch (e) {
    return { status: 502, json: { error: e instanceof Error ? e.message : 'réseau indisponible' } };
  } finally {
    clearTimeout(timer);
  }
}
