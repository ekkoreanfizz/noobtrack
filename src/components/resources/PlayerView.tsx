import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import SummaryList from '@/components/resources/SummaryList';
import { TieBadge } from '@/components/resources/Tie';
import type { Tie } from '@/useMine';
import { markSeen, useSeen } from '@/useSeen';
import type { SummaryPoint, VideoSummary } from '@/useSummaries';
import type { FridayVideoItem } from '@/useVideoTitles';

/** One moment of a video: a title, or a part of it. */
export interface Moment { key: string; name: string; symbol: string | null; tie: Tie; at: number; time: string }

const said = (p: SummaryPoint): Moment => ({ key: `dit${p.at}`, name: p.name, symbol: p.symbol ?? null, tie: null, at: p.at, time: p.time });

/**
 * A video as on YouTube: the player, and beside it one column: what is said of the market first, then the titles
 * (or the parts). A click jumps there; below, what goes with the picked one.
 */
export default function PlayerView({ video, moments, heading, short, foot, summaries, children }: {
  video: FridayVideoItem; moments: Moment[]; heading: string; /** The heading in a button. */ short: string; foot?: ReactNode; /** Those of this channel, newest first. */ summaries: VideoSummary[]; children: (m: Moment) => ReactNode;
}) {
  const seen = useSeen();
  const summary = summaries.find((s) => s.id === video.videoId);
  const before = summaries.filter((s) => s.id !== video.videoId && s.date < video.date.slice(0, 10)).slice(0, 2);
  const hasSummary = !!summary || before.length > 0;
  const [picked, setPicked] = useState<Moment | null>(null);
  // Opens on what the column shows first: the summary, else the user's own title, else the first one not seen yet.
  const m = picked ?? (summary ? said(summary.points[0]) : moments.find((x) => x.tie === 'mine') ?? moments.find((x) => x.tie) ?? moments.find((x) => !seen(x.key)) ?? moments[0]);
  const all = [...(summary?.points.map(said) ?? []), ...moments];
  const next = all[all.findIndex((x) => x.key === m?.key) + 1];
  const point = summary?.points.find((p) => `dit${p.at}` === m?.key);
  const words = point?.text ?? summary?.titles?.find((t) => t.at === m?.at)?.text;
  const box = useRef<HTMLDivElement>(null);
  const titles = useRef<HTMLElement>(null);
  const row = useRef<HTMLButtonElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const [onTitles, setOnTitles] = useState(false);
  // Only the column scrolls to the picked row, never the page.
  useEffect(() => { const r = row.current, l = box.current; if (r && l && (picked || !hasSummary)) l.scrollTop = r.offsetTop - l.clientHeight / 2 + r.clientHeight / 2; }, [m?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return null;
  const play = (x: Moment) => { markSeen(video.link); if (!x.key.startsWith('dit')) markSeen(x.key); setPicked(x); top.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  const go = (toTitles: boolean) => box.current?.scrollTo({ top: toTitles ? titles.current?.offsetTop ?? 0 : 0, behavior: 'smooth' });
  const ties = [...new Set(moments.map((x) => x.tie).filter((t) => !!t))];
  const jump = (on: boolean) => `flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] ${on ? 'bg-brand font-semibold text-on-brand' : 'font-medium text-ink hover:bg-bg-hover'}`;
  return (
    <>
      <div ref={top} className="grid scroll-mt-4 gap-4 lg:grid-cols-[minmax(0,1fr)_390px]">
        <div className="min-w-0">
          <iframe key={`${m.key}${picked ? 'on' : ''}`} className="aspect-video w-full rounded-2xl border-[1.5px] border-line bg-black" title={`La vidéo à ${m.time}`} referrerPolicy="strict-origin-when-cross-origin"
            src={`https://www.youtube-nocookie.com/embed/${video.videoId}?start=${m.at}&rel=0${picked ? '&autoplay=1' : ''}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-[18px] font-semibold text-ink">{m.name}{m.tie && <TieBadge tie={m.tie} />}</p>
              {words && <p className="my-1 text-[14.5px] leading-relaxed text-ink">{words}</p>}
              <p className="text-[13px] text-ink-muted">À {m.time} dans « {video.title} » · <a href={`https://www.youtube.com/watch?v=${video.videoId}&t=${m.at}s`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">YouTube <ExternalLink size={11} /></a></p>
            </div>
            {next && <button type="button" onClick={() => play(next)} className="btn-primary rounded-full px-4 py-2 text-[13.5px]">Suivant : {next.name} ›</button>}
          </div>
        </div>
        <div className="relative min-h-[560px]">
          <div className={`${DASH_FRAME} absolute inset-0 flex flex-col overflow-hidden`}>
            {hasSummary && <div className="flex gap-1 border-b border-line p-2">
              <button type="button" aria-pressed={!onTitles} onClick={() => go(false)} className={jump(!onTitles)}>Résumé</button>
              <button type="button" aria-pressed={onTitles} onClick={() => go(true)} className={jump(onTitles)}>{short}{!onTitles && ties.map((t) => <TieBadge key={t} tie={t} short />)}</button>
            </div>}
            <div ref={box} onScroll={(e) => { const l = e.currentTarget; setOnTitles(!!titles.current && (titles.current.offsetTop < l.scrollTop + l.clientHeight / 2 || l.scrollTop + l.clientHeight >= l.scrollHeight - 2)); }} className="relative min-h-0 flex-1 overflow-y-auto">
              {hasSummary && <SummaryList summary={summary} before={before} at={point?.at} onPlay={(p) => play(said(p))} />}
              <section ref={titles} aria-label={heading} className={hasSummary ? 'border-t-[1.5px] border-line' : ''}>
                <div className="px-4 pb-1 pt-3"><h2 className="text-[14.5px] font-semibold text-ink">{heading}</h2><p className="text-[12.5px] text-ink-muted">Clique : la vidéo saute au bon moment</p></div>
                <ul className="pb-2">
                  {moments.map((x, k) => (
                    <li key={x.key}><button type="button" ref={x.key === m.key ? row : undefined} aria-pressed={x.key === m.key} onClick={() => play(x)} className={`flex w-full items-center gap-2.5 px-4 py-2 text-left ${x.key === m.key ? 'bg-bg-hover' : 'hover:bg-bg-hover/50'}`}>
                      <span className="grid w-4 shrink-0 place-items-center">{x.key === m.key ? <Play size={12} className="text-brand" fill="currentColor" /> : seen(x.key) ? <span title="Déjà vu" className="text-[12px] font-bold text-gain">✓</span> : <span className="num text-[12px] text-ink-faint">{k + 1}</span>}</span>
                      <span className={`min-w-0 flex-1 text-[13.5px] leading-snug text-ink ${x.key === m.key || x.tie ? 'font-semibold' : ''}`}>{x.name}</span>
                      {x.tie && <TieBadge tie={x.tie} />}
                      <span className="num shrink-0 text-[12.5px] text-ink-muted">{x.time}</span></button></li>
                  ))}
                </ul>
                {foot && <div className="border-t border-line px-4 py-2.5 text-[12.5px]">{foot}</div>}
              </section>
            </div>
          </div>
        </div>
      </div>
      {(m.symbol || !m.key.startsWith('dit')) && children(m)}
    </>
  );
}
