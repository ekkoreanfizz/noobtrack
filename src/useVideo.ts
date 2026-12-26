import { useMemo } from 'react';
import type { AppState } from '@/types';
import { CHERON, PODCAST } from '@/follows';
import { readTranscript, type Mention, type OwnName } from '@/textTitles';
import { useLocalStorage } from '@/useLocalStorage';
import type { Release } from '@/useReleases';
import type { VideoSummary } from '@/useSummaries';
import { useStudied } from '@/useVideoTitles';
import { titlesOf, type VideoTitle } from '@/videoTitles';

/** Titles found in the transcripts the user pasted, by video (names and minutes only: the words are not kept). */
const KEY = 'noobtrack-transcriptions';
export type Pasted = Record<string, Mention[]>;
export const usePasted = () => useLocalStorage<Pasted>(KEY, {});

/** Titles a video goes through: from a pasted transcript, its written summary, or (Le Podcast de la Bourse) its table of contents. */
export function titlesIn(video: Release, summaries: VideoSummary[], pasted: Pasted): VideoTitle[] {
  const written = summaries.find((s) => s.id === video.videoId)?.titles;
  const list = pasted[video.videoId ?? ''] ?? written;
  // Known by its summary only (YouTube down), its parts are those of the summary; else the table of contents says more.
  if (video.channel.id === PODCAST.id && video.chapters.length >= 8 && written?.length !== video.chapters.length) return titlesOf(video.chapters);
  return (list ?? []).map((m) => ({ label: m.label, symbol: m.symbol, at: m.at ?? 0, time: m.time ?? '' }));
}

/** Nicolas Chéron's « Point de marché »: its table of contents names no title. */
export const isMarketPoint = (v: Release) => v.channel.id === CHERON.id && /^point de march/i.test(v.title);
/** Videos that Claude sums up, a few days after they come out at most. */
export const isSummed = (v: Release) => isMarketPoint(v) || (v.channel.id === PODCAST.id && v.chapters.length >= 8);

/** The video opened, with its titles and their prices. */
export function useVideo(state: AppState, video: Release, own: OwnName[], summaries: VideoSummary[], [saved, setSaved]: ReturnType<typeof usePasted>) {
  const id = video.videoId ?? '';
  const read = useMemo(() => titlesIn(video, summaries, saved), [video, summaries, saved]);
  /** Number of titles found (0: nothing is kept). */
  const paste = (text: string) => {
    const found = readTranscript(text, own, video.chapters);
    if (id && found.length) setSaved((s) => Object.fromEntries([[id, found] as const, ...Object.entries(s).filter(([k]) => k !== id)].slice(0, 12)));
    return found.length;
  };
  const forget = () => setSaved((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== id)));
  return { pasted: !!saved[id], paste, forget, ...useStudied(state, read) };
}
