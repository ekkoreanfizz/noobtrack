import { useEffect, useState } from 'react';
import { fetchCandles } from '@/priceStats';
import { todayOf, type TodayItem } from '@/today';

const TONE = { up: ['hausse', 'bg-gain/15 text-gain', 'border-l-gain'], down: ['baisse', 'bg-accent-red/10 text-accent-red', 'border-l-accent-red'], watch: ['à surveiller', 'bg-warn-bg text-accent-amber', 'border-l-accent-amber'] } as const;
export interface TodayTitle { symbol: string; name: string; from: 'ligne' | 'watchlist'; open: () => void }

/** « À regarder aujourd’hui »: only the titles (lines and watchlist) where something happens, with the reason. */
export interface TodaySummary { total: number; up: number; down: number; watch: number; top: { title: TodayTitle; item: TodayItem }[] }

export default function TodayList({ titles, onSummary }: { titles: TodayTitle[]; /** What happens today, for the band of the page. */ onSummary?: (s: TodaySummary) => void }) {
  const [found, setFound] = useState<Record<string, TodayItem | null> | null>(null);
  const [all, setAll] = useState(false);
  const sig = [...new Set(titles.map((t) => t.symbol))].sort().join(',');
  useEffect(() => {
    if (!sig) return;
    let live = true;
    const list = sig.split(',');
    Promise.all([fetchCandles(list, undefined, '10y'), fetchCandles(list, undefined, 'max').catch(() => ({} as Awaited<ReturnType<typeof fetchCandles>>))]).then(([r, all]) => {
      if (!live) return;
      const m: Record<string, TodayItem | null> = {};
      for (const [s, x] of Object.entries(r)) { const mo = all[s]; m[s] = 'points' in x ? todayOf(x.points, mo && 'points' in mo ? mo.points : undefined) : null; }
      setFound(m);
    }).catch(() => live && setFound({}));
    return () => { live = false; };
  }, [sig]);
  const seen = new Set<string>();
  const uniq = titles.filter((t) => !seen.has(t.symbol) && seen.add(t.symbol));
  const hot = uniq.filter((t) => found?.[t.symbol]);
  const order = { down: 0, up: 1, watch: 2 };
  hot.sort((a, b) => order[found![a.symbol]!.tone] - order[found![b.symbol]!.tone]);
  const calm = uniq.filter((t) => found && !found[t.symbol]);
  const key = found ? `${uniq.length}:${hot.map((t) => `${t.symbol}=${found[t.symbol]!.tone}`).join(',')}` : null;
  useEffect(() => {
    if (!found || !onSummary) return;
    const n = (tone: string) => hot.filter((t) => found[t.symbol]!.tone === tone).length;
    onSummary({ total: uniq.length, up: n('up'), down: n('down'), watch: n('watch'), top: hot.slice(0, 3).map((t) => ({ title: t, item: found[t.symbol]! })) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!titles.length) return null;
  return (
    <section className="rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.07)] px-5 py-4 sm:px-6" aria-label="À regarder aujourd’hui">
      <h2 className="text-[15px] font-semibold text-ink">À regarder aujourd’hui{found && ` · ${hot.length} titre${hot.length > 1 ? 's' : ''} sur ${uniq.length}`}</h2>
      <p className="text-[12.5px] text-ink-muted">Tes lignes et ta watchlist, seulement celles où il se passe quelque chose. Clique pour ouvrir la fiche.</p>
      {!found ? <p className="mt-2 text-[13px] text-ink-muted">Lecture des cours…</p> : !hot.length ? (
        <p className="mt-2 text-[13px] text-ink">Rien de notable aujourd’hui : aucun titre près d’un grand niveau, aucune cassure ni RSI extrême.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {hot.map((t) => { const it = found[t.symbol]!; return (
            <li key={t.symbol}><button type="button" onClick={t.open} className={`flex w-full items-center gap-3 rounded-r-xl border-[1.5px] border-l-[4px] border-line bg-bg-hover/50 px-3.5 py-2.5 text-left text-[13.5px] hover:bg-bg-hover ${TONE[it.tone][2]}`} title={`Ouvrir la fiche de ${t.name}`}>
              <b className="w-[150px] shrink-0 truncate text-ink">{t.name}</b>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold ${TONE[it.tone][1]}`}>{TONE[it.tone][0]}</span>
              <span className="flex-1 text-ink">{it.reasons.join(' · ')}</span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium ${t.from === 'ligne' ? 'bg-[#6b4a32] text-white' : 'border border-line-strong/60 text-ink-muted'}`}>{t.from === 'ligne' ? 'ta ligne' : 'watchlist'}</span>
            </button></li>
          ); })}
        </ul>
      )}
      {found && calm.length > 0 && hot.length > 0 && (
        <p className="mt-2 text-[12.5px] text-ink-muted">{all ? `Rien de notable pour : ${calm.map((t) => t.name).join(', ')}.` : `Les ${calm.length} autres : rien de notable aujourd’hui · `}
          {!all && <button type="button" onClick={() => setAll(true)} className="underline hover:text-ink">voir lesquels</button>}</p>
      )}
      <p className="mt-1 text-[11px] text-ink-faint">Repéré par des règles fixes sur les cours de clôture. Ni avis, ni conseil.</p>
    </section>
  );
}
