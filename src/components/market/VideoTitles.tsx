import { useMemo, useState } from 'react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import VideoTitleCard from '@/components/market/VideoTitleCard';
import { chapterLabel } from '@/feeds';
import { useSeen } from '@/useSeen';
import { seenKey, type FridayVideoItem, type StudiedTitle } from '@/useVideoTitles';
import { WATCH_KEY, type WatchItem } from '@/watchlist';
import { useLocalStorage } from '@/useLocalStorage';

const SHOWN = 24;
type Filter = 'tous' | 'avoir' | 'lignes' | 'suivis';
const pill = (on: boolean) => `rounded-full border-[1.5px] px-3 py-1 text-[12.5px] ${on ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line bg-bg-card font-medium text-ink hover:bg-bg-hover'}`;

/** Every title studied in the Friday video, with a filter (not seen yet, the user's lines, the watchlist), then its other chapters. */
export default function VideoTitles({ video, titles, reading, onOpen }: { video: FridayVideoItem; titles: StudiedTitle[]; reading: boolean; onOpen: (t: StudiedTitle) => void }) {
  const [filter, setFilter] = useState<Filter>('tous');
  const [all, setAll] = useState(false);
  const seen = useSeen();
  const [watch] = useLocalStorage<WatchItem[]>(WATCH_KEY, []);
  const followed = useMemo(() => new Set(watch.map((w) => w.symbol)), [watch]);
  const times = new Set(titles.map((t) => t.at));
  const others = video.chapters.filter((c) => !times.has(c.at));
  const groups: { id: Filter; label: string; list: StudiedTitle[] }[] = [
    { id: 'tous', label: 'Tous', list: titles },
    { id: 'avoir', label: 'Pas encore vus', list: titles.filter((t) => !seen(seenKey(video, t))) },
    { id: 'lignes', label: 'Dans tes lignes', list: titles.filter((t) => t.mine) },
    { id: 'suivis', label: 'Dans ta watchlist', list: titles.filter((t) => t.symbol && followed.has(t.symbol)) },
  ];
  const list = groups.find((g) => g.id === filter)!.list;
  const shown = all ? list : list.slice(0, SHOWN);
  return (
    <section aria-label="Les titres analysés" className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Les titres analysés</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">Clique sur un titre : la vidéo s’ouvre au bon moment, à côté de son graphique. Courbes sur 1 an.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {groups.filter((g) => g.id === 'tous' || g.id === filter || g.list.length > 0).map((g) => (
            <button key={g.id} type="button" aria-pressed={filter === g.id} onClick={() => setFilter(g.id)} className={pill(filter === g.id)}>{g.label} <span className="num opacity-70">{g.list.length}</span></button>
          ))}
        </div>
      </div>
      {!titles.length ? <p className="mt-3 text-[13px] text-ink-muted">Son sommaire ne cite aucun titre cette fois.</p>
        : !list.length ? <p className="mt-3 text-[13px] text-ink-muted">{filter === 'avoir' ? 'Tu as vu tous les titres de cette vidéo.' : 'Aucun titre ici.'}</p> : (
          <div className="mt-3.5 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr))]">
            {shown.map((t) => <VideoTitleCard key={t.symbol ?? t.label} t={t} reading={reading} seen={seen(seenKey(video, t))} followed={!!t.symbol && followed.has(t.symbol)} onOpen={() => onOpen(t)} />)}
          </div>
        )}
      {list.length > SHOWN && <button type="button" onClick={() => setAll(!all)} className="mt-2.5 text-[12.5px] font-semibold text-brand hover:underline">{all ? 'Moins de titres' : `Voir les ${list.length - SHOWN} autres titres`}</button>}
      {others.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
          <span className="mr-1 text-[12.5px] text-ink-muted">Le reste de la vidéo</span>
          {others.map((c) => <a key={c.at} href={`https://www.youtube.com/watch?v=${video.videoId}&t=${c.at}s`} target="_blank" rel="noreferrer" title="Ouvrir sur YouTube à ce moment" className="rounded-full bg-bg-hover px-2.5 py-0.5 text-[12.5px] text-ink hover:underline"><span className="num font-semibold text-brand">{c.time}</span> {chapterLabel(c.title)}</a>)}
        </div>
      )}
    </section>
  );
}
