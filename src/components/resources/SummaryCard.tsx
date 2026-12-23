import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { feedDate } from '@/feeds';
import type { SummaryPoint, VideoSummary } from '@/useSummaries';

const ROW = 'flex w-full gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-bg-hover/60';

/** The points of a summary by theme. A click goes to the minute: in the page's player, else on YouTube. */
function Points({ summary, at, onPlay }: { summary: VideoSummary; at?: number; onPlay?: (p: SummaryPoint) => void }) {
  const themes = [...new Set(summary.points.map((p) => p.theme))];
  return (
    <div className="gap-x-6 md:columns-2">
      {themes.map((t) => (
        <div key={t} className="mb-4 break-inside-avoid"><h3 className="mb-1 px-2 text-[12.5px] font-semibold text-brand">{t}</h3>
          <ul>{summary.points.filter((p) => p.theme === t).map((p) => {
            const body = <><span className="num w-[52px] shrink-0 pt-px text-[12.5px] font-semibold text-brand">{p.time}</span><span className="min-w-0 text-[13.5px] leading-snug text-ink"><b className="font-semibold">{p.name}.</b> {p.text}</span></>;
            return <li key={p.at}>{onPlay ? <button type="button" aria-pressed={p.at === at} onClick={() => onPlay(p)} className={`${ROW} ${p.at === at ? 'bg-bg-hover' : ''}`}>{body}</button>
              : <a href={`https://www.youtube.com/watch?v=${summary.id}&t=${p.at}s`} target="_blank" rel="noreferrer" className={ROW}>{body}</a>}</li>;
          })}</ul></div>
      ))}
    </div>
  );
}

/** « Ce qu’il dit du marché »: the summary of the video, then the ones before, folded. */
export default function SummaryCard({ summary, before, at, onPlay }: { summary?: VideoSummary; before: VideoSummary[]; at?: number; onPlay: (p: SummaryPoint) => void }) {
  if (!summary && !before.length) return null;
  return (
    <section aria-label="Ce qu’il dit du marché" className={`${DASH_FRAME} px-5 py-4`}>
      <h2 className="text-[15.5px] font-semibold text-ink">Ce qu’il dit du marché</h2>
      {summary ? <><p className="mb-3 mt-1 text-[14px] leading-relaxed text-ink">{summary.short}</p><Points summary={summary} at={at} onPlay={onPlay} /></>
        : <p className="mt-1 text-[13px] text-ink-muted">Le résumé de cette vidéo n’est pas encore écrit.</p>}
      {before.map((s) => (
        <details key={s.id} className="mt-3 border-t border-line pt-3">
          <summary className="cursor-pointer text-[13.5px] font-semibold text-brand">Vidéo du {feedDate(s.date)} : {s.title}</summary>
          <p className="mb-3 mt-2 text-[14px] leading-relaxed text-ink">{s.short}</p><Points summary={s} />
        </details>
      ))}
      <p className="mt-3 border-t border-line pt-2.5 text-[12px] text-ink-muted">Résumé écrit par Claude à partir des sous-titres automatiques de la vidéo. Ce sont les avis de l’auteur, ses chiffres ne sont pas vérifiés.</p>
    </section>
  );
}
