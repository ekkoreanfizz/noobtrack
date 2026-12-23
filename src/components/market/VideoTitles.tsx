import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { AppState } from '@/types';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import VideoTitleCard from '@/components/market/VideoTitleCard';
import VideoTitleModal from '@/components/market/VideoTitleModal';
import { chapterLabel, feedDate, FRIDAY_CHANNEL, isRecent } from '@/feeds';
import { markSeen, useSeen } from '@/useSeen';
import { useVideoTitles } from '@/useVideoTitles';

const SHOWN = 24;

/** « La vidéo du vendredi » in « Ressources »: every title studied in it, then its other chapters. */
export default function VideoTitles({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const { video, failed, titles, reading } = useVideoTitles(state);
  const [open, setOpen] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const seen = useSeen();
  const times = new Set(titles.map((t) => t.at));
  const others = video?.chapters.filter((c) => !times.has(c.at)) ?? [];
  const order = [...titles].sort((a, b) => Number(b.mine) - Number(a.mine));
  const shown = all ? order : order.slice(0, SHOWN);
  return (
    <section aria-label="La vidéo du vendredi" className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">La vidéo du vendredi{video && isRecent(video.date) && !seen(video.link) ? <span className="ml-2 rounded-full bg-gain/15 px-2 py-px text-xs font-semibold text-gain">nouvelle</span> : null}</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">{FRIDAY_CHANNEL.name}{video ? ` · ${feedDate(video.date)}` : ''}</p>
        </div>
        {video && <a href={video.link} target="_blank" rel="noreferrer" onClick={() => markSeen(video.link)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">Voir sur YouTube <ExternalLink size={12} /></a>}
      </div>
      {failed && <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">La chaîne n’a pas pu être lue (connexion ou YouTube indisponible). Réessaie plus tard.</p>}
      {!failed && video === undefined && <p className="mt-3 text-[13px] text-ink-muted">Lecture de la dernière vidéo…</p>}
      {video === null && <p className="mt-3 text-[13px] text-ink-muted">Aucune vidéo avec sommaire parmi les dernières publiées.</p>}
      {video && (
        <>
          <p className="mt-2 text-[14.5px] font-semibold text-ink">{video.title}</p>
          {titles.length > 0 ? (
            <>
              <p className="mt-2.5 text-[13px] text-ink-muted"><b className="font-semibold text-ink">{titles.length} titres analysés</b> · clique sur un titre pour voir la vidéo au bon moment, à côté de son graphique. Courbes sur 1 an, pourcentages depuis lundi.</p>
              <div className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr))]">
                {shown.map((t) => <VideoTitleCard key={t.symbol ?? t.label} t={t} reading={reading} onOpen={() => { markSeen(video.link); setOpen(order.indexOf(t)); }} />)}
              </div>
              {order.length > SHOWN && <button type="button" onClick={() => setAll(!all)} className="mt-2.5 text-[12.5px] font-semibold text-brand hover:underline">{all ? 'Moins de titres' : `Voir les ${order.length - SHOWN} autres titres`}</button>}
            </>
          ) : <p className="mt-2.5 text-[13px] text-ink-muted">Son sommaire ne cite aucun titre cette fois.</p>}
          {others.length > 0 && (
            <div className="mt-3.5 border-t border-line pt-3">
              <div className="text-xs text-ink-muted">Les autres parties</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {others.map((c) => <a key={c.at} href={`https://www.youtube.com/watch?v=${video.videoId}&t=${c.at}s`} target="_blank" rel="noreferrer" title="Ouvrir la vidéo à ce moment" className="rounded-full bg-bg-hover px-2.5 py-0.5 text-[12.5px] text-ink hover:underline"><span className="num font-semibold text-brand">{c.time}</span> {chapterLabel(c.title)}</a>)}
              </div>
            </div>
          )}
          <p className="mt-2.5 text-[11.5px] text-ink-faint">Titres lus dans le sommaire écrit par l’auteur sous sa vidéo. Cours Yahoo Finance.</p>
        </>
      )}
      {video?.videoId && open !== null && order[open] && <VideoTitleModal videoId={video.videoId} titles={order} index={open} onIndex={setOpen} state={state} set={set} onClose={() => setOpen(null)} />}
    </section>
  );
}
