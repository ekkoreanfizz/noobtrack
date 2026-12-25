import type { AppState, BrokerEnvelope, BrokerOrder, DividendPayment } from '@/types';

/**
 * « Rendement par an, tout compris »: the yearly rate at which every euro put into the lines (purchases with their fees)
 * became the sales, the dividends and what the lines are worth today (internal rate of return, dates counted in days).
 */
export interface Flow { date: string; amount: number }

const isCash = (o: BrokerOrder) => o.ticker === 'DEPOT' || o.ticker === 'DCA';
const YEAR = 365.25, DAY = 864e5;

/** A dividend in euros: it is noted in the currency of its account. */
export function dividendEur(d: DividendPayment, envelopes: Pick<BrokerEnvelope, 'id' | 'currency' | 'fxRate'>[] | undefined): number {
  const e = envelopes?.find((x) => x.id === d.envelopeId);
  return d.amount / (e?.currency === 'USD' && e.fxRate ? e.fxRate : 1);
}

/**
 * Dividends in euros of the lines bought in `orders` (one received before the line was noted is left out).
 * `ex`: dated on the day the share price lost it, when it is known, instead of the day noted.
 */
export function dividendsOf(orders: BrokerOrder[], envelopes: Pick<BrokerEnvelope, 'id' | 'currency' | 'fxRate'>[], dividends: DividendPayment[] | undefined, ex = false): Flow[] {
  const since = new Map<string, string>(), out: Flow[] = [];
  for (const o of orders) {
    if (isCash(o) || !(o.qty > 0) || o.side !== 'buy') continue;
    const date = o.date.slice(0, 10), key = `${o.envelopeId}|${o.ticker}`;
    if (!since.has(key) || date < since.get(key)!) since.set(key, date);
  }
  for (const d of dividends ?? []) {
    const from = since.get(`${d.envelopeId}|${d.ticker}`);
    const date = ((ex && d.exDate) || d.date).slice(0, 10);
    if (from && date >= from) out.push({ date, amount: dividendEur(d, envelopes) });
  }
  return out;
}

/**
 * Money in (−) and out (+) of the lines, in euros. A line already held when it was typed in counts at its price of that
 * day (`priceOn`): what it earned before has no known date. Null when that price is unknown.
 */
export function flowsOf(state: Pick<AppState, 'brokerOrders' | 'brokerEnvelopes'> & { dividends?: DividendPayment[] }, priceOn: (ticker: string, day: string) => number | undefined): Flow[] | null {
  const out: Flow[] = [];
  for (const o of state.brokerOrders) {
    if (isCash(o) || !(o.qty > 0)) continue;
    const date = o.date.slice(0, 10);
    if (o.initial) {
      const p = priceOn(o.ticker, date);
      if (!p) return null;
      out.push({ date, amount: -o.qty * p });
    } else out.push({ date, amount: o.side === 'buy' ? -(o.qty * o.price + o.fees + (o.ttf || 0)) : o.qty * o.price - o.fees });
  }
  out.push(...dividendsOf(state.brokerOrders, state.brokerEnvelopes, state.dividends));
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export interface Rate { /** % over a year. */ yearly: number; /** % over the whole time, when it lasts less than a year. */ total: number; days: number }
/** Null without a purchase, with less than 30 days, or when no rate fits. */
export function rateOfReturn(flows: Flow[], value: number, today: string): Rate | null {
  const first = flows.find((f) => f.amount < 0)?.date;
  if (!first) return null;
  const t0 = Date.parse(first), at = (d: string) => (Date.parse(d) - t0) / DAY / YEAR, days = Math.round((Date.parse(today) - t0) / DAY);
  if (days < 30) return null;
  const all = [...flows, { date: today, amount: value }];
  const npv = (r: number) => all.reduce((s, f) => s + f.amount / Math.pow(1 + r, at(f.date)), 0);
  let lo = -0.99, hi = 20;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (npv(mid) > 0) lo = mid; else hi = mid; }
  return { yearly: lo * 100, total: (Math.pow(1 + lo, days / YEAR) - 1) * 100, days };
}
