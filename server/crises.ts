import { said } from '../src/said';
import { closesInEur, currencyOf, type DayClose } from './currency';
import { toYahooSymbol } from './stockQuotes';

/**
 * POST /api/crises { symbols: string[] }
 * What each share, fund or index did during three crises, in euros: from the top of the world's shares to their bottom
 * (MSCI World). Only the closes of those days are kept:
 *   → { results: { [symbol]: { changes: { [crisis id]: % | null } } | { error } } }
 * null: not listed yet at the start of that crisis.
 */
export const CRISES = [
  { id: '2008', from: '2007-10-31', to: '2009-03-09' },
  { id: '2020', from: '2020-02-19', to: '2020-03-18' },
  { id: '2022', from: '2022-01-03', to: '2022-10-12' },
] as const;

const SYMBOL_RE = /^[A-Za-z0-9^.=:_-]{1,24}$/;
const HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
/** Yahoo gives no currency for these indices. */
const POINTS_IN: Record<string, string> = { '^990100-USD-STRD': 'USD' };
const MAX = 60, FROM = 1190000000, TO = 1666000000;
const cache = new Map<string, Record<string, number | null>>();

async function closes(symbol: string): Promise<{ currency: string | null; points: DayClose[] }> {
  let last = new Error('échec');
  for (const host of HOSTS) {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const resp = await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&period1=${FROM}&period2=${TO}`,
        { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36', Accept: 'application/json' } });
      const r = (await resp.json())?.chart, res = r?.result?.[0];
      // Listed after the crises: an answer without any day, not a failure.
      if (!resp.ok && !/data doesn.t exist|no data found/i.test(r?.error?.description ?? '')) { last = new Error(`HTTP ${resp.status}`); continue; }
      const ts: number[] = res?.timestamp ?? [], c: (number | null)[] = res?.indicators?.quote?.[0]?.close ?? [];
      const points = ts.flatMap((t, i) => (typeof c[i] === 'number' && c[i]! > 0 ? [{ date: new Date(t * 1000).toISOString().slice(0, 10), close: c[i]! }] : []));
      return { currency: POINTS_IN[symbol] ?? res?.meta?.currency ?? null, points };
    } catch (e) { last = e instanceof Error ? e : new Error(String(e)); } finally { clearTimeout(timer); }
  }
  throw last;
}

/** Last close at or before a day, at most 10 days old. */
export function closeAt(points: DayClose[], day: string): number | null {
  let best: DayClose | null = null;
  for (const p of points) if (p.date <= day) best = p; else break;
  return best && (Date.parse(day) - Date.parse(best.date)) / 864e5 <= 10 ? best.close : null;
}

export function changesOf(points: DayClose[]): Record<string, number | null> {
  return Object.fromEntries(CRISES.map((k) => {
    const a = closeAt(points, k.from), b = closeAt(points, k.to);
    return [k.id, a && b ? +((b / a - 1) * 100).toFixed(2) : null];
  }));
}

export async function handleCrises(input: unknown): Promise<{ status: number; json: unknown }> {
  const asked = (input as { symbols?: unknown } | null)?.symbols;
  const symbols = Array.isArray(asked) ? [...new Set(asked.filter((s): s is string => typeof s === 'string' && SYMBOL_RE.test(s)))].slice(0, MAX) : [];
  if (!symbols.length) return { status: 400, json: { error: 'symbols attendus' } };
  const rates = new Map<string, Promise<DayClose[]>>();
  const rate = (code: string) => { if (!rates.has(code)) rates.set(code, closes(`EUR${code}=X`).then((r) => r.points)); return rates.get(code)!; };
  const results: Record<string, { changes: Record<string, number | null> } | { error: string }> = {};
  for (let i = 0; i < symbols.length; i += 6) await Promise.all(symbols.slice(i, i + 6).map(async (s) => {
    try {
      if (!cache.has(s)) {
        const r = await closes(toYahooSymbol(s));
        const c = currencyOf(r.currency);
        if (r.points.length && !c) throw new Error('devise inconnue');
        // Pence or pounds: no matter for a %, so the hundredths are not converted (they would only be rounded).
        cache.set(s, changesOf(!c || c.code === 'EUR' ? r.points : closesInEur(r.points, await rate(c.code))));
      }
      results[s] = { changes: cache.get(s)! };
    } catch (e) { results[s] = { error: said(e, 'échec') }; }
  }));
  return { status: 200, json: { results } };
}
