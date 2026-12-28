import { useEffect, useState } from 'react';
import type { DivResults } from '@/dividendStats';
import { splitsFrom, type SplitEvent } from '@/titleChart/videoZones';

const NONE: SplitEvent[] = [], asked = new Map<string, Promise<SplitEvent[]>>();

/** Splits and free shares given since a title was drawn in a video, asked once for each title: without them, the prices read there no longer match the chart. */
function read(symbol: string, from: string): Promise<SplitEvent[]> {
  const known = asked.get(symbol);
  if (known) return known;
  const p = fetch('/api/dividends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers: [symbol], from }) })
    .then((r) => r.json()).then((j: { results?: DivResults }) => { const x = j.results?.[symbol]; if (!x || 'error' in x) throw new Error(); return x.splits?.length ? x.splits : NONE; });
  asked.set(symbol, p); p.catch(() => asked.delete(symbol));
  return p;
}
/** The same outside a component; none when they cannot be read. */
export const readSplits = (symbol: string): Promise<SplitEvent[]> => { const from = splitsFrom(symbol); return from ? read(symbol, from).catch(() => NONE) : Promise.resolve(NONE); };
export function useSplits(symbol: string): SplitEvent[] {
  const [got, setGot] = useState<{ symbol: string; list: SplitEvent[] } | null>(null), from = splitsFrom(symbol);
  useEffect(() => {
    if (!from) return;
    let live = true;
    read(symbol, from).then((list) => { if (live && list.length) setGot({ symbol, list }); }).catch(() => undefined);
    return () => { live = false; };
  }, [symbol, from]);
  return got?.symbol === symbol ? got.list : NONE;
}
