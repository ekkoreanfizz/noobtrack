import { useEffect, useMemo, useState } from 'react';
import { useRetry } from '@/useRetry';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { fetchCandles, type Candle } from '@/priceStats';
import { useDaily } from '@/useDaily';
import { usePortfolioSnapshots } from '@/localSnapshots';
import { useChosenIndices } from '@/useChosenIndices';
import { buildWeek, WEEK_INDICES, type Week } from '@/weekSummary';

/** The week (indices and lines over 7 days), shared by the band and the lines card of « Marché de la semaine ». */
export function useWeek(state: AppState): { week: Week | null; failed: boolean; hasLines: boolean; count: number; reading: boolean } {
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const daily = useDaily(state, positions.length > 0);
  const pf = usePortfolioSnapshots();
  const [candles, setCandles] = useState<Record<string, Candle[]> | null>(null);
  const [failed, setFailed] = useState(false), again = useRetry();
  const symbols = useMemo(() => [...new Set([...(daily?.values() ?? [])].map((q) => q.symbol).filter((s): s is string => !!s))].sort(), [daily]);
  const chosen = useChosenIndices().join(',');
  // The CAC 40 is always read: it gives the days of the week.
  const sig = [chosen, ...symbols].join(',');
  useEffect(() => {
    let live = true;
    setFailed(false);
    fetchCandles([...WEEK_INDICES.filter((i) => i.id === 'cac' || chosen.split(',').includes(i.id)).map((i) => i.symbol), ...symbols]).then((res) => {
      if (!live) return;
      const out: Record<string, Candle[]> = {};
      for (const [t, r] of Object.entries(res)) if ('points' in r) out[t] = r.points;
      if (!Object.keys(out).length) { setFailed(true); return; }
      setFailed(false); setCandles(out);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, again]);
  const week = useMemo(() => (candles ? buildWeek(state, positions, daily, candles, pf) : null), [candles, state, positions, daily, pf]);
  return { week, failed, hasLines: positions.length > 0, count: positions.length, reading: !daily };
}
