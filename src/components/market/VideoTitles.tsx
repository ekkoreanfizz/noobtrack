import { useState } from 'react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import VideoTitleCard from '@/components/market/VideoTitleCard';
import { chapterLabel } from '@/feeds';
import { useSeen } from '@/useSeen';
import type { Tie } from '@/useMine';
import { seenKey, type FridayVideoItem, type StudiedTitle } from '@/useVideoTitles';

const SHOWN = 24;
type Filter = 'tous' | 'avoir' | 'toi';
const pill = (on: boolean) => `rounded-full border-[1.5px] px-3 py-1 text-[12.5px] ${on ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line bg-bg-card font-medium text-ink hover:bg-bg-hover'}`;
const rank = (t: Tie) => (t === 'mine' ? 0 : t === 'watch' ? 1 : 2);

/** Every title of a video: the user's own first, then the followed ones, then the others in the order of the video. */
export default function VideoTitles({ video, titles, reading, tie, heading = 'Les titres analysés', note, onOpen }: {
  video: FridayVideoItem; titles: StudiedTitle[]; reading: boolean; tie: (symbol: string | null) => Tie; heading?: string; note?: string; onOpen: (t: StudiedTitle) => void;
}) {
  const [filter, setFilter] = useState<Filter>('tous');
  const [all, setAll] = useState(false);
  const seen = useSeen();
  const times = new Set(titles.map((t) => t.at));
  const others = video.chapters.filter((c) => !times.has(c.at));
  const sorted = [...titles].sort((a, b) => rank(tie(a.symbol)) - rank(tie(b.symbol)) || a.at - b.at);
  const groups: { id: Filter; label: string; list: StudiedTitle[] }[] = [
    { id: 'tous', label: 'Tous', list: sorted },
    { id: 'toi', label: 'À toi ou suivis', list: sorted.filter((t) => tie(t.symbol)) },
    { id: 'avoir', label: 'Pas encore vus', list: sorted.filter((t) => !seen(seenKey(video, t))) },
  ];
  const list = groups.find((g) => g.id === filter)!.list;
  const shown = all ? list : list.slice(0, SHOWN);
  return (
    <section aria-label={heading} className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">{heading}</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">{note ?? 'Clique sur un titre : la vidéo s’ouvre au bon moment, à côté de son graphique. Courbes sur 1 an.'}</p>
        </div>
        {titles.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {groups.filter((g) => g.id === 'tous' || g.id === filter || g.list.length > 0).map((g) => (
              <button key={g.id} type="button" aria-pressed={filter === g.id} onClick={() => setFilter(g.id)} className={pill(filter === g.id)}>{g.label} <span className="num opacity-70">{g.list.length}</span></button>
            ))}
          </div>
        )}
      </div>
      {!titles.length ? <p className="mt-3 text-[13px] text-ink-muted">Son sommaire ne cite aucun titre cette fois.</p>
        : !list.length ? <p className="mt-3 text-[13px] text-ink-muted">{filter === 'avoir' ? 'Tu as vu tous les titres de cette vidéo.' : 'Aucun titre ici.'}</p> : (
          <div className="mt-3.5 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr))]">
            {shown.map((t) => <VideoTitleCard key={t.symbol ?? t.label} t={t} reading={reading} seen={seen(seenKey(video, t))} tie={tie(t.symbol)} onOpen={() => onOpen(t)} />)}
          </div>
        )}
      {list.length > SHOWN && <button type="button" onClick={() => setAll(!all)} className="mt-2.5 text-[12.5px] font-semibold text-brand hover:underline">{all ? 'Moins de titres' : `Voir les ${list.length - SHOWN} autres titres`}</button>}
      {others.length > 0 && heading === 'Les titres analysés' && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
          <span className="mr-1 text-[12.5px] text-ink-muted">Le reste de la vidéo</span>
          {others.map((c) => <a key={c.at} href={`https://www.youtube.com/watch?v=${video.videoId}&t=${c.at}s`} target="_blank" rel="noreferrer" title="Ouvrir sur YouTube à ce moment" className="rounded-full bg-bg-hover px-2.5 py-0.5 text-[12.5px] text-ink hover:underline"><span className="num font-semibold text-brand">{c.time}</span> {chapterLabel(c.title)}</a>)}
        </div>
      )}
    </section>
  );
}
