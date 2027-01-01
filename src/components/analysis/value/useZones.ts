import { useEffect, useMemo, useState } from 'react';
import { watchCandles, type Candle } from '@/priceStats';
import { titleData } from '@/titleChart/data';
import { edited, readTitle } from '@/titleChart/reading';
import { readSettings } from '@/titleChart/settings';
import { readDrawn } from '@/titleChart/store';
import { useSplits } from '@/titleChart/useSplits';
import type { SplitEvent } from '@/titleChart/videoZones';
import { longTiles, type Tile } from '@/titleChart/tiles';

export interface PriceZone { lo: number; hi: number; why: string; tip?: string; /** Where its prices come from: the video of a day, the app's calculation, or the user. */ from: 'tino' | 'calcul' | 'toi'; date?: string }
export interface Zones { list: PriceZone[]; near: { lo: number; hi: number } | null; /** The first ceiling above the price; `peak`: it is its highest price. */ top: { lo: number; hi: number; peak: boolean } | null; price: number; ccy: string }

/** Without the video when the user chose to see the app's own drawings on the charts. */
const chartOf = (symbol: string, daily: Candle[], monthly: Candle[], splits: SplitEvent[]) => titleData({ splits, alone: readSettings().whose === 'Appli', symbol, unit: '', daily, monthly: monthly.length ? monthly : null, hourly: null });
/** The two supports to look at under the price, as the chart's tiles give them: those drawn in the video first, a computed one only when there are fewer than two. */
function supportsOf(symbol: string, d: ReturnType<typeof chartOf>): PriceZone[] {
  const e = readDrawn(symbol).zones;
  const all = longTiles(d, readTitle(d, readSettings().detail, e, true), edited(e)).filter((t): t is Tile & { band: { lo: number; hi: number } } => !!t.band && t.band.lo > 0), his = all.filter((t) => t.note === 'vidéo' && /^v\d/.test(t.key ?? ''));
  /* A zone set by hand stays in its place: the order of the chart is then kept as it is. */
  const two = (edited(e) ? all : [...his, ...all.filter((t) => !his.includes(t))]).slice(0, 2).sort((a, b) => b.band.hi - a.band.hi);
  return two.map((t) => ({ ...t.band, why: t.why, tip: t.tip?.replace(/\n?Clique pour masquer[^\n]*/, ''), from: t.note === 'à toi' ? 'toi' : t.note === 'vidéo' ? 'tino' : 'calcul', date: (t.key === 'bas' ? d.band : d.video)?.date }));
}
export const zonesOf = (symbol: string, daily: Candle[], monthly: Candle[], splits: SplitEvent[]): PriceZone[] => (daily.length ? supportsOf(symbol, chartOf(symbol, daily, monthly, splits)) : []);

/** The first two supports of the chart (the same ones, with what the user moved), and the closest support of the last year when it is higher. */
export function useZones(symbol: string): Zones | null {
  const [pts, setPts] = useState<{ daily: Candle[]; monthly: Candle[]; ccy: string } | null>(null);
  useEffect(() => {
    setPts(null);
    // Both are needed; one that cannot be read counts as empty.
    const got: { daily?: Candle[]; monthly?: Candle[]; ccy: string } = { ccy: 'EUR' };
    const show = () => { if (got.daily && got.monthly) setPts({ daily: got.daily, monthly: got.monthly, ccy: got.ccy }); };
    const stop = [
      watchCandles(symbol, '10y', { got: (p, c) => { got.daily = p; got.ccy = c ?? 'EUR'; show(); }, failed: () => { got.daily = []; show(); } }),
      watchCandles(symbol, 'max', { got: (p) => { got.monthly = p; show(); }, failed: () => { got.monthly = []; show(); } }),
    ];
    return () => stop.forEach((f) => f());
  }, [symbol]);
  const splits = useSplits(symbol);
  return useMemo(() => {
    if (!pts) return null;
    if (!pts.daily.length) return { list: [], near: null, top: null, price: 0, ccy: pts.ccy };
    const d = chartOf(symbol, pts.daily, pts.monthly, splits), now = d.last[4], list = supportsOf(symbol, d);
    const s = d.view('j').figs.find((f) => f.id === 'support')?.level;
    const above = readTitle(d, 'Facile', readDrawn(symbol).zones).zones.find((z) => z.above && z.zone.lo > now)?.zone, high = Math.max(...d.rows('m').map((q) => q[2]));
    return { list, top: above ? { lo: above.lo, hi: above.hi, peak: above.hi >= high * 0.995 } : null, near: s && s.hi <= now * 1.005 && (!list[0] || s.lo > list[0].hi) ? { lo: s.lo, hi: s.hi } : null, price: now, ccy: pts.ccy };
  }, [pts, symbol, splits]);
}
