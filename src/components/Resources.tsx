import { useMemo, useState } from 'react';
import { BookOpen, Radio, Video } from 'lucide-react';
import type { AppState } from '@/types';
import Readings from '@/components/Readings';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import VideoTitleCard from '@/components/market/VideoTitleCard';
import VideoTitleModal, { fridayPlace, type Place } from '@/components/market/VideoTitleModal';
import { NO_ARTICLE, PASTE_ARTICLE } from '@/components/resources/ArticleView';
import PartModal, { partKey } from '@/components/resources/PartModal';
import PasteButton from '@/components/resources/PasteButton';
import SourceCard from '@/components/resources/SourceCard';
import { Modal } from '@/components/ui';
import { CHERON_CHANNEL, feedDate, FRIDAY_CHANNEL, isRecent } from '@/feeds';
import type { Mention } from '@/textTitles';
import { useArticles, type Post } from '@/useArticles';
import { useMarketPoint } from '@/useMarketPoint';
import { useMine, type Tie } from '@/useMine';
import { useSeen } from '@/useSeen';
import { seenKey, useStudied, useVideoTitles, type StudiedTitle } from '@/useVideoTitles';
import type { VideoTitle } from '@/videoTitles';

/** Articles older than this are no longer « ce dont on parle ». */
const RECENT_DAYS = 21;
const SHOWN = 15;
type Filter = 'tous' | 'toi' | 'avoir';
type Window = { kind: 'title'; list: StudiedTitle[]; i: number } | { kind: 'part'; i: number } | { kind: 'read' } | null;
const idOf = (t: VideoTitle) => t.symbol?.toUpperCase() ?? t.label;
const rank = (t: Tie) => (t === 'mine' ? 0 : t === 'watch' ? 1 : 2);
const pill = (on: boolean) => `rounded-full border-[1.5px] px-3 py-1 text-[12.5px] ${on ? 'border-brand bg-brand font-semibold text-on-brand' : 'border-line bg-bg-card font-medium text-ink hover:bg-bg-hover'}`;

/** « Ressources »: the three sources of the week, then one list of the titles they talk about, the user's first. A click shows everything about a title. No AI. */
export default function Resources({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const mine = useMine(state);
  const friday = useVideoTitles(state);
  const point = useMarketPoint(state, mine.own);
  const articles = useArticles(mine.own);
  const seen = useSeen();
  const [filter, setFilter] = useState<Filter>('tous');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<Window>(null);
  const [article, setArticle] = useState<string | null>(null);
  /** A title opened from an article: it may not be in the list. */
  const [asked, setAsked] = useState<{ post: Post; m: Mention & { symbol: string } } | null>(null);

  // The user's titles named in the recent articles only: the other ones of an article stay in its own window.
  const { posts } = articles;
  const { tie } = mine;
  const recent = useMemo(() => (posts ?? []).filter((p) => isRecent(p.date, RECENT_DAYS)), [posts]);
  const written: VideoTitle[] = useMemo(() => {
    const list = recent.flatMap((p) => p.read.titles).filter((m) => m.symbol && tie(m.symbol)).map((m) => ({ label: m.label, symbol: m.symbol, at: 0, time: '' }));
    return asked ? [...list, { label: asked.m.label, symbol: asked.m.symbol, at: 0, time: '' }] : list;
  }, [recent, tie, asked]);
  const cited = useStudied(state, written);

  const places = (t: StudiedTitle): Place[] => {
    const id = idOf(t);
    const f = friday.titles.find((x) => idOf(x) === id), c = point.titles.find((x) => idOf(x) === id);
    const from = asked && !recent.includes(asked.post) ? [...recent, asked.post] : recent;
    return [
      ...(f && friday.video ? [fridayPlace(friday.video, f)] : []),
      ...(c && point.video ? [{ id: seenKey(point.video, c), label: `Point du mardi · ${c.time}`, video: point.video, at: c.at, time: c.time, author: 'Vidéo de Nicolas Chéron' }] : []),
      ...from.flatMap((post) => { const m = asked?.post === post && asked.m.symbol === t.symbol ? asked.m : post.read.titles.find((x) => x.symbol && x.symbol === t.symbol); return m ? [{ id: `${post.link}#${t.symbol}`, label: post.title, post, m }] : []; }),
    ];
  };
  const chips = (t: StudiedTitle) => places(t).map((p) => ('video' in p ? `▶ ${p.label.startsWith('Vidéo') ? 'Ven.' : 'Mar.'} ${p.time}` : 'Article')).filter((x, i, l) => l.indexOf(x) === i);
  const isSeen = (t: StudiedTitle) => places(t).some((p) => seen(p.id));

  const byId = new Map<string, StudiedTitle>();
  for (const t of [...friday.titles, ...point.titles, ...cited.titles]) if (!byId.has(idOf(t)) && !(asked && idOf(t) === asked.m.symbol && !tie(t.symbol) && places(t).every((p) => 'post' in p))) byId.set(idOf(t), t);
  const sorted = [...byId.values()].map((t) => ({ ...t, name: (t.symbol && mine.nameOf(t.symbol)) || t.name })).sort((a, b) => rank(tie(a.symbol)) - rank(tie(b.symbol)));
  const groups: { id: Filter; label: string; list: StudiedTitle[] }[] = [
    { id: 'tous', label: 'Tous', list: sorted },
    { id: 'toi', label: 'À toi ou suivis', list: sorted.filter((t) => tie(t.symbol)) },
    { id: 'avoir', label: 'Pas encore vus', list: sorted.filter((t) => !isSeen(t)) },
  ];
  const list = groups.find((g) => g.id === filter)!.list;
  const shown = all ? list : list.slice(0, SHOWN);
  const yours = groups[1].list.length;

  const last = posts?.[0];
  const left = friday.video ? friday.titles.findIndex((t) => !seen(seenKey(friday.video!, t))) : -1;
  const review = () => setOpen({ kind: 'title', list: friday.titles, i: Math.max(0, left) });
  const listen = () => setOpen({ kind: 'part', i: Math.max(0, point.video?.chapters.findIndex((c) => !seen(partKey(point.video!, c.at))) ?? 0) });
  const line = (v: { title: string } | null | undefined, failed: boolean) => (failed ? 'La chaîne n’a pas pu être lue (connexion ou YouTube indisponible). Réessaie plus tard.' : v === undefined ? 'Lecture de la dernière vidéo…' : v === null ? 'Aucune vidéo avec sommaire parmi les dernières.' : v.title);
  const funds = new Set(state.holdings.filter((h) => h.type !== 'Action').map((h) => h.ticker.toUpperCase()));
  const charts = [...[...mine.held].map(([symbol, name]) => ({ symbol, name, tie: 'mine' as const })), ...[...mine.followed].filter(([s]) => !mine.held.has(s)).map(([symbol, name]) => ({ symbol, name, tie: 'watch' as const }))].sort((a, b) => Number(funds.has(a.symbol)) - Number(funds.has(b.symbol)));
  const askedTitle = asked && cited.titles.find((t) => t.symbol === asked.m.symbol);

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
      <h1 className="font-display text-[22px] font-semibold text-ink">Ressources</h1>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr))]">
        <SourceCard icon={<Video size={16} />} label="La vidéo du vendredi" author={FRIDAY_CHANNEL.name} date={friday.video ? feedDate(friday.video.date) : ''} fresh={!!friday.video && isRecent(friday.video.date) && !seen(friday.video.link)}
          title={line(friday.video, friday.failed)} action={friday.titles.length ? { label: left > 0 ? `Reprendre à ${friday.titles[left].name}` : left < 0 ? 'Revoir les titres' : `Voir ses ${friday.titles.length} titres`, run: review } : undefined} />
        <SourceCard icon={<Radio size={16} />} label="Le point du mardi" author={CHERON_CHANNEL.name} date={point.video ? feedDate(point.video.date) : ''} fresh={!!point.video && isRecent(point.video.date) && !seen(point.video.link)}
          title={line(point.video, point.failed)} action={point.video ? { label: 'Regarder', run: listen } : undefined}>
          {point.video && !point.pasted && <PasteButton label="Trouver ses titres" onPaste={point.paste} none="Aucun titre reconnu. Vérifie que les minutes (« 6:05 ») sont dans le texte copié."
            how="Sur YouTube, affiche la transcription de la vidéo et copie-la avec les minutes, puis reviens cliquer ici." />}
          {point.pasted && <button type="button" onClick={point.forget} title="Oublier les titres trouvés dans la transcription" className="text-[12px] text-ink-muted hover:underline">{point.titles.length} titre{point.titles.length > 1 ? 's' : ''} trouvé{point.titles.length > 1 ? 's' : ''} · effacer</button>}
        </SourceCard>
        <SourceCard icon={<BookOpen size={16} />} label="Mes lectures" author={articles.authors.map((a) => a.name).join(', ') || 'Aucun auteur suivi'} date={last ? feedDate(last.date) : ''} fresh={!!last && isRecent(last.date) && !seen(last.link)}
          title={last?.title ?? (articles.errors.length ? `Articles de ${articles.errors.join(', ')} pas lus pour l’instant.` : posts ? 'Aucun article pour l’instant.' : 'Lecture des articles…')} action={{ label: last?.cut ? 'Mes articles' : 'Voir l’essentiel', run: () => setOpen({ kind: 'read' }) }}>
          {last?.cut && <PasteButton label="Coller l’article" how={PASTE_ARTICLE} onPaste={(t) => articles.paste(last.link, t)} none={NO_ARTICLE} />}
        </SourceCard>
      </div>

      <section aria-label="Les titres dont on parle" className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-[16px] font-semibold text-ink">Les titres dont on parle</h2>
            <p className="mt-0.5 text-[13px] text-ink-muted">{yours ? `${yours} à toi ou suivi${yours > 1 ? 's' : ''}, en premier. ` : ''}Clique sur un titre : tout est réuni, à côté de son graphique.</p></div>
          {sorted.length > 0 && <div className="flex flex-wrap gap-1.5">{groups.filter((g) => g.id === 'tous' || g.id === filter || g.list.length > 0).map((g) => <button key={g.id} type="button" aria-pressed={filter === g.id} onClick={() => setFilter(g.id)} className={pill(filter === g.id)}>{g.label} <span className="num opacity-70">{g.list.length}</span></button>)}</div>}
        </div>
        {!list.length ? <p className="mt-3 text-[13px] text-ink-muted">{friday.video === undefined && !friday.failed ? 'Recherche des titres…' : filter === 'avoir' ? 'Tu as tout vu.' : 'Aucun titre pour l’instant.'}</p> : (
          <div className="mt-3.5 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr))]">
            {shown.map((t, i) => <VideoTitleCard key={idOf(t)} t={t} where={chips(t)} reading={friday.reading || point.reading || cited.reading} seen={isSeen(t)} tie={tie(t.symbol)} onOpen={() => setOpen({ kind: 'title', list, i })} />)}
          </div>
        )}
        {list.length > SHOWN && <button type="button" onClick={() => setAll(!all)} className="mt-3 text-[13px] font-semibold text-brand hover:underline">{all ? 'Moins de titres' : `Voir les ${list.length - SHOWN} autres`}</button>}
      </section>

      {open?.kind === 'part' && point.video && <PartModal video={point.video} index={open.i} onIndex={(i) => setOpen({ kind: 'part', i })} mine={charts} onClose={() => setOpen(null)} />}
      {open?.kind === 'read' && !asked && (
        <Modal open onClose={() => setOpen(null)} title="Mes lectures" maxWidth="max-w-[min(1180px,calc(96vw/var(--ui-zoom,1)))]">
          <Readings articles={articles} mine={mine} picked={article} onPick={setArticle} onTitle={(post, m) => { setArticle(post.link); setAsked({ post, m }); }} />
        </Modal>
      )}
      {askedTitle && asked && <VideoTitleModal titles={[askedTitle]} places={(t) => [...places(t)].sort((a, b) => Number('post' in b && b.post === asked.post) - Number('post' in a && a.post === asked.post))} index={0} onIndex={() => {}} state={state} set={set} onClose={() => setAsked(null)} />}
      {open?.kind === 'title' && open.list[open.i] && <VideoTitleModal titles={open.list.map((t) => sorted.find((x) => idOf(x) === idOf(t)) ?? t)} places={places} index={open.i} onIndex={(i) => setOpen({ ...open, i })} state={state} set={set} onClose={() => setOpen(null)} />}
    </div>
  );
}
