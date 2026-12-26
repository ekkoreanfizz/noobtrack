import { useEffect, useMemo, useState } from 'react';
import { chaptersOf, fetchFeed, type FeedItem } from '@/feeds';
import { PODCAST, type Channel } from '@/follows';
import { store } from '@/store';
import { videoOf, type KnownVideo } from '@/useLastVideo';
import type { VideoSummary } from '@/useSummaries';

export type Release = KnownVideo & { channel: Channel };
/** The last videos read on each channel: shown at once, and kept for the days when YouTube's feeds are down. */
const KEY = 'noobtrack-sorties';
const KEPT = 12;
const RETRY = 5 * 60 * 1000;

const load = (): Record<string, KnownVideo[]> => {
  try { const v = JSON.parse(store.getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};
const save = (id: string, list: KnownVideo[]) => {
  const slim = list.slice(0, KEPT).map(({ title, link, date, videoId, chapters }) => ({ title, link, date, videoId, chapters, text: '', image: null }));
  try { store.setItem(KEY, JSON.stringify({ ...load(), [id]: slim })); } catch { /* storage full: nothing kept */ }
};
const byDate = (a: { date: string }, b: { date: string }) => new Date(b.date).getTime() - new Date(a.date).getTime();
const merge = (...lists: KnownVideo[][]) => [...new Map(lists.flat().reverse().map((v) => [v.videoId, v])).values()].sort(byDate);

/** Videos of a channel that belong here: Le Podcast de la Bourse also talks of politics, only its « bourse » videos are kept. */
export const wanted = (channel: Channel, items: FeedItem[]): KnownVideo[] => items.filter((i) => i.videoId).map((i) => ({ ...i, chapters: chaptersOf(i.text) }))
  .filter((v) => channel.id !== PODCAST.id || /\bbourse\b/i.test(v.title) || v.chapters.length >= 8);

type Read = { list: KnownVideo[]; down: boolean };
/** Long videos and lives of a channel. `down`: YouTube didn't answer (a channel without lives answers 404, which is not a failure). */
async function readChannel(channel: Channel): Promise<Read> {
  const feeds = await Promise.allSettled(['UULF', 'UULV'].map((k) => fetchFeed(`https://www.youtube.com/feeds/videos.xml?playlist_id=${k}${channel.id.slice(2)}`)));
  const errors = feeds.flatMap((f) => (f.status === 'rejected' ? [String(f.reason?.message ?? '')] : []));
  const items = feeds.flatMap((f) => (f.status === 'fulfilled' ? f.value : []));
  return { list: merge(wanted(channel, items)), down: errors.length === 2 || !items.length || errors.some((e) => !e.includes('404')) };
}

/** The latest videos of the channels followed, newest first. `down`: names of those that could not be read just now. */
export function useReleases(channels: Channel[], summaries: VideoSummary[]) {
  const [read, setRead] = useState<Record<string, Read>>({});
  const [kept] = useState(load);
  const sig = channels.map((c) => c.id).join();
  useEffect(() => {
    let live = true;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const go = (c: Channel) => readChannel(c).then((r) => {
      if (!r.down) save(c.id, r.list);
      if (!live) return;
      setRead((p) => ({ ...p, [c.id]: r }));
      if (r.down) timers.add(setTimeout(() => go(c), RETRY));
    });
    channels.forEach(go);
    return () => { live = false; timers.forEach(clearTimeout); };
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    const videos: Release[] = channels.flatMap((channel) => {
      const r = read[channel.id];
      const list = r && !r.down ? r.list : merge(r?.list ?? [], kept[channel.id] ?? [], r?.down ? summaries.filter((s) => s.channel === channel.name).map(videoOf) : []);
      return list.map((v) => ({ ...v, channel }));
    });
    return { videos: videos.sort(byDate), reading: channels.some((c) => !read[c.id]), down: channels.filter((c) => read[c.id]?.down).map((c) => c.name) };
  }, [channels, read, kept, summaries]);
}
