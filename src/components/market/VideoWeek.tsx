import type { AppState } from '@/types';
import type { TabId } from '@/components/Sidebar';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { feedDate } from '@/feeds';
import { useVideoTitles } from '@/useVideoTitles';
import { fr } from '@/format';

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0%`;

/** In « Marché de la semaine »: the titles studied in the Friday video and their week, in short. The video is in « Ressources ». */
export default function VideoWeek({ state, go }: { state: AppState; go?: (t: TabId) => void }) {
  const { video, failed, titles } = useVideoTitles(state);
  const list = [...titles].sort((a, b) => Number(b.mine) - Number(a.mine) || (b.week ?? -999) - (a.week ?? -999));
  return (
    <section aria-label="Les titres de la vidéo du vendredi" className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Les titres de la vidéo du vendredi</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">{video ? `${feedDate(video.date)} · ce qu’ils ont fait depuis lundi` : 'Ce qu’ils ont fait depuis lundi'}</p>
        </div>
        {go && <button type="button" onClick={() => go('resources')} className="text-[13px] font-semibold text-brand hover:underline">Voir les graphiques et la vidéo ›</button>}
      </div>
      {failed ? <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">La chaîne n’a pas pu être lue (connexion ou YouTube indisponible). Réessaie plus tard.</p>
        : video === undefined ? <p className="mt-3 text-[13px] text-ink-muted">Lecture de la dernière vidéo…</p>
        : !list.length ? <p className="mt-3 text-[13px] text-ink-muted">Aucun titre dans le sommaire de la dernière vidéo.</p> : (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {list.map((t) => (
              <span key={t.symbol ?? t.label} className={`rounded-full border-[1.5px] px-2.5 py-0.5 text-[12.5px] text-ink ${t.mine ? 'border-accent-amber/50 bg-warn-bg' : 'border-line bg-bg-card'}`} title={t.mine ? 'Dans tes lignes' : undefined}>
                {t.name}{t.week !== null && <span className={`num ml-1.5 font-semibold ${t.week >= 0 ? 'text-gain' : 'text-accent-red'}`}>{pct(t.week)}</span>}
              </span>
            ))}
          </div>
        )}
    </section>
  );
}
