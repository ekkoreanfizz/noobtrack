/**
 * Sectors and countries of the broad indices, read on State Street's public fund pages (SPDR ETFs): all 11 GICS sectors
 * and every country, updated each working day.
 *   POST /api/indice { id } → { sectors: { name: % }, countries: { name: % }, asOf } (names in English, translated by the app)
 * Nothing of theirs is kept in this repository: a page is read at most twice a day (kept 12 h), and the app names the source.
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Noobtrack/1.0';
const KEEP = 12 * 3600 * 1000;
const PAGE = (s: string) => `https://www.ssga.com/uk/en_gb/institutional/etfs/state-street-spdr-${s}`;

/** Addresses checked on 29 December 2026. */
export const INDEX_PAGES: Record<string, string> = {
  world: PAGE('msci-world-ucits-etf-acc-sppw-gy'),
  acwi: PAGE('msci-all-country-world-ucits-etf-acc-spyy-gy'),
  'acwi-imi': PAGE('msci-all-country-world-investable-market-ucits-etf-acc-spyi-gy'),
  'world-small': PAGE('msci-world-small-cap-ucits-etf-acc-zprs-gy'),
  sp500: PAGE('sp-500-ucits-etf-acc-spyl-gy'),
  europe: PAGE('msci-europe-ucits-etf-ero-fp'),
  emu: PAGE('msci-emu-ucits-etf-zpre-gy'),
  japan: PAGE('msci-japan-ucits-etf-zpdj-gy'),
  em: PAGE('msci-emerging-markets-ucits-etf-spym-gy'),
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const decode = (s: string) => s.replace(/&#34;|&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** One table of the page (« Fund Sector Allocation »…), or null when it is missing or doesn't add up to about 100 %. */
function table(text: string, label: string): { rows: Record<string, number>; asOf: string } | null {
  const i = text.indexOf(`"label":"${label}"`);
  if (i < 0) return null;
  const block = text.slice(i, text.indexOf(']', i));
  const d = block.match(/"asOfDateSimple":"(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})"/);
  const month = d ? MONTHS.indexOf(d[2].toLowerCase()) + 1 : 0;
  if (!d || !month) return null;
  const rows: Record<string, number> = {};
  let sum = 0;
  for (const [, name, v] of block.matchAll(/"value":"([^"]+)"\},"weight":\{"label":"Weight","value":"(-?[\d.]+)%"/g)) {
    const pct = Number(v);
    if (!Number.isFinite(pct) || pct <= 0) continue;
    rows[name] = (rows[name] ?? 0) + pct;
    sum += pct;
  }
  return Math.abs(sum - 100) <= 2 ? { rows, asOf: `${d[3]}-${String(month).padStart(2, '0')}-${d[1].padStart(2, '0')}` } : null;
}

export function parseIndexPage(html: string): { sectors: Record<string, number>; countries: Record<string, number>; asOf: string } | null {
  const text = decode(decode(html));
  const s = table(text, 'Fund Sector Allocation'), c = table(text, 'Fund Geographical Weights');
  // The older of the two dates: never promises fresher figures than they are.
  return s && c ? { sectors: s.rows, countries: c.rows, asOf: s.asOf < c.asOf ? s.asOf : c.asOf } : null;
}

const kept = new Map<string, { at: number; json: unknown }>();
export async function handleIndex(body: unknown): Promise<{ status: number; json: unknown }> {
  const id = String((body as { id?: unknown } | null)?.id ?? '');
  if (!Object.hasOwn(INDEX_PAGES, id)) return { status: 400, json: { error: 'indice inconnu' } };
  const hit = kept.get(id);
  if (hit && Date.now() - hit.at < KEEP) return { status: 200, json: hit.json };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const resp = await fetch(INDEX_PAGES[id], { signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'text/html' } });
    const json = resp.ok ? parseIndexPage(await resp.text()) : null;
    if (!json) return { status: 502, json: { error: 'répartition indisponible' } };
    kept.set(id, { at: Date.now(), json });
    return { status: 200, json };
  } catch {
    return { status: 502, json: { error: 'répartition indisponible' } };
  } finally { clearTimeout(timer); }
}
