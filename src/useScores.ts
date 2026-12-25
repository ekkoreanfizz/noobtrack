import { useEffect, useState } from 'react';
import { parseDayNews, parseScores, type DayNews, type Scores } from '@/scores';

/** Read again after an hour: the files change once a day. Shared by every card that shows them. */
const FRESH = 3600 * 1000;
export type Read<T> = { data: T | null; failed: boolean; retry: () => void };

function reader<T>(url: string, parse: (j: unknown) => T | null) {
  let kept: { at: number; data: T } | null = null;
  let pending: Promise<T> | null = null;
  const load = () => {
    if (kept && Date.now() - kept.at < FRESH) return Promise.resolve(kept.data);
    pending ??= fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((r) => r.json()).then((j: unknown) => {
      const data = parse(j);
      if (!data) throw new Error('unreadable');
      kept = { at: Date.now(), data };
      return data;
    }).finally(() => { pending = null; });
    return pending;
  };
  return function useRead(): Read<T> {
    const [data, setData] = useState<T | null>(kept?.data ?? null);
    const [failed, setFailed] = useState(false);
    const [turn, setTurn] = useState(0);
    useEffect(() => {
      let live = true;
      load().then((d) => { if (live) { setData(d); setFailed(false); } }).catch(() => { if (live) setFailed(true); });
      return () => { live = false; };
    }, [turn]);
    return { data, failed, retry: () => { setFailed(false); setTurn((n) => n + 1); } };
  };
}

export const useScores = reader<Scores>('/api/scores', parseScores);
export const useDayNews = reader<DayNews>('/api/actualite', parseDayNews);
