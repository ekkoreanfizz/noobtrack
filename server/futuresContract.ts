/**
 * Which dated contract stands behind a Yahoo `=F` symbol (NG=F → NGG27.NYM, natural gas of February 2027).
 * Yahoo's own contract name can be wrong (coffee said May while quoting March), so the price and the day change decide.
 */
const MONTHS = 'FGHJKMNQUVXZ';
const EXCHANGE: Record<string, string> = { BZ: 'NYM', CL: 'NYM', NG: 'NYM', HO: 'NYM', RB: 'NYM', PL: 'NYM', PA: 'NYM', GC: 'CMX', SI: 'CMX', HG: 'CMX', KC: 'NYB', CC: 'NYB', SB: 'NYB', CT: 'NYB', OJ: 'NYB' };
const AHEAD = 6, KEEP = 3600_000;

/** The contracts of this month and the next ones, nearest first. */
export function nextContracts(symbol: string, now: Date): string[] {
  const root = symbol.replace(/=F$/, '');
  return Array.from({ length: AHEAD }, (_, k) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + k, 1));
    return `${root}${MONTHS[d.getUTCMonth()]}${String(d.getUTCFullYear()).slice(2)}.${EXCHANGE[root] ?? 'CBT'}`;
  });
}

/** Same price (within 0.1 %) and same day change (within 0.15 point): two neighbouring contracts never match on both. */
export const sameContract = (a: { price: number; pct: number }, b: { price: number; pct: number }) =>
  Math.abs(a.price / b.price - 1) < 0.001 && Math.abs(a.pct - b.pct) < 0.15;

const known = new Map<string, { contract: string; at: number }>();

export async function contractOf(symbol: string, price: number | null, pct: number | null): Promise<string | null> {
  const seen = known.get(symbol);
  if (seen && Date.now() - seen.at < KEEP) return seen.contract;
  if (price == null || pct == null) return null;
  for (const contract of nextContracts(symbol, new Date())) {
    const m = await quoteOf(contract);
    if (m && sameContract({ price, pct }, m)) {
      known.set(symbol, { contract, at: Date.now() });
      return contract;
    }
  }
  return null;
}

async function quoteOf(contract: string): Promise<{ price: number; pct: number } | null> {
  try {
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(contract)}?interval=1d&range=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) });
    const m = r.ok ? (await r.json())?.chart?.result?.[0]?.meta : null;
    return typeof m?.regularMarketPrice === 'number' && typeof m.regularMarketChangePercent === 'number' ? { price: m.regularMarketPrice, pct: m.regularMarketChangePercent } : null;
  } catch {
    return null;
  }
}
