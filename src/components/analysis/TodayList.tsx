import { useEffect, useState } from 'react';
import { fetchCandles, type Candle } from '@/priceStats';
import { todayOf, type TodayItem } from '@/today';
import { proofOf } from '@/titleChart/backtest';
import { ringing } from '@/titleChart/store';
import { usePriceReads } from '@/usePriceReads';
import { nf } from '@/titleChart/text';

const TONE = { up: ['hausse', 'bg-gain/15 text-gain', 'border-l-gain'], down: ['baisse', 'bg-accent-red/10 text-accent-red', 'border-l-accent-red'], watch: ['à surveiller', 'bg-warn-bg text-accent-amber', 'border-l-accent-amber'] } as const;
/** The alerts set on the chart come first: the price reached them in the last 7 days. */
function withAlerts(symbol: string, daily: Candle[], it: TodayItem | null): TodayItem | null {
  const rung = ringing(symbol, daily);
  if (!rung.length) return it;
  const last = daily[daily.length - 1].date, words = rung.map(({ alert, date }) => `ton alerte à ${nf(alert.v)} a été atteinte ${date === last ? 'à la dernière séance' : `le ${new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}`);
  // The person asked to be told: shown in full view for those 7 days, with today's other signs but not the older ones.
  return { tone: it?.fresh ? it.tone : 'watch', reasons: [...words.slice(0, 2), ...(it?.fresh ? it.reasons : [])].slice(0, 3), tests: it?.fresh ? it.tests : [], fresh: true };
}
/** A sign is coloured only when the test of the figures shows it does better than chance (never tested on ETFs). */
const toneOf = (it: TodayItem, fund?: boolean) => (it.tone !== 'watch' && !fund && it.tests.some((n) => n && proofOf(n)?.good) ? it.tone : 'watch');
function proofs(it: TodayItem, fund?: boolean): string[] {
  if (!it.tests.length) return [];
  if (fund) return ['jamais testé sur les ETF, son résultat n’est pas connu.'];
  const known = it.tests.map((n) => ({ n, text: (n && proofOf(n)?.text) || 'jamais testé dans l’appli.' }));
  return [...new Set(known.map(({ n, text }) => (known.length > 1 && n ? `${n.toLowerCase()}, ${text}` : text)))];
}
export interface TodayTitle { symbol: string; name: string; from: 'ligne' | 'watchlist'; isin?: string; /** An ETF or a fund: no usual price to work out. */ fund?: boolean; open: () => void }

/** « À regarder aujourd’hui »: the titles (lines and watchlist) where something new happened at the last session, with the reason; the older signs apart, folded. */
export default function TodayList({ titles }: { titles: TodayTitle[] }) {
  const [found, setFound] = useState<Record<string, TodayItem | null> | null>(null);
  const [all, setAll] = useState(false), [older, setOlder] = useState(false);
  const sig = [...new Set(titles.map((t) => t.symbol))].sort().join(',');
  useEffect(() => {
    if (!sig) return;
    let live = true;
    const list = sig.split(',');
    Promise.all([fetchCandles(list, undefined, '10y'), fetchCandles(list, undefined, 'max').catch(() => ({} as Awaited<ReturnType<typeof fetchCandles>>))]).then(([r, all]) => {
      if (!live) return;
      const m: Record<string, TodayItem | null> = {};
      for (const [s, x] of Object.entries(r)) { const mo = all[s]; m[s] = 'points' in x && x.points.length ? withAlerts(s, x.points, todayOf(x.points, mo && 'points' in mo ? mo.points : undefined)) : null; }
      setFound(m);
    }).catch(() => live && setFound({}));
    return () => { live = false; };
  }, [sig]);
  const seen = new Set<string>();
  const uniq = titles.filter((t) => !seen.has(t.symbol) && seen.add(t.symbol));
  const hot = uniq.filter((t) => found?.[t.symbol]);
  const order = { down: 0, up: 1, watch: 2 };
  hot.sort((a, b) => order[found![a.symbol]!.tone] - order[found![b.symbol]!.tone]);
  const fresh = hot.filter((t) => found![t.symbol]!.fresh), standing = hot.filter((t) => !found![t.symbol]!.fresh);
  const calm = uniq.filter((t) => found && !found[t.symbol]);
  const prices = usePriceReads((older ? hot : fresh).filter((t) => !t.fund));
  if (!titles.length) return null;
  const row = (t: TodayTitle) => { const it = found![t.symbol]!, tone = TONE[toneOf(it, t.fund)], worth = proofs(it, t.fund); return (
    <li key={t.symbol}><button type="button" onClick={t.open} className={`flex w-full items-center gap-3 rounded-r-xl border-[1.5px] border-l-[4px] border-line bg-bg-hover/50 px-3.5 py-2.5 text-left text-[13.5px] hover:bg-bg-hover ${tone[2]}`} title={`Ouvrir la fiche de ${t.name}`}>
      <b className="w-[150px] shrink-0 truncate text-ink">{t.name}</b>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold ${tone[1]}`}>{tone[0]}</span>
      <span className="flex-1 text-ink">{it.reasons.join(' · ')}
        {worth.map((w) => <span key={w} className="mt-0.5 block text-[12.5px] text-ink-muted"><b className="font-semibold">Ce que vaut ce signe :</b> {w}</span>)}
        {!t.fund && prices[t.symbol] !== null && <span className="mt-0.5 block text-[12.5px] text-ink-muted"><b className="font-semibold">Prix :</b> {prices[t.symbol] ?? 'lecture des comptes…'}</span>}</span>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium ${t.from === 'ligne' ? 'bg-[rgb(var(--band-2))] text-white' : 'border border-line-strong/60 text-ink-muted'}`}>{t.from === 'ligne' ? 'ta ligne' : 'watchlist'}</span>
    </button></li>
  ); };
  return (
    <section className="rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.07)] px-5 py-4 sm:px-6" aria-label="À regarder aujourd’hui">
      <h2 className="text-[15px] font-semibold text-ink">À regarder aujourd’hui{found && ` · ${fresh.length} titre${fresh.length > 1 ? 's' : ''} sur ${uniq.length}`}</h2>
      <p className="text-[12.5px] text-ink-muted">Seulement ce qui est nouveau à la dernière séance. Clique pour ouvrir la fiche.</p>
      {!found ? <p className="mt-2 text-[13px] text-ink-muted">Lecture des cours…</p> : (
        <>
          {fresh.length ? <ul className="mt-3 flex flex-col gap-1.5">{fresh.map(row)}</ul> : <p className="mt-2 text-[13px] text-ink">Rien de nouveau : aucune cassure, aucun grand niveau touché, aucun RSI extrême depuis la séance d’avant.</p>}
          {standing.length > 0 && (
            <div className="mt-3">
              <button type="button" aria-expanded={older} onClick={() => setOlder((v) => !v)} className="text-[12.5px] font-semibold text-brand hover:underline">{older ? '▾' : '▸'} Déjà là les jours d’avant · {standing.length} titre{standing.length > 1 ? 's' : ''}</button>
              {older && <ul className="mt-2 flex flex-col gap-1.5">{standing.map(row)}</ul>}
            </div>
          )}
        </>
      )}
      {found && calm.length > 0 && hot.length > 0 && (
        <p className="mt-2 text-[12.5px] text-ink-muted">{all ? `Rien de notable pour : ${calm.map((t) => t.name).join(', ')}.` : `${calm.length > 1 ? `Les ${calm.length} autres` : 'L’autre'} : rien de notable aujourd’hui · `}
          {!all && <button type="button" onClick={() => setAll(true)} className="underline hover:text-ink">voir lesquels</button>}</p>
      )}
      <p className="mt-1 text-[11px] text-ink-faint">Repéré par des règles fixes sur les cours de clôture. « Ce que vaut ce signe » : essai sur 57 grandes actions françaises pendant 10 ans, cours 20 séances plus tard. La ligne « Prix » est une information : elle ne change ni les signes, ni leur ordre, ni leur couleur. Ni avis, ni conseil.</p>
    </section>
  );
}
