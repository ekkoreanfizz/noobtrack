import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { markSeen, useSeen } from '@/useSeen';
import { DEFAULT_AUTHORS, excerpt, feedDate, fetchFeed, isRecent, linesIn, substackFeed, type Author, type FeedItem } from '@/feeds';
import { useLocalStorage } from '@/useLocalStorage';

type Post = FeedItem & { author: string };
const SHOWN = 3;

/** « Mes lectures »: the latest posts of the Substack authors the user follows (title, date, first lines, link). */
export default function Readings({ state }: { state: AppState }) {
  const [authors, setAuthors] = useLocalStorage<Author[]>('noobtrack-lectures', DEFAULT_AUTHORS);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const seen = useSeen();
  const [draft, setDraft] = useState({ name: '', url: '' });
  const [more, setMore] = useState(false);
  const positions = useMemo(() => computePositions(state), [state]);
  const sig = authors.map((a) => a.url).join('|');

  useEffect(() => {
    let live = true;
    setPosts(null);
    Promise.all(authors.map((a) => fetchFeed(a.url).then((items) => ({ a, items }), () => ({ a, items: null })))).then((res) => {
      if (!live) return;
      setErrors(res.filter((r) => !r.items).map((r) => r.a.name));
      setPosts(res.flatMap((r) => (r.items ?? []).slice(0, 5).map((i) => ({ ...i, author: r.a.name }))).sort((x, y) => new Date(y.date).getTime() - new Date(x.date).getTime()));
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const url = substackFeed(draft.url);
  const add = () => {
    if (!url || authors.some((a) => a.url === url)) return;
    setAuthors([...authors, { name: draft.name.trim() || url.replace(/^https:\/\/|\.substack\.com\/feed$/g, ''), url }]);
    setDraft({ name: '', url: '' }); setAdding(false);
  };
  const list = posts?.slice(0, more ? 10 : SHOWN) ?? [];

  return (
    <section aria-label="Mes lectures" className="rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.07)] px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Mes lectures</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">Les derniers articles des auteurs que tu suis{authors.length ? ` : ${authors.map((a) => a.name).join(', ')}` : ''}</p>
        </div>
        <button type="button" onClick={() => setAdding(!adding)} className="text-[13px] font-semibold text-brand hover:underline">{adding ? 'Fermer' : '+ Ajouter un auteur'}</button>
      </div>

      {adding && (
        <div className="mt-3 rounded-lg border border-line p-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-ink-muted">Adresse de son Substack<input value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="nom.substack.com" className="mt-1 block w-64 rounded-lg border border-line bg-bg-input px-2.5 py-1.5 text-[13px] text-ink" /></label>
            <label className="text-xs text-ink-muted">Nom affiché<input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="facultatif" className="mt-1 block w-44 rounded-lg border border-line bg-bg-input px-2.5 py-1.5 text-[13px] text-ink" /></label>
            <button type="button" onClick={add} disabled={!url} className="btn bg-brand font-semibold text-on-brand disabled:opacity-40">Ajouter</button>
          </div>
          {draft.url && !url && <p className="mt-1.5 text-xs text-accent-red">Pour l’instant, seuls les Substack (adresse en …substack.com) sont pris en charge.</p>}
          {authors.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
              {authors.map((a) => (
                <span key={a.url} className="inline-flex items-center gap-1 rounded-full bg-bg-hover px-2.5 py-1 text-ink">{a.name}
                  <button type="button" onClick={() => setAuthors(authors.filter((x) => x.url !== a.url))} aria-label={`Ne plus suivre ${a.name}`} title="Ne plus suivre" className="text-ink-muted hover:text-ink"><X size={12} /></button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {!authors.length && <p className="mt-3 text-[13px] text-ink-muted">Tu ne suis aucun auteur. Ajoute un Substack pour voir ses derniers articles ici.</p>}
      {authors.length > 0 && !posts && <p className="mt-3 text-[13px] text-ink-muted">Lecture des articles…</p>}
      {errors.length > 0 && <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Articles de {errors.join(', ')} pas lus pour l’instant (connexion ou site indisponible).</p>}
      {posts && posts.length === 0 && !errors.length && authors.length > 0 && <p className="mt-3 text-[13px] text-ink-muted">Aucun article pour l’instant.</p>}

      {list.map((p, i) => {
        const cited = linesIn(`${p.title} ${p.text}`, positions);
        return (
          <article key={p.link} onClick={(e) => { if ((e.target as HTMLElement).closest('a')) markSeen(p.link); }} className="border-t border-line py-3 first-of-type:mt-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
              <span>{p.author}</span><span>·</span><span>{feedDate(p.date)}</span>
              {isRecent(p.date) && !seen(p.link) && <span className="rounded-full bg-gain/15 px-2 py-px font-semibold text-gain">nouveau</span>}
            </div>
            <a href={p.link} target="_blank" rel="noreferrer" className="mt-0.5 block text-[14.5px] font-semibold text-ink hover:underline">{p.title}</a>
            {i === 0 && p.text && <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{excerpt(p.text)}</p>}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <a href={p.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand hover:underline">Lire sur Substack <ExternalLink size={12} /></a>
              {cited.length > 0 && <span className="text-xs text-ink-muted">Tes lignes citées : {cited.map((c) => <span key={c} className="ml-1 rounded-full bg-bg-hover px-2 py-px text-ink">{c}</span>)}</span>}
            </div>
          </article>
        );
      })}
      {posts && posts.length > SHOWN && <button type="button" onClick={() => setMore(!more)} className="text-[12.5px] font-semibold text-brand hover:underline">{more ? 'Moins d’articles' : `Voir ${Math.min(10, posts.length) - SHOWN} articles de plus`}</button>}
      <p className="mt-2 text-[11.5px] text-ink-faint">Lu depuis le flux public de chaque auteur, à l’ouverture de l’appli : le titre et le début de l’article. Le texte complet reste sur son site.</p>
    </section>
  );
}
