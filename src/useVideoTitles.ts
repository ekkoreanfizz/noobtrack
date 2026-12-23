import { useEffect, useMemo, useState } from 'react';
import { fetchFeed, FRIDAY_CHANNEL, weeklyVideo, type Chapter, type FeedItem } from '@/feeds';
import { fetchCandles, type Candle } from '@/priceStats';
import { plain, searchTitles, titleLabel, titlesOf, type VideoTitle } from '@/videoTitles';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { cleanName } from '@/recap';

export interface StudiedTitle extends VideoTitle { name: string; mine: boolean; pts: Candle[] | null; currency: string | null }
export type FridayVideoItem = FeedItem & { chapters: Chapter[] };
/** What « vu » remembers for a title of a video. */
export const seenKey = (v: FridayVideoItem, t: VideoTitle) => `${v.link}#${t.symbol ?? t.label}`;

/** The latest Friday video, the titles studied in it and their prices (5 years of candles, kept 30 minutes). */
export function useVideoTitles(state: AppState) {
  const [video, setVideo] = useState<FridayVideoItem | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    fetchFeed(FRIDAY_CHANNEL.url).then((i) => { if (live) setVideo(weeklyVideo(i)); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  const read = useMemo(() => (video ? titlesOf(video.chapters) : []), [video]);
  return { video, failed, ...useStudied(state, read) };
}

/** Titles read in a video, with their symbol searched when the table has none, their prices and whether the user holds them. */
export function useStudied(state: AppState, read: VideoTitle[]) {
  const [prices, setPrices] = useState<Awaited<ReturnType<typeof fetchCandles>> | null>(null);
  const [found, setFound] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!read.some((t) => !t.symbol)) return;
    let live = true;
    searchTitles(read).then((f) => { if (live) setFound(f); });
    return () => { live = false; };
  }, [read]);
  const raw = useMemo(() => {
    const seen = new Set<string>();
    return read.map((t) => (t.symbol ? t : { ...t, symbol: found[plain(t.label)] ?? null })).filter((t) => { const id = t.symbol ?? t.label; if (seen.has(id)) return false; seen.add(id); return true; });
  }, [read, found]);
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
    return { ...t, name: own ?? titleLabel(t.label), mine: !!own, pts, currency: r && 'points' in r ? r.currency : null };
  }), [raw, prices, held]);
  return { titles, reading: !!sig && !prices };
}
