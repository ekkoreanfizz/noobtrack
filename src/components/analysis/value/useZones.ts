import { useEffect, useMemo, useState } from 'react';
import { fetchCandles, type Candle } from '@/priceStats';
import { titleData } from '@/titleChart/data';
import { edited, readTitle } from '@/titleChart/reading';
import { readSettings } from '@/titleChart/settings';
import { readDrawn } from '@/titleChart/store';
import { longTiles, type Tile } from '@/titleChart/tiles';
import summaries from '../../../../resumes.json';

export interface PriceZone { lo: number; hi: number; why: string; tip?: string; /** Drawn in a video of the Podcast de la Bourse: its day and address. */ video?: { date: string; url?: string } }
export interface Zones { list: PriceZone[]; near: { lo: number; hi: number } | null; price: number; ccy: string }

const chartOf = (symbol: string, daily: Candle[], monthly: Candle[]) => titleData({ symbol, unit: '', daily, monthly: monthly.length ? monthly : null, hourly: null });
/** The two supports to look at under the price, as the chart's tiles give them: those drawn in the video first, a computed one only when there are fewer than two. */
function supportsOf(symbol: string, d: ReturnType<typeof chartOf>): PriceZone[] {
  const e = readDrawn(symbol).zones, v = d.video, at = v?.at ?? summaries.find((x) => x.id === v?.video)?.titles?.find((x) => x.symbol === symbol)?.at;
  const url = v?.video ? `https://www.youtube.com/watch?v=${v.video}${at ? `&t=${at}s` : ''}` : undefined;
  const all = longTiles(d, readTitle(d, readSettings().detail, e), edited(e)).filter((t): t is Tile & { band: { lo: number; hi: number } } => !!t.band && t.band.lo > 0), his = all.filter((t) => t.note === 'vidéo' && /^v\d/.test(t.key ?? ''));
  /* A zone set by hand stays in its place: the order of the chart is then kept as it is. */
  const two = (edited(e) ? all : [...his, ...all.filter((t) => !his.includes(t))]).slice(0, 2).sort((a, b) => b.band.hi - a.band.hi);
  return two.map((t) => ({ ...t.band, why: t.why, tip: t.tip?.replace(/\n?Clique pour masquer[^\n]*/, ''), ...(v && his.includes(t) ? { video: { date: v.date, url } } : {}) }));
}
export const zonesOf = (symbol: string, daily: Candle[], monthly: Candle[]): PriceZone[] => (daily.length ? supportsOf(symbol, chartOf(symbol, daily, monthly)) : []);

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
    const d = chartOf(symbol, pts.daily, pts.monthly), now = d.last[4], list = supportsOf(symbol, d);
    const s = d.view('j').figs.find((f) => f.id === 'support')?.level;
    return { list, near: s && s.hi <= now * 1.005 && (!list[0] || s.lo > list[0].hi) ? { lo: s.lo, hi: s.hi } : null, price: now, ccy: pts.ccy };
  }, [pts, symbol]);
}
