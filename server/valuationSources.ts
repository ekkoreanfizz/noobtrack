import { parseDividends, type SplitEvent } from './dividends';
import { handleCompany } from './company';
import type { YearFigures } from './companyFacts';
import { askYahoo } from './yahooAsk';

/**
 * Where the yearly figures of « Chère ou pas ? » come from, each put per share and in today's shares:
 *   Yahoo Finance (the last 4 years and the last 12 months), the SEC (companies filing in the United States, official),
 *   the official European reports (`handleCompany`) and CompaniesMarketCap (older years). `valuation.ts` crosses them.
 * CompaniesMarketCap's figures may not be copied: read on the user's computer, never written in the repository.
 */
const YAHOO = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
const APP = 'Noobtrack (appli de suivi de patrimoine)';

export type Field = 'eps' | 'fcf' | 'ocf' | 'bv';
export const FIELDS: Field[] = ['eps', 'fcf', 'ocf', 'bv'];
/** Figures by financial year, per share, in the currency of the accounts. */
export type Series = Record<Field, Map<number, number>>;
export const emptySeries = (): Series => ({ eps: new Map(), fcf: new Map(), ocf: new Map(), bv: new Map() });

async function read(url: string, init: RequestInit = {}, ms = 12000): Promise<Response> {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    // The body is read under the same time limit.
    return new Response(await r.text());
  } finally { clearTimeout(timer); }
}
/** Asked again when it drags (`yahooAsk.ts`), then at Yahoo's second address. */
export async function yahoo(path: string): Promise<unknown> {
  let last: unknown = null;
  for (const host of YAHOO) {
    try {
      const { ok, status, data } = await askYahoo(host + path);
      if (ok) return data;
      last = new Error(`HTTP ${status}`);
      if (status === 404) break;
    } catch (e) { last = e; }
  }
  throw last;
}
/** An answer « not found » is an answer: null. Anything else is a failure. */
export const orNone = <T>(p: Promise<T>): Promise<T | null> => p.catch((e: unknown) => { if (e instanceof Error && e.message === 'HTTP 404') return null; throw e; });

/** The financial year a year end belongs to: one that closes in the first days of January is the year before. */
export const yearOf = (end: string) => new Date(Date.parse(`${end}T12:00:00Z`) - 10 * 864e5).getUTCFullYear();
/** How many of today's shares one share of that day has become. */
export const sharesSince = (splits: SplitEvent[], day: string) => splits.filter((s) => s.date > day).reduce((f, s) => (f * s.to) / s.from, 1);
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/* ---------- Yahoo Finance ---------- */

const TYPES = ['NetIncomeCommonStockholders', 'FreeCashFlow', 'OperatingCashFlow', 'StockholdersEquity', 'OrdinarySharesNumber', 'NetDebt', 'CurrentAssets', 'TotalLiabilitiesNetMinorityInterest'] as const;
/** Only asked to compare companies (`compare.ts`). */
export const COMPARE_TYPES = ['OperatingRevenue', 'TotalDebt', 'CashAndCashEquivalents'] as const;
type Kind = (typeof TYPES)[number] | (typeof COMPARE_TYPES)[number];
export interface YahooYear { end: string; v: Partial<Record<Kind, number>> }
export interface YahooAccounts { currency: string | null; years: YahooYear[]; trailing: { end: string; v: Partial<Record<Kind, number>> } | null }

/** Yahoo's yearly accounts, and the last 12 months when they are newer than the last year. Its share counts are already in today's shares. */
export function parseAccounts(json: unknown, today = new Date()): YahooAccounts {
  type Point = { asOfDate: string; currencyCode?: string; reportedValue?: { raw?: number } } | null;
  const result = (json as { timeseries?: { result?: Record<string, unknown>[] } } | null)?.timeseries?.result ?? [];
  const years = new Map<string, YahooYear>(), trail = new Map<string, YahooYear>(), quarter: { end: string; n: number }[] = [];
  let currency: string | null = null;
  for (const x of result) {
    const key = (x.meta as { type?: string[] } | undefined)?.type?.[0] ?? '', m = /^(annual|trailing|quarterly)(.+)$/.exec(key);
    if (!m) continue;
    for (const p of (x[key] ?? []) as Point[]) {
      const raw = p?.reportedValue?.raw;
      if (!p || typeof raw !== 'number') continue;
      if (m[1] === 'quarterly') { if (raw > 0) quarter.push({ end: p.asOfDate, n: raw }); continue; }
      const into = m[1] === 'annual' ? years : trail, row = into.get(p.asOfDate) ?? { end: p.asOfDate, v: {} };
      row.v[m[2] as Kind] = raw;
      into.set(p.asOfDate, row);
      if (m[2] === 'NetIncomeCommonStockholders' && p.currencyCode) currency = p.currencyCode;
    }
  }
  const list = [...years.values()].sort((a, b) => a.end.localeCompare(b.end)), last = list.at(-1);
  const recent = addDays(today.toISOString().slice(0, 10), -270);
  const t = [...trail.values()].filter((r) => r.end > (last?.end ?? '') && r.end >= recent && r.v.NetIncomeCommonStockholders !== undefined).sort((a, b) => a.end.localeCompare(b.end)).at(-1);
  // Shares of the latest quarter read, else of the last year. A count far from the year's is a mistake (Renesas, 30/09/2026: 144 million instead of 1.8 billion).
  const usual = last?.v.OrdinarySharesNumber;
  if (t) t.v.OrdinarySharesNumber = quarter.filter((q) => q.end <= t.end && (!usual || (q.n > usual / 3 && q.n < usual * 3))).sort((a, b) => a.end.localeCompare(b.end)).at(-1)?.n ?? last?.v.OrdinarySharesNumber;
  return { currency, years: list, trailing: t?.v.OrdinarySharesNumber ? t : null };
}

export async function readAccounts(symbol: string, more: readonly Kind[] = []): Promise<YahooAccounts> {
  const s = encodeURIComponent(symbol), types = [...[...TYPES, ...more].map((t) => `annual${t}`), 'trailingNetIncomeCommonStockholders', 'trailingFreeCashFlow', 'trailingOperatingCashFlow', 'quarterlyOrdinarySharesNumber'].join(',');
  return parseAccounts(await yahoo(`/ws/fundamentals-timeseries/v1/finance/timeseries/${s}?symbol=${s}&type=${types}&period1=1262304000&period2=${Math.ceil(Date.now() / 1000)}`));
}

export function perShare(v: YahooYear['v']): Partial<Record<Field, number>> {
  const n = v.OrdinarySharesNumber, by = (x: number | undefined) => (x !== undefined && n ? x / n : undefined);
  return { eps: by(v.NetIncomeCommonStockholders), fcf: by(v.FreeCashFlow), ocf: by(v.OperatingCashFlow), bv: by(v.StockholdersEquity) };
}

export async function readSplits(symbol: string): Promise<{ splits: SplitEvent[]; currency: string | null }> {
  const j = await yahoo(`/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1mo&period1=1230768000&period2=${Math.ceil(Date.now() / 1000)}&events=split`);
  const { splits, currency } = parseDividends(j);
  return { splits, currency };
}

/** Rate of a pair at the end of each month, and today's (null when Yahoo has none). */
export async function readRates(from: string, to: string): Promise<((day?: string) => number | null) | null> {
  if (from === to) return () => 1;
  const j = await yahoo(`/v8/finance/chart/${from}${to}=X?interval=1mo&range=max`) as { chart?: { result?: { timestamp?: number[]; meta?: { regularMarketPrice?: number }; indicators?: { quote?: { close?: (number | null)[] }[] } }[] } };
  const r = j.chart?.result?.[0], close = r?.indicators?.quote?.[0]?.close ?? [], months = new Map<string, number>();
  (r?.timestamp ?? []).forEach((t, i) => { const v = close[i]; if (v) months.set(new Date((t + 50000) * 1000).toISOString().slice(0, 7), v); });
  const now = r?.meta?.regularMarketPrice ?? [...months.values()].at(-1);
  return now ? (day) => (day ? months.get(day.slice(0, 7)) ?? null : now) : null;
}

/* ---------- SEC (United States) ---------- */

export interface SecFact { start?: string; end: string; val: number; filed: string }
const SEC_TAGS: Record<'ni' | 'eps' | 'ocf' | 'capex' | 'bv', string[]> = {
  ni: ['us-gaap/NetIncomeLoss', 'ifrs-full/ProfitLossAttributableToOwnersOfParent', 'ifrs-full/ProfitLoss'],
  eps: ['us-gaap/EarningsPerShareDiluted', 'us-gaap/EarningsPerShareBasic', 'ifrs-full/BasicEarningsLossPerShare'],
  ocf: ['us-gaap/NetCashProvidedByUsedInOperatingActivities', 'ifrs-full/CashFlowsFromUsedInOperatingActivities'],
  capex: ['us-gaap/PaymentsToAcquirePropertyPlantAndEquipment', 'us-gaap/PaymentsToAcquireProductiveAssets', 'ifrs-full/PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities'],
  bv: ['us-gaap/StockholdersEquity', 'ifrs-full/EquityAttributableToOwnersOfParent'],
};
export type SecFacts = Record<keyof typeof SEC_TAGS, SecFact[]>;

/** The latest filed value of each financial year (a flow over a year, or a balance at its end). */
function yearly(facts: SecFact[], ends?: Set<string>): Map<number, SecFact> {
  const out = new Map<number, SecFact>();
  for (const f of facts) {
    const days = f.start ? (Date.parse(f.end) - Date.parse(f.start)) / 864e5 : 0;
    if (f.start ? days < 330 || days > 400 : !ends?.has(f.end)) continue;
    const y = yearOf(f.end), prev = out.get(y);
    if (!prev || f.filed > prev.filed) out.set(y, f);
  }
  return out;
}
/** Per share, in today's shares: a value filed on a day already counts the splits made before that day. */
export function secSeries(f: SecFacts, splits: SplitEvent[]): Series {
  const out = emptySeries(), ni = yearly(f.ni), eps = yearly(f.eps), ocf = yearly(f.ocf), capex = yearly(f.capex), bv = yearly(f.bv, new Set([...ni.values()].map((x) => x.end)));
  for (const [y, e] of eps) {
    const v = e.val / sharesSince(splits, e.filed), n = (ni.get(y)?.val ?? 0) / v;
    out.eps.set(y, v);
    if (!(n > 0) || !Number.isFinite(n)) continue;
    const o = ocf.get(y)?.val, c = capex.get(y)?.val, b = bv.get(y)?.val;
    if (o !== undefined) out.ocf.set(y, o / n);
    if (o !== undefined && c !== undefined) out.fcf.set(y, (o - Math.abs(c)) / n);
    if (b !== undefined) out.bv.set(y, b / n);
  }
  return out;
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** A company's name without its legal form, to match it from one site to another. */
export const bareName = (s: string) => plain(s).replace(/\(publ\)|&/g, ' ').replace(/[.']/g, '').replace(/[^a-z0-9]+/g, ' ')
  .replace(/\b(sa|se|nv|n v|plc|ag|inc|spa|corp|corporation|societe anonyme|societe en commandite par actions|co|company|ltd|limited|kgaa|ab|asa|a s|holding|holdings|group|groupe|the|ads|adr)\b/g, ' ').replace(/\s+/g, ' ').trim();

let tickers: { at: number; list: { cik: number; ticker: string; name: string }[] } | null = null;
export async function cikOf(symbol: string, name: string): Promise<number | null> {
  if (!tickers || Date.now() - tickers.at > 24 * 3600e3) {
    const j = await (await read('https://www.sec.gov/files/company_tickers.json', { headers: { 'User-Agent': APP } })).json() as Record<string, { cik_str: number; ticker: string; title: string }>;
    tickers = { at: Date.now(), list: Object.values(j).map((x) => ({ cik: x.cik_str, ticker: x.ticker, name: bareName(x.title) })) };
  }
  // A ticker without a market is the American one; elsewhere, only the very same name.
  const own = symbol.includes('.') ? undefined : tickers.list.find((x) => x.ticker === symbol), n = bareName(name);
  return (own ?? (n.length > 2 ? tickers.list.find((x) => x.name === n) : undefined))?.cik ?? null;
}
export async function readSecFacts(cik: number): Promise<{ facts: SecFacts; currency: string | null }> {
  const id = `CIK${String(cik).padStart(10, '0')}`;
  let currency: string | null = null;
  const get = async (tags: string[]): Promise<SecFact[]> => {
    const lists = await Promise.all(tags.map(async (t) => {
      try {
        const j = await (await read(`https://data.sec.gov/api/xbrl/companyconcept/${id}/${t}.json`, { headers: { 'User-Agent': APP } })).json() as { units?: Record<string, SecFact[]> };
        const units = Object.entries(j.units ?? {}).sort((a, b) => b[1].length - a[1].length)[0];
        if (units && /NetIncome|ProfitLoss|PerShare/.test(t)) currency = units[0].slice(0, 3);
        return units?.[1] ?? [];
      } catch { return []; }
    }));
    // A company changes tags over the years: the first list wins, the others fill its gaps.
    const seen = new Set<number>(), out: SecFact[] = [];
    for (const l of lists) { const ys = new Set<number>(); for (const f of l) { const y = yearOf(f.end); if (!seen.has(y)) { out.push(f); ys.add(y); } } ys.forEach((y) => seen.add(y)); }
    return out;
  };
  const [ni, eps, ocf, capex, bv] = await Promise.all([get(SEC_TAGS.ni), get(SEC_TAGS.eps), get(SEC_TAGS.ocf), get(SEC_TAGS.capex), get(SEC_TAGS.bv)]);
  return { facts: { ni, eps, ocf, capex, bv }, currency };
}
export async function readSec(symbol: string, name: string, splits: SplitEvent[], currency: string): Promise<Series | null> {
  const cik = await cikOf(symbol, name);
  if (!cik) return null;
  const r = await readSecFacts(cik);
  return r.currency === currency ? secSeries(r.facts, splits) : null;
}

/* ---------- Official European reports ---------- */

/** A report restates the past for the free shares given before it came out, about two months and a half after the year. */
export function esefSeries(years: YearFigures[], splits: SplitEvent[]): Series {
  const out = emptySeries();
  for (const y of years) {
    if (!y.eps || !y.netIncome) continue;
    const k = yearOf(y.end), v = y.eps / sharesSince(splits, addDays(y.epsFrom ?? y.end, 75)), n = y.netIncome / v;
    out.eps.set(k, v);
    if (!(n > 0)) continue;
    if (y.cfo !== undefined) out.ocf.set(k, y.cfo / n);
    if (y.equity !== undefined) out.bv.set(k, y.equity / n);
  }
  return out;
}
export async function readEsef(isin: string, splits: SplitEvent[], currency: string): Promise<Series | null> {
  // The register of reports is slow, or down: the other sources do not wait for it.
  const r = await Promise.race([handleCompany({ isin }), new Promise<null>((done) => setTimeout(() => done(null), 9000))]);
  if (!r) return null;
  const j = r.json as { currency?: string | null; years?: YearFigures[] };
  return j.years?.length && j.currency === currency ? esefSeries(j.years, splits) : null;
}

/* ---------- CompaniesMarketCap ---------- */

const CMC = 'https://companiesmarketcap.com';
const POWER: Record<string, number> = { T: 1e12, B: 1e9, M: 1e6, K: 1e3 };
/** A table « year · figure » of the site; the line of the last 12 months is left out. */
export function parseYears(html: string): Map<number, number> {
  const out = new Map<number, number>();
  for (const [, row] of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]), text = (c: string) => c.replace(/<[^>]*>/g, ' ').trim();
    const y = /^(\d{4})\b/.exec(text(cells[0] ?? ''));
    if (!y || /TTM/.test(text(cells[0])) || out.has(Number(y[1]))) continue;
    // Some tables put the end of the period (« 31 Dec 2025 ») before the figure.
    const cell = /^\d{1,2} [A-Z][a-z]{2} \d{4}$/.test(text(cells[1] ?? '')) ? cells[2] : cells[1];
    const exact = /data-csv="(-?[\d.]+)"/.exec(cell ?? ''), shown = /(-?)\s*\$?\s*(-?)([\d,]*\.?\d+)\s*([TBMK])?\b/.exec(text(cell ?? ''));
    const v = exact ? Number(exact[1]) : shown ? Number(shown[3].replace(/,/g, '')) * (POWER[shown[4]] ?? 1) * (shown[1] || shown[2] ? -1 : 1) : NaN;
    if (Number.isFinite(v)) out.set(Number(y[1]), v);
  }
  return out;
}
export interface SiteData { exact: boolean; eps: Map<number, number>; fcf: Map<number, number>; bv: Map<number, number>; shares: Map<number, number> }

/** The company's page on the site: same symbol, else same name. Its figures are in dollars. */
export async function readSite(symbol: string, name: string): Promise<SiteData | null> {
  const n = bareName(name), base = symbol.split('.')[0], headers = { 'User-Agent': APP };
  type Hit = { identifier: string; name: string; url: string; type: string };
  const found: { rank: number; hit: Hit }[] = [];
  for (const q of [symbol, name, n, n.split(' ')[0]]) {
    const list = await read(`${CMC}/search.do`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' }, body: `query=${encodeURIComponent(q)}` }).then((r) => r.json() as Promise<Hit[]>).catch(() => []);
    for (const hit of list) {
      if (hit.type !== 'stock' || found.some((f) => f.hit.url === hit.url) || !/^[a-z0-9-]+$/.test(hit.url)) continue;
      const m = bareName(hit.name), rank = hit.identifier === symbol ? 0 : m === n ? 1 : (n.startsWith(`${m} `) || m.startsWith(`${n} `)) ? (hit.identifier.split('.')[0] === base ? 1 : 2) : 9;
      if (rank < 9) found.push({ rank, hit });
    }
    if (found.some((f) => f.rank < 2)) break;
  }
  const best = found.sort((a, b) => a.rank - b.rank)[0]?.hit;
  if (!best) return null;
  const page = (p: string) => read(`${CMC}/${best.url}/${p}/`, { headers }).then((r) => r.text()).then(parseYears).catch(() => new Map<number, number>());
  const [eps, fcf, bv, shares] = await Promise.all([page('eps'), page('free-cash-flow'), page('net-assets'), page('shares-outstanding')]);
  return { exact: best.identifier === symbol, eps, fcf, bv, shares };
}
