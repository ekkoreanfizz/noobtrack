import { useEffect, useMemo, useState } from 'react';
import { fetchCandles, type Candle } from '@/priceStats';
import type { Zone } from '@/sectorRotation';
import { gapOnly, sectorGap, SECTOR_PERIODS, type Move, type SectorPeriod } from '@/sectorMoves';
import { SUBS, subSeries, subTickers, type SubSector } from '@/subSectors';

export interface SubLine { sector: string; sub: SubSector; pts: Candle[]; /** `move` is null when the prices start too late to know the period before. */ gaps: Partial<Record<SectorPeriod, { gap: number; move: Move | null }>> }

export const subKey = (l: Pick<SubLine, 'sector' | 'sub'>) => `${l.sector}-${l.sub.name}`.replace(/[^\p{L}\p{N}]+/gu, '-');

/** The sub-sectors of a zone against its market, read after the big sectors. null while reading, [] if unreadable. */
export function useSubSectors(zone: Zone, market: Candle[] | undefined): SubLine[] | null {
  const [read, setRead] = useState<{ zone: Zone; map: Record<string, Candle[]> } | null>(null);
  const ready = !!market;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    fetchCandles(subTickers(zone)).then((res) => {
      const map: Record<string, Candle[]> = {};
      for (const [t, r] of Object.entries(res)) if ('points' in r) map[t] = r.points;
      if (live) setRead({ zone, map });
    }).catch(() => { if (live) setRead({ zone, map: {} }); });
    return () => { live = false; };
  }, [zone, ready]);
  return useMemo(() => {
    if (!market || read?.zone !== zone) return null;
    return Object.entries(SUBS[zone]).flatMap(([sector, subs]) => subs.flatMap((sub) => {
      const pts = subSeries(sub, read.map);
      const gaps: SubLine['gaps'] = {};
      for (const p of SECTOR_PERIODS) { const g = sectorGap(pts, market, p), only = g ? null : gapOnly(pts, market, p); if (g) gaps[p.id] = g; else if (only !== null) gaps[p.id] = { gap: only, move: null }; }
      return Object.keys(gaps).length ? [{ sector, sub, pts, gaps }] : [];
    }));
  }, [market, read, zone]);
}
