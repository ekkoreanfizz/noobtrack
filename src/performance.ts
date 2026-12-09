import type { BrokerOrder } from '@/types';

/**
 * Yearly performance of the securities, rebuilt from the orders and month-end closes.
 * Each month: r = (V_end − V_start − F) / (V_start + F / 2)  (modified Dietz),
 * F = money put into the lines that month (purchases with fees and TTF, minus sales).
 * Months are chained: a year's performance is Π(1 + r) − 1, so the money added
 * never counts as a gain. Cash and dividends are left out (dividends: see the
 * dividend view); fees count, since they are part of what was paid.
 */

export type Closes = Map<string, number>; // 'AAAA-MM' → close of the month
export interface PerfInput {
  orders: BrokerOrder[];
  /** Month-end closes per ticker (in the ticker's quote currency). */
  closes: Map<string, Closes>;
  /** Tickers quoted in dollars: closes divided by the month's EURUSD. */
  usdTickers: Set<string>;
  eurusd?: Closes;
  /** Today's price in euros per ticker (the current month's value). */
  livePrices: Map<string, number>;
  today?: Date;
}
export interface YearPerf { year: number; pct: number; cumulativePct: number; startValue: number; endValue: number; flows: number; partialFrom?: string }
export interface PerfResult { years: YearPerf[]; missing: string[]; firstMonth: string | null }

const ym = (d: string) => d.slice(0, 7);
const nextMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
};
const isCash = (o: BrokerOrder) => o.ticker === 'DEPOT' || o.ticker === 'DCA';

/** Last close at or before month m (a line not traded that month keeps its last price). */
function closeAt(c: Closes | undefined, m: string): number | undefined {
  if (!c) return undefined;
  if (c.has(m)) return c.get(m);
  let best: string | undefined;
  for (const k of c.keys()) if (k <= m && (!best || k > best)) best = k;
  return best ? c.get(best) : undefined;
}

export function yearlyPerformance(input: PerfInput): PerfResult {
  const today = input.today ?? new Date();
  const thisMonth = today.toISOString().slice(0, 7);
  const orders = input.orders.filter((o) => !isCash(o) && o.qty > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (!orders.length) return { years: [], missing: [], firstMonth: null };
  const first = ym(orders[0].date);
  const missing = new Set<string>();

  /** Euro price of a ticker at month m: live price for the current month, else the month's close. */
  const priceEur = (t: string, m: string, fallback: number): number => {
    if (m === thisMonth && input.livePrices.get(t)) return input.livePrices.get(t)!;
    const c = closeAt(input.closes.get(t), m);
    if (c === undefined) { missing.add(t); return fallback; }
    if (input.usdTickers.has(t)) {
      const fx = closeAt(input.eurusd, m);
      if (!fx) { missing.add('EURUSD'); return fallback; }
      return c / fx;
    }
    return c;
  };

  const qty = new Map<string, number>();
  const lastPrice = new Map<string, number>();
  let vPrev = 0;
  let i = 0;
  const monthly: { m: string; r: number; vStart: number; vEnd: number; f: number }[] = [];
  for (let m = first; m <= thisMonth; m = nextMonth(m)) {
    let f = 0;
    while (i < orders.length && ym(orders[i].date) === m) {
      const o = orders[i++];
      const sign = o.side === 'buy' ? 1 : -1;
      qty.set(o.ticker, (qty.get(o.ticker) ?? 0) + sign * o.qty);
      lastPrice.set(o.ticker, o.price);
      // Money into the lines: purchase with its costs, sale net of its costs. A line already
      // held (« Ligne déjà détenue ») comes in at its market value, not at its PRU: what it
      // gained before being added is not this period's performance.
      if (o.initial) f += o.qty * priceEur(o.ticker, m, o.price);
      else f += o.side === 'buy' ? o.qty * o.price + o.fees + (o.ttf || 0) : -(o.qty * o.price - o.fees);
    }
    let vEnd = 0;
    for (const [t, q] of qty) if (q > 1e-9) vEnd += q * priceEur(t, m, lastPrice.get(t) ?? 0);
    const base = vPrev + f / 2;
    const r = base > 1e-6 ? (vEnd - vPrev - f) / base : 0;
    monthly.push({ m, r, vStart: vPrev, vEnd, f });
    vPrev = vEnd;
  }

  const years: YearPerf[] = [];
  let cumul = 1;
  for (const y of [...new Set(monthly.map((x) => Number(x.m.slice(0, 4))))]) {
    const ms = monthly.filter((x) => Number(x.m.slice(0, 4)) === y);
    const g = ms.reduce((a, x) => a * (1 + x.r), 1);
    cumul *= g;
    years.push({
      year: y,
      pct: (g - 1) * 100,
      cumulativePct: (cumul - 1) * 100,
      startValue: ms[0].vStart,
      endValue: ms[ms.length - 1].vEnd,
      flows: ms.reduce((a, x) => a + x.f, 0),
      ...(ms[0].m !== `${y}-01` ? { partialFrom: ms[0].m } : {}),
    });
  }
  return { years, missing: [...missing], firstMonth: first };
}

/** Yearly return of an index or a share from its month-end closes, over the same months. */
export function benchmarkYears(c: Closes, years: YearPerf[], firstMonth: string, today = new Date()): (number | null)[] {
  const thisMonth = today.toISOString().slice(0, 7);
  const prevMonth = (m: string) => { const [y, mo] = m.split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };
  return years.map((y) => {
    const startM = y.year === Number(firstMonth.slice(0, 4)) ? prevMonth(firstMonth) : `${y.year - 1}-12`;
    const endM = y.year === Number(thisMonth.slice(0, 4)) ? thisMonth : `${y.year}-12`;
    const a = closeAt(c, startM), b = closeAt(c, endM);
    if (!a || !b) return null;
    return (b / a - 1) * 100;
  });
}

/** Same, chained: cumulative return since the first month. */
export function cumulate(pcts: (number | null)[]): (number | null)[] {
  let c = 1;
  let broken = false;
  return pcts.map((p) => {
    if (p === null || broken) { broken = true; return null; }
    c *= 1 + p / 100;
    return (c - 1) * 100;
  });
}
