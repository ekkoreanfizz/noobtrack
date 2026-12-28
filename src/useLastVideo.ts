import { store } from '@/store';
import { useEffect, useMemo, useState } from 'react';
import { useRetry } from '@/useRetry';
import { fetchFeed, type Chapter, type FeedItem } from '@/feeds';
import type { VideoSummary } from '@/useSummaries';

export type KnownVideo = FeedItem & { chapters: Chapter[] };
/** The last video read on each channel, kept for the days when YouTube's feeds are down. */
const KEY = 'noobtrack-derniere-video';
const RETRY = 5 * 60 * 1000;

type Saved = Record<string, KnownVideo>;
const load = (): Saved => {
  try {
    const v = JSON.parse(store.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v as Saved : {};
  } catch { return {}; }
};
const save = (url: string, { title, link, date, videoId, chapters }: KnownVideo) => {
  try { store.setItem(KEY, JSON.stringify({ ...load(), [url]: { title, link, date, videoId, chapters, text: '', image: null } })); } catch { /* storage full: nothing kept */ }
};

/** A video known by its written summary only: its parts are the titles, or else the points of the summary. */
export function videoOf(s: VideoSummary): KnownVideo {
  const chapters = s.titles?.length ? s.titles.map((t) => ({ at: t.at, time: t.time, title: t.label })) : s.points.map((p) => ({ at: p.at, time: p.time, title: p.name }));
  return { title: s.title, link: `https://www.youtube.com/watch?v=${s.id}`, date: s.date, text: '', image: null, videoId: s.id, chapters };
}

/** When the channel can't be read: the last video read, unless a more recent one has its summary. */
export function lastKnown(saved: KnownVideo | undefined, summaries: VideoSummary[]): KnownVideo | null {
  const s = [...summaries].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!s) return saved?.chapters?.length ? saved : null;
  return saved?.chapters?.length && saved.date.slice(0, 10) >= s.date ? saved : videoOf(s);
}

/** The latest video of a channel. `stale`: YouTube didn't answer, this is the last one known (read again every 5 minutes). */
export function useLastVideo(channel: { name: string; url: string }, pick: (items: FeedItem[]) => KnownVideo | null, summaries: VideoSummary[]) {
  const [read, setRead] = useState<KnownVideo | null | undefined>(undefined);
  const [down, setDown] = useState(false), again = useRetry();
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const go = () => {
      // An empty list is not a real answer: these channels always have videos.
      fetchFeed(channel.url).then((items) => { if (!items.length) throw new Error('vide'); return pick(items); }).then((v) => {
        if (v) save(channel.url, v);
        if (live) { setRead(v); setDown(false); }
      }).catch(() => { if (live) { setDown(true); timer = setTimeout(go, RETRY); } });
    };
    go();
    return () => { live = false; clearTimeout(timer); };
  }, [channel.url, pick, again]);
  const known = useMemo(() => (down ? lastKnown(load()[channel.url], summaries.filter((s) => s.channel === channel.name)) : null), [down, channel, summaries]);
  return { video: read ?? known ?? read, failed: down && !known, stale: down && !!known };
}
