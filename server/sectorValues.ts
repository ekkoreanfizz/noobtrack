/**
 * How expensive each sector is today, read on State Street's public fund pages (SPDR sector funds).
 *   POST /api/secteurs-valeur { zone: 'europe' | 'us' }
 *     → { values: { [app sector | 'Marché']: { forward, book, trailing } }, date } (null when a figure is not on the page)
 * Nothing of theirs is kept in this repository: the figures are read when the user opens « Secteurs », at most
 * twice a day (kept 12 h here, and a day in the app), and the page names the source.
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Noobtrack/1.0';
const KEEP = 12 * 3600 * 1000;
const EU = (s: string) => `https://www.ssga.com/uk/en_gb/institutional/etfs/state-street-spdr-${s}`;
const US = (s: string) => `https://www.ssga.com/us/en/intermediary/etfs/state-street-${s}`;
const eu = (s: string, t: string) => EU(`msci-europe-${s}-ucits-etf-${t}-fp`);
const us = (s: string, t: string) => US(`${s}-select-sector-spdr-etf-${t}`);

/** Addresses checked in December 2026. */
export const PAGES: Record<'europe' | 'us', Record<string, string>> = {
  europe: {
    'Marché': EU('msci-europe-ucits-etf-ero-fp'), 'Technologie': eu('technology', 'stk'), 'Énergie': eu('energy', 'stn'), 'Matériaux': eu('materials', 'stp'),
    'Industrie': eu('industrials', 'stq'), 'Conso. cyclique': eu('consumer-discretionary', 'str'), 'Conso. de base': eu('consumer-staples', 'sts'),
    'Communication': eu('communication-services', 'stt'), 'Services publics': eu('utilities', 'stu'), 'Santé': eu('health-care', 'stw'),
    'Finance': eu('financials', 'stz'), 'Immobilier': EU('ftse-epra-europe-ex-uk-real-estate-ucits-etf-acc-zprp-gy'),
  },
  us: {
    'Marché': US('spdr-sp-500-etf-trust-spy'), 'Technologie': us('technology', 'xlk'), 'Énergie': us('energy', 'xle'), 'Matériaux': us('materials', 'xlb'),
    'Industrie': us('industrial', 'xli'), 'Conso. cyclique': us('consumer-discretionary', 'xly'), 'Conso. de base': us('consumer-staples', 'xlp'),
    'Communication': us('communication-services', 'xlc'), 'Services publics': us('utilities', 'xlu'), 'Santé': us('health-care', 'xlv'),
    'Finance': us('financial', 'xlf'), 'Immobilier': us('real-estate', 'xlre'),
  },
};

export interface SectorValue { forward: number | null; book: number | null; trailing: number | null }
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** « Fund Characteristics as of 22 Dec 2026 » (or « Dec 22 2026 ») and the ratios under it. */
export function parseFundPage(html: string): { value: SectorValue; date: string | null } | null {
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#x?[0-9a-f]+;|\ufeff/gi, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  const i = text.indexOf('Fund Characteristics as of');
  if (i < 0) return null;
  const block = text.slice(i, i + 2500);
  const read = (label: string): number | null => {
    const m = block.match(new RegExp(`${label}(?: [^0-9]*?(?:portfolio|months|index|fund)[^0-9]*?)? ?(\\d+\\.\\d+)`));
    const v = m ? Number(m[1]) : NaN;
    return Number.isFinite(v) && v > 0 && v < 1000 ? v : null;
  };
  const value = { forward: read('Price/Earnings Ratio FY1'), book: read('Price/Book(?: Ratio)?'), trailing: read('Price/Earnings(?! Ratio)') };
  if (value.forward === null && value.book === null) return null;
  const d = block.match(/as of (?:(\d{1,2}) ([A-Z][a-z]{2})|([A-Z][a-z]{2}) (\d{1,2}),?) (\d{4})/);
  const month = d ? MONTHS.indexOf((d[2] ?? d[3]).toLowerCase()) + 1 : 0;
  return { value, date: d && month ? `${d[5]}-${String(month).padStart(2, '0')}-${(d[1] ?? d[4]).padStart(2, '0')}` : null };
}

async function readPage(url: string) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const resp = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'text/html' } });
    return resp.ok ? parseFundPage(await resp.text()) : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

const kept = new Map<string, { at: number; json: unknown }>();
export async function handleSectorValues(input: unknown): Promise<{ status: number; json: unknown }> {
  const zone = (input as { zone?: unknown } | null)?.zone === 'us' ? 'us' : 'europe';
  const hit = kept.get(zone);
  if (hit && Date.now() - hit.at < KEEP) return { status: 200, json: hit.json };
  const list = Object.entries(PAGES[zone]);
  const values: Record<string, SectorValue> = {};
  let date: string | null = null;
  for (let i = 0; i < list.length; i += 4) {
    await Promise.all(list.slice(i, i + 4).map(async ([name, url]) => {
      const r = await readPage(url);
      if (!r) return;
      values[name] = r.value;
      // The oldest date read: « au … » never promises fresher figures than they are.
      if (r.date && (!date || r.date < date)) date = r.date;
    }));
  }
  if (!values['Marché']) return { status: 502, json: { error: 'valorisations indisponibles' } };
  const json = { values, date };
  // Only a full reading is kept: a page that failed is asked again next time.
  if (Object.keys(values).length === list.length) kept.set(zone, { at: Date.now(), json });
  return { status: 200, json };
}
