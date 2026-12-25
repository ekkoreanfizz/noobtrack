import { said } from '../src/said';
/**
 * The ISIN of a listed title, from its Yahoo ticker.
 *   POST /api/isin { symbols: string[] } → { results: { [symbol]: { isin, name } | { isin: null } | { error } } }
 *
 * Yahoo never gives the ISIN, but its search accepts one. So: the shares and ETFs of the exchange come from the
 * official European register (ESMA FIRDS, free, reuse allowed when the source is named), the names closest to the
 * title's are tried first, and an ISIN is kept only when Yahoo's search answers this very ticker for it.
 * Nothing confirmed = null: a wrong code would show the accounts of another company.
 */
const SOLR = 'https://registers.esma.europa.eu/solr/esma_registers_firds/select';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36';
/** Yahoo suffix → trading venues of the register. American titles (no suffix) are listed in Germany too. */
const VENUES: Record<string, string[]> = { PA: ['XPAR'], AS: ['XAMS'], BR: ['XBRU'], LS: ['XLIS'], MI: ['MTAA'], MC: ['XMAD'], DE: ['XETA', 'XETB'], '': ['XETB'] };
const SYMBOL_RE = /^[A-Z0-9-]{1,12}(\.[A-Z]{1,3})?$/;
const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const DAY = 864e5;
const TRIES = 6;
const PAGE = 1000;

export interface Listed { isin: string; name: string; short: string; fund: boolean }

/** Legal forms and words shared by many names: they say nothing about which title it is. */
const COMMON = new Set('SA S A SE NV N V PLC AG SPA INC CORP CORPORATION CO CIE COMPAGNIE DE DES DU LA LE LES L ET SOCIETE GROUPE GROUP THE INDUSTRIES HOLDING HOLDINGS UCITS ETF ACC DIST EUR C D'.split(' '));
const words = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter((w) => w && !COMMON.has(w));

/** The listed titles whose name looks most like this one, best first. */
export function closest(name: string, fund: boolean, list: Listed[], max = TRIES): Listed[] {
  const wanted = new Set(words(name));
  return list.filter((l) => l.fund === fund).map((l) => {
    const has = new Set([...words(l.name), ...words(l.short.split('/')[0])]);
    let score = 0;
    for (const w of wanted) if (has.has(w)) score += w.length;
    const extra = [...has].filter((w) => !wanted.has(w)).length;
    return { l, score: score ? score - extra * 0.2 : 0 };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, max).map((x) => x.l);
}

export function parseListed(data: unknown): Listed[] {
  const docs = (data as { response?: { docs?: Record<string, unknown>[] } })?.response?.docs ?? [];
  const out = new Map<string, Listed>();
  for (const d of docs) {
    const isin = String(d.isin ?? '');
    if (ISIN_RE.test(isin) && !out.has(isin)) out.set(isin, { isin, name: String(d.gnr_full_name ?? ''), short: String(d.gnr_short_name ?? ''), fund: String(d.gnr_cfi_code ?? '').startsWith('C') });
  }
  return [...out.values()];
}

async function getJson(url: string, ms: number, headers: Record<string, string> = {}): Promise<unknown> {
  const resp = await fetch(url, { signal: AbortSignal.timeout(ms), headers });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

/** The register answers 504 when it is busy: two more tries, a little later. */
async function patient(url: string): Promise<unknown> {
  for (let i = 0; ; i++) {
    try { return await getJson(url, 60_000); } catch (e) {
      if (i >= 2) throw e;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
}

const lists = new Map<string, { at: number; p: Promise<Listed[]> }>();
/** Shares and ETFs of a venue still traded (one slow read, kept a day). */
function venueList(mic: string): Promise<Listed[]> {
  const hit = lists.get(mic);
  if (hit && Date.now() - hit.at < DAY) return hit.p;
  // Pages of 1,000 read together: one big answer takes minutes.
  const page = (start: number) => {
    const q = new URLSearchParams({ q: `mic:${mic}`, wt: 'json', rows: String(PAGE), start: String(start), sort: 'id asc', fl: 'isin,gnr_full_name,gnr_short_name,gnr_cfi_code' });
    for (const f of ['gnr_cfi_code:(ES* OR EP* OR CE*)', 'latest_received_flag:1', '-status:TERM']) q.append('fq', f);
    return patient(`${SOLR}?${q}`);
  };
  const p = page(0).then(async (first) => {
    const total = Math.min(Number((first as { response?: { numFound?: number } }).response?.numFound) || 0, 8 * PAGE);
    const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(total / PAGE) - 1) }, (_, k) => page((k + 1) * PAGE)));
    return [first, ...rest].flatMap(parseListed);
  });
  lists.set(mic, { at: Date.now(), p });
  p.catch(() => lists.delete(mic));
  return p;
}

interface YahooQuote { symbol?: string; quoteType?: string; longname?: string; shortname?: string }
const yahoo = async (q: string): Promise<YahooQuote[]> =>
  ((await getJson(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`, 8000, { 'User-Agent': UA })) as { quotes?: YahooQuote[] }).quotes ?? [];

async function findIsin(symbol: string): Promise<{ isin: string | null; name?: string }> {
  const venues = VENUES[symbol.split('.')[1] ?? ''];
  if (!venues) return { isin: null };
  const me = (await yahoo(symbol)).find((x) => x.symbol === symbol);
  if (!me) return { isin: null };
  const list = (await Promise.all(venues.map(venueList))).flat();
  for (const c of closest(`${me.longname ?? ''} ${me.shortname ?? ''}`, me.quoteType !== 'EQUITY', list)) {
    if ((await yahoo(c.isin)).some((x) => x.symbol === symbol)) return { isin: c.isin, name: c.name };
  }
  return { isin: null };
}

export async function handleIsin(body: unknown): Promise<{ status: number; json: unknown }> {
  const raw = (body as { symbols?: unknown } | null)?.symbols;
  const symbols = Array.isArray(raw) ? [...new Set(raw.map((s) => String(s).trim().toUpperCase()).filter((s) => SYMBOL_RE.test(s)))].slice(0, 30) : [];
  if (!symbols.length) return { status: 400, json: { error: 'symbols attendus' } };
  const results: Record<string, unknown> = {};
  // One title after the other: a few requests at a time to Yahoo and to the register.
  for (const s of symbols) {
    try { results[s] = await findIsin(s); } catch (e) { results[s] = { error: said(e, 'échec') }; }
  }
  return { status: 200, json: { results } };
}
