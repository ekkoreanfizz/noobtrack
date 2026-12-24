import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { fetchCandles, type Candle } from '@/priceStats';
import { useDaily } from '@/useDaily';
import { yearLines, type YearLine } from '@/yearStory';

/** What each line held at some time in the period did (null while the prices are read): the same reckoning in « Mois », « Année » and « Mon année ». */
export function useYearLines(state: AppState, from: string, to: string): YearLine[] | null {
  const daily = useDaily(state);
  const [lines, setLines] = useState<YearLine[] | null>(null);
  const symbols = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of state.brokerOrders) if (o.ticker !== 'DEPOT' && o.ticker !== 'DCA') m.set(o.ticker, daily?.get(`${o.envelopeId}|${o.ticker}`)?.symbol ?? m.get(o.ticker) ?? o.ticker);
    return [...m];
  }, [state.brokerOrders, daily]);
  const sig = symbols.map((x) => x.join('=')).join(',');
  useEffect(() => {
    if (!symbols.length) { setLines([]); return; }
    let live = true;
    const done = (candles: Record<string, Candle[] | undefined>) => { if (live) setLines(yearLines(state, candles, from, to)); };
    fetchCandles(symbols.map(([, s]) => s))
      .then((r) => done(Object.fromEntries(symbols.map(([t, s]) => { const x = r[s]; return [t, x && 'points' in x ? x.points : undefined]; }))))
      .catch(() => live && setLines([]));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, state.brokerOrders, from, to]);
  return lines;
}
