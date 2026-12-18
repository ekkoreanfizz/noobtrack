import { useEffect, useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { markSeen, useSeen } from '@/useSeen';
import { chapterLabel, CHERON_CHANNEL, feedDate, fetchFeed, FRIDAY_CHANNEL, isRecent, linesIn, marketPointVideo, weeklyVideo, type FeedItem, type Chapter } from '@/feeds';

const SHOWN = 8;
const at = (v: FeedItem, c: Chapter) => `https://www.youtube.com/watch?v=${v.videoId}&t=${c.at}s`;

/**
 * « La vidéo du vendredi » (Le Podcast de la Bourse): the latest long video, its table of contents as the
 * author wrote it, and the chapters that name the user's lines. No automatic summary: free and without AI.
 */
const KINDS = {
  vendredi: { title: 'La vidéo du vendredi', channel: FRIDAY_CHANNEL, pick: weeklyVideo, detailed: true },
  mardi: { title: 'Le point de marché du mardi', channel: CHERON_CHANNEL, pick: marketPointVideo, detailed: false },
};

export default function FridayVideo({ state, kind = 'vendredi' }: { state: AppState; kind?: keyof typeof KINDS }) {
  const K = KINDS[kind];
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const positions = useMemo(() => computePositions(state), [state]);

  useEffect(() => {
    let live = true;
    fetchFeed(K.channel.url).then((i) => { if (live) setItems(i); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [K.channel.url]);

  const video = items ? K.pick(items) : null;
  const seen = useSeen();
  const marked = useMemo(() => (video ? video.chapters.map((c) => ({ c, lines: linesIn(c.title.replace(/\//g, ' '), positions) })) : []), [video, positions]);
  const mine = marked.filter((m) => m.lines.length);
  // The table of contents: themes first, then the chapters with the user's lines; « all » shows every one.
  const shown = all ? marked : marked.filter((m, i) => m.lines.length || i < SHOWN).slice(0, SHOWN + mine.length);

  return (
    <section aria-label={K.title} onClick={(e) => { if (video && (e.target as HTMLElement).closest('a')) markSeen(video.link); }} className="rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.07)] px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">{K.title}</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">{K.channel.name}{kind === 'mardi' ? ' · en direct un mardi sur deux' : ''}{video ? ` · ${feedDate(video.date)}` : ''}{video && isRecent(video.date) && !seen(video.link) ? <span className="ml-1.5 rounded-full bg-gain/15 px-2 py-px text-xs font-semibold text-gain">nouvelle</span> : null}</p>
        </div>
        {video && <a href={video.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">Voir sur YouTube <ExternalLink size={12} /></a>}
      </div>

      {failed && <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">La chaîne n’a pas pu être lue (connexion ou YouTube indisponible). Réessaie plus tard.</p>}
      {!failed && !items && <p className="mt-3 text-[13px] text-ink-muted">Lecture de la dernière vidéo…</p>}
      {items && !video && <p className="mt-3 text-[13px] text-ink-muted">{kind === 'mardi' ? 'Aucun « Point de marché » parmi les dernières vidéos publiées.' : 'Aucune vidéo avec sommaire parmi les dernières publiées.'}</p>}

      {video && (
        <>
          <a href={video.link} target="_blank" rel="noreferrer" className="mt-2 block text-[14.5px] font-semibold text-ink hover:underline">{video.title}</a>
          {!K.detailed && !mine.length ? <p className="mt-2.5 rounded-lg bg-bg-hover/70 px-4 py-2.5 text-[13px] text-ink">Son sommaire ne détaille pas les titres : ses positions et les zones qu’il surveille sont dans la vidéo, surtout dans les parties sur les indices et les actions.</p> : <div className="mt-2.5 rounded-lg bg-bg-hover/70 px-4 py-2.5">
            <div className="text-xs text-ink-muted">Tes lignes dont il parle</div>
            {mine.length ? (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {mine.flatMap((m) => m.lines.map((l) => (
                  <a key={`${l}-${m.c.at}`} href={at(video, m.c)} target="_blank" rel="noreferrer" title="Ouvrir la vidéo à ce moment" className="rounded-full bg-warn-bg px-2.5 py-0.5 text-[12.5px] text-accent-amber hover:underline">{l} · {m.c.time}</a>
                )))}
              </div>
            ) : <div className="mt-0.5 text-[13px] text-ink">Aucune de tes lignes dans le sommaire cette semaine.</div>}
          </div>}
          <div className="mt-3 text-xs text-ink-faint">Sommaire (clique sur une heure pour ouvrir la vidéo à ce moment)</div>
          <table className="mt-1 w-full text-[13px]">
            <tbody>
              {shown.map(({ c, lines }) => (
                <tr key={c.at} className={`border-t border-line ${lines.length ? 'bg-bg-hover/60' : ''}`}>
                  <td className="w-[72px] py-1.5 pl-1 align-top"><a href={at(video, c)} target="_blank" rel="noreferrer" className="num font-semibold text-brand hover:underline">{c.time}</a></td>
                  <td className="py-1.5 text-ink">{chapterLabel(c.title)}{lines.length ? <span className="ml-1.5 font-semibold">({lines.join(', ')})</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {marked.length > shown.length || all ? <button type="button" onClick={() => setAll(!all)} className="mt-1 text-[12.5px] font-semibold text-brand hover:underline">{all ? 'Sommaire réduit' : `Voir les ${marked.length - shown.length} autres chapitres`}</button> : null}
          <p className="mt-2 text-[11.5px] text-ink-faint">Sommaire écrit par l’auteur dans la description de la vidéo, lu depuis le flux public de la chaîne. Pas de résumé automatique : gratuit et sans IA.</p>
        </>
      )}
    </section>
  );
}
