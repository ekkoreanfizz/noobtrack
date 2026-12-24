import { useState } from 'react';
import { BookOpen, ChevronLeft, Radio, Video } from 'lucide-react';
import type { AppState } from '@/types';
import Readings from '@/components/Readings';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import PasteSteps from '@/components/resources/PasteSteps';
import PlayerView, { type Moment } from '@/components/resources/PlayerView';
import Quotes from '@/components/resources/Quotes';
import { TieBadge } from '@/components/resources/Tie';
import TitleChart from '@/components/resources/TitleChart';
import { chapterLabel, CHERON_CHANNEL, feedDate, FRIDAY_CHANNEL, isRecent } from '@/feeds';
import type { Mention } from '@/textTitles';
import { useArticles, type Post } from '@/useArticles';
import { useMarketPoint } from '@/useMarketPoint';
import { useMine, type Tie } from '@/useMine';
import { useSummaries } from '@/useSummaries';
import { useSeen } from '@/useSeen';
import { seenKey, useVideoTitles, type FridayVideoItem, type StudiedTitle } from '@/useVideoTitles';

type Source = 'vendredi' | 'mardi' | 'lectures';
type Set = (fn: (p: AppState) => AppState) => void;
/** Charts of « Indices boursiers, métaux, Bitcoin ». */
const MARKETS = [['^FCHI', 'CAC 40'], ['^STOXX', 'Stoxx 600'], ['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['GC=F', 'Or'], ['SI=F', 'Argent'], ['BTC-EUR', 'Bitcoin']].map(([symbol, name]) => ({ symbol, name, tie: null as Tie }));
/** An index, a commodity or a currency: a chart, but nothing to follow. */
const isMarket = (symbol: string) => /^\^|=F$|^BTC-/.test(symbol);

/** For a part of the market point: the chart is picked by the user, the indices first or their own titles first. */
function PartChart({ at, part, mine, onFollow, state, set }: { at?: string | null; part: string; onFollow: (symbol: string, name: string) => void; mine: { symbol: string; name: string; tie: Tie }[]; state: AppState; set: Set }) {
  const [pick, setPick] = useState<string | null>(at ?? null);
  const list = /action/i.test(part) && mine.length ? [...mine, ...MARKETS] : [...MARKETS, ...mine];
  const cur = list.find((x) => x.symbol === pick) ?? list[0];
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5"><span className="mr-1 text-[13px] text-ink-muted">Graphique à regarder pendant qu’il parle :</span>
        {list.map((x) => <button key={x.symbol} type="button" aria-pressed={x === cur} onClick={() => setPick(x.symbol)} className={`inline-flex items-center gap-1.5 rounded-full border-[1.5px] px-3 py-1 text-[12.5px] ${x === cur ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line bg-bg-card font-medium text-ink hover:bg-bg-hover'}`}>{x.name}{x.tie && x !== cur && <TieBadge tie={x.tie} short />}</button>)}
      </div>
      <TitleChart symbol={cur.symbol} name={cur.name} tie={cur.tie} plain={isMarket(cur.symbol)} onFollow={onFollow} state={state} set={set} />
    </>
  );
}

/** « Ressources »: one source at a time, everything on the page: the video, its titles beside it, the chart below; or the article. No AI. */
export default function Resources({ state, set }: { state: AppState; set: Set }) {
  const mine = useMine(state);
  const summaries = useSummaries();
  const of = (channel: string) => summaries.filter((s) => s.channel === channel);
  const friday = useVideoTitles(state, summaries);
  const point = useMarketPoint(state, mine.own, summaries);
  const articles = useArticles(mine.own);
  const seen = useSeen();
  const [tab, setTab] = useState<Source>('vendredi');
  const [article, setArticle] = useState<string | null>(null);
  const [cited, setCited] = useState<{ post: Post; m: Mention & { symbol: string } } | null>(null);
  const last = articles.posts?.[0];

  const moments = (video: FridayVideoItem, titles: StudiedTitle[]): Moment[] => titles.map((t) => ({ key: seenKey(video, t), name: (t.symbol && mine.nameOf(t.symbol)) || t.name, symbol: t.symbol, tie: mine.tie(t.symbol), at: t.at, time: t.time }));
  const parts = (video: FridayVideoItem): Moment[] => video.chapters.map((c) => ({ key: `${video.link}#${c.at}`, name: chapterLabel(c.title), symbol: null, tie: null, at: c.at, time: c.time }));
  const funds = new Set(state.holdings.filter((h) => h.type !== 'Action').map((h) => h.ticker.toUpperCase()));
  const charts = [...new Map([...mine.followed, ...mine.held])].map(([symbol, name]) => ({ symbol, name, tie: mine.tie(symbol) }))
    .sort((a, b) => Number(funds.has(a.symbol)) - Number(funds.has(b.symbol)) || Number(b.tie === 'mine') - Number(a.tie === 'mine'));

  const fresh = (x: { date: string; link: string } | null | undefined) => !!x && isRecent(x.date) && !seen(x.link);
  const tabs = [
    { id: 'vendredi' as const, icon: <Video size={17} />, label: 'La vidéo du vendredi', sub: FRIDAY_CHANNEL.name, item: friday.video },
    { id: 'mardi' as const, icon: <Radio size={17} />, label: 'Le point du mardi', sub: CHERON_CHANNEL.name, item: point.video },
    { id: 'lectures' as const, icon: <BookOpen size={17} />, label: 'Mes lectures', sub: articles.authors.map((a) => a.name).join(', ') || 'Aucun auteur suivi', item: last },
  ];
  const wait = (v: unknown, failed: boolean) => <p className={`${DASH_FRAME} px-5 py-4 text-[13px] text-ink-muted`}>{failed ? 'La chaîne n’a pas pu être lue (connexion ou YouTube indisponible). Réessaie plus tard.' : v === undefined ? 'Lecture de la dernière vidéo…' : 'Aucune vidéo avec sommaire parmi les dernières publiées.'}</p>;
  const old = <p role="status" className="rounded-lg bg-warn-bg px-4 py-2.5 text-[13px] text-ink">YouTube ne donne pas la liste des vidéos en ce moment : voici la dernière connue. L’appli réessaie toute seule.</p>;
  const chart = (m: Moment) => <TitleChart symbol={m.symbol} name={m.name} tie={m.tie} plain={!!m.symbol && isMarket(m.symbol)} onFollow={mine.follow} state={state} set={set} />;

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <h1 className="font-display text-[22px] font-semibold text-ink">Ressources</h1>
      <div role="tablist" aria-label="Sources" className="grid grid-cols-3 border-b-[1.5px] border-line">
        {tabs.map((t) => {
          const on = t.id === tab;
          return (
            <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => { setTab(t.id); setCited(null); }} className={`-mb-[1.5px] flex items-center gap-3 border-b-[3px] px-3 pb-3 pt-1 text-left ${on ? 'border-brand' : 'border-transparent hover:border-line-strong/60'}`}>
              <span className={on ? 'text-brand' : 'text-ink-muted'}>{t.icon}</span>
              <span className="min-w-0"><span className={`flex items-center gap-2 text-[14.5px] ${on ? 'font-semibold text-ink' : 'font-medium text-ink-muted'}`}><span className="truncate">{t.label}</span>{fresh(t.item) && <span className="rounded-full bg-gain/15 px-2 py-px text-xs font-semibold text-gain">nouveau</span>}</span>
                <span className="block truncate text-[12px] text-ink-muted">{t.sub}{t.item ? ` · ${feedDate(t.item.date)}` : ''}</span></span>
            </button>
          );
        })}
      </div>

      {(tab === 'vendredi' ? friday.stale : tab === 'mardi' && point.stale) && old}

      {tab === 'vendredi' && (friday.video ? <PlayerView summaries={of(FRIDAY_CHANNEL.name)} key={friday.titles.length ? 't' : 'p'} video={friday.video} moments={friday.titles.length ? moments(friday.video, friday.titles) : parts(friday.video)}
        short={friday.titles.length ? `${friday.titles.length} titres` : 'Sommaire'} heading={friday.titles.length ? `${friday.titles.length} titres dans cette vidéo` : 'Les parties de la vidéo'}>{(m) => (friday.titles.length ? chart(m) : null)}</PlayerView> : wait(friday.video, friday.failed))}

      {tab === 'mardi' && (point.video ? <>
        {point.titles.length
          ? <PlayerView summaries={of(CHERON_CHANNEL.name)} key="t" video={point.video} moments={moments(point.video, point.titles)} short={`${point.titles.length} titre${point.titles.length > 1 ? 's' : ''}`} heading={`${point.titles.length} titre${point.titles.length > 1 ? 's' : ''} dans cette vidéo`} foot={point.pasted && <button type="button" onClick={point.forget} className="font-semibold text-brand hover:underline">Revenir aux parties de la vidéo</button>}>{chart}</PlayerView>
          : <PlayerView summaries={of(CHERON_CHANNEL.name)} key="p" video={point.video} moments={parts(point.video)} short="Sommaire" heading="Les parties de la vidéo">{(m) => <>
            <PasteSteps title="De quelles actions parle-t-il ?" why="Son sommaire ne les nomme pas. Avec la transcription de la vidéo, l’appli les retrouve et te donne la minute de chacune."
              steps={[<>Ouvre <a href={point.video!.link} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">la vidéo sur YouTube</a> et affiche sa transcription</>, 'Copie tout le texte, avec les minutes']} button="Trouver ses titres" onPaste={point.paste}
              how="Copie d’abord la transcription sur YouTube, avec les minutes, puis reviens cliquer ici." none="Aucun titre reconnu. Vérifie que les minutes (« 6:05 ») sont dans le texte copié." />
            <PartChart key={m.key} at={m.symbol} part={m.name} mine={charts} onFollow={mine.follow} state={state} set={set} />
          </>}</PlayerView>}
      </> : wait(point.video, point.failed))}

      {tab === 'lectures' && (
        <Readings articles={articles} mine={mine} picked={article} onPick={(l) => { setArticle(l); setCited(null); }} onTitle={(post, m) => { setArticle(post.link); setCited({ post, m }); }}>
          {cited ? (
            <div className="flex min-w-0 flex-col gap-4">
              <section aria-label="Ce qu’il en dit" className={`${DASH_FRAME} px-5 py-4`}>
                <button type="button" onClick={() => setCited(null)} className="mb-2 inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline"><ChevronLeft size={14} />Retour à l’article</button>
                <p className="mb-2 flex items-center gap-2 text-[18px] font-semibold text-ink">{mine.nameOf(cited.m.symbol) ?? cited.m.label}{mine.tie(cited.m.symbol) && <TieBadge tie={mine.tie(cited.m.symbol)!} />}</p>
                <Quotes post={cited.post} m={cited.m} />
              </section>
              <TitleChart symbol={cited.m.symbol} name={mine.nameOf(cited.m.symbol) ?? cited.m.label} tie={mine.tie(cited.m.symbol)} onFollow={mine.follow} state={state} set={set} />
            </div>
          ) : undefined}
        </Readings>
      )}
    </div>
  );
}
