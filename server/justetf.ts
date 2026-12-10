/**
 * Countries and sectors of an ETF, read on its justETF page (French version).
 *   POST /api/justetf { isin } → { countries: { nom: % }, sectors: { nom: % } } | { notFound: true }
 *
 * justETF shows the 4–5 largest countries and sectors and the rest as "Autre". Names are
 * left as the page writes them: the app maps them to its own (src/fundNames.ts).
 * The app asks once when an ETF is added, then every 3 months: no load on the site.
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

export function parseJustEtf(html: string): { countries: Record<string, number>; sectors: Record<string, number> } | null {
  const countries = rows(html, 'countries');
  const sectors = rows(html, 'sectors');
  return Object.keys(countries).length || Object.keys(sectors).length ? { countries, sectors } : null;
}

export async function handleJustEtf(body: unknown): Promise<{ status: number; json: unknown }> {
  const isin = String((body as { isin?: unknown })?.isin ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return { status: 400, json: { error: 'ISIN invalide' } };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const resp = await fetch(PAGE + isin, { signal: ctrl.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'fr-FR,fr;q=0.9' } });
    if (!resp.ok) return { status: 502, json: { error: `justETF : réponse ${resp.status}` } };
    const parsed = parseJustEtf(await resp.text());
    return { status: 200, json: parsed ?? { notFound: true } };
  } catch (e) {
    return { status: 502, json: { error: e instanceof Error ? e.message : 'réseau indisponible' } };
  } finally {
    clearTimeout(timer);
  }
}
