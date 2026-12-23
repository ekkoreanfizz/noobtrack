import { ExternalLink } from 'lucide-react';
import type { Mention } from '@/textTitles';
import type { Post } from '@/useArticles';

/** What the author of an article says of a title, in their own words. */
export default function Quotes({ post, m }: { post: Post; m: Mention }) {
  return (
    <div>
      <h3 className="text-[13.5px] font-semibold text-ink">Ce qu’en dit {post.author}</h3>
      {m.quotes.length ? <ul className="mt-2 flex flex-col gap-2">{m.quotes.map((q) => <li key={q} className="rounded-xl bg-bg-hover/60 px-3 py-2 text-[13.5px] leading-relaxed text-ink">{`«\u00a0${q}\u00a0»`}</li>)}</ul>
        : <p className="mt-1.5 text-[13px] text-ink-muted">Il {m.own ? 'y consacre une partie' : 'le cite'}, sans phrase où il donne son avis à la première personne.</p>}
      <a href={post.link} target="_blank" rel="noreferrer" className="mt-2.5 inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">Lire « {post.title} » <ExternalLink size={12} /></a>
    </div>
  );
}
