import { useAutomations } from '@/automations';
import { useEffect, useState } from 'react';
import { useRetry } from '@/useRetry';
import { fetchNativeBatch } from '@/services/priceService';
import type { Zone } from '@/sectorRotation';
import { SECTOR_FUNDS } from '@/sectorFunds';
import type { PeriodDef, SectorView } from '@/sectorMoves';
import { SUBS } from '@/subSectors';
import { subKey, type SubLine } from '@/useSubSectors';
import { dayMonth } from '@/chartDates';

/** The session of a zone: the whole market in %, each big sector and sub-sector (`subKey`) in points against it. */
export interface DayMoves { date: string; pct: number; big: Map<string, number>; subs: Map<string, number> }
export type DayQuotes = Map<string, { changePercent?: number | null; marketTime?: string | null }>;

/** The session, from each quote's change since the close before (the daily bars can miss a day on Yahoo). */
export function dayMoves(zone: Zone, quotes: DayQuotes): DayMoves | null {
  const z = SECTOR_FUNDS[zone], m = quotes.get(z.market), date = m?.marketTime?.slice(0, 10);
  if (!date || typeof m?.changePercent !== 'number') return null;
  const pct = m.changePercent;
  // A quote of another session would compare two different days.
  const of = (t: string) => { const q = quotes.get(t); return q?.marketTime?.slice(0, 10) === date && typeof q.changePercent === 'number' ? q.changePercent - pct : null; };
  const big = new Map<string, number>(), subs = new Map<string, number>();
  for (const [name, t] of Object.entries(z.funds)) { const g = of(t); if (g !== null) big.set(name, g); }
  for (const [sector, list] of Object.entries(SUBS[zone])) for (const sub of list) {
    const gaps = sub.tickers.map(of);
    if (gaps.every((g) => g !== null)) subs.set(subKey({ sector, sub }), gaps.reduce((x, y) => x + y, 0) / gaps.length);
  }
  return big.size ? { date, pct, big, subs } : null;
}

/** « Aujourd'hui » as a period of the page; before the opening, the session is named by its date. */
export function dayPeriod(date: string, today: string): PeriodDef {
  return { id: '1J', days: 7, shift: 0, min: 0, name: 'La séance du jour', now: date === today ? 'aujourd’hui' : `à la séance du ${dayMonth(date)}`, before: '' };
}
/** The page's sectors with the session's gaps added. */
export const withDay = (view: SectorView, d: DayMoves): SectorView => ({ ...view, lines: view.lines.map((l) => {
  const gap = d.big.get(l.name);
  return gap === undefined ? l : { ...l, gaps: { ...l.gaps, '1J': { gap, before: 0, move: gap >= 0 ? 'tete' as const : 'retard' as const } } };
}) });
export const subsWithDay = (subs: SubLine[] | null, d: DayMoves): SubLine[] | null => subs && subs.map((l) => {
  const gap = d.subs.get(subKey(l));
  return gap === undefined ? l : { ...l, gaps: { ...l.gaps, '1J': { gap, move: null } } };
});

const MIN = 60 * 1000;
const kept = new Map<Zone, { at: number; p: Promise<DayQuotes> }>();
function readDay(zone: Zone, every: number): Promise<DayQuotes> {
  const hit = kept.get(zone);
  if (hit && Date.now() - hit.at < (every || 30) * MIN - 30000) return hit.p;
  const z = SECTOR_FUNDS[zone];
  const list = [...new Set([z.market, ...Object.values(z.funds), ...Object.values(SUBS[zone]).flat().flatMap((s) => s.tickers)])];
  // The server reads at most 60 symbols per request.
  const parts = Array.from({ length: Math.ceil(list.length / 50) }, (_, i) => fetchNativeBatch(list.slice(i * 50, i * 50 + 50)));
  const p = Promise.all(parts).then((maps) => new Map(maps.flatMap((m) => [...m])));
  p.catch(() => kept.delete(zone));
  kept.set(zone, { at: Date.now(), p });
  return p;
}

/** Today's session, read only when asked (`on`) and again as often as « Réglages › Automatismes » says while it is shown. */
export function useDayMoves(zone: Zone, on: boolean): { moves: DayMoves | null; failed: boolean } {
  const [s, set] = useState<{ zone: Zone; moves: DayMoves | null; failed: boolean }>({ zone, moves: null, failed: false });
  const again = useRetry(), { every } = useAutomations();
  useEffect(() => {
    if (!on) return;
    let live = true;
    const read = () => readDay(zone, every).then((q) => { const moves = dayMoves(zone, q); if (live) set({ zone, moves, failed: !moves }); }).catch(() => { if (live) set((o) => (o.zone === zone && o.moves ? o : { zone, moves: null, failed: true })); });
    void read();
    const t = every ? window.setInterval(() => void read(), every * MIN) : undefined;
    return () => { live = false; window.clearInterval(t); };
  }, [zone, on, again, every]);
  return s.zone === zone ? s : { moves: null, failed: false };
}
