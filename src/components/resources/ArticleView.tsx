import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import ArticleTitleModal from '@/components/resources/ArticleTitleModal';
import PasteBox from '@/components/resources/PasteBox';
import { TIE_FRAME, TieStrip } from '@/components/resources/Tie';
import { excerpt, feedDate } from '@/feeds';
import type { Mention } from '@/textTitles';
import { useResolved, type Post } from '@/useArticles';
import type { useMine } from '@/useMine';
import { markSeen } from '@/useSeen';

type Known = Mention & { symbol: string };
const SHOWN = 30;

/** One article read for the user: its themes, the positions its author takes, and its titles (the user's first). */
export default function ArticleView({ post, mine, onPaste, onForget }: { post: Post; mine: ReturnType<typeof useMine>; onPaste: (text: string) => number; onForget: () => void }) {
  const titles: Known[] = useResolved(post.read);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const { themes, views } = post.read;
  const name = (t: Known) => mine.nameOf(t.symbol) ?? t.label;
  const yours = titles.filter((t) => mine.tie(t.symbol)).sort((a, b) => Number(mine.tie(b.symbol) === 'mine') - Number(mine.tie(a.symbol) === 'mine'));
  const said = titles.filter((t) => t.quotes.length && !mine.tie(t.symbol));
  const rest = titles.filter((t) => !t.quotes.length && !mine.tie(t.symbol));
  const max = themes[0]?.count ?? 1;
  const picked = titles.find((t) => t.symbol === open);
  const quote = (t: Known) => (
    <button key={t.symbol} type="button" onClick={() => setOpen(t.symbol)} className={`flex min-w-0 flex-col overflow-hidden rounded-xl border-[1.5px] text-left hover:bg-bg-hover/60 ${mine.tie(t.symbol) ? TIE_FRAME[mine.tie(t.symbol)!] : 'border-line'}`}>
      {mine.tie(t.symbol) && <TieStrip tie={mine.tie(t.symbol)!} />}
      <span className="block px-3.5 py-2.5"><span className="block text-[14px] font-semibold text-ink">{name(t)}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-ink-muted">{t.quotes[0] ? `« ${t.quotes[0]} »` : t.own ? 'Il y consacre une partie, sans donner d’avis personnel.' : 'Cité dans l’article.'}</span></span>
    </button>
  );
  const grid = 'mt-2.5 grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))]';
  return (
    <section aria-label="Article" className={`${DASH_FRAME} px-5 py-4 sm:px-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-ink-muted">{post.author} · {feedDate(post.date)}</p>
          <h2 className="font-display text-[20px] font-semibold leading-snug text-ink">{post.title}</h2>
        </div>
        <a href={post.link} target="_blank" rel="noreferrer" onClick={() => markSeen(post.link)} className="btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px]">Lire l’article <ExternalLink size={12} /></a>
      </div>
      {post.cut && (
        <div className="mt-3">
          <p className="mb-3 text-[13px] leading-relaxed text-ink-muted">{excerpt(post.text.replace(/read more\s*$/i, ''))}</p>
          <PasteBox title="Article en partie réservé aux abonnés : colle-le pour en tirer l’essentiel" label="Texte de l’article" onPaste={onPaste} none="Aucun titre reconnu dans ce texte. Vérifie que tu as bien copié tout l’article."
            steps={[<>Ouvre <a href={post.link} target="_blank" rel="noreferrer" onClick={() => markSeen(post.link)} className="font-semibold text-brand hover:underline">l’article</a>, connecté à ton compte Substack.</>, 'Sélectionne tout (Ctrl + A) et copie (Ctrl + C).', 'Colle-le ici : titres, thèmes et convictions apparaissent.']} />
        </div>
      )}
      {yours.length > 0 && <div className="mt-4"><h3 className="text-[14px] font-semibold text-ink">Tes titres dans cet article</h3><div className={grid}>{yours.map(quote)}</div></div>}
      {!post.cut && (
        <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          {themes.length > 0 && (
            <div><h3 className="text-[14px] font-semibold text-ink">Ses thèmes</h3>
              <ul className="mt-2.5 flex flex-col gap-2">{themes.map((t) => (
                <li key={t.label} className="text-[13px] text-ink"><span className="flex justify-between gap-2"><span>{t.label}</span><span className="num text-ink-muted">{t.count} passages</span></span><span className="mt-1 block h-1.5 rounded-full bg-bg-hover" aria-hidden="true"><span className="block h-full rounded-full bg-brand" style={{ width: `${(t.count / max) * 100}%` }} /></span></li>
              ))}</ul></div>
          )}
          <div><h3 className="text-[14px] font-semibold text-ink">Ses convictions, avec ses mots</h3>
            {said.length || views.length ? <>
              <div className="mt-2.5 grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr))]">{said.map(quote)}</div>
              {views.length > 0 && <p className="mt-3 text-[12.5px] font-semibold text-ink-muted">Sur le marché, ou sans titre précis</p>}
              {views.length > 0 && <ul className="mt-1.5 flex flex-col gap-1.5">{views.map((v) => <li key={v} className="text-[13px] leading-relaxed text-ink-muted">« {v} »</li>)}</ul>}
            </> : <p className="mt-2 text-[13px] text-ink-muted">Aucune phrase où il donne son avis à la première personne.</p>}
          </div>
        </div>
      )}
      {rest.length > 0 && (
        <div className="mt-4 border-t border-line pt-3"><h3 className="text-[14px] font-semibold text-ink">{yours.length || said.length ? 'Les autres titres cités' : 'Les titres cités'} <span className="num font-normal text-ink-muted">{rest.length}</span></h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {rest.slice(0, all ? undefined : SHOWN).map((t) => <button key={t.symbol} type="button" onClick={() => setOpen(t.symbol)} className="rounded-full border-[1.5px] border-line bg-bg-card px-3 py-1 text-[13px] font-medium text-ink hover:bg-bg-hover">{name(t)}</button>)}
            {rest.length > SHOWN && <button type="button" onClick={() => setAll(!all)} className="px-1 text-[12.5px] font-semibold text-brand hover:underline">{all ? 'Moins' : `+ ${rest.length - SHOWN} autres`}</button>}
          </div></div>
      )}
      {!post.cut && <p className="mt-3 text-[11.5px] text-ink-faint">Repéré par mots-clés, sans IA : une phrase peut manquer ou demander son contexte. {post.pasted && <button type="button" onClick={onForget} className="font-semibold text-brand hover:underline">Retirer le texte collé</button>}</p>}
      {picked && <ArticleTitleModal post={post} t={picked} name={name(picked)} tie={mine.tie(picked.symbol)} onClose={() => setOpen(null)} />}
    </section>
  );
}
