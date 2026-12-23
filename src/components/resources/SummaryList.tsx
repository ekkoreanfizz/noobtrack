import { Play } from 'lucide-react';
import { feedDate } from '@/feeds';
import type { SummaryPoint, VideoSummary } from '@/useSummaries';

const ROW = 'flex w-full gap-2.5 px-4 py-2 text-left';

/** The points of a summary by theme. A click goes to the minute: in the page's player, else on YouTube. */
function Points({ summary, at, onPlay }: { summary: VideoSummary; at?: number; onPlay?: (p: SummaryPoint) => void }) {
  return [...new Set(summary.points.map((p) => p.theme))].map((t) => (
    <div key={t}><h3 className="px-4 pb-0.5 pt-2.5 text-[12px] font-semibold text-brand">{t}</h3>
      <ul>{summary.points.filter((p) => p.theme === t).map((p) => {
        const on = p.at === at;
        const body = <><span className="min-w-0 flex-1 text-[13px] leading-snug text-ink-muted"><b className="font-semibold text-ink">{on && <Play size={11} className="mr-1.5 inline text-brand" fill="currentColor" />}{p.name}.</b> {p.text}</span><span className="num shrink-0 pt-px text-[12.5px] text-ink-muted">{p.time}</span></>;
        return <li key={p.at}>{onPlay ? <button type="button" aria-pressed={on} onClick={() => onPlay(p)} className={`${ROW} ${on ? 'bg-bg-hover' : 'hover:bg-bg-hover/50'}`}>{body}</button>
          : <a href={`https://www.youtube.com/watch?v=${summary.id}&t=${p.at}s`} target="_blank" rel="noreferrer" className={`${ROW} hover:bg-bg-hover/50`}>{body}</a>}</li>;
      })}</ul></div>
  ));
}

/** « Le marché en résumé », first in the column beside the video: what is said of the economy and the indices, then the videos before, folded. */
export default function SummaryList({ summary, before, at, onPlay }: { summary?: VideoSummary; before: VideoSummary[]; at?: number; onPlay: (p: SummaryPoint) => void }) {
  return (
    <section aria-label="Le marché en résumé" className="pb-3">
      {summary ? <><p className="px-4 pt-3 text-[13.5px] font-medium leading-snug text-ink">{summary.short}</p><Points summary={summary} at={at} onPlay={onPlay} /></>
        : <p className="px-4 pt-3 text-[13px] text-ink-muted">Le résumé de cette vidéo n’est pas encore écrit.</p>}
      {before.map((s) => (
        <details key={s.id} className="mx-4 mt-3 rounded-xl border border-line py-2">
          <summary className="cursor-pointer px-3 text-[13px] font-semibold text-brand">Résumé du {feedDate(s.date)}</summary>
          <p className="px-4 pt-2 text-[13px] leading-snug text-ink">{s.short}</p><Points summary={s} />
        </details>
      ))}
      <p className="px-4 pt-3 text-[11.5px] leading-snug text-ink-faint">Écrit par Claude d’après les sous-titres automatiques. Ce sont les avis de l’auteur, ses chiffres ne sont pas vérifiés.</p>
    </section>
  );
}
