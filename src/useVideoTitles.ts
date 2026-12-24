import { useEffect, useMemo, useState } from 'react';
import { FRIDAY_CHANNEL, weeklyVideo, type Chapter, type FeedItem } from '@/feeds';
import { fetchCandles, type Candle } from '@/priceStats';
import { plain, searchTitles, titleLabel, titlesOf, type VideoTitle } from '@/videoTitles';
import { useLastVideo } from '@/useLastVideo';
import type { VideoSummary } from '@/useSummaries';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { cleanName } from '@/recap';

export interface StudiedTitle extends VideoTitle { name: string; mine: boolean; pts: Candle[] | null; currency: string | null }
export type FridayVideoItem = FeedItem & { chapters: Chapter[] };
/** What « vu » remembers for a title of a video. */
export const seenKey = (v: FridayVideoItem, t: VideoTitle) => `${v.link}#${t.symbol ?? t.label}`;

/** The latest Friday video, the titles studied in it and their prices (5 years of candles, kept 30 minutes). */
export function useVideoTitles(state: AppState, summaries: VideoSummary[]) {
  const last = useLastVideo(FRIDAY_CHANNEL, weeklyVideo, summaries);
  const { video } = last;
  const read = useMemo(() => {
    if (!video) return [];
    // Known by its summary only (YouTube down): the titles come from it, with their symbol.
    const written = summaries.find((s) => s.id === video.videoId)?.titles;
    return written?.length !== video.chapters.length ? titlesOf(video.chapters) : written.map(({ label, symbol, at, time }) => ({ label, symbol, at, time }));
  }, [video, summaries]);
  return { ...last, ...useStudied(state, read) };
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
