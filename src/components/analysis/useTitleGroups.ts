import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { plainLine } from '@/dividendStats';
import { computePositions } from '@/positions';
import { isContractKind } from '@/contracts';
import { cleanName } from '@/recap';
import { useDaily } from '@/useDaily';
import { fetchPricesBatch, type PriceQuote } from '@/services/priceService';
import type { WatchItem } from '@/watchlist';
import type { SheetList } from '@/components/analysis/SheetNav';

export interface TitleGroup { id: 'mine' | 'watch'; label: string; items: SheetList['items'] }

/** The titles held and those followed, with today's change: the column of « Mes titres » and of the sheets. `read`: the prices of the followed ones are wanted. */
export function useTitleGroups(state: AppState, watch: WatchItem[], read: boolean) {
  const [quotes, setQuotes] = useState<Map<string, PriceQuote>>(new Map());
  const daily = useDaily(state);
  const lines = useMemo(() => {
    const listed = new Set(state.brokerEnvelopes.filter((e) => !isContractKind(e.kind)).map((e) => e.id));
    return computePositions(state).filter((p) => p.qty > 0 && listed.has(p.envelopeId)).map((p) => plainLine(state, p)).sort((a, b) => b.value - a.value);
  }, [state]);
  const sig = watch.map((w) => w.symbol).join(',');
  useEffect(() => {
    if (!read || !sig) return;
    let live = true;
    fetchPricesBatch(sig.split(',').map((ticker) => ({ ticker, exact: true }))).then((m) => { if (live) setQuotes(m); }, () => {});
    return () => { live = false; };
  }, [read, sig]);
  const groups: TitleGroup[] = [
    { id: 'mine', label: 'Mes titres', items: lines.map((l) => ({ id: l.key, name: cleanName(l.name), day: daily?.get(l.key)?.pct })) },
    { id: 'watch', label: 'Watchlist', items: watch.map((w) => ({ id: `watch|${w.symbol}`, name: w.name, day: quotes.get(w.symbol.toUpperCase())?.changePercent })) },
  ];
  return { lines, groups, quotes, setQuotes };
}
