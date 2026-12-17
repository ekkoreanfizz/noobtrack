import { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { AppState } from '@/types';
import type { TabId } from '@/components/Sidebar';
import { computePositions } from '@/positions';
import type { MarketIndex } from '@/recap';
import { useDaily } from '@/useDaily';
import { dayGain } from '@/dayGain';
import { fetchCandles, type Candle } from '@/priceStats';
import { lower, rotation, ZONES } from '@/sectorRotation';
import { fetchFeed, FRIDAY_CHANNEL, isRecent, weeklyVideo } from '@/feeds';
import { useSeen } from '@/useSeen';
import { eur0, fr } from '@/format';

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), 1)}\u00a0%`;
const tone = (v: number) => (v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink');
let indicesCache: { at: number; list: MarketIndex[] } | null = null;

/** « Le marché aujourd’hui » on the overview: one line (indices, the user's day, where the money goes, new video) and the way to the tab. */
export default function MarketSummary({ state, go }: { state: AppState; go: (t: TabId) => void }) {
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const daily = useDaily(state);
  const mine = dayGain(positions, daily);
  const [indices, setIndices] = useState<MarketIndex[] | null>(indicesCache?.list ?? null);
  const [leader, setLeader] = useState<string | null>(null);
  const [video, setVideo] = useState<{ link: string; date: string } | null>(null);
  const seen = useSeen();

  useEffect(() => {
    let live = true;
    if (!indicesCache || Date.now() - indicesCache.at > 10 * 60 * 1000) {
      fetch('/api/marche', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
        .then((r) => (r.ok ? r.json() : null)).then((j) => {
          const list: MarketIndex[] = Array.isArray(j?.indices) ? j.indices : [];
          indicesCache = { at: Date.now(), list };
          if (live) setIndices(list);
        }).catch(() => live && setIndices([]));
    }
    const eu = ZONES.europe;
    fetchCandles([eu.market, ...eu.funds.map((f) => f.ticker)], 15 * 60 * 1000).then((res) => {
      const out: Record<string, Candle[]> = {};
      for (const [t, r] of Object.entries(res)) if ('points' in r) out[t] = r.points;
      const rot = rotation('europe', 1, out);
      const top = rot?.rows[0];
      if (live && top && top.gap >= 0.5) setLeader(lower(top.label));
    }).catch(() => {});
    fetchFeed(FRIDAY_CHANNEL.url).then((items) => { const v = weeklyVideo(items); if (live && v) setVideo({ link: v.link, date: v.date }); }).catch(() => {});
    return () => { live = false; };
  }, []);

  const idx = (id: string) => indices?.find((i) => i.id === id && typeof i.changePercent === 'number');
  const cac = idx('cac'), sp = idx('sp');
  const parts: React.ReactNode[] = [];
  if (cac) parts.push(<span key="cac">CAC 40 <b className={tone(cac.changePercent!)}>{pct(cac.changePercent!)}</b></span>);
  if (sp) parts.push(<span key="sp">S&amp;P 500 <b className={tone(sp.changePercent!)}>{pct(sp.changePercent!)}</b></span>);
  if (mine) parts.push(<span key="mine" title="Variation de la séance sur tes lignes dont le cours est suivi">tes placements <b className={tone(mine.eur)}>{mine.eur >= 0 ? '+' : '−'}{eur0(Math.abs(mine.eur))}</b></span>);
  if (leader) parts.push(<span key="lead" title="Le secteur européen qui fait le mieux face au marché sur la séance (fonds STOXX 600 du secteur)">l’argent va vers {leader}</span>);
  const fresh = video && isRecent(video.date) && !seen(video.link);

  return (
    <section aria-label="Le marché aujourd’hui" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg-card px-5 py-4 sm:px-6">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-ink">Le marché aujourd’hui</h2>
        <p className="num mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-ink-muted">
          {indices === null && !parts.length ? 'Lecture des cours…' : parts.length ? parts.flatMap((p, i) => (i ? [<span key={`s${i}`} aria-hidden="true">·</span>, p] : [p])) : 'Les cours n’ont pas pu être lus pour l’instant.'}
          {fresh && <span className="rounded-full bg-gain/15 px-2 py-px text-xs font-semibold text-gain">nouvelle vidéo</span>}
        </p>
      </div>
      <button type="button" onClick={() => go('market')} className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold text-brand hover:underline">Voir l’actualité du marché <ArrowRight size={14} /></button>
    </section>
  );
}
