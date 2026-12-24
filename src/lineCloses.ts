import type { BrokerOrder } from '@/types';
import type { DailyCloses } from '@/dailyPerformance';

/** Tickers of the lines bought or sold (cash moves left out), in capitals. */
export const tickersOf = (orders: BrokerOrder[]) => [...new Set(orders.filter((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA').map((o) => o.ticker.toUpperCase()))];

/** Years of history to ask for: back to the first order (5 years at least, Yahoo's daily closes over 10 at most). */
export function closesRange(orders: BrokerOrder[], today = new Date()): '5y' | '10y' {
  const first = orders.reduce((m, o) => (o.date < m ? o.date : m), '9999');
  const five = new Date(today); five.setFullYear(five.getFullYear() - 5); five.setDate(five.getDate() + 7);
  return first < five.toISOString().slice(0, 10) ? '10y' : '5y';
}

/**
 * Daily closes of the lines, each put in euros at the rate of its day by the server, and of an index
 * in its own currency. A line whose rate is unknown is left out: it is then counted at its last purchase price.
 */
export async function fetchLineCloses(lines: string[], index: string | null, range: '5y' | '10y'): Promise<Map<string, DailyCloses>> {
  const resp = await fetch('/api/benchmark-history', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ presets: [], tickers: [...new Set([...(index ? [index] : []), ...lines])], inEur: lines, range, interval: '1d' }),
  });
  const j = await resp.json();
  if (!Array.isArray(j?.benchmarks)) throw new Error(j?.error ?? 'réponse inattendue');
  const out = new Map<string, DailyCloses>();
  for (const r of j.benchmarks as { date: string; [k: string]: string | number | null }[]) for (const [k, v] of Object.entries(r)) {
    if (k === 'date' || typeof v !== 'number') continue;
    if (!out.has(k)) out.set(k, new Map());
    out.get(k)!.set(String(r.date).slice(0, 10), v);
  }
  return out;
}
