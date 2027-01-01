import { said } from '../src/said';
import { currencyOf } from './currency';
import { parseDividends } from './dividends';
import { COMPARE_TYPES, readAccounts, readRates, yahoo, type YahooAccounts } from './valuationSources';

/**
 * POST /api/comparer { symbols } → { results: { [symbol]: Figures | { error } } }
 * A few figures of a company beside those of its competitors, from Yahoo Finance's accounts: ratios only, so that the currencies do not matter.
 */
export interface Figures {
  /** End of the last financial year read. */
  end: string;
  /** Price ÷ profit of the last 12 months (else of the year). Null: not known. 0: the company loses money. */
  per: number | null;
  /** Sales of the last year against the year before, %. */
  growth: number | null;
  /** Profit ÷ sales, %. */
  margin: number | null;
  /** Debts (rents included) less cash, ÷ cash made by the business in the year, as in the scores. 0: more cash than debts. -1: no cash made to pay it back. Null for a bank. */
  debt: number | null;
  /** Profit ÷ what belongs to the shareholders, %. */
  roe: number | null;
}

/** `price` and `rate`: in the currency of the listing (pence already brought to pounds); `rate` null when the profit cannot be compared with the price. */
export function figuresOf(acc: YahooAccounts, price: number | null, rate: number | null): Figures | null {
  const last = acc.years.at(-1), before = acc.years.at(-2);
  if (!last) return null;
  const v = last.v, sales = v.OperatingRevenue, was = before?.v.OperatingRevenue, net = v.NetIncomeCommonStockholders, now = acc.trailing?.v ?? v;
  const eps = now.NetIncomeCommonStockholders !== undefined && now.OrdinarySharesNumber ? now.NetIncomeCommonStockholders / now.OrdinarySharesNumber : null;
  const cash = v.OperatingCashFlow, owed = v.TotalDebt === undefined || v.CashAndCashEquivalents === undefined ? undefined : v.TotalDebt - v.CashAndCashEquivalents, equity = v.StockholdersEquity;
  return {
    end: last.end,
    per: eps === null ? null : eps <= 0 ? 0 : price && rate ? price / (eps * rate) : null,
    growth: sales !== undefined && was !== undefined && was > 0 ? (sales / was - 1) * 100 : null,
    margin: net !== undefined && sales !== undefined && sales > 0 ? (net / sales) * 100 : null,
    debt: cash === undefined || owed === undefined ? null : owed <= 0 ? 0 : cash <= 0 ? -1 : owed / cash,
    roe: net !== undefined && equity !== undefined && equity > 0 ? (net / equity) * 100 : null,
  };
}

const kept = new Map<string, { at: number; figures: Figures }>();
const rates = new Map<string, { at: number; rate: Promise<number | null> }>();
const HOUR = 3600e3;

function rateOf(from: string, to: string): Promise<number | null> {
  if (from === to) return Promise.resolve(1);
  const id = `${from}${to}`, hit = rates.get(id);
  if (hit && Date.now() - hit.at < HOUR) return hit.rate;
  const rate = readRates(from, to).then((r) => r?.() ?? null).catch(() => { rates.delete(id); return null; });
  rates.set(id, { at: Date.now(), rate });
  return rate;
}

async function compareOne(symbol: string): Promise<Figures> {
  const hit = kept.get(symbol);
  if (hit && Date.now() - hit.at < HOUR) return hit.figures;
  const [acc, chart] = await Promise.all([readAccounts(symbol, COMPARE_TYPES), yahoo(`/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`)]);
  const meta = (chart as { chart?: { result?: { meta?: { regularMarketPrice?: number } }[] } }).chart?.result?.[0]?.meta, listed = parseDividends(chart).currency, quote = listed ? currencyOf(listed) : null;
  /* An American certificate of a foreign company can stand for half a share or for ten: no price ÷ profit then. */
  const foreign = !symbol.includes('.') && acc.currency !== quote?.code;
  const rate = quote && acc.currency && !foreign ? await rateOf(acc.currency, quote.code) : null;
  const figures = figuresOf(acc, meta?.regularMarketPrice && quote ? meta.regularMarketPrice / quote.per : null, rate);
  if (!figures) throw new Error('comptes introuvables');
  kept.set(symbol, { at: Date.now(), figures });
  return figures;
}

export async function handleCompare(body: unknown): Promise<{ status: number; json: unknown }> {
  const asked = (body as { symbols?: unknown } | null)?.symbols;
  const symbols = Array.isArray(asked) ? [...new Set(asked.filter((s): s is string => typeof s === 'string' && /^[A-Za-z0-9.=^&_-]{1,20}$/.test(s)))].slice(0, 7) : [];
  if (!symbols.length) return { status: 400, json: { error: 'symbole invalide' } };
  const results = Object.fromEntries(await Promise.all(symbols.map(async (s) => [s, await compareOne(s).catch((e: unknown) => ({ error: said(e) }))] as const)));
  return { status: 200, json: { results } };
}
