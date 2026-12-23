import type { ReactNode } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { feedDate } from '@/feeds';
import { markSeen, useSeen } from '@/useSeen';
import { seenKey, type FridayVideoItem, type StudiedTitle } from '@/useVideoTitles';

/** Top of a video: its title, how many of its titles were seen, and a button that goes on from there. */
export default function SourceHead({ label, author, video, failed, empty, titles, onOpen, children }: {
  label: string; author: string; video: FridayVideoItem | null | undefined; failed: boolean; empty: string; titles: StudiedTitle[]; onOpen: (t: StudiedTitle) => void; children?: ReactNode;
}) {
  const seen = useSeen();
  const done = video ? titles.filter((t) => seen(seenKey(video, t))).length : 0;
  const next = video ? titles.find((t) => !seen(seenKey(video, t))) ?? titles[0] : undefined;
  return (
    <section aria-label={label} className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <p className="text-[13px] text-ink-muted">{author}{video ? ` · ${feedDate(video.date)}` : ''}</p>
      {failed ? <p className="mt-2 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">La chaîne n’a pas pu être lue (connexion ou YouTube indisponible). Réessaie plus tard.</p>
        : video === undefined ? <p className="mt-2 text-[13px] text-ink-muted">Lecture de la dernière vidéo…</p>
        : video === null ? <p className="mt-2 text-[13px] text-ink-muted">{empty}</p> : (
          <div className="mt-1 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 lg:flex-nowrap">
            <div className="min-w-0 max-w-[680px] flex-1">
              <h2 className="font-display text-[20px] font-semibold leading-snug text-ink">{video.title}</h2>
              {titles.length > 0 && (
                <div className="mt-2 flex items-center gap-3">
                  <span className="h-1.5 w-44 overflow-hidden rounded-full bg-bg-hover" aria-hidden="true"><span className="block h-full rounded-full bg-gain" style={{ width: `${(done / titles.length) * 100}%` }} /></span>
                  <span className="num text-[13px] text-ink-muted">{done} titre{done > 1 ? 's' : ''} vu{done > 1 ? 's' : ''} sur {titles.length}</span>
                </div>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-4">
              <a href={video.link} target="_blank" rel="noreferrer" onClick={() => markSeen(video.link)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">Vidéo entière <ExternalLink size={12} /></a>
              {next && <button type="button" onClick={() => onOpen(next)} className="btn-primary inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px]">
                <Play size={14} fill="currentColor" />{done === 0 ? 'Passer les titres en revue' : done < titles.length ? `Reprendre à ${next.name}` : 'Tout revoir'}</button>}
            </div>
          </div>
        )}
      {children}
    </section>
  );
}
