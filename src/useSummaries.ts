import { useEffect, useState } from 'react';
import bundled from '../resumes.json';

/** One thing said in a video, told in a sentence, with its minute. `symbol`: the chart that goes with it. */
export interface SummaryPoint { theme: string; time: string; at: number; name: string; text: string; symbol?: string }
/** The written summary of a video (from its transcript). `titles`: what is said of each title it goes through (also its list, when its table of contents names none). */
export interface VideoSummary { id: string; date: string; channel: string; title: string; short: string; points: SummaryPoint[]; titles?: { time: string; at: number; label: string; symbol: string; text?: string }[] }

const valid = (v: VideoSummary) => !!v && /^[\w-]{11}$/.test(v.id) && typeof v.short === 'string' && Array.isArray(v.points);

/** Those delivered with the app, then the ones written since. */
export function useSummaries(): VideoSummary[] {
  const [list, setList] = useState<VideoSummary[]>(bundled);
  useEffect(() => {
    let live = true;
    fetch('/api/resumes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((r) => r.json()).then((j: { videos?: VideoSummary[] }) => {
      const read = (j.videos ?? []).filter(valid);
      if (live && read.length) setList([...new Map([...bundled, ...read].map((v) => [v.id, v])).values()].sort((a, b) => b.date.localeCompare(a.date)));
    }).catch(() => { /* the delivered ones stay */ });
    return () => { live = false; };
  }, []);
  return list;
}
