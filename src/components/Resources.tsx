import { useMemo, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { AppState } from '@/types';
import Loading from '@/components/Loading';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import AddPerson, { type Follows } from '@/components/resources/AddPerson';
import Analyses from '@/components/resources/Analyses';
import ArticlePage from '@/components/resources/ArticlePage';
import Hub, { Others, type Item } from '@/components/resources/Hub';
import { Avatar, type Person } from '@/components/resources/Person';
import VideoPage from '@/components/resources/VideoPage';
import { Modal } from '@/components/ui';
import { feedDate, isRecent } from '@/feeds';
import { CHANNELS_KEY, PODCAST, startFollows, type Channel } from '@/follows';
import { useArticles } from '@/useArticles';
import { useLocalStorage } from '@/useLocalStorage';
import { useMine } from '@/useMine';
import { useReleases } from '@/useReleases';
import { markSeen } from '@/useSeen';
import { useSummaries } from '@/useSummaries';
import { titlesIn, usePasted } from '@/useVideo';

/** « Ressources »: the latest videos and articles of the people the user follows; a click opens them here. No AI. */
export default function Resources({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  useState(startFollows); // before the lists are read
  const mine = useMine(state);
  const summaries = useSummaries();
  const [channels, setChannels] = useLocalStorage<Channel[]>(CHANNELS_KEY, []);
  const articles = useArticles(mine.own);
  const { authors, setAuthors, posts, errors } = articles;
  const releases = useReleases(channels, summaries);
  const pasted = usePasted();
  const [who, setWho] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [first, setFirst] = useState<string | undefined>();
  const [adding, setAdding] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  // Two months of his videos: older zones are read on the chart of each title.
  const studied = useMemo(() => releases.videos.filter((v) => v.channel.id === PODCAST.id && isRecent(v.date, 60) && titlesIn(v, summaries, {}).length > 0), [releases.videos, summaries]);
  const analyses = who === PODCAST.id && studied.length > 0;
  const people: Person[] = useMemo(() => [...channels.map((c) => ({ key: c.id, name: c.name })), ...authors.map((a) => ({ key: a.url, name: a.name }))].map((p, tone) => ({ ...p, tone })), [channels, authors]);
  const items: Item[] = useMemo(() => {
    const of = (key: string) => people.find((p) => p.key === key);
    const ties = (symbols: (string | null)[]) => [...new Set(symbols)].map((s) => mine.tie(s)).filter((t) => !!t);
    return [
      ...releases.videos.flatMap((v) => { const person = of(v.channel.id); return person ? [{ link: v.link, title: v.title, date: v.date, videoId: v.videoId, person, summed: summaries.some((s) => s.id === v.videoId), cut: false, ties: ties(titlesIn(v, summaries, pasted[0]).map((t) => t.symbol)) }] : []; }),
      ...(posts ?? []).flatMap((p) => { const a = authors.find((x) => x.name === p.author), person = a && of(a.url); return person ? [{ link: p.link, title: p.title, date: p.date, person, summed: false, cut: p.cut, ties: ties(p.read.titles.map((t) => t.symbol)) }] : []; }),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [people, releases.videos, posts, authors, summaries, mine, pasted]);

  const follows: Follows = {
    channels, authors,
    add: ({ channel, author }) => { if (channel) setChannels((l) => [...l.filter((c) => c.id !== channel.id), channel]); if (author) setAuthors((l) => [...l.filter((a) => a.url !== author.url), author]); },
    remove: (key) => { setChannels((l) => l.filter((c) => c.id !== key)); setAuthors((l) => l.filter((a) => a.url !== key)); setWho(null); },
  };
  const show = (i: Item | null, symbol?: string) => { setFirst(symbol); if (i) markSeen(i.link); setOpen(i?.link ?? null); top.current?.scrollIntoView({ block: 'start' }); };

  const item = items.find((i) => i.link === open);
  const video = item && releases.videos.find((v) => v.link === open);
  const post = item && posts?.find((p) => p.link === open);
  // One of each other person first.
  const others = [...new Map(items.filter((i) => i.link !== open).reverse().map((i) => [i.person.key, i])).values()].sort((a, b) => Number(a.person.key === item?.person.key) - Number(b.person.key === item?.person.key) || new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 3);
  const reading = releases.reading || (authors.length > 0 && !posts);

  return (
    <div ref={top} className="mx-auto flex max-w-page scroll-mt-10 flex-col gap-6">
      {item && (video || post) ? (
        <>
          <div><button type="button" onClick={() => show(null)} className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-hover"><ChevronLeft size={14} />Toutes les sorties</button></div>
          {video && <div className="flex items-center gap-3"><Avatar person={item.person} size={42} /><div className="min-w-0"><h1 className="font-display text-[19px] font-semibold leading-snug text-ink">{item.title}</h1><p className="text-[13px] text-ink-muted">{item.person.name} · {feedDate(item.date)}</p></div></div>}
          {video && <VideoPage key={video.link} first={first} video={video} summaries={summaries} mine={mine} pasted={pasted} state={state} set={set} />}
          {post && <ArticlePage key={post.link} post={post} articles={articles} mine={mine} state={state} set={set} />}
          <Others items={others} onOpen={show} />
        </>
      ) : (
        <>
          <div><h1 className="font-display text-[22px] font-semibold text-ink">Ressources</h1><p className="text-[13px] text-ink-muted">{people.length ? 'Les dernières sorties de ceux que tu suis' : 'Choisis qui tu veux suivre : leurs dernières vidéos et leurs articles arrivent ici.'}</p></div>
          {!people.length ? <section aria-label="Qui suivre" className={`${DASH_FRAME} max-w-[640px] px-6 py-6`}><AddPerson follows={follows} /></section> : (
            <>
              {releases.down.length > 0 && <p role="status" className="rounded-lg bg-warn-bg px-4 py-2 text-[13px] text-ink">YouTube ne répond pas en ce moment pour {releases.down.join(', ')} : voici les dernières vidéos connues. L’appli réessaie toute seule.</p>}
              {errors.length > 0 && <p role="status" className="rounded-lg bg-warn-bg px-4 py-2 text-[13px] text-ink">Articles de {errors.join(', ')} pas lus pour l’instant (connexion ou site indisponible).</p>}
              <Hub people={people} items={items} brief={analyses} who={who} onWho={setWho} onOpen={show} onAdd={() => setAdding(true)} onRemove={(p) => follows.remove(p.key)} />
              {analyses && <Analyses videos={studied} summaries={summaries} mine={mine} onOpen={(v, symbol) => show(items.find((i) => i.link === v.link) ?? null, symbol)} />}
              {!items.length && (reading ? <Loading text="Lecture des dernières sorties…" rows={4} className={`${DASH_FRAME} px-6 py-4`} /> : <p className="text-[13px] text-ink-muted">Rien à montrer pour l’instant.</p>)}
            </>
          )}
        </>
      )}
      <Modal side open={adding} onClose={() => setAdding(false)} title="Ajouter quelqu’un" maxWidth="max-w-[600px]"><AddPerson follows={follows} /></Modal>
    </div>
  );
}
