import Loading from '@/components/Loading';
import { useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import ArticleView from '@/components/resources/ArticleView';
import { TieBadge } from '@/components/resources/Tie';
import { feedDate, isRecent, substackFeed } from '@/feeds';
import type { Mention } from '@/textTitles';
import type { Post, useArticles } from '@/useArticles';
import type { useMine } from '@/useMine';
import { markSeen, useSeen } from '@/useSeen';

const SHOWN = 6;

/** « Mes lectures »: the latest posts of the Substack authors the user follows, and what the picked one says. */
export default function Readings({ articles, mine, picked, onPick, onTitle, children }: { articles: ReturnType<typeof useArticles>; mine: ReturnType<typeof useMine>; picked: string | null; onPick: (link: string) => void; onTitle: (post: Post, t: Mention & { symbol: string }) => void; /** Shown in place of the article (a title of it). */ children?: ReactNode }) {
  const { authors, setAuthors, posts, errors, paste, forget } = articles;
  const [adding, setAdding] = useState(false);
  const seen = useSeen();
  const [draft, setDraft] = useState({ name: '', url: '' });
  const [more, setMore] = useState(false);
  const url = substackFeed(draft.url);
  const add = () => {
    if (!url || authors.some((a) => a.url === url)) return;
    setAuthors([...authors, { name: draft.name.trim() || url.replace(/^https:\/\/|\.substack\.com\/feed$/g, ''), url }]);
    setDraft({ name: '', url: '' }); setAdding(false);
  };
  const post = posts?.find((p) => p.link === picked) ?? posts?.[0];
  const list = posts?.slice(0, more ? undefined : SHOWN) ?? [];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
    <section aria-label="Mes lectures" className={`${DASH_FRAME} px-3 py-4`}>
      <div className="px-1">
        <h2 className="text-[15px] font-semibold text-ink">Mes lectures</h2>
        <p className="mt-0.5 text-[13px] text-ink-muted">{authors.length ? authors.map((a) => a.name).join(', ') : 'Aucun auteur suivi'}</p>
        <button type="button" onClick={() => setAdding(!adding)} className="mt-1 text-[13px] font-semibold text-brand hover:underline">{adding ? 'Fermer' : '+ Ajouter un auteur'}</button>
      </div>

      {adding && (
        <div className="mt-3 rounded-lg border border-line p-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="w-full text-xs text-ink-muted">Adresse de son Substack<input value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="nom.substack.com" className="mt-1 block w-full rounded-lg border border-line bg-bg-input px-2.5 py-1.5 text-[13px] text-ink" /></label>
            <label className="w-full text-xs text-ink-muted">Nom affiché<input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="facultatif" className="mt-1 block w-full rounded-lg border border-line bg-bg-input px-2.5 py-1.5 text-[13px] text-ink" /></label>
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

      {!authors.length && <p className="mt-3 px-1 text-[13px] text-ink-muted">Tu ne suis aucun auteur. Ajoute un Substack pour voir ses derniers articles ici.</p>}
      {authors.length > 0 && !posts && <Loading text="Lecture des articles…" className="mt-3 px-1" />}
      {errors.length > 0 && <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Articles de {errors.join(', ')} pas lus pour l’instant (connexion ou site indisponible).</p>}
      {posts && posts.length === 0 && !errors.length && authors.length > 0 && <p className="mt-3 px-1 text-[13px] text-ink-muted">Aucun article pour l’instant.</p>}

      <ul className="mt-3 flex flex-col gap-1">
        {list.map((p) => {
          const ties = new Set(p.read.titles.map((t) => mine.tie(t.symbol)));
          return (
            <li key={p.link}>
              <button type="button" aria-pressed={p === post} onClick={() => { markSeen(p.link); onPick(p.link); }} className={`block w-full rounded-xl border-[1.5px] px-3 py-2 text-left ${p === post ? 'border-brand bg-bg-hover/60' : 'border-transparent hover:bg-bg-hover/60'}`}>
                <span className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-ink">{p.title}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted">{authors.length > 1 && <span>{p.author} ·</span>}<span>{feedDate(p.date)}</span>
                  {isRecent(p.date) && !seen(p.link) && <span className="rounded-full bg-gain/15 px-2 py-px font-semibold text-gain">nouveau</span>}
                  {p.cut && <span className="rounded-full bg-bg-hover px-2 py-px">abonnés</span>}
                  {ties.has('mine') && <TieBadge tie="mine" short />}{ties.has('watch') && <TieBadge tie="watch" short />}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {posts && posts.length > SHOWN && <button type="button" onClick={() => setMore(!more)} className="mt-2 px-1 text-[12.5px] font-semibold text-brand hover:underline">{more ? 'Moins d’articles' : `Voir ${posts.length - SHOWN} articles de plus`}</button>}
    </section>
    {children ?? (post && <ArticleView key={`${post.link}${post.pasted}`} post={post} mine={mine} onPaste={(t) => paste(post.link, t)} onForget={() => forget(post.link)} onTitle={(t) => onTitle(post, t)} />)}
    </div>
  );
}
