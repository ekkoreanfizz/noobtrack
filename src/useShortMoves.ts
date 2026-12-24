import { useEffect, useMemo, useState } from 'react';
import { fetchNativeBatch } from '@/services/priceService';
import { mondayOf, type Zone } from '@/sectorRotation';
import { SECTOR_FUNDS, SECTORS } from '@/sectorFunds';
import { gapOnly, SECTOR_PERIODS, weekSpan } from '@/sectorMoves';
import { SUBS } from '@/subSectors';
import { useSectors } from '@/useSectors';
import { subKey, useSubSectors } from '@/useSubSectors';
import type { SubRow } from '@/components/sectors/SubBars';

/** What moved in a zone: the whole market in %, the big sectors and the sub-sectors in points against it, best first. */
export interface ShortMoves { date: string; pct: number; big: { name: string; gap: number }[]; rows: SubRow[] | null }
export type DayQuotes = Map<string, { changePercent?: number | null; marketTime?: string | null }>;
const best = <T extends { gap: number }>(list: T[]) => list.sort((a, b) => b.gap - a.gap);

/** The session, from each quote's change since the close before (the daily bars can miss a day on Yahoo). */
export function dayMoves(zone: Zone, quotes: DayQuotes): ShortMoves | null {
  const z = SECTOR_FUNDS[zone], m = quotes.get(z.market), date = m?.marketTime?.slice(0, 10);
  if (!date || typeof m?.changePercent !== 'number') return null;
  const pct = m.changePercent;
  // A quote of another session would compare two different days.
  const of = (t: string) => { const q = quotes.get(t); return q?.marketTime?.slice(0, 10) === date && typeof q.changePercent === 'number' ? q.changePercent - pct : null; };
  const big = Object.entries(z.funds).flatMap(([n, t]) => { const gap = of(t); return gap === null ? [] : [{ name: SECTORS[n].short, gap }]; });
  const rows = Object.entries(SUBS[zone]).flatMap(([sector, subs]) => subs.flatMap((sub) => {
    const gaps = sub.tickers.map(of);
    if (gaps.some((g) => g === null)) return [];
    return [{ key: subKey({ sector, sub }), name: sub.name, hint: sub.label, of: SECTORS[sector].short, gap: (gaps as number[]).reduce((a, b) => a + b, 0) / gaps.length }];
  }));
  return { date, pct, big: best(big), rows: best(rows) };
}

const QUARTER = 15 * 60 * 1000;
const kept = new Map<Zone, { at: number; p: Promise<DayQuotes> }>();
function readDay(zone: Zone): Promise<DayQuotes> {
  const hit = kept.get(zone);
  if (hit && Date.now() - hit.at < QUARTER - 30000) return hit.p;
  const z = SECTOR_FUNDS[zone];
  const list = [...new Set([z.market, ...Object.values(z.funds), ...Object.values(SUBS[zone]).flat().flatMap((s) => s.tickers)])];
  // The server reads at most 60 symbols per request.
  const parts = Array.from({ length: Math.ceil(list.length / 50) }, (_, i) => fetchNativeBatch(list.slice(i * 50, i * 50 + 50)));
  const p = Promise.all(parts).then((maps) => new Map(maps.flatMap((m) => [...m])));
  p.catch(() => kept.delete(zone));
  kept.set(zone, { at: Date.now(), p });
  return p;
}

/** Today's session, read again every 15 minutes while the page is open. */
export function useDayMoves(zone: Zone): { moves: ShortMoves | null; failed: boolean } {
  const [s, set] = useState<{ moves: ShortMoves | null; failed: boolean }>({ moves: null, failed: false });
  useEffect(() => {
    let live = true;
    const read = () => readDay(zone).then((q) => { const moves = dayMoves(zone, q); if (live) set({ moves, failed: !moves }); }).catch(() => { if (live) set((o) => ({ ...o, failed: !o.moves })); });
    void read();
    const t = window.setInterval(() => void read(), QUARTER);
    return () => { live = false; window.clearInterval(t); };
  }, [zone]);
  return s;
}

/** The week since Monday: the same figures as « 1S » in « Secteurs ». */
export function useWeekMoves(zone: Zone): { moves: ShortMoves | null; failed: boolean } {
  const { view, failed } = useSectors(zone);
  const subs = useSubSectors(zone, view?.market);
  const moves = useMemo(() => {
    const span = view && weekSpan(view.market);
    if (!view || !span) return null;
    const big = view.lines.flatMap((l) => { const gap = gapOnly(l.pts, view.market, SECTOR_PERIODS[0]); return gap === null ? [] : [{ name: SECTORS[l.name].short, gap }]; });
    const rows = subs?.flatMap((l) => { const g = l.gaps['1S']; return g ? [{ key: subKey(l), name: l.sub.name, hint: l.sub.label, of: SECTORS[l.sector].short, gap: g.gap }] : []; });
    return { date: mondayOf(span.to), pct: span.pct, big: best(big), rows: rows ? best(rows) : null };
  }, [view, subs]);
  return { moves, failed };
}
