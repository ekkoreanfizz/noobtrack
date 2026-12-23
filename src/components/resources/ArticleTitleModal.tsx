import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Modal } from '@/components/ui';
import PriceChart from '@/components/analysis/PriceChart';
import { TieBadge } from '@/components/resources/Tie';
import { bigMoves, fetchCandles, type Candle } from '@/priceStats';
import type { Mention } from '@/textTitles';
import type { Post } from '@/useArticles';
import type { Tie } from '@/useMine';
import { useLocalStorage } from '@/useLocalStorage';
import { WATCH_KEY, type WatchItem } from '@/watchlist';

/** A title of an article: the author's own sentences about it, next to the app's chart. */
export default function ArticleTitleModal({ post, t, name, tie, onClose }: { post: Post; t: Mention & { symbol: string }; name: string; tie: Tie; onClose: () => void }) {
  const [data, setData] = useState<{ pts: Candle[] | null; currency: string | null } | null>(null);
  const [, setWatch] = useLocalStorage<WatchItem[]>(WATCH_KEY, []);
  useEffect(() => {
    let live = true;
    fetchCandles([t.symbol]).then((r) => { const x = r[t.symbol]; if (live) setData({ pts: x && 'points' in x && x.points.length > 1 ? x.points : null, currency: x && 'points' in x ? x.currency : null }); }, () => { if (live) setData({ pts: null, currency: null }); });
    return () => { live = false; };
  }, [t.symbol]);
  const unit = data?.currency === 'EUR' ? '\u00a0€' : data?.currency === 'USD' ? '\u00a0$' : '';
  const follow = () => setWatch((w) => (w.some((x) => x.symbol === t.symbol) ? w : [...w, { symbol: t.symbol, name, type: 'Action', added: new Date().toISOString().slice(0, 10) }]));
  return (
    <Modal open onClose={onClose} title={`${name} · dans ${post.title}`} maxWidth="max-w-[min(1280px,calc(96vw/var(--ui-zoom,1)))]">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div>
          {tie && <div className="mb-3"><TieBadge tie={tie} /></div>}
          <h3 className="text-[13.5px] font-semibold text-ink">Ce qu’en dit {post.author}</h3>
          {t.quotes.length ? <ul className="mt-2 flex flex-col gap-2">{t.quotes.map((q) => <li key={q} className="rounded-xl bg-bg-hover/60 px-3 py-2 text-[13.5px] leading-relaxed text-ink">« {q} »</li>)}</ul>
            : <p className="mt-1.5 text-[13px] text-ink-muted">Il {t.own ? 'y consacre une partie' : 'le cite'}, sans phrase où il donne son avis à la première personne.</p>}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <a href={post.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">Lire l’article <ExternalLink size={12} /></a>
            {!tie && <button type="button" onClick={follow} className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-1 text-[13px] font-medium text-ink hover:bg-bg-hover">+ Suivre ce titre</button>}
          </div>
          <p className="mt-3 text-[11.5px] text-ink-faint">Ses phrases sont reprises telles quelles. Lis l’article pour le contexte.</p>
        </div>
        <div className="min-w-0">
          {!data ? <p className="text-[13px] text-ink-muted">Lecture du cours…</p>
            : data.pts ? <PriceChart pts={data.pts} symbol={t.symbol} ccyNote={data.currency === 'EUR' ? '' : ' (devise de cotation)'} unit={unit} moves={bigMoves(data.pts).filter((m) => m.index >= data.pts!.length - 126)} />
            : <p className="rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-ink">Le cours de ce titre n’a pas été trouvé sur Yahoo Finance.</p>}
        </div>
      </div>
    </Modal>
  );
}
