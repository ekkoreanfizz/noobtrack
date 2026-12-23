import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import SummaryCard from '@/components/resources/SummaryCard';
import { TieBadge } from '@/components/resources/Tie';
import type { Tie } from '@/useMine';
import { markSeen, useSeen } from '@/useSeen';
import type { VideoSummary } from '@/useSummaries';
import type { FridayVideoItem } from '@/useVideoTitles';

/** One moment of a video: a title, or a part of it. */
export interface Moment { key: string; name: string; symbol: string | null; tie: Tie; at: number; time: string }

/** A video as on YouTube: the player, the list of its moments beside it (a click jumps there), then what goes with the picked one. */
export default function PlayerView({ video, moments, heading, foot, summaries, children }: { video: FridayVideoItem; moments: Moment[]; heading: string; foot?: ReactNode; /** Those of this channel, newest first. */ summaries: VideoSummary[]; children: (m: Moment) => ReactNode }) {
  const seen = useSeen();
  // Opens on the user's own title, else on the first one not seen yet.
  const [start] = useState(() => (moments.find((m) => m.tie === 'mine') ?? moments.find((m) => m.tie) ?? moments.find((m) => !seen(m.key)) ?? moments[0])?.key);
  const [picked, setPicked] = useState<string | null>(null);
  const i = Math.max(0, moments.findIndex((m) => m.key === (picked ?? start)));
  const [said, setSaid] = useState<Moment | null>(null);
  const m = said ?? moments[i];
  const next = moments[i + 1];
  const row = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const top = useRef<HTMLDivElement>(null);
  // Only the list scrolls to the picked row, never the page.
  useEffect(() => { const r = row.current, l = list.current; if (r && l) l.scrollTop = r.offsetTop - l.offsetTop - l.clientHeight / 2 + r.clientHeight / 2; }, [m?.key]);
  if (!m) return null;
  const play = (x: Moment) => { markSeen(video.link); markSeen(x.key); setSaid(null); setPicked(x.key); };
  const summary = summaries.find((s) => s.id === video.videoId);
  const before = summaries.filter((s) => s.id !== video.videoId && s.date < video.date.slice(0, 10)).slice(0, 2);
  return (
    <>
      <div ref={top} className="grid scroll-mt-4 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <iframe key={`${m.key}${picked || said ? 'on' : ''}`} className="aspect-video w-full rounded-2xl border-[1.5px] border-line bg-black" title={`La vidéo à ${m.time}`} referrerPolicy="strict-origin-when-cross-origin"
            src={`https://www.youtube-nocookie.com/embed/${video.videoId}?start=${m.at}&rel=0${picked || said ? '&autoplay=1' : ''}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-[18px] font-semibold text-ink">{m.name}{m.tie && <TieBadge tie={m.tie} />}</p>
              <p className="text-[13px] text-ink-muted">À {m.time} dans « {video.title} » · <a href={`https://www.youtube.com/watch?v=${video.videoId}&t=${m.at}s`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">YouTube <ExternalLink size={11} /></a></p>
            </div>
            {next && !said && <button type="button" onClick={() => play(next)} className="btn-primary rounded-full px-4 py-2 text-[13.5px]">Suivant : {next.name} ›</button>}
          </div>
        </div>
        <div className="relative min-h-[320px]">
          <section aria-label={heading} className={`${DASH_FRAME} flex max-h-[420px] flex-col overflow-hidden lg:absolute lg:inset-0 lg:max-h-none`}>
            <div className="border-b border-line px-4 py-3"><h2 className="text-[14.5px] font-semibold text-ink">{heading}</h2><p className="text-[12.5px] text-ink-muted">Clique : la vidéo saute au bon moment</p></div>
            <ul ref={list} className="min-h-0 flex-1 overflow-y-auto py-1">
              {moments.map((x, k) => (
                <li key={x.key}><button type="button" ref={x === m ? row : undefined} aria-pressed={x === m} onClick={() => play(x)} className={`flex w-full items-center gap-2.5 px-4 py-2 text-left ${x === m ? 'bg-bg-hover' : 'hover:bg-bg-hover/50'}`}>
                  <span className="grid w-4 shrink-0 place-items-center">{x === m ? <Play size={12} className="text-brand" fill="currentColor" /> : seen(x.key) ? <span title="Déjà vu" className="text-[12px] font-bold text-gain">✓</span> : <span className="num text-[12px] text-ink-faint">{k + 1}</span>}</span>
                  <span className={`min-w-0 flex-1 text-[13.5px] leading-snug text-ink ${x === m || x.tie ? 'font-semibold' : ''}`}>{x.name}</span>
                  {x.tie && <TieBadge tie={x.tie} />}
                  <span className="num shrink-0 text-[12.5px] text-ink-muted">{x.time}</span></button></li>
              ))}
            </ul>
            {foot && <div className="border-t border-line px-4 py-2.5 text-[12.5px]">{foot}</div>}
          </section>
        </div>
      </div>
      <SummaryCard summary={summary} before={before} at={said?.at} onPlay={(p) => { markSeen(video.link); setSaid({ key: `dit${p.at}`, name: p.name, symbol: p.symbol ?? null, tie: null, at: p.at, time: p.time }); top.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }} />
      {(!said || said.symbol) && children(m)}
    </>
  );
}
