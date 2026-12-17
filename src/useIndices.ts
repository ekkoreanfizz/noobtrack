import { useEffect, useState } from 'react';
import type { MarketIndex } from '@/recap';

/** The day's indices (/api/marche), shared and kept 10 minutes; null while read, [] when they couldn't be. */
let cache: { at: number; list: MarketIndex[] } | null = null;
let pending: Promise<MarketIndex[]> | null = null;

export function useIndices(): MarketIndex[] | null {
  const [list, setList] = useState<MarketIndex[] | null>(cache?.list ?? null);
  useEffect(() => {
    let live = true;
    if (cache && Date.now() - cache.at < 10 * 60 * 1000) { setList(cache.list); return; }
    pending ??= fetch('/api/marche', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { const l: MarketIndex[] = Array.isArray(j?.indices) ? j.indices : []; cache = { at: Date.now(), list: l }; return l; })
      .catch(() => [] as MarketIndex[])
      .finally(() => { pending = null; });
    pending.then((l) => live && setList(l));
    return () => { live = false; };
  }, []);
  return list;
}
