import { useMemo, useState } from 'react';
import Loading from '@/components/Loading';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { ScoreBar, ScoreRing } from '@/components/scores/ScoreMarks';
import { findCompanies, SCORE_NAMES, type CompanyScore, type Filter, type ScoreKey } from '@/scores';
import { useScores } from '@/useScores';
import { fr } from '@/format';

const START: Filter = { text: '', country: '', sector: '', sort: 'global', gems: false };
const PAGE = 25;
const sorted = (v: string[]) => [...new Set(v)].sort((a, b) => a.localeCompare(b, 'fr'));
const field = 'rounded-xl border-[1.5px] border-line-strong/60 bg-bg-card px-3 py-2 text-[13.5px] text-ink';

/** « Trouver une entreprise »: about 1 260 large companies with their scores; a click opens the full sheet. */
export default function CompanyFinder({ onPick, status }: { onPick: (c: CompanyScore) => void; status: string | null }) {
  const { data, failed, retry } = useScores();
  const [f, setF] = useState<Filter>(START);
  const [shown, setShown] = useState(PAGE);
  const change = (p: Partial<Filter>) => { setF((o) => ({ ...o, ...p })); setShown(PAGE); };
  const countries = useMemo(() => sorted(data?.list.map((c) => c.country) ?? []), [data]);
  const sectors = useMemo(() => sorted(data?.list.map((c) => c.sector) ?? []), [data]);
  const found = useMemo(() => (data ? findCompanies(data.list, f) : []), [data, f]);
  const bars = (['long', 'short', 'basics', 'growth', 'price', 'global'] as ScoreKey[]).filter((k) => k !== f.sort).slice(0, 5);
  return (
    <section className={`${DASH_FRAME} px-5 py-4 sm:px-6`} aria-label="Trouver une entreprise">
      <h2 className="text-[15px] font-semibold text-ink">{data ? `${fr(data.list.length, 0)} grandes entreprises notées` : 'Les grandes entreprises notées'}</h2>
      <p className="text-[13px] text-ink-muted">Une note sur 100, refaite les soirs de bourse. Elle décrit l’entreprise aujourd’hui, elle ne prédit pas son cours. Ni avis ni conseil.</p>
      {!data ? (failed
        ? <p className="mt-3 text-[13px] text-ink-muted">Les notes n’ont pas pu être lues (connexion). <button type="button" onClick={retry} className="font-semibold text-brand hover:underline">Réessayer</button></p>
        : <Loading text="Lecture des notes…" className="mt-3" />) : (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <input type="search" value={f.text} onChange={(e) => change({ text: e.target.value })} placeholder="Nom, pays ou secteur" aria-label="Chercher une entreprise" className={`${field} min-w-[200px] flex-1`} />
            <select aria-label="Pays" value={f.country} onChange={(e) => change({ country: e.target.value })} className={field}><option value="">Tous les pays</option>{countries.map((c) => <option key={c}>{c}</option>)}</select>
            <select aria-label="Secteur" value={f.sector} onChange={(e) => change({ sector: e.target.value })} className={field}><option value="">Tous les secteurs</option>{sectors.map((c) => <option key={c}>{c}</option>)}</select>
            <select aria-label="Trier par" value={f.sort} disabled={f.gems} title={f.gems ? 'Les pépites sont triées par potentiel' : undefined} onChange={(e) => change({ sort: e.target.value as ScoreKey })} className={`${field} disabled:opacity-50`}>{(Object.keys(SCORE_NAMES) as ScoreKey[]).map((k) => <option key={k} value={k}>Tri : {SCORE_NAMES[k].toLowerCase()}</option>)}</select>
            <button type="button" aria-pressed={f.gems} onClick={() => change({ gems: !f.gems })} className={f.gems ? 'btn-primary rounded-xl text-[13.5px]' : `${field} font-medium hover:bg-bg-hover`}>Pépites possibles</button>
          </div>
          {f.gems && <p className="mt-2.5 text-[13px] leading-snug text-ink-muted">Des entreprises américaines dont les ventes, les bénéfices et les comptes sont bons, mais dont l’action n’a pas encore flambé (le tiers qui a le plus monté sur un an ou trois ans est écarté). Dans le test sur le passé, 12 à 13 sur 100 ont fini parmi les 10 % meilleures actions trois ans plus tard, contre 8 à 9 sur 100 pour les autres du même groupe : la grande majorité n’en deviennent pas.</p>}
          {status && <p role="status" className="mt-2.5 text-[13px] text-ink-muted">{status}</p>}
          {found.length === 0 ? <p className="mt-4 text-[13px] text-ink-muted">Aucune entreprise notée ne correspond. Pour les autres, cherche le titre dans « Analyser un titre ». <button type="button" onClick={() => change(START)} className="font-semibold text-brand hover:underline">Tout afficher</button></p> : (
            <ul className="mt-3">
              {found.slice(0, shown).map((c) => (
                <li key={c.symbol} className="border-t border-line">
                  <button type="button" onClick={() => onPick(c)} title={`Ouvrir la fiche de ${c.name}`} className="flex w-full flex-wrap items-center gap-x-5 gap-y-2 rounded-lg px-1 py-2.5 text-left hover:bg-bg-hover">
                    <span className="w-[220px] min-w-0 flex-auto sm:flex-none"><span className="block text-sm font-semibold text-ink">{c.name}</span><span className="block text-[12.5px] text-ink-muted">{c.country}, {c.sector}</span>
                      {f.gems && <span className="num block text-[12.5px] text-ink-muted">Potentiel : {c.potential} sur 100</span>}</span>
                    <ScoreRing value={c[f.sort]} label={SCORE_NAMES[f.sort]} />
                    <span className="grid min-w-[min(300px,100%)] flex-1 grid-cols-3 gap-x-4 gap-y-2 md:grid-cols-5">{bars.map((k) => <ScoreBar key={k} company={c} k={k} />)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {found.length > shown && <button type="button" onClick={() => setShown((n) => n + PAGE)} className="mt-3 text-[13px] font-semibold text-brand hover:underline">Voir {Math.min(PAGE, found.length - shown)} de plus sur {fr(found.length - shown, 0)}</button>}
        </>
      )}
    </section>
  );
}
