import { breadthOf, shortCompany, type Closes, type Holding, type PeriodBreadth } from '../src/breadth';
import { readXlsx, type Cell } from '../src/import/xlsxRead';

/**
 * How many shares of the S&P 500 go up, in all and by sector (United States only: no checked source for Europe).
 *   POST /api/secteurs-largeur { from: { [period]: 'AAAA-MM-JJ' }, last: 'AAAA-MM-JJ' } → { [period]: { index, sectors } } | { error }
 * The list of companies and their weights come from State Street's daily file of each fund, read when « Secteurs » is
 * opened and kept a day in memory: their terms forbid copying the figures, so none goes in this repository.
 * Prices: Yahoo Finance, 20 shares per request (its limit), kept 30 minutes.
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Noobtrack/1.0';
const FILE = (fund: string) => `https://www.ssga.com/us/en/intermediary/library-content/products/fund-data/etfs/us/holdings-daily-us-en-${fund}.xlsx`;
const FUNDS: Record<string, string> = {
  'Technologie': 'xlk', 'Santé': 'xlv', 'Finance': 'xlf', 'Industrie': 'xli', 'Conso. cyclique': 'xly', 'Conso. de base': 'xlp',
  'Énergie': 'xle', 'Matériaux': 'xlb', 'Communication': 'xlc', 'Services publics': 'xlu', 'Immobilier': 'xlre',
};
const DAY = 24 * 3600 * 1000, HALF_HOUR = 30 * 60 * 1000;

/** Rows « Name, Ticker, …, Weight » of a fund's file, without its cash. */
export function parseHoldings(rows: Cell[][]): Holding[] {
  const h = rows.findIndex((r) => r.includes('Ticker') && r.includes('Weight'));
  if (h < 0) return [];
  const t = rows[h].indexOf('Ticker'), w = rows[h].indexOf('Weight');
  return rows.slice(h + 1).flatMap((r) => {
    const ticker = String(r[t] ?? '').trim(), weight = Number(r[w]);
    return /^[A-Z]{1,5}(\.[A-Z])?$/.test(ticker) && weight > 0 ? [{ ticker: ticker.replace('.', '-'), weight }] : [];
  });
}

interface Spark { spark?: { result?: { symbol: string; response?: { meta?: { shortName?: string; longName?: string; gmtoffset?: number }; timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] }[] } }
export function parseSpark(json: unknown): [string, Closes][] {
  return ((json as Spark)?.spark?.result ?? []).flatMap(({ symbol, response }): [string, Closes][] => {
    const r = response?.[0], close = r?.indicators?.quote?.[0]?.close ?? [], days = new Map<string, number>();
    (r?.timestamp ?? []).forEach((s, i) => { const c = close[i]; if (c) days.set(new Date((s + (r?.meta?.gmtoffset ?? 0)) * 1000).toISOString().slice(0, 10), c); });
    return days.size ? [[symbol, { name: shortCompany(r?.meta?.longName ?? r?.meta?.shortName ?? symbol), pts: [...days] }]] : [];
  });
}

const get = (url: string) => fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': UA } });
/** `task` on every item, `n` at a time. */
async function pool<T, R>(items: T[], n: number, task: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += n) out.push(...await Promise.all(items.slice(i, i + n).map(task)));
  return out;
}

let lists: { at: number; v: Record<string, Holding[]> } | null = null;
async function readLists(): Promise<Record<string, Holding[]> | null> {
  if (lists && Date.now() - lists.at < DAY) return lists.v;
  const v: Record<string, Holding[]> = {};
  await pool(['spy', ...Object.values(FUNDS)], 4, async (fund) => {
    try { const r = await get(FILE(fund)); if (r.ok) v[fund] = parseHoldings(await readXlsx(await r.arrayBuffer())); } catch { /* missing: seen below */ }
  });
  if (!v.spy?.length || Object.values(FUNDS).some((f) => !v[f]?.length)) return lists?.v ?? null;
  lists = { at: Date.now(), v };
  return v;
}

let prices: { at: number; v: Map<string, Closes> } | null = null;
async function readPrices(tickers: string[]): Promise<Map<string, Closes>> {
  if (prices && Date.now() - prices.at < HALF_HOUR) return prices.v;
  const packs = Array.from({ length: Math.ceil(tickers.length / 20) }, (_, i) => tickers.slice(i * 20, i * 20 + 20));
  const ask = async (pack: string[]) => {
    try { const r = await get(`https://query1.finance.yahoo.com/v7/finance/spark?symbols=${pack.map(encodeURIComponent).join(',')}&range=2y&interval=1d`); return r.ok ? parseSpark(await r.json()) : []; } catch { return []; }
  };
  const v = new Map((await pool(packs, 6, async (p) => { const one = await ask(p); return one.length ? one : ask(p); })).flat());
  // Half read: used now, asked again next time.
  if (v.size > tickers.length * 0.97) prices = { at: Date.now(), v };
  return v;
}

const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
let running: Promise<[Record<string, Holding[]>, Map<string, Closes>] | null> | null = null;
export async function handleSectorBreadth(input: unknown): Promise<{ status: number; json: unknown }> {
  const { from, last } = (input ?? {}) as { from?: Record<string, unknown>; last?: unknown };
  const periods = Object.entries(from ?? {}).filter((e): e is [string, string] => isDay(e[1])).slice(0, 10);
  if (!isDay(last) || !periods.length) return { status: 400, json: { error: 'demande incomplète' } };
  running ??= (async () => {
    const l = await readLists();
    return l ? [l, await readPrices([...new Set(Object.values(l).flat().map((h) => h.ticker))])] as [Record<string, Holding[]>, Map<string, Closes>] : null;
  })().finally(() => { running = null; });
  const data = await running.catch(() => null);
  if (!data) return { status: 502, json: { error: 'liste des entreprises indisponible' } };
  const [list, map] = data, out: Record<string, PeriodBreadth> = {};
  for (const [id, day] of periods) {
    const index = breadthOf(list.spy, map, day, last);
    if (!index) continue;
    const sectors: PeriodBreadth['sectors'] = {};
    for (const [name, fund] of Object.entries(FUNDS)) { const b = breadthOf(list[fund], map, day, last); if (b) sectors[name] = b; }
    out[id] = { index, sectors };
  }
  return Object.keys(out).length ? { status: 200, json: out } : { status: 502, json: { error: 'cours indisponibles' } };
}
