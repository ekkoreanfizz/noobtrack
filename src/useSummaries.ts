import { useEffect, useState } from 'react';
import bundled from '../resumes.json';

/** One thing said in a video, told in a sentence, with its minute. `symbol`: the chart that goes with it. */
export interface SummaryPoint { theme: string; time: string; at: number; name: string; text: string; symbol?: string }
/** The written summary of a video (from its transcript). `titles`: what is said of each title it goes through (also its list, when its table of contents names none). */
export interface VideoSummary { id: string; date: string; channel: string; title: string; short: string; points: SummaryPoint[]; titles?: { time: string; at: number; label: string; symbol: string; text?: string; /** The index a fund or a chart follows: said of every fund on that index. */ index?: string }[] }

const valid = (v: VideoSummary) => !!v && /^[\w-]{11}$/.test(v.id) && typeof v.short === 'string' && Array.isArray(v.points);

const KEPT = 30 * 60 * 1000;
let asked: { at: number; p: Promise<VideoSummary[]> } | null = null;
/** Read once for all the pages, again after half an hour or a failure. */
function read(): Promise<VideoSummary[]> {
  if (asked && Date.now() - asked.at < KEPT) return asked.p;
  const p = fetch('/api/resumes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((r) => r.json()).then((j: { videos?: VideoSummary[] }) => {
    const list = (j.videos ?? []).filter(valid);
    if (!list.length) throw new Error('nothing read');
    return [...new Map([...bundled, ...list].map((v) => [v.id, v])).values()].sort((a, b) => b.date.localeCompare(a.date));
  });
  const mine = asked = { at: Date.now(), p };
  p.catch(() => { if (asked === mine) asked = null; });
  return p;
}

/** Those delivered with the app, then the ones written since. */
export function useSummaries(): VideoSummary[] {
  const [list, setList] = useState<VideoSummary[]>(bundled);
  useEffect(() => {
    let live = true;
    read().then((l) => { if (live) setList(l); }).catch(() => { /* the delivered ones stay */ });
    return () => { live = false; };
  }, []);
  return list;
}
