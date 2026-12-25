import type { BrokerOrder } from '@/types';

/**
 * Day-by-day curves of the securities, from the orders and Yahoo's daily closes.
 *
 * 1. Performance (`index`): each trading day, r = (V_end − V_start − F) / base, with F the money put into
 *    the lines that day (purchases with fees, minus sales) and base = V_start + the day's purchases: a purchase counts
 *    from the start of the day, a sale at its end, so selling never changes the percentage, and a line bought and sold
 *    the same day counts for the money really put in it. Days are chained, so a payment never
 *    shows as a gain. A dividend counts as a gain of its day. Only Yahoo closes are used, the app's live price never mixes in (no false jump
 *    on the last point).
 * 2. Value at today's quantities (`atCurrentQty`): today's shares × each day's close. It shows how the
 *    securities moved, not what was really earned. It starts once every line has a close.
 */

export type DailyCloses = Map<string, number>; // 'AAAA-MM-JJ' → close
export interface DailyInput {
  orders: BrokerOrder[];
  /** Closes in euros (the server converts each one at the rate of its day). */
  closes: Map<string, DailyCloses>;
  /** Dividends received, in euros (`dividendsOf`). */
  dividends?: { date: string; amount: number }[];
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
  const missing = new Set<string>();
  const priceEur = (t: string, d: string): number | undefined => look.get(t)?.(d);
  // Trading days: every day on which one of the lines has a close.
  const days = new Set<string>();
  for (const t of tickers) for (const d of input.closes.get(t)?.keys() ?? []) days.add(d);
  const allDays = [...days].sort();
  for (const t of tickers) if (!input.closes.get(t)?.size) missing.add(t);

  // 1. Performance since the first order.
  const first = orders[0].date;
  // An order older than the closes we have (by more than a few days off) comes in at the first known price:
  // its gain before that day is unknown, and must not show as a jump on the first point.
  const start = allDays[0] ? new Date(new Date(`${allDays[0]}T12:00:00Z`).getTime() - 7 * 864e5).toISOString().slice(0, 10) : '';
  const perf: PerfPoint[] = [];
  const qty = new Map<string, number>();
  const lastPrice = new Map<string, number>();
  const paid = [...(input.dividends ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  let vPrev = 0, idx = 1, i = 0, k = 0, invested = 0;
  for (const d of allDays.filter((x) => x >= first.slice(0, 10))) {
    let f = 0, bought = 0;
    while (i < orders.length && orders[i].date.slice(0, 10) <= d) {
      const o = orders[i++];
      const sign = o.side === 'buy' ? 1 : -1, before = f;
      qty.set(o.ticker, (qty.get(o.ticker) ?? 0) + sign * o.qty);
      lastPrice.set(o.ticker, o.price);
      // A line already held comes in at its market value: what it gained before is not this period's.
      if (o.initial || o.date < start) f += sign * o.qty * (priceEur(o.ticker, d) ?? o.price);
      else f += o.side === 'buy' ? o.qty * o.price + o.fees + (o.ttf || 0) : -(o.qty * o.price - o.fees);
      if (o.side === 'buy') bought += f - before;
    }
    let v = 0;
    for (const [t, q] of qty) if (q > 1e-9) v += q * (priceEur(t, d) ?? lastPrice.get(t) ?? 0);
    let received = 0;
    while (k < paid.length && paid[k].date <= d) received += paid[k++].amount;
    invested += f;
    const base = vPrev + bought;
    const r = base > 1e-6 ? (v + received - vPrev - f) / base : 0;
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

/** Performance of an index or a share over a year (a % from the year before's last close, or from the first day). */
export interface YearRow { year: number; pct: number; cumulativePct: number; from: string; partial: boolean; bench: number | null; benchCumul: number | null }

/**
 * Year by year, read on the daily curve so that both always agree. The first year starts with the first order
 * (what was paid, fees included); the index is read over the same days.
 */
export function yearRows(perf: PerfPoint[], bench: DailyCloses | undefined): YearRow[] {
  if (!perf.length) return [];
  const look = makeLookup(bench), first = perf[0].date, base = look(first);
  const out: YearRow[] = [];
  let before = 1, benchBefore = base;
  for (const year of new Set(perf.map((p) => Number(p.date.slice(0, 4))))) {
    const last = perf.filter((p) => p.date.startsWith(`${year}-`)).at(-1)!;
    const b = look(last.date), started = Number(first.slice(0, 4)) === year;
    out.push({
      year, pct: (last.index / before - 1) * 100, cumulativePct: (last.index - 1) * 100,
      from: started ? first : `${year}-01-01`, partial: started && first > `${year}-01-08`,
      bench: b && benchBefore ? (b / benchBefore - 1) * 100 : null, benchCumul: b && base ? (b / base - 1) * 100 : null,
    });
    before = last.index;
    benchBefore = b;
  }
  return out;
}

/** Start of a period ending on `end` ('AAAA-MM-JJ'). */
export function periodStart(end: string, key: '1w' | '1m' | '3m' | '6m' | 'ytd' | '1y' | '3y' | 'all'): string | null {
  if (key === 'all') return null;
  if (key === 'ytd') return `${end.slice(0, 4)}-01-01`;
  if (key === '1w') return new Date(Date.parse(`${end}T12:00:00Z`) - 7 * 864e5).toISOString().slice(0, 10);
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
