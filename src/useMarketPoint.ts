import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '@/types';
import { CHERON_CHANNEL, fetchFeed, marketPointVideo } from '@/feeds';
import { readTranscript, type Mention, type OwnName } from '@/textTitles';
import { useLocalStorage } from '@/useLocalStorage';
import { useStudied } from '@/useVideoTitles';
import type { VideoSummary } from '@/useSummaries';
import type { VideoTitle } from '@/videoTitles';

/** Titles found in the transcripts the user pasted, by video (names and minutes only: the words are not kept). */
const KEY = 'noobtrack-transcriptions';

/** Nicolas Chéron's latest « Point de marché ». His table of contents names no title: they come from a pasted transcript. */
export function useMarketPoint(state: AppState, own: OwnName[], summaries: VideoSummary[]) {
  const [video, setVideo] = useState<ReturnType<typeof marketPointVideo> | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useLocalStorage<Record<string, Mention[]>>(KEY, {});
  useEffect(() => {
    let live = true;
    fetchFeed(CHERON_CHANNEL.url).then((i) => { if (live) setVideo(marketPointVideo(i)); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  const id = video?.videoId ?? '';
  const mentions = saved[id];
  const written = summaries.find((s) => s.id === id)?.titles;
  const read: VideoTitle[] = useMemo(() => (mentions ?? written ?? []).map((m) => ({ label: m.label, symbol: m.symbol, at: m.at ?? 0, time: m.time ?? '' })), [mentions, written]);
  const studied = useStudied(state, read);
  /** Number of titles found (0: nothing is kept). */
  const paste = (text: string) => {
    const found = readTranscript(text, own, video?.chapters);
    if (id && found.length) setSaved((s) => Object.fromEntries([[id, found] as const, ...Object.entries(s).filter(([k]) => k !== id)].slice(0, 12)));
    return found.length;
  };
  const forget = () => setSaved((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== id)));
  return { video, failed, pasted: !!mentions, paste, forget, ...studied };
}
