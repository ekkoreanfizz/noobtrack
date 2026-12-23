import { useEffect, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { chapterLabel, CHERON_CHANNEL, feedDate, fetchFeed, isRecent, marketPointVideo } from '@/feeds';
import { markSeen, useSeen } from '@/useSeen';

/** « Le point de marché du mardi » (Nicolas Chéron): its parts, each one played here at its minute. */
export default function TuesdayPoint() {
  const [video, setVideo] = useState<ReturnType<typeof marketPointVideo> | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const seen = useSeen();
  useEffect(() => {
    let live = true;
    fetchFeed(CHERON_CHANNEL.url).then((i) => { if (live) setVideo(marketPointVideo(i)); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  return (
    <section aria-label="Le point de marché du mardi" className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <h2 className="text-[15px] font-semibold text-ink">Le point de marché du mardi{video && isRecent(video.date) && !seen(video.link) ? <span className="ml-2 rounded-full bg-gain/15 px-2 py-px text-xs font-semibold text-gain">nouvelle</span> : null}</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">{CHERON_CHANNEL.name} · {video ? feedDate(video.date) : 'en direct un mardi sur deux'}</p>
      {failed && <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">La chaîne n’a pas pu être lue (connexion ou YouTube indisponible). Réessaie plus tard.</p>}
      {!failed && video === undefined && <p className="mt-3 text-[13px] text-ink-muted">Lecture de la dernière vidéo…</p>}
      {video === null && <p className="mt-3 text-[13px] text-ink-muted">Aucun « Point de marché » parmi les dernières vidéos publiées.</p>}
      {video && (
        <>
          <p className="mt-2.5 text-[14.5px] font-semibold text-ink">{video.title}</p>
          {at !== null && <iframe key={at} className="mt-2.5 aspect-video w-full rounded-xl border-[1.5px] border-line bg-black" title="Le point de marché du mardi" referrerPolicy="strict-origin-when-cross-origin"
            src={`https://www.youtube-nocookie.com/embed/${video.videoId}?start=${at}&autoplay=1&rel=0`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />}
          <ul className="mt-2.5 flex flex-col gap-1.5">
            {video.chapters.map((c) => (
              <li key={c.at}>
                <button type="button" onClick={() => { markSeen(video.link); setAt(c.at); }} title={`Lire la vidéo ici, à ${c.time}`} className={`flex w-full items-center gap-3 rounded-xl border-[1.5px] px-3 py-2 text-left text-[13px] hover:bg-bg-hover ${at === c.at ? 'border-brand bg-bg-hover' : 'border-line'}`}>
                  <Play size={12} className="shrink-0 text-brand" fill="currentColor" /><span className="num w-14 shrink-0 font-semibold text-brand">{c.time}</span><span className="min-w-0 text-ink">{chapterLabel(c.title)}</span>
                </button>
              </li>
            ))}
          </ul>
          <a href={video.link} target="_blank" rel="noreferrer" onClick={() => markSeen(video.link)} className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">Vidéo entière sur YouTube <ExternalLink size={12} /></a>
        </>
      )}
    </section>
  );
}
