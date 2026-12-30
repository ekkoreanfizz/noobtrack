import { useEffect, useMemo, useState } from 'react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import MiniChart from '@/components/resources/MiniChart';
import { TieBadge } from '@/components/resources/Tie';
import { feedDate } from '@/feeds';
import { fetchCandles, type CandleResults } from '@/priceStats';
import { readSplits } from '@/titleChart/useSplits';
import { drawingOf, standing, type SplitEvent } from '@/titleChart/videoZones';
import type { useMine } from '@/useMine';
import type { Release } from '@/useReleases';
import type { VideoSummary } from '@/useSummaries';
import { titlesIn } from '@/useVideo';
import { titleLabel } from '@/videoTitles';

const FIRST = 9;
const num = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 });

/** The titles gone through in the latest videos of Le Podcast de la Bourse, each one once: its price and his zones, the user's own first. A click opens the video at that minute. */
export default function Analyses({ videos, summaries, mine, onOpen }: { videos: Release[]; summaries: VideoSummary[]; mine: ReturnType<typeof useMine>; onOpen: (video: Release, symbol: string) => void }) {
  const [all, setAll] = useState(false);
  const [prices, setPrices] = useState<CandleResults>({});
  const [splits, setSplits] = useState<Record<string, SplitEvent[]>>({});
  const list = useMemo(() => {
    const seen = new Set<string>();
    const rank = (s: string) => (mine.tie(s) === 'mine' ? 0 : mine.tie(s) ? 1 : 2);
    return videos.flatMap((video) => titlesIn(video, summaries, {}).flatMap((t) => {
      if (!t.symbol || seen.has(t.symbol)) return [];
      seen.add(t.symbol);
      const told = summaries.find((s) => s.id === video.videoId)?.titles?.find((x) => x.symbol === t.symbol);
      return [{ video, symbol: t.symbol, name: mine.nameOf(t.symbol) ?? told?.label ?? titleLabel(t.label), time: t.time, text: told?.text }];
    })).sort((a, b) => rank(a.symbol) - rank(b.symbol));
  }, [videos, summaries, mine]);
  const shown = all ? list : list.slice(0, FIRST), sig = shown.map((x) => x.symbol).join();
  useEffect(() => {
    if (!sig) return;
    let live = true;
    const symbols = sig.split(',');
    fetchCandles(symbols, undefined, 'max').then((r) => { if (live) setPrices((p) => ({ ...p, ...r })); }, () => undefined);
    symbols.forEach((s) => readSplits(s).then((l) => { if (live && l.length) setSplits((p) => ({ ...p, [s]: l })); }));
    return () => { live = false; };
  }, [sig]);
  if (!list.length) return null;
  return (
    <section aria-label="Ses dernières analyses">
      <h2 className="text-[16px] font-semibold text-ink">Ses dernières analyses</h2>
      <p className="mb-3 text-[13px] text-ink-muted">Tes titres d’abord, puis les plus récentes. Clique : la vidéo s’ouvre au bon moment, avec le grand graphique.</p>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(340px,100%),1fr))]">
        {shown.map(({ video, symbol, name, time, text }) => {
          const tie = mine.tie(symbol), x = prices[symbol], pts = x && 'points' in x ? x.points : null;
          const ccy = x && 'points' in x && x.currency === 'USD' ? '$' : x && 'points' in x && x.currency === 'EUR' ? '€' : '';
          const drawn = pts && standing(drawingOf(symbol, splits[symbol] ?? []), pts), last = pts?.[pts.length - 1]?.close;
          const zones = drawn?.zones ?? [], under = last ? zones.filter(([lo]) => lo <= last).sort((a, b) => b[1] - a[1])[0] : undefined;
          const near = under ?? zones.slice().sort((a, b) => a[0] - b[0])[0], band = near && `${num(near[0])} – ${num(near[1])}\u00a0${ccy}`;
          const older = drawn && drawn.date !== video.date.slice(0, 10) ? ` (zone du ${feedDate(drawn.date).toLowerCase()})` : '';
          return (
            <button key={symbol} type="button" onClick={() => onOpen(video, symbol)} className={`${DASH_FRAME} flex flex-col overflow-hidden text-left press hover:border-brand`}>
              <span className="flex w-full items-center gap-2 px-4 pt-3"><span className="min-w-0 truncate text-[15px] font-medium text-ink">{name}</span>{tie && <TieBadge tie={tie} />}
                {last !== undefined && <span className="num ml-auto shrink-0 text-[14px] text-ink">{num(last)}{'\u00a0'}{ccy}</span>}</span>
              <span className="block h-[132px] w-full px-4 py-2">{pts && <MiniChart points={pts} zones={zones} />}</span>
              <span className="flex w-full flex-1 flex-col gap-1 px-4 pb-3">
                {near && last !== undefined && <span className="text-[13px] font-medium text-ink">{last > near[1] ? `${Math.round((last / near[1] - 1) * 100)}\u00a0% au-dessus de sa zone ${band}` : last >= near[0] ? `Dans sa zone ${band}` : `Sous sa zone ${band}`}{older && <span className="font-normal text-ink-muted">{older}</span>}</span>}
                {pts && !near && <span className="text-[13px] text-ink-muted">Pas de zone relevée</span>}
                {text && <span className="line-clamp-2 text-[13px] leading-snug text-ink-muted">{text}</span>}
                <span className="mt-auto pt-1 text-[12.5px] text-ink-muted">{feedDate(video.date)} · <span className="font-medium text-brand">▶ {time}</span></span>
              </span>
            </button>
          );
        })}
      </div>
      {list.length > FIRST && <button type="button" onClick={() => setAll(!all)} className="mt-3 text-[13px] font-medium text-brand hover:underline">{all ? 'Voir moins' : `Voir les ${list.length} titres`}</button>}
    </section>
  );
}
