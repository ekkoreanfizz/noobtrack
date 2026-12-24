import { useEffect, useState } from 'react';
import { continentOf } from '@/continents';
import { countryFromIsin, countryFromTicker, sectorFromYahoo } from '@/exposure';
import { fetchCandles } from '@/priceStats';
import type { Verdict } from '@/glance';
import { SECTOR_FUNDS, SECTORS } from '@/sectorFunds';
import { sectorGap, SECTOR_PERIODS, type SectorGap } from '@/sectorMoves';
import type { Zone } from '@/sectorRotation';

const MONTH = SECTOR_PERIODS[1];
/** How the sector of a share did against its market over a month. It speaks of the sector, never of the share. */
export function sectorVerdict(sector: string, zone: Zone, g: SectorGap): Verdict {
  const pts = `${g.gap >= 0 ? '+' : '−'}${Math.abs(g.gap).toFixed(1).replace('.', ',')}`;
  return { tone: 'info', word: g.move === 'stable' ? 'Pas d’écart net' : g.gap > 0 ? 'Devant le marché' : 'Derrière le marché', why: `${SECTORS[sector].short} ${zone === 'us' ? 'aux États-Unis' : 'en Europe'} : ${pts} points sur 1 mois` };
}

async function searchSector(symbol: string): Promise<string | undefined> {
  const r = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: symbol }) });
  const list = ((await r.json()) as { results?: { symbol?: string; sector?: string }[] }).results ?? [];
  return sectorFromYahoo(list.find((x) => x.symbol?.toUpperCase() === symbol.toUpperCase())?.sector);
}

/** The « Secteur » box of a share's sheet; null when its sector, its zone or the prices are not known (no box then). `share`: undefined for a fund. */
export function useSectorRead(share: { symbol: string; isin?: string; sector?: string; country?: string } | undefined): Verdict | null {
  const [v, setV] = useState<Verdict | null>(null), { symbol, isin, sector, country } = share ?? {};
  useEffect(() => {
    setV(null);
    if (!symbol) return;
    const c = country || countryFromIsin(isin) || countryFromTicker(symbol), zone: Zone | null = c === 'États-Unis' ? 'us' : c && continentOf(c) === 'Europe' ? 'europe' : null;
    if (!zone) return;
    let live = true;
    void (async () => {
      const name = sector || await searchSector(symbol), z = SECTOR_FUNDS[zone], fund = name && z.funds[name];
      if (!fund || !live) return;
      const r = await fetchCandles([z.market, fund]), m = r[z.market], s = r[fund];
      if (!live || !m || !s || !('points' in m) || !('points' in s)) return;
      const g = sectorGap(s.points, m.points, MONTH);
      if (g) setV(sectorVerdict(name, zone, g));
    })().catch(() => undefined);
    return () => { live = false; };
  }, [symbol, isin, sector, country]);
  return v;
}
