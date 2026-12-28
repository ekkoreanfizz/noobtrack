import { useEffect, useState } from 'react';
import type { MarketIndex } from '@/recap';

/** The day's indices (/api/marche), shared and kept 10 minutes; null while read, [] when they couldn't be. `ids`: the ones chosen for the band, read too. */
let cache: { at: number; asked: string[]; list: MarketIndex[] } | null = null;
let pending: { sig: string; job: Promise<MarketIndex[]> } | null = null;

const NONE: string[] = [];
export function useIndices(ids: string[] = NONE): MarketIndex[] | null {
  const [list, setList] = useState<MarketIndex[] | null>(cache?.list ?? null);
  const sig = ids.join(',');
  useEffect(() => {
    let live = true;
    const wanted = sig ? sig.split(',') : [];
    if (cache && Date.now() - cache.at < 10 * 60 * 1000 && wanted.every((id) => cache!.asked.includes(id))) { setList(cache.list); return; }
    if (!pending || (sig && pending.sig !== sig)) {
      const job: Promise<MarketIndex[]> = fetch('/api/marche', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: wanted }) })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { const l: MarketIndex[] = Array.isArray(j?.indices) ? j.indices : []; cache = { at: Date.now(), asked: wanted, list: l }; return l; })
        .catch(() => [] as MarketIndex[])
        .finally(() => { if (pending?.job === job) pending = null; });
      pending = { sig, job };
    }
    void pending.job.then((l) => live && setList(l));
    return () => { live = false; };
  }, [sig]);
  return list;
}
