import { useEffect, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { Modal } from '@/components/ui';
import PriceChart from '@/components/analysis/PriceChart';
import { TieBadge } from '@/components/resources/Tie';
import { chapterLabel } from '@/feeds';
import { bigMoves, fetchCandles, type Candle } from '@/priceStats';
import type { Tie } from '@/useMine';
import { markSeen } from '@/useSeen';
import type { FridayVideoItem } from '@/useVideoTitles';

/** Charts of « Indices boursiers, métaux, Bitcoin », as the app already reads them. */
const MARKETS = [['^FCHI', 'CAC 40'], ['^STOXX', 'Stoxx 600'], ['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['GC=F', 'Or'], ['SI=F', 'Argent'], ['BTC-EUR', 'Bitcoin']].map(([symbol, name]) => ({ symbol, name, tie: null as Tie }));
export const partKey = (v: FridayVideoItem, at: number) => `${v.link}#${at}`;
const chip = (on: boolean) => `inline-flex items-center gap-1.5 rounded-full border-[1.5px] px-3 py-1 text-[12.5px] ${on ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line bg-bg-card font-medium text-ink hover:bg-bg-hover'}`;

/** A part of the market point in the official player, next to a chart the user picks: the indices, or their own titles. */
export default function PartModal({ video, index, onIndex, mine, onClose }: { video: FridayVideoItem; index: number; onIndex: (i: number) => void; mine: { symbol: string; name: string; tie: Tie }[]; onClose: () => void }) {
  const c = video.chapters[index];
  const markets = /indice|m[ée]taux|bitcoin/i.test(c.title) || !mine.length;
  const [pick, setPick] = useState<string | null>(null);
  const list = markets ? [...MARKETS, ...mine] : [...mine, ...MARKETS];
  const symbol = pick ?? list[0].symbol;
  const [data, setData] = useState<{ symbol: string; pts: Candle[] | null; currency: string | null } | null>(null);
  useEffect(() => { markSeen(video.link); markSeen(partKey(video, c.at)); }, [video, c.at]);
  useEffect(() => {
    let live = true;
    fetchCandles([symbol]).then((r) => { const x = r[symbol]; if (live) setData({ symbol, pts: x && 'points' in x && x.points.length > 1 ? x.points : null, currency: x && 'points' in x ? x.currency : null }); }, () => { if (live) setData({ symbol, pts: null, currency: null }); });
    return () => { live = false; };
  }, [symbol]);
  const ready = data?.symbol === symbol ? data : null;
  const unit = symbol.startsWith('^') ? '\u00a0pts' : ready?.currency === 'EUR' ? '\u00a0€' : ready?.currency === 'USD' ? '\u00a0$' : '';
  return (
    <Modal open onClose={onClose} title={`${chapterLabel(c.title)} · dans le point du mardi`} maxWidth="max-w-[min(1480px,calc(96vw/var(--ui-zoom,1)))]">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="lg:sticky lg:top-16">
          <iframe key={c.at} className="aspect-video w-full rounded-xl border-[1.5px] border-line bg-black" title={`Le point du mardi à ${c.time}`} referrerPolicy="strict-origin-when-cross-origin"
            src={`https://www.youtube-nocookie.com/embed/${video.videoId}?start=${c.at}&rel=0`} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          <ul className="mt-2.5 flex flex-col gap-1">
            {video.chapters.map((x, i) => (
              <li key={x.at}><button type="button" onClick={() => { setPick(null); onIndex(i); }} aria-pressed={i === index} className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] ${i === index ? 'bg-bg-hover font-semibold text-ink' : 'text-ink hover:bg-bg-hover/60'}`}><Play size={11} className="shrink-0 text-brand" fill="currentColor" /><span className="num w-12 shrink-0 font-semibold text-brand">{x.time}</span>{chapterLabel(x.title)}</button></li>
            ))}
          </ul>
          <a href={`https://www.youtube.com/watch?v=${video.videoId}&t=${c.at}s`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">YouTube <ExternalLink size={12} /></a>
          <p className="mt-2 text-[11.5px] text-ink-faint">Vidéo de Nicolas Chéron, par le lecteur officiel de YouTube.</p>
        </div>
        <div className="min-w-0">
          <p className="mb-1.5 text-[13px] text-ink-muted">Choisis le graphique à regarder pendant qu’il parle{markets ? '' : ' : tes titres d’abord'}</p>
          <div className="mb-3 flex max-h-[104px] flex-wrap gap-1.5 overflow-y-auto">
            {list.map((m) => <button key={m.symbol} type="button" aria-pressed={m.symbol === symbol} onClick={() => setPick(m.symbol)} className={chip(m.symbol === symbol)}>{m.name}{m.tie && m.symbol !== symbol && <TieBadge tie={m.tie} short />}</button>)}
          </div>
          {!ready ? <p className="text-[13px] text-ink-muted">Lecture du cours…</p>
            : ready.pts ? <PriceChart key={symbol} pts={ready.pts} symbol={symbol} ccyNote="" unit={unit} moves={bigMoves(ready.pts).filter((m) => m.index >= ready.pts!.length - 126)} />
            : <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Le cours n’a pas pu être lu.</p>}
        </div>
      </div>
    </Modal>
  );
}
