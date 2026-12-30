import { useMemo, useState } from 'react';
import Loading from '@/components/Loading';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { ScoreChip, ScoreRing } from '@/components/scores/ScoreMarks';
import { factsOf, findCompanies, SCORE_NAMES, type CompanyScore, type Filter, type ScoreKey } from '@/scores';
import { useScores } from '@/useScores';
import { fr } from '@/format';

const START: Omit<Filter, 'text'> = { country: '', sector: '', sort: 'global' };
const PAGE = 25;
const sorted = (v: string[]) => [...new Set(v)].sort((a, b) => a.localeCompare(b, 'fr'));
const field = 'rounded-xl border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-2 text-[13.5px] text-ink';

/** « Entreprises notées »: about 1 260 large companies with their scores; `text` comes from the search of the page. A click opens the full sheet. */
export default function CompanyFinder({ onPick, status, text }: { onPick: (c: CompanyScore) => void; status: string | null; text: string }) {
  const { data, failed, retry } = useScores();
  const [f, setF] = useState(START);
  const [shown, setShown] = useState(PAGE);
  const change = (p: Partial<typeof START>) => { setF((o) => ({ ...o, ...p })); setShown(PAGE); };
  const countries = useMemo(() => sorted(data?.list.map((c) => c.country) ?? []), [data]);
  const sectors = useMemo(() => sorted(data?.list.map((c) => c.sector) ?? []), [data]);
  const found = useMemo(() => (data ? findCompanies(data.list, { ...f, text }) : []), [data, f, text]);
  const facts = useMemo(() => factsOf(data?.list ?? []), [data]);
  const chips: ScoreKey[] = [f.sort === 'long' ? 'global' : 'long', f.sort === 'short' ? 'global' : 'short'];
  return (
    <section className={`${DASH_FRAME} px-6 py-4`} aria-label="Entreprises notées">
      <h2 className="text-[15px] font-semibold text-ink">{data ? `${fr(data.list.length, 0)} grandes entreprises notées` : 'Les grandes entreprises notées'}</h2>
      <p className="text-[13px] text-ink-muted">Une note sur 100, refaite les soirs de bourse. Elle décrit l’entreprise aujourd’hui, elle ne prédit pas son cours. Ni avis ni conseil.</p>
      {!data ? (failed
        ? <p className="mt-3 text-[13px] text-ink-muted">Les notes n’ont pas pu être lues (connexion). <button type="button" onClick={retry} className="font-medium text-brand hover:underline">Réessayer</button></p>
        : <Loading text="Lecture des notes…" className="mt-3" />) : (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <select aria-label="Pays" value={f.country} onChange={(e) => change({ country: e.target.value })} className={field}><option value="">Tous les pays</option>{countries.map((c) => <option key={c}>{c}</option>)}</select>
            <select aria-label="Secteur" value={f.sector} onChange={(e) => change({ sector: e.target.value })} className={field}><option value="">Tous les secteurs</option>{sectors.map((c) => <option key={c}>{c}</option>)}</select>
            <select aria-label="Trier par" value={f.sort} onChange={(e) => change({ sort: e.target.value as ScoreKey })} className={field}>{(Object.keys(SCORE_NAMES) as ScoreKey[]).map((k) => <option key={k} value={k}>Tri : {SCORE_NAMES[k].toLowerCase()}</option>)}</select>
          </div>
          {status && <p role="status" className="mt-3 text-[13px] text-ink-muted">{status}</p>}
          {found.length === 0 ? <p className="mt-4 text-[13px] text-ink-muted">Aucune entreprise notée ne correspond. Pour les autres, choisis le titre sous la recherche. <button type="button" onClick={() => change(START)} className="font-medium text-brand hover:underline">Tout afficher</button></p> : (
            <ul className="mt-3 grid gap-x-10 min-[1800px]:grid-cols-2">
              {found.slice(0, shown).map((c) => (
                <li key={c.symbol} className="border-t border-line">
                  <button type="button" onClick={() => onPick(c)} title={`Ouvrir la fiche de ${c.name}`} className="flex w-full flex-wrap items-center gap-x-6 gap-y-2 rounded-lg px-1 py-2 text-left hover:bg-bg-hover">
                    <ScoreRing value={c[f.sort]} label={SCORE_NAMES[f.sort]} />
                    <span className="w-[210px] min-w-0 flex-auto sm:flex-none"><span className="block text-sm font-medium text-ink">{c.name}</span><span className="block text-[12.5px] text-ink-muted">{c.country}, {c.sector}</span></span>
                    <span className="min-w-[min(220px,100%)] flex-1 text-[13px] leading-snug text-ink-muted">{facts(c)}</span>
                    <span className="flex shrink-0 gap-x-4">{chips.map((k) => <ScoreChip key={k} company={c} k={k} className="w-[84px]" />)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {found.length > shown && <button type="button" onClick={() => setShown((n) => n + PAGE)} className="mt-3 text-[13px] font-medium text-brand hover:underline">Voir {Math.min(PAGE, found.length - shown)} de plus sur {fr(found.length - shown, 0)}</button>}
        </>
      )}
    </section>
  );
}
