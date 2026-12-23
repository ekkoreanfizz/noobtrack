import { ExternalLink, Play } from 'lucide-react';
import { BAND_CLASS } from '@/components/market/SessionBand';
import { feedDate, FRIDAY_CHANNEL, isRecent } from '@/feeds';
import { markSeen, useSeen } from '@/useSeen';
import { seenKey, type FridayVideoItem, type StudiedTitle } from '@/useVideoTitles';

const soft = 'text-[13px] text-[#e9dccd]';

/** Band of « Ressources »: the Friday video, how many of its titles were seen, and a button that goes on from there. */
export default function ResourcesBand({ video, failed, titles, onOpen }: { video: FridayVideoItem | null | undefined; failed: boolean; titles: StudiedTitle[]; onOpen: (t: StudiedTitle) => void }) {
  const seen = useSeen();
  const done = video ? titles.filter((t) => seen(seenKey(video, t))).length : 0;
  const next = video ? titles.find((t) => !seen(seenKey(video, t))) ?? titles[0] : undefined;
  return (
    <section aria-label="La vidéo du vendredi" className={BAND_CLASS}>
      <div className={soft}>La vidéo du vendredi · {FRIDAY_CHANNEL.name}{video ? ` · ${feedDate(video.date)}` : ''}
        {video && isRecent(video.date) && !seen(video.link) && done === 0 ? <span className="ml-2 rounded-full bg-[#dcf2e3] px-2 py-px text-xs font-semibold text-[#1f7a45]">nouvelle</span> : null}</div>
      {failed ? <p className="mt-2 text-[14px]">La chaîne n’a pas pu être lue (connexion ou YouTube indisponible). Réessaie plus tard.</p>
        : video === undefined ? <p className="mt-2 text-[14px]">Lecture de la dernière vidéo…</p>
        : video === null ? <p className="mt-2 text-[14px]">Aucune vidéo avec sommaire parmi les dernières publiées.</p> : (
          <div className="mt-1.5 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 lg:flex-nowrap">
            <div className="min-w-0 max-w-[680px] flex-1">
              <p className="font-display text-[24px] font-semibold leading-snug">{video.title}</p>
              {titles.length > 0 && (
                <div className="mt-3 flex items-center gap-3">
                  <span className="h-1.5 w-44 overflow-hidden rounded-full bg-white/20" aria-hidden="true"><span className="block h-full rounded-full bg-[#c9f0d6]" style={{ width: `${(done / titles.length) * 100}%` }} /></span>
                  <span className={`num ${soft}`}>{done} titre{done > 1 ? 's' : ''} vu{done > 1 ? 's' : ''} sur {titles.length}</span>
                </div>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-4">
              <a href={video.link} target="_blank" rel="noreferrer" onClick={() => markSeen(video.link)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-white hover:underline">Vidéo entière <ExternalLink size={12} /></a>
              {next && <button type="button" onClick={() => onOpen(next)} className="inline-flex items-center gap-2 rounded-full bg-[#fdfbf7] px-4 py-2 text-[13.5px] font-semibold text-[rgb(var(--band-side))] shadow-[0_2px_0_rgb(var(--band-0))] hover:bg-white">
                <Play size={14} fill="currentColor" />{done === 0 ? 'Passer les titres en revue' : done < titles.length ? `Reprendre à ${next.name}` : 'Tout revoir'}</button>}
            </div>
          </div>
        )}
    </section>
  );
}
