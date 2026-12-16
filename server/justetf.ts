/**
 * An ETF's page on justETF (French version), read for two things:
 * - its countries and sectors:  POST /api/justetf { isin } → { countries: { nom: % }, sectors: { nom: % } } | { notFound: true },
 *   plus `ter`, its yearly fees in % (null if the page doesn't show them)
 *   (justETF shows the 4–5 largest and the rest as "Autre"; names are mapped by the app, src/fundNames.ts).
 *   The app asks once when an ETF is added, then every 3 months: no load on the site.
 * - where it is quoted in euros, when Yahoo's search doesn't know its ISIN (yahooSymbolsFromJustEtf).
 */
const PAGE = 'https://www.justetf.com/fr/etf-profile.html?isin=';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Noobtrack/1.0';

const pct = (s: string) => Number(s.replace(/\s|%/g, '').replace(',', '.'));
const unescape = (s: string) => s.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, '’').replace(/&quot;/g, '"').trim();

/** Rows of one table of the page ("countries" or "sectors"), as { name: % }. */
function rows(html: string, kind: 'countries' | 'sectors'): Record<string, number> {
  const names = [...html.matchAll(new RegExp(`tl_etf-holdings_${kind}_value_name">([^<]+)<`, 'g'))].map((m) => unescape(m[1]));
  const values = [...html.matchAll(new RegExp(`tl_etf-holdings_${kind}_value_percentage">([^<]+)<`, 'g'))].map((m) => pct(m[1]));
  const out: Record<string, number> = {};
  names.forEach((n, i) => { const v = values[i]; if (n && Number.isFinite(v) && v > 0) out[n] = (out[n] ?? 0) + v; });
  return out;
}

/** Yearly fees (TER) in %, from the page header (« 0,20% p.a. »), or null. */
export function parseTer(html: string): number | null {
  const m = html.match(/etf-profile-header_ter-value">\s*([\d.,]+)\s*%/);
  const v = m ? pct(m[1]) : NaN;
  return Number.isFinite(v) && v >= 0 && v < 10 ? v : null;
}

export function parseJustEtf(html: string): { countries: Record<string, number>; sectors: Record<string, number> } | null {
  const countries = rows(html, 'countries');
  const sectors = rows(html, 'sectors');
  return Object.keys(countries).length || Object.keys(sectors).length ? { countries, sectors } : null;
}

/** Market code (MIC) of a listing row → Yahoo suffix. Euro markets only: the app wants a price in euros. */
const MIC_SUFFIX: Record<string, string> = { xpar: '.PA', xams: '.AS', xetr: '.DE', xmil: '.MI', xbru: '.BR', xmad: '.MC', xlis: '.LS', xdub: '.IR' };
const ORDER = Object.values(MIC_SUFFIX);

/** Yahoo symbols of a fund's euro listings, best markets first (Paris, Amsterdam, Xetra, Milan…). */
export function yahooSymbolsFromListings(html: string): string[] {
  const out: string[] = [];
  const re = /etf-trade-data-panel_row-([a-z0-9]+)_trade-currency">([^<]*)<[\s\S]*?etf-trade-data-panel_row-\1_ticker">([^<]*)</g;
  for (const [, mic, ccy, ticker] of html.matchAll(re)) {
    const sfx = MIC_SUFFIX[mic];
    const t = ticker.trim();
    if (sfx && ccy.trim() === 'EUR' && /^[A-Z0-9]{1,8}$/.test(t)) out.push(t + sfx);
  }
  const rank = (s: string) => ORDER.indexOf(s.slice(s.lastIndexOf('.')));
  return [...new Set(out)].sort((a, b) => rank(a) - rank(b));
}

async function page(isin: string): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const resp = await fetch(PAGE + isin, { signal: ctrl.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'fr-FR,fr;q=0.9' } });
    if (!resp.ok) throw new Error(`justETF : réponse ${resp.status}`);
    return await resp.text();
  } finally {
    clearTimeout(timer);
  }
}

/** Yahoo symbols to try for an ISIN that Yahoo's own search doesn't know ([] if justETF can't help). */
export async function yahooSymbolsFromJustEtf(isin: string): Promise<string[]> {
  try { return yahooSymbolsFromListings(await page(isin.toUpperCase())); } catch { return []; }
}

export async function handleJustEtf(body: unknown): Promise<{ status: number; json: unknown }> {
  const isin = String((body as { isin?: unknown })?.isin ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return { status: 400, json: { error: 'ISIN invalide' } };
  try {
    const html = await page(isin);
    const parsed = parseJustEtf(html);
    return { status: 200, json: { ...(parsed ?? { notFound: true }), ter: parseTer(html) } };
  } catch (e) {
    return { status: 502, json: { error: e instanceof Error ? e.message : 'réseau indisponible' } };
  }
}
