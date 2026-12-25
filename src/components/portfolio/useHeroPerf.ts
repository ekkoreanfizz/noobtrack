import { useEffect, useMemo, useState } from 'react';
import type { BrokerOrder } from '@/types';
import type { Flow } from '@/returnRate';
import { openPeriod, type CurvePeriod } from '@/chartDates';
import { dailyPerformance, periodStart, rebase, type DailyCloses } from '@/dailyPerformance';
import { closesRange, fetchLineCloses, tickersOf } from '@/lineCloses';

export const WORLD = 'CW8.PA';

export interface HeroRow { date: string; toi: number; world: number | null }

/**
 * The band's curve: the performance of the lines (payments taken out, dividends in, like « Évolution ») against the MSCI World
 * (Amundi CW8 ETF, in euros), over the period chosen (« Tout » while the history is shorter than it). Null while loading or with less than 2 days.
 */
export function useHeroPerf(orders: BrokerOrder[], asked: CurvePeriod, dividends?: Flow[]) {
  const [closes, setCloses] = useState<Map<string, DailyCloses> | null>(null);
  const tickers = useMemo(() => tickersOf(orders), [orders]);
  const range = closesRange(orders);
  const key = [...tickers, range].join(',');
  useEffect(() => {
    if (!tickers.length) { setCloses(null); return; }
    let off = false;
    fetchLineCloses(tickers, WORLD, range).then((c) => { if (!off) setCloses(c); }).catch(() => { if (!off) setCloses(null); });
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => {
    if (!closes) return null;
    const daily = dailyPerformance({ orders: orders.map((o) => ({ ...o, ticker: o.ticker.toUpperCase() })), closes, dividends });
    const last = daily.perf.at(-1)?.date;
    if (!last) return null;
    const first = daily.perf[0].date;
    const period = openPeriod(asked, first, last);
    const start = periodStart(last, period), from = start && start <= first ? null : start;
    const pts = daily.perf.filter((p) => !from || p.date >= from);
    if (pts.length < 2) return null;
    const w = rebase(pts.map((p) => p.date), closes.get(WORLD));
    const i0 = from ? pts[0].index : 1;
    const rows: HeroRow[] = pts.map((p, i) => ({ date: p.date, toi: +((p.index / i0 - 1) * 100).toFixed(2), world: w[i] === null ? null : +w[i]!.toFixed(2) }));
    return { rows, first, last, period, toi: rows.at(-1)!.toi, world: rows.at(-1)!.world };
  }, [closes, orders, asked, dividends]);
}
