import { FIRST } from '@/format';
import Loading from '@/components/Loading';
import Unfold from '@/components/Unfold';
import { useEffect, useState } from 'react';
import { fetchCandles, type Candle } from '@/priceStats';
import { todayOf, type TodayItem } from '@/today';
import { approachOf, type Approach } from '@/approach';
import { pctS } from '@/components/analysis/fmt';
import { proofOf, SHARES } from '@/titleChart/backtest';
import { ringing } from '@/titleChart/store';
import { WEEK_WORTH } from '@/maSupports';
import { usePriceReads } from '@/usePriceReads';
import { nf } from '@/titleChart/text';

/** The colour is a fact, the last 5 sessions: green up, red down. It says nothing of what comes next. */
const WAY = { up: ['▲', 'bg-gain/15 text-gain', 'border-l-gain'], down: ['▼', 'bg-accent-red/10 text-accent-red', 'border-l-accent-red'], flat: ['=', 'bg-bg-hover text-ink-muted', 'border-l-line-strong'] } as const;
/** Already said, with its distance, by the line « Position ». */
const isLevel = (r: string) => /^proche d’une? (support|résistance)/.test(r);
/** The alerts set on the chart come first: the price reached them in the last 7 days. */
function withAlerts(symbol: string, daily: Candle[], it: TodayItem | null): TodayItem | null {
  const rung = ringing(symbol, daily);
  if (!rung.length) return it;
  const last = daily[daily.length - 1].date, words = rung.map(({ alert, date }) => `ton alerte à ${nf(alert.v)} a été atteinte ${date === last ? 'à la dernière séance' : `le ${new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(...FIRST)}`}`);
  // The person asked to be told: shown in full view for those 7 days, with today's other signs but not the older ones.
  return { tone: it?.fresh ? it.tone : 'watch', reasons: [...words.slice(0, 2), ...(it?.fresh ? it.reasons : [])].slice(0, 3), tests: it?.fresh ? it.tests : [], fresh: true };
}
/** What each sign that says up or down was worth in the test of the figures (never tested on ETFs). */
function proofs(it: TodayItem, fund?: boolean): string[] {
  const n = fund ? null : it.reasons.map((r) => /M(100|200) en semaines/.exec(r)?.[1]).find(Boolean), v = n && WEEK_WORTH[+n as 100 | 200];
  if (v) return [`gagne 10\u00a0% avant d’en perdre 10 : ${v[0]} fois sur 100, contre ${v[1]} une semaine quelconque. Un petit plus, pas une garantie.`];
  if (!it.tests.length) return [];
  if (fund) return ['jamais testé sur les ETF, son résultat n’est pas connu.'];
  const says = (n: string | null) => (n && SHARES[n] ? `signe de ${SHARES[n][0] > 0 ? 'hausse' : 'baisse'}, ` : '');
  const known = it.tests.map((n) => ({ n, text: (n && proofOf(n)?.text) || 'jamais testé dans l’appli.' }));
  return [...new Set(known.map(({ n, text }) => (`${known.length > 1 && n ? `${n.toLowerCase()}, ` : ''}${says(n)}${text}`)))];
}
export interface TodayTitle { symbol: string; name: string; from: 'ligne' | 'watchlist'; isin?: string; /** An ETF or a fund: no usual price to work out. */ fund?: boolean; open: () => void }

/** « À regarder aujourd’hui »: the titles (lines and watchlist) where something new happened at the last session, with the reason; the older signs apart, folded. */
export default function TodayList({ titles }: { titles: TodayTitle[] }) {
  const [found, setFound] = useState<Record<string, TodayItem | null> | null>(null), [places, setPlaces] = useState<Record<string, Approach | null>>({});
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
      setPlaces(Object.fromEntries(Object.entries(r).map(([s, x]) => [s, 'points' in x ? approachOf(x.points) : null])));
      setFound(m);
    }).catch(() => live && setFound({}));
    return () => { live = false; };
  }, [sig]);
  const seen = new Set<string>();
  const uniq = titles.filter((t) => !seen.has(t.symbol) && seen.add(t.symbol));
  const hot = uniq.filter((t) => found?.[t.symbol]);
  // The biggest moves of the last 5 sessions first, up or down.
  const size = (t: TodayTitle) => Math.abs(places[t.symbol]?.pct ?? 0);
  hot.sort((a, b) => size(b) - size(a));
  const fresh = hot.filter((t) => found![t.symbol]!.fresh), standing = hot.filter((t) => !found![t.symbol]!.fresh);
  const calm = uniq.filter((t) => found && !found[t.symbol]);
  const prices = usePriceReads((older ? hot : fresh).filter((t) => !t.fund));
  if (!titles.length) return null;
  const row = (t: TodayTitle) => { const it = found![t.symbol]!, place = places[t.symbol], way = WAY[place?.way ?? 'flat'], signs = it.reasons.filter((r) => !place?.near.length || !isLevel(r)), worth = proofs(it, t.fund); return (
    <li key={t.symbol}><button type="button" onClick={t.open} className={`flex w-full items-center gap-3 rounded-r-xl border-[1.5px] border-l-[4px] border-line bg-bg-hover/50 px-3.5 py-2.5 text-left text-[13.5px] hover:bg-bg-hover ${way[2]}`} title={`Ouvrir la fiche de ${t.name}`}>
      <b className="w-[150px] shrink-0 truncate text-ink">{t.name}</b>
      <span title="Évolution du cours sur les 5 dernières séances" className={`num w-[88px] shrink-0 rounded-full px-2 py-0.5 text-center text-[12px] font-semibold ${way[1]}`}>{place ? `${way[0]} ${pctS(place.pct)}` : '—'}</span>
      <span className="flex-1 text-ink">{signs.join(' · ')}
        {!!place?.near.length && <span className={signs.length ? 'mt-0.5 block text-[12.5px] text-ink-muted' : 'block'}><b className="font-semibold">Position :</b> {place.near.join(' · ')}</span>}
        {worth.map((w) => <span key={w} className="mt-0.5 block text-[12.5px] text-ink-muted"><b className="font-semibold">Ce que vaut ce signe :</b> {w}</span>)}
        {!t.fund && prices[t.symbol] !== null && <span className="mt-0.5 block text-[12.5px] text-ink-muted"><b className="font-semibold">Prix :</b> {prices[t.symbol] ?? 'lecture des comptes…'}</span>}</span>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium ${t.from === 'ligne' ? 'bg-[rgb(var(--band-2))] text-white' : 'border border-line-strong/60 text-ink-muted'}`}>{t.from === 'ligne' ? 'ta ligne' : 'watchlist'}</span>
    </button></li>
  ); };
  return (
    <section className="rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.07)] px-5 py-4 sm:px-6" aria-label="À regarder aujourd’hui">
      <h2 className="text-[15px] font-semibold text-ink">À regarder aujourd’hui{found && ` · ${fresh.length} titre${fresh.length > 1 ? 's' : ''} sur ${uniq.length}`}</h2>
      <p className="text-[12.5px] text-ink-muted">Seulement ce qui est nouveau à la dernière séance. Vert ou rouge : le cours a monté ou baissé sur 5 séances. Clique pour ouvrir la fiche.</p>
      {!found ? <Loading text="Lecture des cours…" className="mt-2" /> : (
        <>
          {fresh.length ? <ul className="mt-3 flex flex-col gap-1.5">{fresh.map(row)}</ul> : <p className="mt-2 text-[13px] text-ink">Rien de nouveau : aucune cassure, aucun grand niveau touché, aucun RSI extrême depuis la séance d’avant.</p>}
          {standing.length > 0 && (
            <div className="mt-3">
              <button type="button" aria-expanded={older} onClick={() => setOlder((v) => !v)} className="text-[12.5px] font-semibold text-brand hover:underline">{older ? '▾' : '▸'} Déjà là les jours d’avant · {standing.length} titre{standing.length > 1 ? 's' : ''}</button>
              <Unfold open={older}><ul className="flex flex-col gap-1.5 pt-2">{standing.map(row)}</ul></Unfold>
            </div>
          )}
        </>
      )}
      {found && calm.length > 0 && hot.length > 0 && (
        <p className="mt-2 text-[12.5px] text-ink-muted">{all ? `Rien de notable pour : ${calm.map((t) => t.name).join(', ')}.` : `${calm.length > 1 ? `Les ${calm.length} autres` : 'L’autre'} : rien de notable aujourd’hui · `}
          {!all && <button type="button" onClick={() => setAll(true)} className="underline hover:text-ink">voir lesquels</button>}</p>
      )}
      <p className="mt-1 text-[11px] text-ink-faint">Repéré par des règles fixes sur les cours de clôture. « Ce que vaut ce signe » : essai sur 57 grandes actions françaises pendant 10 ans, cours 20 séances plus tard (moyennes en semaines : 116 grandes actions pendant 20 ans). La ligne « Prix » est une information : elle ne change ni les signes, ni leur ordre, ni leur couleur. Ni avis, ni conseil.</p>
    </section>
  );
}
