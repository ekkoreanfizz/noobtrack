import { useEffect, useMemo, useState } from 'react';
import type { BrokerOrder, Holding } from '@/types';
import { openPeriod, type CurvePeriod } from '@/chartDates';
import { dailyPerformance, periodStart, rebase, type DailyCloses } from '@/dailyPerformance';

export const WORLD = 'CW8.PA';

/** Daily closes from /api/benchmark-history rows ({ date, KEY: close }). */
function toDaily(rows: { date: string; [k: string]: string | number | null }[]): Map<string, DailyCloses> {
  const out = new Map<string, DailyCloses>();
  for (const r of rows) for (const [k, v] of Object.entries(r)) {
    if (k === 'date' || typeof v !== 'number') continue;
    if (!out.has(k)) out.set(k, new Map());
    out.get(k)!.set(String(r.date).slice(0, 10), v);
  }
  return out;
}

export interface HeroRow { date: string; toi: number; world: number | null }

/**
 * The band's curve: the performance of the lines (payments taken out, like « Évolution ») against the MSCI World
 * (Amundi CW8 ETF, in euros), over the period chosen (« Tout » while the history is shorter than it). Null while loading or with less than 2 days.
 */
export function useHeroPerf(orders: BrokerOrder[], holdings: Holding[], asked: CurvePeriod) {
  const [closes, setCloses] = useState<Map<string, DailyCloses> | null>(null);
  const tickers = useMemo(() => [...new Set(orders.filter((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA').map((o) => o.ticker.toUpperCase()))], [orders]);
  const usd = useMemo(() => new Set(holdings.filter((h) => h.currency === 'USD').map((h) => h.ticker.toUpperCase())), [holdings]);
  const key = [...tickers, WORLD, usd.size ? 'EURUSD=X' : ''].filter(Boolean).join(',');
  useEffect(() => {
    if (!tickers.length) { setCloses(null); return; }
    let off = false;
    fetch('/api/benchmark-history', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ presets: [], tickers: key.split(','), range: '5y', interval: '1d' }),
    }).then((r) => r.json()).then((j) => { if (!off && Array.isArray(j?.benchmarks)) setCloses(toDaily(j.benchmarks)); })
      .catch(() => { if (!off) setCloses(null); });
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => {
    if (!closes) return null;
    const daily = dailyPerformance({ orders: orders.map((o) => ({ ...o, ticker: o.ticker.toUpperCase() })), closes, usdTickers: usd, eurusd: closes.get('EURUSD=X') });
    const last = daily.perf.at(-1)?.date;
    if (!last) return null;
    const first = daily.perf[0].date;
    const period = openPeriod(asked, first, last);
    const from = periodStart(last, period);
    const pts = daily.perf.filter((p) => !from || p.date >= from);
    if (pts.length < 2) return null;
    const w = rebase(pts.map((p) => p.date), closes.get(WORLD));
    const i0 = pts[0].index;
    const rows: HeroRow[] = pts.map((p, i) => ({ date: p.date, toi: +((p.index / i0 - 1) * 100).toFixed(2), world: w[i] === null ? null : +w[i]!.toFixed(2) }));
    return { rows, first, last, period, toi: rows.at(-1)!.toi, world: rows.at(-1)!.world };
  }, [closes, orders, usd, asked]);
}
