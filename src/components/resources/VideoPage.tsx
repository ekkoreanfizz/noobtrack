import { useState } from 'react';
import type { AppState } from '@/types';
import PasteSteps from '@/components/resources/PasteSteps';
import PlayerView, { type Moment } from '@/components/resources/PlayerView';
import { TieBadge } from '@/components/resources/Tie';
import TitleChart from '@/components/resources/TitleChart';
import { chapterLabel, isRecent } from '@/feeds';
import type { Tie, useMine } from '@/useMine';
import type { Release } from '@/useReleases';
import type { VideoSummary } from '@/useSummaries';
import { isMarketPoint, isSummed, useVideo, type usePasted } from '@/useVideo';
import { seenKey } from '@/useVideoTitles';

type Set = (fn: (p: AppState) => AppState) => void;
type Choice = { symbol: string; name: string; tie: Tie };
/** Charts of « Indices boursiers, métaux, Bitcoin ». */
const MARKETS: Choice[] = [['^FCHI', 'CAC 40'], ['^STOXX', 'Stoxx 600'], ['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['GC=F', 'Or'], ['SI=F', 'Argent'], ['BTC-EUR', 'Bitcoin']].map(([symbol, name]) => ({ symbol, name, tie: null }));
/** The chart that goes with a part, from its name (« SP500 · NASDAQ100 », « Analyse de l'or »). */
const chartOf = (part: string) => ([[/cac ?40/i, '^FCHI'], [/s&?p ?500/i, '^GSPC'], [/nasdaq/i, '^IXIC'], [/(?<!\p{L})(or|gold)(?!\p{L})/iu, 'GC=F'], [/(?<!\p{L})(argent|silver)(?!\p{L})/iu, 'SI=F'], [/bitcoin/i, 'BTC-EUR'], [/stoxx/i, '^STOXX']] as const).find(([re]) => re.test(part))?.[1] ?? null;
/** An index, a commodity or a currency: a chart, but nothing to follow. */
const isMarket = (symbol: string) => /^\^|=F$|^BTC-/.test(symbol);

/** For a part that names no title: the chart is picked by the user, the indices first or their own titles first. */
function PartChart({ at, part, mine, onFollow, state, set }: { at: string | null; part: string; onFollow: (symbol: string, name: string) => void; mine: Choice[]; state: AppState; set: Set }) {
  const [pick, setPick] = useState<string | null>(at);
  const list = /action/i.test(part) && mine.length ? [...mine, ...MARKETS] : [...MARKETS, ...mine];
  const cur = list.find((x) => x.symbol === pick) ?? list[0];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2"><span className="mr-1 text-[13px] text-ink-muted">Graphique à regarder pendant qu’il parle :</span>
        {list.map((x) => <button key={x.symbol} type="button" aria-pressed={x === cur} onClick={() => setPick(x.symbol)} className={`inline-flex items-center gap-2 rounded-full border-[1.5px] px-3 py-1 text-[12.5px] ${x === cur ? 'border-brand bg-brand font-medium text-on-brand' : 'border-line bg-bg-card font-medium text-ink hover:bg-bg-hover'}`}>{x.name}{x.tie && x !== cur && <TieBadge tie={x.tie} short />}</button>)}
      </div>
      <TitleChart symbol={cur.symbol} name={cur.name} tie={cur.tie} plain={isMarket(cur.symbol)} onFollow={onFollow} state={state} set={set} />
    </>
  );
}

/** A video open in the app: the player, its summary and titles (or its parts) beside it, the chart below. */
export default function VideoPage({ video, first, summaries, mine, pasted, state, set }: { video: Release; /** The title to open on. */ first?: string; summaries: VideoSummary[]; mine: ReturnType<typeof useMine>; pasted: ReturnType<typeof usePasted>; state: AppState; set: Set }) {
  const v = useVideo(state, video, mine.own, summaries, pasted);
  // A summary is announced only where one is to come.
  const told = summaries.some((s) => s.id === video.videoId) || (isSummed(video) && isRecent(video.date, 14)) ? summaries.filter((s) => s.channel === video.channel.name) : [];
  const funds = new Set(state.holdings.filter((h) => h.type !== 'Action').map((h) => h.ticker.toUpperCase()));
  const charts: Choice[] = [...new Map([...mine.followed, ...mine.held])].map(([symbol, name]) => ({ symbol, name, tie: mine.tie(symbol) }))
    .sort((a, b) => Number(funds.has(a.symbol)) - Number(funds.has(b.symbol)) || Number(b.tie === 'mine') - Number(a.tie === 'mine'));

  if (v.titles.length) {
    const n = `${v.titles.length} titre${v.titles.length > 1 ? 's' : ''}`;
    const moments: Moment[] = v.titles.map((t) => ({ key: seenKey(video, t), name: (t.symbol && mine.nameOf(t.symbol)) || t.name, symbol: t.symbol, tie: mine.tie(t.symbol), at: t.at, time: t.time }));
    return (
      <PlayerView key="t" first={first ? moments.find((x) => x.symbol === first) : undefined} summaries={told} video={video} moments={moments} short={n} heading={`${n} dans cette vidéo`} foot={v.pasted && <button type="button" onClick={v.forget} className="font-medium text-brand hover:underline">Revenir aux parties de la vidéo</button>}>
        {(m) => <TitleChart symbol={m.symbol} name={m.name} tie={m.tie} plain={!!m.symbol && isMarket(m.symbol)} onFollow={mine.follow} state={state} set={set} />}
      </PlayerView>
    );
  }
  const parts: Moment[] = video.chapters.length ? video.chapters.map((c) => ({ key: `${video.link}#${c.at}`, name: chapterLabel(c.title), symbol: null, tie: null, at: c.at, time: c.time }))
    : [{ key: `${video.link}#0`, name: 'Depuis le début', symbol: null, tie: null, at: 0, time: '0:00' }];
  return (
    <PlayerView key="p" summaries={told} video={video} moments={parts} short="Sommaire" heading="Les parties de la vidéo" foot={!video.chapters.length && <span className="text-ink-muted">L’auteur n’a pas indiqué les parties de cette vidéo.</span>}>
      {(m) => <>
        {isMarketPoint(video) && <PasteSteps title="De quelles actions parle-t-il ?" why="Son sommaire ne les nomme pas. Avec la transcription de la vidéo, l’appli les retrouve et te donne la minute de chacune."
          steps={[<>Ouvre <a href={video.link} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">la vidéo sur YouTube</a> et affiche sa transcription</>, 'Copie tout le texte, avec les minutes']} button="Trouver ses titres" onPaste={v.paste}
          how="Copie d’abord la transcription sur YouTube, avec les minutes, puis reviens cliquer ici." none="Aucun titre reconnu. Vérifie que les minutes (« 6:05 ») sont dans le texte copié." />}
        {video.chapters.length > 0 && <PartChart key={m.key} at={m.symbol ?? chartOf(m.name)} part={m.name} mine={charts} onFollow={mine.follow} state={state} set={set} />}
      </>}
    </PlayerView>
  );
}
