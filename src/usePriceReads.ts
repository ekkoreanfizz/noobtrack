import { useEffect, useState } from 'react';
import { fetchCandles } from '@/priceStats';
import { readSplits } from '@/titleChart/useSplits';
import { zonesOf } from '@/components/analysis/value/useZones';
import { readPrice } from '@/useValuation';
import { lookUp } from '@/useIsins';
import { secondReading } from '@/valuationWords';

export interface Asked { symbol: string; isin?: string }
/** The valuation in one sentence for a few titles, read two at a time (the accounts are kept 7 days); null when there is nothing to say. */
export function usePriceReads(asked: Asked[]): Record<string, string | null> {
  const [out, setOut] = useState<Record<string, string | null>>({}), sig = JSON.stringify(asked.map(({ symbol, isin }) => [symbol, isin ?? '']));
  useEffect(() => {
    let live = true;
    const queue = JSON.parse(sig) as [string, string][];
    const one = async ([symbol, given]: [string, string]) => {
      try {
        const v = await readPrice(symbol, given || (await lookUp(symbol)) || undefined), points = (range: '10y' | 'max') => fetchCandles([symbol], undefined, range).then((r) => { const x = r[symbol]; return x && 'points' in x ? x.points : []; }).catch(() => []);
        return secondReading(v, zonesOf(symbol, await points('10y'), await points('max'), await readSplits(symbol)));
      } catch { return null; }
    };
    const work = async () => { for (let t = queue.shift(); t && live; t = queue.shift()) { const [symbol] = t, text = await one(t); if (live) setOut((o) => ({ ...o, [symbol]: text })); } };
    void work(); void work();
    return () => { live = false; };
  }, [sig]);
  return out;
}
