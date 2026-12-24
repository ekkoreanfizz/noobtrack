/**
 * Any listing currency to euros, at Yahoo's rates (EURGBP=X gives the pounds for 1 euro).
 * Some exchanges quote in hundredths of their currency: London in pence (GBp), Johannesburg in cents (ZAc),
 * Tel Aviv in agorot (ILA). Without a rate the answer is null: the caller must show no price rather than a wrong one.
 */
const MINOR: Record<string, { code: string; per: number }> = { GBp: { code: 'GBP', per: 100 }, GBX: { code: 'GBP', per: 100 }, ZAc: { code: 'ZAR', per: 100 }, ILA: { code: 'ILS', per: 100 } };

/** « GBp » → { code: 'GBP', per: 100 }; null when it is not a currency (an index in points…). */
export function currencyOf(listing: string | null | undefined): { code: string; per: number } | null {
  if (!listing) return null;
  return MINOR[listing] ?? (/^[A-Z]{3}$/.test(listing) ? { code: listing, per: 1 } : null);
}

const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36', Accept: 'application/json' };
const TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, { at: number; rate: number }>();
const pending = new Map<string, Promise<number | null>>();

/** Units of a currency for 1 euro, today. */
async function rateOf(code: string): Promise<number | null> {
  if (code === 'EUR') return 1;
  const known = cache.get(code);
  if (known && Date.now() - known.at < TTL_MS) return known.rate;
  if (pending.has(code)) return pending.get(code)!;
  const p = (async () => {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const resp = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/EUR${code}=X?interval=1d&range=1d`, { headers: HEADERS, signal: ctrl.signal });
      if (!resp.ok) return null;
      const rate = (await resp.json())?.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (typeof rate !== 'number' || !(rate > 0)) return null;
      cache.set(code, { at: Date.now(), rate });
      return rate;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      pending.delete(code);
    }
  })();
  pending.set(code, p);
  return p;
}

/** Euros for one unit of a listing currency, today (null: unknown currency or no rate). */
export async function eurPerUnit(listing: string | null | undefined): Promise<number | null> {
  const c = currencyOf(listing);
  if (!c) return null;
  const rate = await rateOf(c.code);
  return rate ? 1 / (rate * c.per) : null;
}

export interface DayClose { date: string; close: number }
/** Daily closes put in euros, each at the rate of its day (the last known one before it); a day older than the rates is left out. */
export function closesInEur(points: DayClose[], rates: DayClose[], per = 1): DayClose[] {
  const out: DayClose[] = [];
  let i = 0, rate = 0;
  for (const p of points) {
    while (i < rates.length && rates[i].date <= p.date) rate = rates[i++].close;
    if (rate > 0) out.push({ date: p.date, close: +(p.close / rate / per).toFixed(4) });
  }
  return out;
}
