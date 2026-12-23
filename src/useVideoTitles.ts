import { useEffect, useMemo, useState } from 'react';
import { fetchFeed, FRIDAY_CHANNEL, weeklyVideo, type Chapter, type FeedItem } from '@/feeds';
import { fetchCandles, type Candle } from '@/priceStats';
import { changeSinceMonday } from '@/sectorRotation';
import { titleLabel, titlesOf, type VideoTitle } from '@/videoTitles';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { cleanName } from '@/recap';

export interface StudiedTitle extends VideoTitle { name: string; mine: boolean; pts: Candle[] | null; currency: string | null; week: number | null;
  /** The author's own chart in the video (a capture he allows), when there is one: none is published yet. */ image: string | null }
export type FridayVideoItem = FeedItem & { chapters: Chapter[] };

/** The latest Friday video, the titles studied in it and their prices (5 years of candles, kept 30 minutes). */
export function useVideoTitles(state: AppState) {
  const [video, setVideo] = useState<FridayVideoItem | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [prices, setPrices] = useState<Awaited<ReturnType<typeof fetchCandles>> | null>(null);
  useEffect(() => {
    let live = true;
    fetchFeed(FRIDAY_CHANNEL.url).then((i) => { if (live) setVideo(weeklyVideo(i)); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  const raw = useMemo(() => (video ? titlesOf(video.chapters) : []), [video]);
  const sig = raw.map((t) => t.symbol).filter(Boolean).join(',');
  useEffect(() => {
    if (!sig) return;
    let live = true;
    fetchCandles(sig.split(',')).then((r) => { if (live) setPrices(r); }, () => { if (live) setPrices({}); });
    return () => { live = false; };
  }, [sig]);
  const held = useMemo(() => new Map(computePositions(state).filter((p) => p.qty > 0).map((p) => [p.ticker.toUpperCase(), cleanName(p.name)])), [state]);
  const titles: StudiedTitle[] = useMemo(() => raw.map((t) => {
    const r = t.symbol ? prices?.[t.symbol] : undefined;
    const pts = r && 'points' in r && r.points.length > 1 ? r.points : null;
    const own = t.symbol ? held.get(t.symbol) : undefined;
    return { ...t, name: own ?? titleLabel(t.label), mine: !!own, pts, currency: r && 'points' in r ? r.currency : null, week: pts ? changeSinceMonday(pts)?.pct ?? null : null, image: null };
  }), [raw, prices, held]);
  return { video, failed, titles, reading: !!sig && !prices };
}
