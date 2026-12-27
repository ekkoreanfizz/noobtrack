import { said } from '../src/said';
import { eurPerUnit } from './currency';
import { fixDividends } from './dividendFixes';
import { toYahooSymbol } from './stockQuotes';

/**
 * POST /api/dividends { tickers: string[], from: 'YYYY-MM-DD' }
 * Dividends paid by each line since `from`, from Yahoo Finance's chart (events=div): one entry per
 * payment (a share can pay 1, 2 or 4 times a year, or an exceptional one), with the date Yahoo gives
 * (the ex-dividend date) and the amount per share in the listing currency (`toEur`: euros for one unit of it today).
 * The few amounts Yahoo gives wrong, or leaves out, are put right by server/dividendFixes.ts.
 * `splits`: the share splits and free shares (Yahoo counts « 1 free for 10 » as 11 for 10), used by src/splits.ts.
 */
const SYMBOL_RE = /^[A-Za-z0-9^.=:_-]{1,20}$/;
const HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
const MAX = 40;

export interface DividendEvent { date: string; amount: number }
export interface SplitEvent { date: string; from: number; to: number }
interface History { currency: string | null; dividends: DividendEvent[]; splits: SplitEvent[] }

/** Dividends and splits out of a chart answer: `events.dividends` and `events.splits` are objects keyed by timestamp. */
export function parseDividends(data: unknown): History {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = (data as any)?.chart?.result?.[0];
  const raw = result?.events?.dividends ?? {};
  // Timestamps are in UTC: the exchange's offset gives the local day (a midnight in Paris is 23:00 UTC the day before).
  const offset = typeof result?.meta?.gmtoffset === 'number' ? result.meta.gmtoffset : 0;
  const day = (t: number) => new Date((t + offset) * 1000).toISOString().slice(0, 10);
  const splits: SplitEvent[] = Object.values((result?.events?.splits ?? {}) as Record<string, { date?: unknown; numerator?: unknown; denominator?: unknown }>)
    .filter((s) => typeof s?.date === 'number' && Number(s.numerator) > 0 && Number(s.denominator) > 0)
    .map((s) => ({ date: day(s.date as number), from: Number(s.denominator), to: Number(s.numerator) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const dividends: DividendEvent[] = Object.values(raw as Record<string, { amount?: unknown; date?: unknown }>)
    .filter((d) => typeof d?.amount === 'number' && d.amount > 0 && typeof d?.date === 'number')
    .map((d) => ({ date: day(d.date as number), amount: +(d.amount as number).toFixed(6) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { currency: typeof result?.meta?.currency === 'string' ? result.meta.currency : null, dividends, splits };
}

async function fetchOne(symbol: string, from: number): Promise<History> {
  let last: Error | null = null;
  const to = Math.floor(Date.now() / 1000);
  for (const host of HOSTS) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&period1=${from}&period2=${to}&events=div,split`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36', Accept: 'application/json' } });
      clearTimeout(timer);
      if (!resp.ok) { last = new Error(`HTTP ${resp.status}`); continue; }
      const h = parseDividends(await resp.json());
      return { ...h, dividends: fixDividends(symbol, h.dividends, h.splits, new Date(from * 1000).toISOString().slice(0, 10)) };
    } catch (e) {
      clearTimeout(timer);
      last = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw last ?? new Error('échec');
}

export async function handleDividends(input: unknown): Promise<{ status: number; json: unknown }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body = (input ?? {}) as any;
  const tickers: string[] = Array.isArray(body?.tickers) ? body.tickers.filter((t: unknown) => typeof t === 'string' && SYMBOL_RE.test(t)).slice(0, MAX) : [];
  const fromIso = typeof body?.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.from) ? body.from : null;
  if (!tickers.length || !fromIso) return { status: 400, json: { error: 'tickers et from attendus' } };
  const from = Math.floor(new Date(`${fromIso}T00:00:00Z`).getTime() / 1000);
  const out: Record<string, (History & { toEur: number | null }) | { error: string }> = {};
  for (let i = 0; i < tickers.length; i += 6) {
    await Promise.all(tickers.slice(i, i + 6).map(async (t) => {
      try { const h = await fetchOne(toYahooSymbol(t), from); out[t] = { ...h, toEur: await eurPerUnit(h.currency) }; } catch (e) { out[t] = { error: said(e, 'échec') }; }
    }));
  }
  return { status: 200, json: { results: out } };
}
