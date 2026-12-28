import { store } from '@/store';
import { useEffect, useMemo, useState } from 'react';
import { useRetry } from '@/useRetry';
import bundled from '../agenda.json';
import type { AppState } from '@/types';
import { buildAgenda, followedOf, isoOf, validOfficial, type Official, type ResultDate } from '@/agenda';
import { useMine } from '@/useMine';
import { useLocalStorage } from '@/useLocalStorage';
import { WATCH_KEY, type WatchItem } from '@/watchlist';

const KEY = 'noobtrack-agenda';
const KEEP = 12 * 3600 * 1000;
interface Kept { at: number; tickers: string; results: ResultDate[]; official: unknown }
const kept = (): Kept | null => { try { const k = JSON.parse(store.getItem(KEY) ?? 'null') as Kept | null; return k && Array.isArray(k.results) ? k : null; } catch { return null; } };
const DELIVERED = validOfficial(bundled) as Official;
/** The most recent of the delivered dates and those read on GitHub. */
const newest = (read: unknown): Official => { const o = validOfficial(read); return o && o.updated >= DELIVERED.updated ? o : DELIVERED; };

/** Read twice a day; the last dates read stay when the source does not answer. */
export function useAgenda(state: AppState) {
  const mine = useMine(state);
  const [watch] = useLocalStorage<WatchItem[]>(WATCH_KEY, []);
  const followed = useMemo(() => {
    const line = new Map(state.holdings.filter((h) => h.ticker).map((h) => [h.ticker.toUpperCase(), h]));
    const funds = new Set(watch.filter((w) => w.symbol && w.type && w.type !== 'Action').map((w) => w.symbol.toUpperCase()));
    return followedOf([
      ...[...mine.held].filter(([t]) => line.get(t)?.type === 'Action').map(([ticker, name]) => ({ ticker, name, sector: line.get(ticker)?.sector, tie: 'mine' as const })),
      ...[...mine.followed].filter(([t]) => !funds.has(t) && !mine.held.has(t)).map(([ticker, name]) => ({ ticker, name, tie: 'watch' as const })),
    ]);
  }, [state.holdings, mine, watch]);
  const tickers = followed.map((c) => c.ticker).sort().join(',');
  const [read, setRead] = useState<Kept | null>(kept);
  const [failed, setFailed] = useState(false), again = useRetry();
  useEffect(() => {
    const old = kept();
    if (old && old.tickers === tickers && Date.now() - old.at < KEEP) { setRead(old); setFailed(false); return; }
    let live = true;
    setFailed(false);
    fetch('/api/agenda', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers: tickers.split(',') }) }).then((r) => r.json())
      .then((j: { results?: ResultDate[] | null; official?: unknown }) => {
        if (!live) return;
        setFailed(!j.results);
        const next: Kept = { at: j.results ? Date.now() : old?.at ?? 0, tickers: j.results ? tickers : old?.tickers ?? '', results: j.results ?? old?.results ?? [], official: j.official ?? old?.official ?? null };
        setRead(next);
        if (j.results) try { store.setItem(KEY, JSON.stringify(next)); } catch { /* storage full: read again next time */ }
      }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [tickers, again]);
  const today = isoOf(new Date());
  // Results known only once Yahoo has been read at least once (at = 0: only the official dates came).
  const results = read && read.at > 0 ? read.results : null;
  const agenda = useMemo(() => buildAgenda(newest(read?.official), results, followed, today), [read, results, followed, today]);
  return { ...agenda, today, failed, readAt: results ? read!.at : null };
}
