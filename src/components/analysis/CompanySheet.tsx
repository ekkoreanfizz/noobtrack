import { useEffect, useMemo, useState } from 'react';
import { afterSplits, altman, debtYears, marginOf, per, perHistory, piotroski, sharesOf } from '@/company';
import { companyPoints } from '@/companyPoints';
import { useCompany } from '@/useCompany';
import { fetchCandles, type Candle } from '@/priceStats';
import type { DivResults } from '@/dividendStats';
import { fr } from '@/format';
import CompanyDetails from '@/components/analysis/CompanyDetails';

const tile = 'rounded-xl border border-line bg-bg-card px-4 py-3';
const TAG = { good: 'bg-gain/15 text-gain', mid: 'bg-bg-hover text-ink-muted', bad: 'bg-accent-red/10 text-accent-red' };
type Tone = keyof typeof TAG;

/** « Entreprise »: what the official annual reports say about the company (European companies with an ISIN). */
export default function CompanySheet({ isin, searching = false, symbol, price }: { isin?: string; searching?: boolean; symbol: string; price: number }) {
  const { data, error, loading, at, reload } = useCompany(isin);
  const [candles, setCandles] = useState<{ ccy: string | null; pts: Candle[] } | null>(null);
  useEffect(() => {
    let live = true;
    fetchCandles([symbol], undefined, '10y').then((r) => { const x = r[symbol]; if (live && x && 'points' in x) setCandles({ ccy: x.currency, pts: x.points }); }).catch(() => undefined);
    return () => { live = false; };
  }, [symbol]);
  const [splits, setSplits] = useState<{ date: string; from: number; to: number }[]>([]);
  useEffect(() => {
    let live = true; setSplits([]);
    fetch('/api/dividends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers: [symbol], from: `${new Date().getFullYear() - 10}-01-01` }) })
      .then((r) => r.json()).then((j: { results?: DivResults }) => { const x = j.results?.[symbol]; if (live && x && 'splits' in x) setSplits(x.splits ?? []); }).catch(() => undefined);
    return () => { live = false; };
  }, [symbol]);
  const years = useMemo(() => afterSplits(data?.years ?? [], splits), [data, splits]);
  const last = years.at(-1), prev = years.at(-2);
  const ccy = data?.currency ?? 'EUR';
  // PER only when the shares are listed in the currency of the accounts.
  const sameCcy = !candles?.ccy || candles.ccy === ccy;
  const perNow = sameCcy ? per(price, last) : undefined;
  const perPast = useMemo(() => (candles && sameCcy ? perHistory(years, candles.pts) : []), [candles, sameCcy, years]);
  const perAvg = perPast.length >= 2 ? perPast.reduce((s, p) => s + p.per, 0) / perPast.length : undefined;
  const pio = last && prev ? piotroski(last, prev) : null;
  const shares = last ? sharesOf(last) : undefined;
  const z = last && sameCcy && shares ? altman(last, shares * price) : undefined;
  const dy = last ? debtYears(last) : undefined;
  const pts = useMemo(() => companyPoints(years), [years]);

  if (!isin && searching) return <p className={`${tile} text-[13.5px] text-ink-muted`}>Recherche du code ISIN dans le registre officiel européen… (la première fois peut prendre une minute)</p>;
  if (!isin) return <p className={`${tile} text-[13.5px] text-ink`}>Pour lire les comptes de l’entreprise, il faut son code ISIN (12 caractères, par exemple FR0000120073). L’appli l’a cherché sans trouver de code sûr. Tu peux l’ajouter à l’ordre d’achat, ou chercher le titre par son ISIN.</p>;
  if (loading && !data) return <p className={`${tile} text-[13.5px] text-ink-muted`}>Lecture des rapports annuels officiels… (la première fois peut prendre une trentaine de secondes)</p>;
  if (error && !data) return <div className={`${tile} text-[13.5px] text-ink`}>Les comptes n’ont pas pu être lus ({error}). <button type="button" onClick={reload} className="font-semibold text-brand hover:underline">Réessayer</button></div>;
  if (!last) return <p className={`${tile} text-[13.5px] text-ink`}>{data?.reason ?? 'Pas de chiffres trouvés.'} Les comptes officiels au format européen ne concernent que les sociétés cotées dans l’Union européenne, depuis les rapports 2020 ou 2021 (les sociétés américaines viendront plus tard).</p>;

  const perTone: Tone | null = perNow !== undefined && perAvg !== undefined ? (perNow < perAvg * 0.9 ? 'good' : perNow > perAvg * 1.1 ? 'bad' : 'mid') : null;
  const perWord = perTone === 'good' ? 'moins chère que d’habitude' : perTone === 'bad' ? 'plus chère que d’habitude' : perTone ? 'à son prix habituel' : null;
  const dTone: Tone | null = dy === undefined ? null : dy < 2 ? 'good' : dy <= 4 ? 'mid' : 'bad';
  const pTone: Tone | null = pio && pio.out >= 6 ? (pio.score / pio.out >= 0.7 ? 'good' : pio.score / pio.out >= 0.45 ? 'mid' : 'bad') : null;
  const zTone: Tone | null = z === undefined ? null : z > 2.99 ? 'good' : z >= 1.81 ? 'mid' : 'bad';
  const m = marginOf(last);
  const brief = [
    pTone && `une entreprise ${pTone === 'good' ? 'solide' : pTone === 'mid' ? 'moyennement solide' : 'fragile'} (note ${pio!.score} sur ${pio!.out})`,
    dTone && (dy === 0 ? 'sans dette nette' : dTone === 'good' ? 'peu endettée' : dTone === 'mid' ? 'moyennement endettée' : 'très endettée'),
    perWord && `dont l’action est ${perWord} (PER de ${fr(perNow!, 1)} contre ${fr(perAvg!, 1)} en moyenne sur ${perPast.length} ans)`,
  ].filter(Boolean);
  const Tag = ({ t, children }: { t: Tone | null; children: string }) => (t ? <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[12px] font-semibold ${TAG[t]}`}>{children}</span> : null);
  const lastYear = last.end.slice(0, 4);

  return (
    <div className="space-y-3">
      {brief.length > 0 && <p className="rounded-xl bg-bg-hover/70 px-4 py-3 text-[14px] text-ink"><b>En bref :</b> {brief.join(', ')}.</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className={tile} title="PER = cours ÷ bénéfice par action de la dernière année publiée. Plus il est bas, moins l’action est chère par rapport à ce que gagne l’entreprise.">
          <div className="text-xs text-ink-muted">Prix de l’action · PER</div>
          <div className="num text-[26px] font-semibold text-ink">{perNow !== undefined ? fr(perNow, 1) : '—'}</div>
          <div className="text-xs text-ink-muted">{perNow === undefined ? (!sameCcy ? 'cours et comptes dans deux monnaies différentes' : 'pas de bénéfice par action positif') : perAvg !== undefined ? `sa moyenne sur ${perPast.length} ans : ${fr(perAvg, 1)}` : `bénéfice ${lastYear}`}</div>
          {perWord && <Tag t={perTone}>{perWord}</Tag>}
        </div>
        <div className={tile} title="Dette nette (emprunts et loyers dus, moins la trésorerie) ÷ bénéfice d’exploitation avant amortissements de la dernière année.">
          <div className="text-xs text-ink-muted">Dette</div>
          <div className="num text-[26px] font-semibold text-ink">{dy === undefined ? '—' : dy === 0 ? '0' : `${fr(dy, 1)} an${dy >= 2 ? 's' : ''}`}</div>
          <div className="text-xs text-ink-muted">{dy === undefined ? 'chiffres de dette non publiés à part' : dy === 0 ? 'plus de trésorerie que de dettes' : 'de bénéfice d’exploitation pour la rembourser'}</div>
          <Tag t={dTone}>{dTone === 'good' ? 'faible' : dTone === 'mid' ? 'moyenne' : 'lourde'}</Tag>
        </div>
        <div className={tile} title="Score de Piotroski : 9 tests simples sur les deux derniers rapports (rentabilité, dette, efficacité). Un test sans chiffre publié n’est pas compté.">
          <div className="text-xs text-ink-muted">Solidité · score de Piotroski</div>
          <div className="num text-[26px] font-semibold text-ink">{pio ? `${pio.score} / ${pio.out}` : '—'}</div>
          <div className="text-xs text-ink-muted">{pio ? `${pio.out} tests simples sur les comptes ${prev!.end.slice(0, 4)} et ${lastYear}` : 'il faut deux années de comptes'}</div>
          <Tag t={pTone}>{pTone === 'good' ? 'solide' : pTone === 'mid' ? 'moyenne' : 'fragile'}</Tag>
        </div>
        <div className={tile} title="Score d’Altman (1968) : au-dessus de 3 = zone sûre, sous 1,8 = zone de risque. Pensé pour les entreprises industrielles, pas pour les banques ni les assurances.">
          <div className="text-xs text-ink-muted">Risque de faillite · score d’Altman</div>
          <div className="num text-[26px] font-semibold text-ink">{z !== undefined ? fr(z, 1) : '—'}</div>
          <div className="text-xs text-ink-muted">{z !== undefined ? 'au-dessus de 3 = zone sûre, sous 1,8 = risque' : 'le rapport ne publie pas à part les bénéfices mis en réserve'}</div>
          <Tag t={zTone}>{zTone === 'good' ? 'zone sûre' : zTone === 'mid' ? 'zone grise' : 'zone de risque'}</Tag>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className={tile}>
          <h3 className="text-[15px] font-semibold text-ink">Points forts</h3>
          {pts.strong.length ? <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13.5px] text-ink">{pts.strong.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="mt-1 text-[13px] text-ink-muted">Rien de marquant dans les chiffres publiés.</p>}
          <h3 className="mt-3 text-[15px] font-semibold text-ink">Points faibles</h3>
          {pts.weak.length ? <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13.5px] text-ink">{pts.weak.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="mt-1 text-[13px] text-ink-muted">Rien de marquant dans les chiffres publiés.</p>}
          {m !== undefined && <p className="mt-3 text-[12.5px] text-ink-muted">Marge d’exploitation {lastYear} : {fr(m * 100, 1)}{'\u00a0'}% des ventes.</p>}
          <p className="mt-2 text-[11.5px] text-ink-faint">Phrases écrites par des règles fixes à partir des comptes, pas par une IA.</p>
        </div>
        <CompanyDetails years={years} tests={pio?.tests ?? []} ccy={ccy} />
      </div>
      <p className="rounded-lg bg-warn-bg px-3 py-2 text-[12.5px] text-ink">
        Comptes officiels publiés par {data?.name ?? 'l’entreprise'} au format européen (ESEF), lus sur filings.xbrl.org :{' '}
        {(data?.reports ?? []).map((r, i) => <span key={r.url}>{i > 0 && ', '}<a href={r.url} target="_blank" rel="noreferrer" className="underline">rapport {r.end.slice(0, 4)}</a></span>)}. Ce format est obligatoire depuis les rapports 2020 ou 2021 selon les pays, d’où {years.length} ans au plus. Cours Yahoo Finance.
        {at && ` Lu le ${new Date(at).toLocaleDateString('fr-FR')}.`} La comparaison chiffrée avec les concurrents viendra plus tard. Ni avis, ni conseil.
      </p>
    </div>
  );
}
