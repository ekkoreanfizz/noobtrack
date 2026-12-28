import Loading from '@/components/Loading';
import Retry from '@/components/Retry';
import { useState } from 'react';
import type { AppState } from '@/types';
import type { TabId } from '@/components/Sidebar';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import VideoTitleModal, { fridayPlace } from '@/components/market/VideoTitleModal';
import { feedDate } from '@/feeds';
import { TIE_FRAME, TieBadge, TIE_WORDS } from '@/components/resources/Tie';
import { useMine } from '@/useMine';
import { useSummaries } from '@/useSummaries';
import { useVideoTitles } from '@/useVideoTitles';

/** In « Marché de la semaine »: the titles studied in the Friday video; a click opens the video at its minute, next to its chart. */
export default function VideoWeek({ state, set, go }: { state: AppState; set: (fn: (p: AppState) => AppState) => void; go?: (t: TabId) => void }) {
  const { video, failed, titles } = useVideoTitles(state, useSummaries());
  const { tie } = useMine(state);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section aria-label="Les titres de la vidéo du vendredi" className={`${DASH_FRAME} px-6 py-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Les titres de la vidéo du vendredi</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">{video ? `${feedDate(video.date)} · ` : ''}clique sur un titre pour voir son analyse et son graphique</p>
        </div>
        {go && <button type="button" onClick={() => go('resources')} className="text-[13px] font-medium text-brand hover:underline">Tout voir dans Ressources ›</button>}
      </div>
      {failed ? <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">La chaîne n’a pas pu être lue (connexion ou YouTube indisponible). <Retry /></p>
        : video === undefined ? <Loading text="Lecture de la dernière vidéo…" className="mt-3" />
        : !titles.length ? <p className="mt-3 text-[13px] text-ink-muted">Aucun titre dans le sommaire de la dernière vidéo.</p> : (
          <div className="mt-3 flex flex-wrap gap-2">
            {titles.map((t, i) => {
              const k = tie(t.symbol);
              return (
                <button key={t.symbol ?? t.label} type="button" onClick={() => setOpen(i)} title={`${t.name} : ouvrir la vidéo à ${t.time}, à côté de son graphique${k ? ` (${TIE_WORDS[k].toLowerCase()})` : ''}`}
                  className={`inline-flex items-center gap-2 rounded-full border-[1.5px] bg-bg-card px-3 py-1 text-[13px] text-ink hover:bg-bg-hover ${k ? `font-semibold ${TIE_FRAME[k]}` : 'border-line font-medium'}`}>{t.name}{k && <TieBadge tie={k} short />}</button>
              );
            })}
          </div>
        )}
      {video && open !== null && titles[open] && <VideoTitleModal titles={titles} places={(t) => [fridayPlace(video, t)]} index={open} onIndex={setOpen} state={state} set={set} onClose={() => setOpen(null)} />}
    </section>
  );
}
