import type { BrokerOrder } from '@/types';

/**
 * Day-by-day curves of the securities, from the orders and Yahoo's daily closes.
 *
 * 1. Performance (`index`): each trading day, r = (V_end − V_start − F) / base, with F the money put into
 *    the lines that day (purchases with fees, minus sales). A purchase counts from the start of the day
 *    (base = V_start + F), a sale half (base = V_start + F / 2). Days are chained, so a payment never
 *    shows as a gain. Only Yahoo closes are used, the app's live price never mixes in (no false jump
 *    on the last point).
 * 2. Value at today's quantities (`atCurrentQty`): today's shares × each day's close. It shows how the
 *    securities moved, not what was really earned. It starts once every line has a close.
 */

export type DailyCloses = Map<string, number>; // 'AAAA-MM-JJ' → close
export interface DailyInput {
  orders: BrokerOrder[];
  closes: Map<string, DailyCloses>;
  usdTickers: Set<string>;
  eurusd?: DailyCloses;
}
/** `invested`: money put into the lines so far (buys with fees, minus sales; a line already held at its value that day). */
export interface PerfPoint { date: string; index: number; value: number; invested: number }
export interface ValuePoint { date: string; value: number }
export interface DailyResult { perf: PerfPoint[]; atCurrentQty: ValuePoint[]; missing: string[]; valueFrom: string | null; latestLine: string | null }

const isCash = (o: BrokerOrder) => o.ticker === 'DEPOT' || o.ticker === 'DCA';

/** Close at or before day d (sorted keys, binary search). */
function makeLookup(c: DailyCloses | undefined) {
  if (!c) return () => undefined;
  const keys = [...c.keys()].sort();
  return (d: string): number | undefined => {
    let lo = 0, hi = keys.length - 1, best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (keys[mid] <= d) { best = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return best < 0 ? undefined : c.get(keys[best]);
  };
}

export function dailyPerformance(input: DailyInput): DailyResult {
  const orders = input.orders.filter((o) => !isCash(o) && o.qty > 0).sort((a, b) => a.date.localeCompare(b.date));
  const empty: DailyResult = { perf: [], atCurrentQty: [], missing: [], valueFrom: null, latestLine: null };
  if (!orders.length) return empty;
  const tickers = [...new Set(orders.map((o) => o.ticker))];
  const look = new Map(tickers.map((t) => [t, makeLookup(input.closes.get(t))]));
  const fx = makeLookup(input.eurusd);
  const missing = new Set<string>();
  const priceEur = (t: string, d: string): number | undefined => {
    const c = look.get(t)?.(d);
    if (c === undefined) return undefined;
    if (!input.usdTickers.has(t)) return c;
    const r = fx(d);
    if (!r) { missing.add('EURUSD'); return undefined; }
    return c / r;
  };
  // Trading days: every day on which one of the lines has a close.
  const days = new Set<string>();
  for (const t of tickers) for (const d of input.closes.get(t)?.keys() ?? []) days.add(d);
  const allDays = [...days].sort();
  for (const t of tickers) if (!input.closes.get(t)?.size) missing.add(t);

  // 1. Performance since the first order.
  const first = orders[0].date;
  const perf: PerfPoint[] = [];
  const qty = new Map<string, number>();
  const lastPrice = new Map<string, number>();
  let vPrev = 0, idx = 1, i = 0, invested = 0;
  for (const d of allDays.filter((x) => x >= first.slice(0, 10))) {
    let f = 0;
    while (i < orders.length && orders[i].date.slice(0, 10) <= d) {
      const o = orders[i++];
      const sign = o.side === 'buy' ? 1 : -1;
      qty.set(o.ticker, (qty.get(o.ticker) ?? 0) + sign * o.qty);
      lastPrice.set(o.ticker, o.price);
      // A line already held comes in at its market value: what it gained before is not this period's.
      if (o.initial) f += o.qty * (priceEur(o.ticker, d) ?? o.price);
      else f += o.side === 'buy' ? o.qty * o.price + o.fees + (o.ttf || 0) : -(o.qty * o.price - o.fees);
    }
    let v = 0;
    for (const [t, q] of qty) if (q > 1e-9) v += q * (priceEur(t, d) ?? lastPrice.get(t) ?? 0);
    invested += f;
    const base = f >= 0 ? vPrev + f : vPrev + f / 2;
    const r = base > 1e-6 ? (v - vPrev - f) / base : 0;
    idx *= 1 + r;
    perf.push({ date: d, index: idx, value: v, invested });
    vPrev = v;
  }

  // 2. Value at today's quantities.
  const held = new Map<string, number>();
  for (const o of orders) held.set(o.ticker, (held.get(o.ticker) ?? 0) + (o.side === 'buy' ? 1 : -1) * o.qty);
  const live = [...held].filter(([, q]) => q > 1e-9);
  const firstClose = (t: string) => { const c = input.closes.get(t); return c?.size ? [...c.keys()].sort()[0] : null; };
  const starts = live.map(([t]) => ({ t, d: firstClose(t) })).filter((x) => x.d) as { t: string; d: string }[];
  const latest = starts.sort((a, b) => b.d.localeCompare(a.d))[0];
  const valueFrom = live.length && starts.length === live.length ? latest.d : null;
  const atCurrentQty: ValuePoint[] = [];
  if (valueFrom) {
    for (const d of allDays) {
      if (d < valueFrom) continue;
      let v = 0, ok = true;
      for (const [t, q] of live) { const p = priceEur(t, d); if (p === undefined) { ok = false; break; } v += q * p; }
      if (ok) atCurrentQty.push({ date: d, value: v });
    }
  }
  return { perf, atCurrentQty, missing: [...missing], valueFrom, latestLine: latest?.t ?? null };
}

/** Start of a period ending on `end` ('AAAA-MM-JJ'). */
export function periodStart(end: string, key: '1m' | '3m' | '6m' | 'ytd' | '1y' | '3y' | 'all'): string | null {
  if (key === 'all') return null;
  if (key === 'ytd') return `${end.slice(0, 4)}-01-01`;
  const months = { '1m': 1, '3m': 3, '6m': 6, '1y': 12, '3y': 36 }[key];
  const d = new Date(`${end}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

/** An index or a share over the same days, as a % from the first day (null where it has no close yet). */
export function rebase(dates: string[], c: DailyCloses | undefined): (number | null)[] {
  const look = makeLookup(c);
  const base = dates.length ? look(dates[0]) : undefined;
  return dates.map((d) => { const v = look(d); return base && v ? (v / base - 1) * 100 : null; });
}
