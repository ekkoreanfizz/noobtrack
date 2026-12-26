import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { AppState } from '@/types';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import ArticleView from '@/components/resources/ArticleView';
import Quotes from '@/components/resources/Quotes';
import { TieBadge } from '@/components/resources/Tie';
import TitleChart from '@/components/resources/TitleChart';
import type { Mention } from '@/textTitles';
import type { Post, useArticles } from '@/useArticles';
import type { useMine } from '@/useMine';

/** An article open in the app; a click on one of its titles shows what is said of it, with its chart. */
export default function ArticlePage({ post, articles, mine, state, set }: { post: Post; articles: ReturnType<typeof useArticles>; mine: ReturnType<typeof useMine>; state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const [m, setM] = useState<(Mention & { symbol: string }) | null>(null);
  if (!m) return <ArticleView key={`${post.pasted}`} post={post} mine={mine} onPaste={(t) => articles.paste(post.link, t)} onForget={() => articles.forget(post.link)} onTitle={setM} />;
  const tie = mine.tie(m.symbol), name = mine.nameOf(m.symbol) ?? m.label;
  return (
    <>
      <section aria-label="Ce qu’il en dit" className={`${DASH_FRAME} px-5 py-4`}>
        <button type="button" onClick={() => setM(null)} className="mb-2 inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline"><ChevronLeft size={14} />Retour à l’article</button>
        <p className="mb-2 flex items-center gap-2 text-[18px] font-semibold text-ink">{name}{tie && <TieBadge tie={tie} />}</p>
        <Quotes post={post} m={m} />
      </section>
      <TitleChart symbol={m.symbol} name={name} tie={tie} onFollow={mine.follow} state={state} set={set} />
    </>
  );
}
