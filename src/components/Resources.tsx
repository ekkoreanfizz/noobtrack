import { useState } from 'react';
import { BookOpen, Radio, Video } from 'lucide-react';
import type { AppState } from '@/types';
import Readings from '@/components/Readings';
import VideoTitles from '@/components/market/VideoTitles';
import VideoTitleModal, { type VideoSource } from '@/components/market/VideoTitleModal';
import ForYou, { type MineRow, type Spot } from '@/components/resources/ForYou';
import MarketPointPanel from '@/components/resources/MarketPointPanel';
import SourceHead from '@/components/resources/SourceHead';
import SourceTabs, { type SourceId, type SourceTab } from '@/components/resources/SourceTabs';
import { CHERON_CHANNEL, feedDate, FRIDAY_CHANNEL, isRecent } from '@/feeds';
import { useArticles } from '@/useArticles';
import { useMarketPoint } from '@/useMarketPoint';
import { useMine } from '@/useMine';
import { useSeen } from '@/useSeen';
import { useVideoTitles } from '@/useVideoTitles';

const TUESDAY: VideoSource = { where: 'dans le point du mardi', label: 'Le point du mardi', author: 'Vidéo de Nicolas Chéron', verb: 'cité' };
/** Articles older than this are no longer « ce dont on parle ». */
const RECENT_DAYS = 21;

/** « Ressources »: the Friday video, the Tuesday market point and the readings, and first what they say about the user's titles. No AI. */
export default function Resources({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const mine = useMine(state);
  const friday = useVideoTitles(state);
  const point = useMarketPoint(state, mine.own);
  const articles = useArticles(mine.own);
  const seen = useSeen();
  const [tab, setTab] = useState<SourceId>('vendredi');
  const [open, setOpen] = useState<{ from: 'vendredi' | 'mardi'; i: number } | null>(null);
  const [article, setArticle] = useState<string | null>(null);

  // Where each of the user's titles is named, own titles first.
  const rows = new Map<string, MineRow>();
  const spot = (symbol: string | null, name: string, s: Spot) => {
    const tie = mine.tie(symbol);
    if (!symbol || !tie) return;
    const key = symbol.toUpperCase();
    if (!rows.has(key)) rows.set(key, { symbol: key, name: mine.nameOf(key) ?? name, tie, spots: [] });
    rows.get(key)!.spots.push(s);
  };
  const go = (from: 'vendredi' | 'mardi', i: number) => { setTab(from); setOpen({ from, i }); };
  friday.titles.forEach((t, i) => spot(t.symbol, t.name, { label: `▶ Vendredi ${t.time}`, title: `Ouvrir la vidéo du vendredi à ${t.time}`, open: () => go('vendredi', i) }));
  point.titles.forEach((t, i) => spot(t.symbol, t.name, { label: `▶ Mardi ${t.time}`, title: `Ouvrir le point du mardi à ${t.time}`, open: () => go('mardi', i) }));
  const recent = (articles.posts ?? []).filter((p) => isRecent(p.date, RECENT_DAYS));
  for (const p of recent) for (const t of p.read.titles) spot(t.symbol, t.label, { label: p.title.length > 24 ? `${p.title.slice(0, 22)}…` : p.title, title: `Voir ce qu’en dit ${p.author} dans « ${p.title} »`, open: () => { setTab('lectures'); setArticle(p.link); } });
  const list = [...rows.values()].sort((a, b) => Number(b.tie === 'mine') - Number(a.tie === 'mine') || b.spots.length - a.spots.length);

  const count = (symbols: (string | null)[]) => new Set(symbols.filter((s) => mine.tie(s))).size;
  const last = articles.posts?.[0];
  const videoLine = (v: { date: string } | null | undefined, failed: boolean, n: number) => (failed ? 'Pas lue pour l’instant' : v === undefined ? 'Lecture…' : v === null ? 'Aucune vidéo' : `${feedDate(v.date)}${n ? ` · ${n} titres` : ''}`);
  const tabs: SourceTab[] = [
    { id: 'vendredi', icon: <Video size={17} />, label: 'La vidéo du vendredi', author: FRIDAY_CHANNEL.name, line: videoLine(friday.video, friday.failed, friday.titles.length), fresh: !!friday.video && isRecent(friday.video.date) && !seen(friday.video.link), mine: count(friday.titles.map((t) => t.symbol)) },
    { id: 'mardi', icon: <Radio size={17} />, label: 'Le point du mardi', author: CHERON_CHANNEL.name, line: videoLine(point.video, point.failed, point.titles.length), fresh: !!point.video && isRecent(point.video.date) && !seen(point.video.link), mine: count(point.titles.map((t) => t.symbol)) },
    { id: 'lectures', icon: <BookOpen size={17} />, label: 'Mes lectures', author: articles.authors.map((a) => a.name).join(', ') || 'Aucun auteur suivi', line: last ? `${last.title} · ${feedDate(last.date)}` : articles.posts ? 'Aucun article' : 'Lecture…', fresh: !!last && isRecent(last.date) && !seen(last.link), mine: count(recent.flatMap((p) => p.read.titles.map((t) => t.symbol))) },
  ];
  const source = open?.from === 'mardi' ? point : friday;
  // Shares before funds: he talks about companies.
  const funds = new Set(state.holdings.filter((h) => h.type !== 'Action').map((h) => h.ticker.toUpperCase()));
  const yours = [...[...mine.held].map(([symbol, name]) => ({ symbol, name, tie: 'mine' as const })), ...[...mine.followed].filter(([s]) => !mine.held.has(s)).map(([symbol, name]) => ({ symbol, name, tie: 'watch' as const }))].sort((a, b) => Number(funds.has(a.symbol)) - Number(funds.has(b.symbol)));

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <div>
        <h1 className="font-display text-[22px] font-semibold text-ink">Ressources</h1>
        <p className="text-[13px] text-ink-muted">Ce que tes vidéos et tes lectures disent des marchés, et d’abord de tes titres.</p>
      </div>
      <ForYou rows={list} loading={(friday.video === undefined && !friday.failed) || !articles.posts} />
      <SourceTabs tabs={tabs} value={tab} onPick={setTab} />
      {tab === 'vendredi' && <>
        <SourceHead label="La vidéo du vendredi" author={FRIDAY_CHANNEL.name} video={friday.video} failed={friday.failed} empty="Aucune vidéo avec sommaire parmi les dernières publiées." titles={friday.titles} onOpen={(t) => setOpen({ from: 'vendredi', i: friday.titles.indexOf(t) })} />
        {friday.video && <VideoTitles video={friday.video} titles={friday.titles} reading={friday.reading} tie={mine.tie} onOpen={(t) => setOpen({ from: 'vendredi', i: friday.titles.indexOf(t) })} />}
      </>}
      {tab === 'mardi' && <MarketPointPanel point={point} tie={mine.tie} mine={yours} onOpen={(t) => setOpen({ from: 'mardi', i: point.titles.indexOf(t) })} />}
      {tab === 'lectures' && <Readings articles={articles} mine={mine} picked={article} onPick={setArticle} />}
      {open && source.video && source.titles[open.i] && <VideoTitleModal video={source.video} titles={source.titles} index={open.i} onIndex={(i) => setOpen({ ...open, i })} state={state} set={set} from={open.from === 'mardi' ? TUESDAY : undefined} onClose={() => setOpen(null)} />}
    </div>
  );
}
