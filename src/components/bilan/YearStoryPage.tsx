import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type { AppState } from '@/types';
import { useNetWorthSnapshots, usePortfolioSnapshots } from '@/localSnapshots';
import { fetchCandles, type Candle } from '@/priceStats';
import { useDaily } from '@/useDaily';
import { realizedGains } from '@/realized';
import { appliedRates } from '@/rates';
import { nextYear, yearLines, yearStory, type YearLine } from '@/yearStory';
import { eur0, fr } from '@/format';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { readHousehold } from '@/components/tax/Household';
import YearBand from '@/components/bilan/YearBand';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const signed = (v: number) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${eur0(Math.abs(v))}`;
const pctS = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), 1)}\u00a0%`;
const day = (iso: string) => `${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

type Row = { label: string; value: string; sub?: string; tip?: string };

/** Closes of the lines held at some time in the year, by ticker of the orders (null while they are read). */
function useYearLines(state: AppState, from: string, to: string): YearLine[] | null {
  const daily = useDaily(state);
  const [lines, setLines] = useState<YearLine[] | null>(null);
  const symbols = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of state.brokerOrders) if (o.ticker !== 'DEPOT' && o.ticker !== 'DCA') m.set(o.ticker, daily?.get(`${o.envelopeId}|${o.ticker}`)?.symbol ?? m.get(o.ticker) ?? o.ticker);
    return [...m];
  }, [state.brokerOrders, daily]);
  const sig = symbols.map((x) => x.join('=')).join(',');
  useEffect(() => {
    if (!symbols.length) { setLines([]); return; }
    let live = true;
    const done = (candles: Record<string, Candle[] | undefined>) => { if (live) setLines(yearLines(state, candles, from, to)); };
    fetchCandles(symbols.map(([, s]) => s))
      .then((r) => done(Object.fromEntries(symbols.map(([t, s]) => { const x = r[s]; return [t, x && 'points' in x ? x.points : undefined]; }))))
      .catch(() => live && setLines([]));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, state.brokerOrders, from, to]);
  return lines;
}

function Card({ title, rows }: { title: string; rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <section className={`${DASH_FRAME} px-5 py-5 sm:px-6`} aria-label={title}>
      <h2 className="border-b border-line pb-2.5 text-[15px] font-semibold text-ink">{title}</h2>
      <ul>
        {rows.map((r, i) => (
          <li key={r.label} title={r.tip} className={`flex items-baseline justify-between gap-4 py-2.5 text-[14px] ${i ? 'border-t border-line' : ''}`}>
            <span className="min-w-0 text-ink">{r.label}{r.sub && <span className="text-[12.5px] text-ink-muted"> · {r.sub}</span>}</span>
            <span className="num whitespace-nowrap text-right font-semibold text-ink">{r.value}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** « Mon année »: the year on one page, to keep or print as a PDF. */
export default function YearStoryPage({ state, year, years, onYear, onBack }: { state: AppState; year: number; years: number[]; onYear: (y: number) => void; onBack: () => void }) {
  const today = new Date();
  const snaps = useNetWorthSnapshots(), pf = usePortfolioSnapshots();
  const story = useMemo(() => yearStory(state, snaps, pf, year, today), [state, snaps, pf, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = useMemo(() => nextYear(state, story, appliedRates(), readHousehold(state.taxProfile ?? {}).couple, year, today), [state, story, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const b = story.bilan, partial = b.partialFrom, counted = partial ?? b.from;
  const lines = useYearLines(state, b.from, b.to);
  const gains = b.markets === null ? null : b.markets + b.dividends;
  const over = b.to === `${year}-12-31`;

  const upTo = (d: string) => realizedGains({ brokerOrders: state.brokerOrders.filter((o) => o.date.slice(0, 10) <= d) }).total;
  const sold = state.brokerOrders.some((o) => o.side === 'sell' && o.ticker !== 'DEPOT' && o.ticker !== 'DCA' && o.date >= b.from && o.date.slice(0, 10) <= b.to);
  const lineRow = (label: string, l: YearLine): Row => ({ label: `${label} : ${l.name}`, sub: l.since > b.from ? `depuis le ${day(l.since)}` : undefined, value: pctS(l.pct),
    tip: 'Depuis le 1er janvier, ou depuis ton achat ou son ajout dans l’appli s’il est plus récent. Achats et ventes de l’année compris, sans les dividendes. Une ligne en dollars est comptée en dollars.' });
  const best = lines?.[0], worst = lines && lines.length > 1 ? lines[lines.length - 1] : undefined;
  const invest: Row[] = !state.brokerOrders.length ? [] : [
    ...(lines === null ? [{ label: 'Meilleure et moins bonne ligne', value: 'lecture des cours…' }] : []),
    ...(best ? [lineRow('Meilleure ligne', best)] : []), ...(worst ? [lineRow('Moins bonne ligne', worst)] : []),
    ...(sold ? [{ label: 'Ventes de l’année', value: signed(upTo(b.to) - upTo(`${year - 1}-12-31`)), tip: 'Gains moins pertes des titres vendus dans l’année, frais compris' }] : []),
    { label: 'Dividendes reçus', value: eur0(b.dividends) },
  ];
  const put = b.saved - b.savedLoans;
  const saving: Row[] = [
    { label: 'Versé sur tes comptes', value: eur0(put), tip: 'Épargne et investissements, retraits déduits' },
    ...(b.savedLoans > 0.5 ? [{ label: 'Crédit remboursé', value: eur0(b.savedLoans), tip: 'Le capital seulement, sans les intérêts' }] : []),
    ...(story.bestMonth ? [{ label: `Ton plus gros mois : ${MONTHS[story.bestMonth.month]}`, value: signed(story.bestMonth.change), tip: 'Le mois où ton patrimoine a le plus augmenté' }] : []),
    ...(story.employee !== null && Math.abs(story.employee) > 0.5 ? [{ label: 'Épargne salariale', value: signed(story.employee), tip: 'Évolution de ton solde' }] : []),
  ];

  return (
    <div className="bilan-print mx-auto flex max-w-[1160px] flex-col gap-5">
      <div>
        <button onClick={onBack} className="no-print text-[13px] font-semibold text-brand hover:underline">‹ Bilan</button>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-display text-[30px] sm:text-[34px] font-semibold leading-tight text-ink">Mon année {year}</h1>
          <div className="no-print flex items-center gap-2.5">
            {years.length > 1 && (
              <select aria-label="Année" value={year} onChange={(e) => onYear(Number(e.target.value))} className="input-base num py-1.5">
                {[...years].sort((x, y) => y - x).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
            <button onClick={() => window.print()} className="btn-primary" title="Ouvre l’impression : choisis « Enregistrer au format PDF »"><Download size={15} /> Télécharger en PDF</button>
          </div>
        </div>
      </div>

      <YearBand endLabel={over ? 'Ton patrimoine au 31 décembre' : 'Ton patrimoine aujourd’hui'} end={b.endNet} change={b.change}
        since={partial ? `depuis le ${day(partial)}` : over ? 'en un an' : 'depuis le 1er janvier'} curve={story.curve}
        empty={b.change === null ? (b.endNet === null ? `L’appli n’a rien noté en ${year}.` : 'Pas encore assez d’historique : il faut au moins deux jours notés.') : undefined}
        tiles={[
          { label: 'Mis de côté', value: eur0(b.saved), sub: b.savedFrom ? `depuis ${MONTHS[Number(b.savedFrom.slice(5, 7)) - 1]}` : b.savingRate !== null ? `${fr(b.savingRate * 100, 0)}\u00a0% de tes revenus` : 'crédit remboursé compris', tip: 'Versements sur tes comptes et capital de crédit remboursé' },
          { label: 'Gagné en bourse', value: gains === null ? '—' : signed(gains), sub: 'dividendes compris', tip: 'Ce que tes placements ont rapporté ou perdu, sans compter ce que tu as versé' },
        ]} />
      {partial && b.change !== null && <p className="-mt-2 text-[13px] text-ink-muted">L’appli suit ton patrimoine depuis le {day(counted)} : l’évolution, l’épargne et les dividendes partent de là, pas du 1er janvier. {year + 1} sera ta première année complète.</p>}

      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Tes placements" rows={invest} />
        <Card title="Ton épargne" rows={saving} />
      </div>
      <Card title={`Pour ${year + 1}`} rows={next} />
    </div>
  );
}
