import { yahoo } from './valuationSources';

/**
 * Where « Son bilan » is read (Fiche › Entreprise), and what tells that newer accounts are out:
 *   United States: the SEC (`data.sec.gov`), the day a 10-Q or a 10-K is filed;
 *   France: Yahoo Finance, `bilans.json` for the reports Yahoo does not have yet, and the official register of
 *   announcements (info-financiere.gouv.fr, open licence), which says when a report came out.
 */
const APP = 'Noobtrack (appli de suivi de patrimoine)';

/** A balance sheet as published, in units of its currency. */
export interface Sheet {
  end: string; currency: string; source: 'sec' | 'yahoo' | 'rapport'; url?: string;
  total: number; equity: number; minority: number; preferred?: number;
  currentAssets?: number; cash?: number; inventory?: number; receivables?: number; property?: number; goodwill?: number; intangibles?: number;
  currentLiabilities?: number; payables?: number; debtShort?: number; debtLong?: number;
  shares?: number; /** Day from which later splits must be counted. */ sharesOn?: string;
}
type Num = number | undefined;
const add = (...l: Num[]): Num => (l.some((x) => x !== undefined) ? l.reduce<number>((s, x) => s + (x ?? 0), 0) : undefined);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 864e5);

async function getJson(url: string, ms = 15000): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { 'User-Agent': APP, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/* ---------- Yahoo Finance ---------- */

const TYPES = ['TotalAssets', 'CurrentAssets', 'CashAndCashEquivalents', 'OtherShortTermInvestments', 'Inventory', 'AccountsReceivable', 'NetPPE', 'Goodwill', 'OtherIntangibleAssets', 'GoodwillAndOtherIntangibleAssets',
  'StockholdersEquity', 'PreferredStockEquity', 'MinorityInterest', 'TotalLiabilitiesNetMinorityInterest', 'CurrentLiabilities', 'AccountsPayable', 'CurrentDebtAndCapitalLeaseObligation', 'LongTermDebtAndCapitalLeaseObligation', 'OrdinarySharesNumber'];
export interface YahooSheets { last: Sheet | null; /** Goodwill, brands and patents of its last sheet. */ intangible?: number; shares?: number; years: { end: string; book: number }[]; yearEnd: string | null; currency: string | null }

/** Yahoo's latest sheet, yearly, half-yearly or quarterly, and the book value per share of each year. Its share counts are in today's shares. */
export function parseSheets(json: unknown): YahooSheets {
  type Point = { asOfDate: string; currencyCode?: string; reportedValue?: { raw?: number } } | null;
  const rows = new Map<string, Record<string, number>>(), years = new Set<string>();
  let currency: string | null = null;
  for (const x of (json as { timeseries?: { result?: Record<string, unknown>[] } } | null)?.timeseries?.result ?? []) {
    const key = (x.meta as { type?: string[] } | undefined)?.type?.[0] ?? '', m = /^(annual|quarterly)(.+)$/.exec(key);
    if (!m) continue;
    for (const p of (x[key] ?? []) as Point[]) {
      const raw = p?.reportedValue?.raw;
      if (!p || typeof raw !== 'number') continue;
      if (m[1] === 'annual') years.add(p.asOfDate);
      if (m[2] === 'TotalAssets' && p.currencyCode) currency = p.currencyCode;
      rows.set(p.asOfDate, { ...rows.get(p.asOfDate), [m[2]]: raw });
    }
  }
  const whole = [...rows].filter(([, v]) => v.TotalAssets && v.StockholdersEquity !== undefined).sort((a, b) => a[0].localeCompare(b[0]));
  const last = whole.at(-1), v = last?.[1];
  return {
    currency, yearEnd: [...years].sort().at(-1) ?? null, shares: v?.OrdinarySharesNumber,
    intangible: v && (v.GoodwillAndOtherIntangibleAssets ?? add(v.Goodwill, v.OtherIntangibleAssets)),
    years: whole.filter(([d, y]) => years.has(d) && y.OrdinarySharesNumber).map(([end, y]) => ({ end, book: (y.StockholdersEquity - (y.PreferredStockEquity ?? 0)) / y.OrdinarySharesNumber })),
    last: v && currency ? {
      end: last[0], currency, source: 'yahoo', total: v.TotalAssets, equity: v.StockholdersEquity, minority: v.MinorityInterest ?? 0, preferred: v.PreferredStockEquity,
      currentAssets: v.CurrentAssets, cash: add(v.CashAndCashEquivalents, v.OtherShortTermInvestments), inventory: v.Inventory, receivables: v.AccountsReceivable, property: v.NetPPE,
      // One line for both at some companies: goodwill and brands are then told together, as intangibles.
      goodwill: v.Goodwill, intangibles: v.OtherIntangibleAssets ?? (v.GoodwillAndOtherIntangibleAssets !== undefined ? v.GoodwillAndOtherIntangibleAssets - (v.Goodwill ?? 0) : undefined),
      currentLiabilities: v.CurrentLiabilities, payables: v.AccountsPayable, debtShort: v.CurrentDebtAndCapitalLeaseObligation, debtLong: v.LongTermDebtAndCapitalLeaseObligation, shares: v.OrdinarySharesNumber,
    } : null,
  };
}
export async function readSheets(symbol: string): Promise<YahooSheets> {
  const s = encodeURIComponent(symbol), types = TYPES.flatMap((t) => [`annual${t}`, `quarterly${t}`]).join(',');
  return parseSheets(await yahoo(`/ws/fundamentals-timeseries/v1/finance/timeseries/${s}?symbol=${s}&type=${types}&period1=1420070400&period2=${Math.ceil(Date.now() / 1000)}`));
}

/* ---------- SEC (United States) ---------- */

interface Fact { start?: string; end: string; val: number; filed: string; form?: string }
export type Filings = { form: string[]; reportDate: string[]; filingDate: string[]; items?: string[] };

/** The latest sheet of a company in its own facts at the SEC (`companyfacts`). */
export function parseSec(json: unknown): Sheet | null {
  const facts = (json as { facts?: Record<string, Record<string, { units?: Record<string, Fact[]> }>> } | null)?.facts, gaap = facts?.['us-gaap'] ?? {};
  const all = (tag: string, from = gaap): Fact[] => Object.values(from[tag]?.units ?? {}).sort((a, b) => b.length - a.length)[0] ?? [];
  const totals = [...all('Assets'), ...all('LiabilitiesAndStockholdersEquity')].filter((f) => f.form?.startsWith('10-'));
  const end = totals.reduce((m, f) => (f.end > m ? f.end : m), '');
  if (!end) return null;
  const latest = (l: Fact[]) => l.reduce<Fact | undefined>((m, f) => (!m || f.filed >= m.filed ? f : m), undefined);
  /** The first of these lines that is in the sheet of that day. */
  const of = (...tags: string[]): Num => { for (const t of tags) { const f = latest(all(t).filter((x) => x.end === end && !x.start)); if (f) return f.val; } return undefined; };
  const total = of('Assets', 'LiabilitiesAndStockholdersEquity')!, whole = of('StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest');
  const minority = of('MinorityInterest') ?? 0, equity = of('StockholdersEquity') ?? (whole !== undefined ? whole - minority : undefined);
  if (equity === undefined) return null;
  const goodwill = of('Goodwill'), both = of('IntangibleAssetsNetIncludingGoodwill');
  const dei = latest(all('EntityCommonStockSharesOutstanding', facts?.dei ?? {}).filter((f) => f.end >= end));
  const day = latest(all('CommonStockSharesOutstanding').filter((f) => f.end === end)), mean = latest(all('WeightedAverageNumberOfSharesOutstandingBasic').filter((f) => f.end === end && f.start && daysBetween(f.start, f.end) < 100));
  const shares = [day, dei, mean].find((f) => f && f.val > 0);
  return {
    end, currency: Object.keys(gaap.Assets?.units ?? { USD: 1 })[0], source: 'sec', total, equity, minority, preferred: of('PreferredStockValue', 'PreferredStockValueOutstanding', 'PreferredStockIncludingAdditionalPaidInCapitalNetOfDiscount', 'PreferredStockIncludingAdditionalPaidInCapital'),
    currentAssets: of('AssetsCurrent'), cash: of('CashCashEquivalentsAndShortTermInvestments') ?? add(of('CashAndCashEquivalentsAtCarryingValue'), of('MarketableSecuritiesCurrent', 'ShortTermInvestments', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent')),
    inventory: of('InventoryNet'), receivables: of('AccountsReceivableNetCurrent', 'ReceivablesNetCurrent'), property: add(of('PropertyPlantAndEquipmentNet', 'PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAfterAccumulatedDepreciationAndAmortization'), of('OperatingLeaseRightOfUseAsset')),
    goodwill, intangibles: of('IntangibleAssetsNetExcludingGoodwill') ?? (both !== undefined ? both - (goodwill ?? 0) : add(of('FiniteLivedIntangibleAssetsNet'), of('IndefiniteLivedIntangibleAssetsExcludingGoodwill'))),
    currentLiabilities: of('LiabilitiesCurrent'), payables: of('AccountsPayableCurrent', 'AccountsPayableTradeCurrent', 'AccountsPayableAndAccruedLiabilitiesCurrent'),
    debtShort: add(of('DebtCurrent') ?? add(of('LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'), of('ShortTermBorrowings', 'CommercialPaper')), of('OperatingLeaseLiabilityCurrent')),
    debtLong: add(of('LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations'), of('OperatingLeaseLiabilityNoncurrent')),
    shares: shares?.val, sharesOn: shares?.filed,
  };
}
/** A year or a quarter filed after that sheet, or results announced for a later quarter (form 8-K, item 2.02): the day it came out. */
export function newerFiling(f: Filings, end: string): string | null {
  let day: string | null = null;
  f.form.forEach((form, i) => {
    const later = /^10-[QK]/.test(form) ? daysBetween(end, f.reportDate[i] || end) > 10 : form === '8-K' && (f.items?.[i] ?? '').includes('2.02') && daysBetween(end, f.filingDate[i]) > 100;
    if (later && (!day || f.filingDate[i] > day)) day = f.filingDate[i];
  });
  return day;
}
export async function readSecSheet(cik: number): Promise<{ sheet: Sheet | null; filings: Filings; official: boolean }> {
  const id = `CIK${String(cik).padStart(10, '0')}`;
  const [facts, sub] = await Promise.all([getJson(`https://data.sec.gov/api/xbrl/companyfacts/${id}.json`, 25000), getJson(`https://data.sec.gov/submissions/${id}.json`) as Promise<{ filings: { recent: Filings } }>]);
  const filings = sub.filings.recent, sheet = parseSec(facts);
  return { sheet: sheet && { ...sheet, url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${id.slice(3)}&type=10-` }, filings, official: filings.form.some((x) => /^10-[QK]/.test(x)) };
}

/* ---------- France ---------- */

export interface Notice { date: string; title: string; type: string }
const REGISTER = 'https://www.info-financiere.gouv.fr/api/explore/v2.1/catalog/datasets/flux-amf-new-prod/records';
const HALF = /semestr|half[- ]year|first[- ]half|interim|\bH1\b/i, YEAR = /annuel|annual|full[- ]year|fiscal year|exercice/i;
/** A report or its results: « year », « half », or neither (sales, calendar, shares bought back…). */
export function noticeKind(n: Notice): 'year' | 'half' | null {
  const report = /^Rapports financiers/i.test(n.type), t = n.title;
  // The yearly reference document; its updates during the year say nothing new of the accounts.
  if (/^Document de référence/i.test(n.type)) return /actualisation|amendement|amendment|update/i.test(t) ? null : 'year';
  if (/liquidit|chiffre d.affaires|\bsales\b|revenues?\b|calendrier|calendar|assembl[ée]e|droits de vote|\bdate\b/i.test(t) && !/r[ée]sultats|results/i.test(t)) return null;
  if (report) return /semestriels/i.test(n.type) ? 'half' : /annuels/i.test(n.type) ? 'year' : null;
  if (!/r[ée]sultats|results/i.test(t)) return null;
  return HALF.test(t) ? 'half' : YEAR.test(t) ? 'year' : null;
}
/** The last day like `yearEnd` (moved by `months`) at least `gap` days before `day`. */
function lastEnd(yearEnd: string, months: 0 | 6, day: string, gap: number): string {
  const m = Number(yearEnd.slice(5, 7)) + months;
  for (let y = Number(day.slice(0, 4)) + 1; ; y--) {
    const e = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    if (daysBetween(e, day) >= gap) return e;
  }
}
/**
 * Newer accounts than those of `end`: the day they came out, or « due » when they must be out by now, even if no notice
 * says so (titles are free: « Derichebourg porte son EBITDA à… » was yearly results): a week after the day they came out
 * the year before, or at the legal limit (four months after a year, three after a half). `yearEnd`: any end of a year.
 */
export function newerReport(notices: Notice[], end: string, yearEnd: string, today: string): string | null {
  const out = notices.filter((n) => { const k = noticeKind(n); return k && daysBetween(end, lastEnd(yearEnd, k === 'half' ? 6 : 0, n.date, 15)) > 10; }).map((n) => n.date).sort();
  if (out.length) return out.at(-1)!;
  const again = notices.some((n) => {
    const k = noticeKind(n), next = new Date(Date.parse(n.date) + 372 * 864e5).toISOString().slice(0, 10);
    return k && next <= today && daysBetween(end, lastEnd(yearEnd, k === 'half' ? 6 : 0, new Date(Date.parse(n.date) + 365 * 864e5).toISOString().slice(0, 10), 15)) > 10;
  });
  return again || daysBetween(end, lastEnd(yearEnd, 0, today, 123)) > 10 || daysBetween(end, lastEnd(yearEnd, 6, today, 93)) > 10 ? 'due' : null;
}
/** What the company published over the last 15 months; null when the register does not follow it (its home is another country). */
export async function readNotices(isin: string): Promise<Notice[] | null> {
  const from = new Date(Date.now() - 460 * 864e5).toISOString().slice(0, 10), type = 'sous_type_d_information', title = 'informationdeposee_inf_tit_inf';
  const ask = async (more: string): Promise<Notice[]> => {
    const q = new URLSearchParams({ limit: '100', order_by: 'uin_dat_amf desc', select: `uin_dat_amf,${title},${type}`, where: `identificationsociete_iso_cd_isi="${isin}" and uin_dat_amf>="${from}" and ${more}` });
    const j = await getJson(`${REGISTER}?${q}`) as { results?: Record<string, string | null>[] };
    if (!Array.isArray(j.results)) throw new Error('réponse illisible');
    return j.results.map((r) => ({ date: r.uin_dat_amf!.slice(0, 10), title: r[title] ?? '', type: r[type] ?? '' }));
  };
  const [reports, results] = await Promise.all([
    ask(`${type} in ("Document de référence","Rapports financiers et d'audit annuels","Rapports financiers et d'audit semestriels/examens réduits")`),
    ask(`${type}="Informations privilégiées" and (search(${title},"résultats") or search(${title},"results"))`),
  ]);
  return reports.length + results.length ? [...reports, ...results] : null;
}
/** The reports read by hand each evening because Yahoo is late, by symbol. A missing file is no report. */
export async function readReports(): Promise<Record<string, Sheet>> {
  const j = await getJson('https://raw.githubusercontent.com/ekkoreanfizz/noobtrack/main/bilans.json').catch((e: unknown) => { if (e instanceof Error && e.message === 'HTTP 404') return null; throw e; });
  return (j as { bilans?: Record<string, Sheet> } | null)?.bilans ?? {};
}
