import { useEffect, useMemo, useState } from 'react';
import type { BrokerEnvelope, BrokerOrder } from '@/types';
import type { Flow } from '@/returnRate';
import { openPeriod, type CurvePeriod } from '@/chartDates';
import { curveOf } from '@/contractPerf';
import { periodStart, type DailyCloses } from '@/dailyPerformance';
import { closesRange, tickersOf, watchLineCloses, type ClosesInfo } from '@/lineCloses';

export interface HeroRow { date: string; toi: number }

/**
 * The band's curve: the performance of the lines (payments taken out, dividends in, like « Évolution »),
 * over the period chosen (« Tout » while the history is shorter than it). `perf`: null while loading or with less than 2 days.
 */
export function useHeroPerf(orders: BrokerOrder[], asked: CurvePeriod, envelopes: BrokerEnvelope[], dividends?: Flow[]) {
  const [closes, setCloses] = useState<Map<string, DailyCloses> | null>(null), [info, setInfo] = useState<ClosesInfo | null>(null);
  const tickers = useMemo(() => tickersOf(orders), [orders]);
  const range = closesRange(orders);
  const key = [...tickers, range].join(',');
  useEffect(() => {
    if (!tickers.length) { setCloses(null); return; }
    return watchLineCloses(tickers, null, range, { got: (c, i) => { setCloses(c); setInfo(i); }, failed: () => { setCloses(null); setInfo({ old: null, failed: true }); } });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const perf = useMemo(() => {
    if (!closes) return null;
    const daily = curveOf(orders, closes, envelopes, dividends);
    const last = daily.perf.at(-1)?.date;
    if (!last) return null;
    const first = daily.perf[0].date;
    const period = openPeriod(asked, first, last);
    const start = periodStart(last, period), from = start && start <= first ? null : start;
    const pts = daily.perf.filter((p) => !from || p.date >= from);
    if (pts.length < 2) return null;
    const i0 = from ? pts[0].index : 1;
    const rows: HeroRow[] = pts.map((p) => ({ date: p.date, toi: +((p.index / i0 - 1) * 100).toFixed(2) }));
    // From the first order on, the first day already counts (price paid, fees included): the curve starts from 0 the day before.
    if (!from) rows.unshift({ date: new Date(Date.parse(`${first}T12:00:00Z`) - 864e5).toISOString().slice(0, 10), toi: 0 });
    return { rows, first, last, period, toi: rows.at(-1)!.toi };
  }, [closes, orders, asked, envelopes, dividends]);
  return { perf, info };
}
