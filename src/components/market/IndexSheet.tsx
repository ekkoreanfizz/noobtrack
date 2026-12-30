import { useEffect, useState } from 'react';
import Loading from '@/components/Loading';
import RecapRow from '@/components/RecapRow';
import MarketSheet from '@/components/market/MarketSheet';
import { MARKET_INDICES } from '@/marketIndices';
import type { NewsLike } from '@/newsKind';
import { INDEX_QUERY, indexTwo } from '@/recapText';
import { useChosenIndices } from '@/useChosenIndices';
import { useIndices } from '@/useIndices';

/** The sheet of an index of « Marché »: its chart, and why it moves today. ‹ › walk through the indices of the band. */
export default function IndexSheet({ id, go, onClose }: { id: string; go: (id: string) => void; onClose: () => void }) {
  const chosen = useChosenIndices(), info = MARKET_INDICES.find((i) => i.id === id);
  const day = useDay(id)?.find((i) => i.id === id)?.changePercent ?? null;
  if (!info) return null;
  const items = MARKET_INDICES.filter((i) => chosen.includes(i.id) || i.id === id).map((i) => ({ id: i.id, name: i.short }));
  return (
    <MarketSheet title={info.label} symbol={info.symbol} unit={info.unit ?? 'pts'} move={day === null ? null : { pct: day, words: 'sur la séance' }} list={{ items, at: id, go }} onClose={onClose}>
      <Why key={id} id={id} />
    </MarketSheet>
  );
}

/** The indices of the day, with this one even when it is not in the band. */
function useDay(id: string) {
  const chosen = useChosenIndices();
  return useIndices(chosen.includes(id) ? chosen : [...chosen, id]);
}

/** The articles of the day about an index, kept 10 minutes. */
const read = new Map<string, { at: number; news: NewsLike[] }>();
const FRESH = 10 * 60 * 1000;

/** « Pourquoi il bouge »: what the day's headlines say. Nothing for gold (no search for it) or when the day's move was not read. */
function Why({ id }: { id: string }) {
  const indices = useDay(id), index = indices?.find((i) => i.id === id), q = INDEX_QUERY[id];
  const [news, setNews] = useState<NewsLike[] | null | 'err'>(null);
  useEffect(() => {
    if (!q) return;
    const kept = read.get(id);
    if (kept && Date.now() - kept.at < FRESH) { setNews(kept.news); return; }
    let live = true;
    fetch('/api/actus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [{ key: id, symbol: q.symbol, name: q.q }] }) })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((j) => { const l: NewsLike[] = Array.isArray(j?.news?.[id]) ? j.news[id] : []; read.set(id, { at: Date.now(), news: l }); if (live) setNews(l); })
      .catch(() => { if (live) setNews('err'); });
    return () => { live = false; };
  }, [id, q]);
  if (!q || !indices || typeof index?.changePercent !== 'number') return null;
  // The 24 hours before the last price: a weekend keeps the articles of Friday's session.
  const cutoff = new Date(new Date(index.marketTime ?? Date.now()).getTime() - 24 * 3600 * 1000).toISOString();
  return (
    <div aria-label="Pourquoi il bouge" role="group" className="border-t border-line pt-4">
      <h3 className="mb-2 text-[14px] font-semibold text-ink">Pourquoi il bouge</h3>
      {news === null ? <Loading text="Lecture des articles du jour…" />
        : news === 'err' ? <p className="text-[13px] text-ink-muted">Les articles du jour n’ont pas pu être lus (connexion).</p>
        : <RecapRow t={indexTwo(index, indices, news, cutoff)} />}
      <p className="mt-2 text-[11.5px] text-ink-faint">Lu dans les titres des articles, sans IA : à vérifier dans l’article.</p>
    </div>
  );
}
