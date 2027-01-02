import { said } from '../src/said';

type Quote = { symbol?: string; quoteType?: string; exchDisp?: string; exchange?: string; shortname?: string; longname?: string; sector?: string };
/**
 * Search a security by name, ticker or ISIN (Yahoo Finance search).
 *   POST /api/search { q, funds? } → { results: [{ symbol, name, exchange, type, sector? }] }
 * `sector` is Yahoo's sector of a share (English), when Yahoo gives one.
 * With Yahoo's French settings, most employee savings funds are missing when they are searched by name (checked on 2 January 2027):
 * with no answer, or no fund when `funds` asks for some, the search is made again without these settings.
 */
export async function handleSearch(body: unknown): Promise<{ status: number; json: unknown }> {
  const asked = body as { q?: unknown; funds?: unknown } | null, q = String(asked?.q ?? '').trim();
  if (q.length < 2 || q.length > 60) return { status: 200, json: { results: [] } };
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const read = (params: string) => fetch(url + params, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' } });
    const resp = await read('&lang=fr-FR&region=FR');
    if (!resp.ok) return { status: 502, json: { error: `recherche indisponible (${resp.status})` } };
    let quotes: Quote[] = (await resp.json())?.quotes ?? [];
    if (asked?.funds ? !quotes.some((x) => x.quoteType === 'MUTUALFUND') : !quotes.length) {
      const again = await read('').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (again?.quotes?.length) quotes = again.quotes;
    }
    const results = quotes
      .filter((x) => x.symbol && (x.quoteType === 'EQUITY' || x.quoteType === 'ETF' || x.quoteType === 'MUTUALFUND'))
      .map((x) => ({ symbol: x.symbol!, name: x.longname ?? x.shortname ?? x.symbol!, exchange: x.exchDisp ?? x.exchange ?? '', type: x.quoteType === 'EQUITY' ? 'Action' : x.quoteType === 'ETF' ? 'ETF' : 'Fonds', ...(x.quoteType === 'EQUITY' && x.sector ? { sector: x.sector } : {}) }));
    // European listings first (the app targets PEA / CTO in euros).
    const eu = /\.(PA|AS|DE|MI|MC|BR|LS|F|SW)$/;
    results.sort((a, b) => Number(eu.test(b.symbol)) - Number(eu.test(a.symbol)));
    return { status: 200, json: { results } };
  } catch (e) {
    return { status: 502, json: { error: said(e) } };
  } finally {
    clearTimeout(timer);
  }
}
