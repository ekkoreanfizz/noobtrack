import { useEffect, useMemo, useState } from 'react';
import { fetchCandles, type Candle } from '@/priceStats';
import { titleData } from '@/titleChart/data';
import { edited, readTitle } from '@/titleChart/reading';
import { readSettings } from '@/titleChart/settings';
import { readDrawn } from '@/titleChart/store';
import { longTiles, type Tile } from '@/titleChart/tiles';

export interface PriceZone { lo: number; hi: number; why: string; tip?: string }
export interface Zones { list: PriceZone[]; near: { lo: number; hi: number } | null; price: number; ccy: string }

/** The first two supports of the chart (the same ones, with what the user moved), and the closest support of the last year when it is higher. */
export function useZones(symbol: string): Zones | null {
  const [pts, setPts] = useState<{ daily: Candle[]; monthly: Candle[]; ccy: string } | null>(null);
  useEffect(() => {
    let live = true; setPts(null);
    const read = (range: '10y' | 'max') => fetchCandles([symbol], undefined, range).then((r) => { const x = r[symbol]; return x && 'points' in x ? { list: x.points, ccy: x.currency ?? 'EUR' } : { list: [], ccy: 'EUR' }; }).catch(() => ({ list: [], ccy: 'EUR' }));
    Promise.all([read('10y'), read('max')]).then(([daily, monthly]) => { if (live) setPts({ daily: daily.list, monthly: monthly.list, ccy: daily.ccy }); });
    return () => { live = false; };
  }, [symbol]);
  return useMemo(() => {
    if (!pts) return null;
    if (!pts.daily.length) return { list: [], near: null, price: 0, ccy: pts.ccy };
    const d = titleData({ symbol, unit: '', daily: pts.daily, monthly: pts.monthly.length ? pts.monthly : null, hourly: null }), e = readDrawn(symbol).zones, now = d.last[4];
    const list = longTiles(d, readTitle(d, readSettings().detail, e), edited(e)).filter((t): t is Tile & { band: { lo: number; hi: number } } => !!t.band && t.band.lo > 0).slice(0, 2)
      .map((t) => ({ ...t.band, why: t.why, tip: t.tip?.replace(/\n?Clique pour masquer[^\n]*/, '') }));
    const s = d.view('j').figs.find((f) => f.id === 'support')?.level;
    return { list, near: s && s.hi <= now * 1.005 && (!list[0] || s.lo > list[0].hi) ? { lo: s.lo, hi: s.hi } : null, price: now, ccy: pts.ccy };
  }, [pts, symbol]);
}
