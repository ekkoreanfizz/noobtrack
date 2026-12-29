import { said } from '../src/said';
import type { SplitEvent } from './dividends';
import { currencyOf } from './currency';
import { cikOf, readRates, readSplits, sharesSince } from './valuationSources';
import { daysBetween, newerFiling, newerReport, readNotices, readReports, readSecSheet, readSheets, type Sheet, type YahooSheets } from './balanceSources';

/**
 * « Son bilan » (Fiche › Entreprise), for French and American companies: the last accounts published, or none.
 *   POST /api/bilan { symbol, isin? } → { sheet, values, years, toEur } | { none: 'pays' | 'attente' | 'absent', since? }
 * Aubin wants no outdated figure: as soon as newer accounts are known to be out and cannot be read, nothing is given.
 */
export interface Values { book: number; /** null = the lines of the accounts do not agree with Yahoo's. */ tangible: number | null; /** null = no current assets (bank, insurer). */ graham: number | null; currency: string }
export interface BalanceAnswer { sheet?: Sheet; values?: Values | null; years?: { end: string; book: number }[]; /** Euros for one unit of the currency of the values. */ toEur?: number; none?: 'pays' | 'attente' | 'absent'; since?: string; error?: string }

/** The newest of the two; the official one when they are of the same day (Yahoo rounds to the end of the month). */
export const newest = (official: Sheet | null, other: Sheet | null) => (!official ? other : !other || daysBetween(official.end, other.end) <= 10 ? official : other);

/** Shares one listed line stands for, when the accounts count another class. */
const PER_CLASS: Record<string, number> = { 'BRK-B': 1500 };

/** The three values per share. `rate`: from the currency of the accounts to that of the price. */
export function valuesOf(s: Sheet, y: YahooSheets | null, splits: SplitEvent[], symbol: string, rate: number, currency: string): Values | null {
  const own = s.shares && s.shares * (s.sharesOn ? sharesSince(splits, s.sharesOn) : 1);
  // A count far from Yahoo's leaves out a class of shares, or counts those the company holds.
  const n = (own && (!y?.shares || Math.abs(own / y.shares - 1) < 0.1) ? own : y?.shares) ?? 0;
  if (!(n > 0)) return null;
  const by = (x: number) => (x / (n * (PER_CLASS[symbol] ?? 1))) * rate, common = s.equity - (s.preferred ?? 0), out = (s.goodwill ?? 0) + (s.intangibles ?? 0);
  // Goodwill and brands far from those of Yahoo: a line was missed, or counted twice. Not told, rather than wrong.
  // Yahoo's sheet of an earlier quarter only counts when one of the two lines was not found (a purchase changes both from one quarter to the next).
  const sameDay = !!y?.last && daysBetween(y.last.end, s.end) <= 10, whole = s.goodwill !== undefined && s.intangibles !== undefined;
  const partly = s.source === 'sec' && y?.intangible !== undefined && (sameDay || !whole) && Math.abs(y.intangible - out) > 0.05 * Math.abs(common);
  return { currency, book: by(common), tangible: partly ? null : by(common - out), graham: s.currentAssets === undefined ? null : by(s.currentAssets - (s.total - s.equity) - (s.preferred ?? 0)) };
}

const cache = new Map<string, { at: number; json: BalanceAnswer }>();

async function read(symbol: string, isin: string): Promise<BalanceAnswer> {
  const french = symbol.endsWith('.PA'), today = new Date().toISOString().slice(0, 10);
  if (!french && symbol.includes('.')) return { none: 'pays' };
  let sheet: Sheet | null, late: string | null, y: YahooSheets | null;
  if (french) {
    if (!isin) return { none: 'absent' };
    const [sheets, notices, reports] = await Promise.all([readSheets(symbol), readNotices(isin), readReports()]);
    if (!notices) return { none: 'pays' };
    y = sheets; sheet = newest(reports[symbol] ?? null, y.last);
    if (!sheet || !y.yearEnd) return { none: 'absent' };
    late = newerReport(notices, sheet.end, y.yearEnd, today);
  } else {
    const cik = await cikOf(symbol, '');
    if (!cik) return { none: 'pays' };
    const [sec, sheets] = await Promise.all([readSecSheet(cik), readSheets(symbol).catch(() => null)]);
    // Foreign companies file other forms, once a year.
    if (!sec.official) return { none: 'pays' };
    y = sheets; sheet = newest(sec.sheet, y?.last ?? null);
    if (!sheet) return { none: 'absent' };
    late = newerFiling(sec.filings, sheet.end) ?? (daysBetween(sheet.end, today) > 200 ? 'due' : null);
  }
  if (late) return { none: 'attente', ...(late === 'due' ? {} : { since: late }) };
  const { splits, currency } = await readSplits(symbol), quote = currency ? currencyOf(currency) : null, rates = quote ? await readRates(sheet.currency, quote.code) : null, rate = rates?.();
  const k = rate && quote ? rate * quote.per : null, part = PER_CLASS[symbol] ?? 1;
  const years = k ? (y?.years ?? []).filter((v) => daysBetween(v.end, sheet.end) > 10).slice(-5).map((v) => ({ end: v.end, book: ((rates!(v.end) ?? rate!) * quote!.per * v.book) / part })) : [];
  // The app tells every price in euros: `per` = pence in a pound, for a listing in London.
  const eur = quote ? (await readRates(quote.code, 'EUR'))?.() : null;
  return { ...(eur && quote ? { toEur: eur / quote.per } : {}), sheet, values: k ? valuesOf(sheet, y, splits, symbol, k, currency!) : null, years };
}

export async function handleBalance(body: unknown): Promise<{ status: number; json: BalanceAnswer }> {
  const b = body as { symbol?: unknown; isin?: unknown } | null, symbol = String(b?.symbol ?? '').trim().toUpperCase(), isin = String(b?.isin ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9.=^_-]{1,20}$/.test(symbol) || (isin && !/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin))) return { status: 400, json: { error: 'symbole invalide' } };
  const id = `${symbol}|${isin}`, hit = cache.get(id);
  // Asked again soon: accounts come out during the day.
  if (hit && Date.now() - hit.at < 3 * 3600e3) return { status: 200, json: hit.json };
  try {
    const json = await read(symbol, isin);
    cache.set(id, { at: Date.now(), json });
    return { status: 200, json };
  } catch (e) { return { status: 502, json: { error: said(e) } }; }
}
