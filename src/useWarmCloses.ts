import { useEffect } from 'react';
import type { AppState } from '@/types';
import { BENCHMARKS } from '@/components/YearlyPerformance';
import { closesRange, fetchLineCloses, tickersOf } from '@/lineCloses';

/** Past prices of the lines read once when the app opens, after the day's prices: the curves of Investissements are ready before they are looked at. */
export function useWarmCloses(state: AppState, enabled: boolean) {
  const some = state.brokerOrders.some((o) => o.ticker !== 'DEPOT' && o.ticker !== 'DCA');
  useEffect(() => {
    if (!enabled || !some) return;
    const id = window.setTimeout(() => { fetchLineCloses(tickersOf(state.brokerOrders), BENCHMARKS[0].symbol, closesRange(state.brokerOrders)).catch(() => { /* offline: read again by the cards */ }); }, 1500);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, some]);
}
