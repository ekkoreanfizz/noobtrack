import { useEffect, useState } from 'react';
import type { PeriodBreadth } from '@/breadth';
import { SECTOR_PERIODS, startOf, type SectorPeriod, type SectorView } from '@/sectorMoves';

type Reading = Partial<Record<SectorPeriod, PeriodBreadth>>;
let kept: { last: string; at: number; v: Reading } | null = null;

/** Shares going up, for every period of « Secteurs » (United States only). undefined while it is read, null when there is none. */
export function useBreadth(view: SectorView | null): Reading | null | undefined {
  const last = view?.zone === 'us' ? view.last : null;
  const [read, setRead] = useState<{ last: string; v: Reading | null } | null>(null);
  useEffect(() => {
    if (!last) return;
    if (kept?.last === last && Date.now() - kept.at < 30 * 60 * 1000) { setRead({ last, v: kept.v }); return; }
    let live = true;
    const from = Object.fromEntries(SECTOR_PERIODS.map((p) => [p.id, startOf(last, p.days)]));
    void fetch('/api/secteurs-largeur', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from, last }) })
      .then(async (r) => { const j = r.ok ? await r.json() as Reading : null; return j && SECTOR_PERIODS.some((p) => j[p.id]?.index) ? j : null; }).catch(() => null)
      .then((v) => { if (v) kept = { last, at: Date.now(), v }; if (live) setRead({ last, v }); });
    return () => { live = false; };
  }, [last]);
  return last ? (read?.last === last ? read.v : undefined) : null;
}
