import { useMemo, useState } from 'react';
import type { AppState, TaxProfile } from '@/types';
import { FIRST, eur0, fr } from '@/format';
import { computeDons, computeIncomeTax } from '@/tax';
import { yearlyPayFromBudget } from '@/budgetPlan';
import { appliedRates, paramsForIncomeOf, stateDifferences } from '@/rates';
import { perCapFor, taxReview } from '@/taxReview';
import { placementTax } from '@/placementTax';
import { declaredYear, perCollectifPaid } from '@/taxReturn';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import TaxHero from '@/components/tax/TaxHero';
import Household from '@/components/tax/Household';
import { readHousehold } from '@/household';
import Lever from '@/components/tax/Lever';
import PlacementsCard from '@/components/tax/PlacementsCard';
import ReviewList from '@/components/tax/ReviewList';
import TaxReturnPage from '@/components/tax/TaxReturnPage';

const pct = (v: number, d = 1) => `${fr(v, d)}\u00a0%`;
const toNum = (v: string) => (v.trim() === '' ? undefined : Math.max(0, Number(v.replace(/\s/g, '').replace(',', '.')) || 0));

type Props = {
  state: AppState; set?: (fn: (p: AppState) => AppState) => void; go?: (tab: 'settings') => void;
  stateFor?: (y: number) => AppState | undefined; setYear?: (y: number, fn: (p: AppState) => AppState) => void;
};

/** The page « Fiscalité », or « Préparer ma déclaration » opened from it (for this year's income or last year's). */
export default function TaxSimulator(props: Props) {
  const { state, set, stateFor, setYear } = props;
  const now = new Date().getFullYear();
  const years = [now - 1, now].filter((y) => y === now || !!stateFor?.(y));
  const [year, setDeclared] = useState(() => declaredYear(years));
  const [open, setOpen] = useState(false);
  const toggle = (v: boolean) => { setOpen(v); document.querySelector('main')?.scrollTo?.(0, 0); window.scrollTo(0, 0); };
  if (!open) return <Simulator {...props} onReturn={() => toggle(true)} />;
  const prof = (year === now ? state : stateFor?.(year))?.taxProfile ?? {};
  const save = (patch: Partial<TaxProfile>) => {
    const fn = (p: AppState): AppState => ({ ...p, taxProfile: { ...(p.taxProfile ?? {}), ...patch } });
    if (year === now) set?.(fn); else setYear?.(year, fn);
  };
  return <TaxReturnPage state={state} year={year} years={years} onYear={setDeclared} prof={prof} save={save} onBack={() => toggle(false)} />;
}

function Simulator({ state, set, go, onReturn }: Props & { onReturn: () => void }) {
  const today = new Date();
  const year = today.getFullYear();
  const rates = useMemo(() => appliedRates(), []);
  const { params, voted } = useMemo(() => paramsForIncomeOf(state.taxParams, year), [state.taxParams, year]);
  // Kept in the year's data (taxProfile) so that they are there next time and reused elsewhere.
  const prof: TaxProfile = useMemo(() => state.taxProfile ?? {}, [state.taxProfile]);
  const save = (patch: Partial<TaxProfile>) => set?.((p) => ({ ...p, taxProfile: { ...(p.taxProfile ?? {}), ...patch } }));
  const str = (v?: number) => (v === undefined ? '' : String(v).replace('.', ','));
  const [income, setIncomeRaw] = useState(str(prof.income));
  const [withheld, setWithheldRaw] = useState(str(prof.withheld));
  const [perPayment, setPerRaw] = useState(str(prof.perPayment));
  const [dons75, setD75Raw] = useState(str(prof.dons75));
  const [dons66, setD66Raw] = useState(str(prof.dons66));
  const [perNotice, setPerNoticeRaw] = useState(str(prof.perCapNotice));
  const [showNotice, setShowNotice] = useState(!!prof.perCapNotice);
  const bind = (setRaw: (v: string) => void, key: keyof TaxProfile) => (v: string) => { const c = v.replace(/[^\d.,\s]/g, ''); setRaw(c); save({ [key]: toNum(c) }); };
  const setPerPayment = bind(setPerRaw, 'perPayment');
  const setDons75 = bind(setD75Raw, 'dons75');
  const setDons66 = bind(setD66Raw, 'dons66');
  const setPerNotice = bind(setPerNoticeRaw, 'perCapNotice');
  const status = prof.status ?? 'salarie';
  const { parts, household } = useMemo(() => readHousehold(prof), [prof]);
  const ratesOk = stateDifferences(state, rates).length === 0;

  // Voluntary payments of the year on a PER collectif (Épargne salariale): same cap as an individual PER.
  const perCollectif = perCollectifPaid(state, year);

  const r = useMemo(() => {
    const inc = toNum(income) ?? 0;
    const per = (toNum(perPayment) ?? 0) + perCollectif;
    const d75 = toNum(dons75) ?? 0;
    const d66 = toNum(dons66) ?? 0;
    const input = { income: inc, status, parts, household, perPayment: per, perCapNotice: toNum(perNotice) };
    const capInfo = perCapFor(input, params, rates, year);
    const sans = computeIncomeTax(inc, params, status, parts, 0, household);
    const avecPer = computeIncomeTax(inc, params, status, parts, Math.min(per, capInfo.cap), household);
    const perSave = Math.max(0, sans.impotFinal - avecPer.impotFinal);
    const dons = computeDons(d75, d66, avecPer.netImposableApresAbattement, params);
    // Reductions for gifts cannot exceed the tax left after the PER deduction.
    const save75 = Math.min(dons.reduction75, avecPer.impotFinal);
    const save66 = Math.min(dons.reduction66, Math.max(0, avecPer.impotFinal - save75));
    const final = Math.max(0, avecPer.impotFinal - save75 - save66);
    return { inc, per, d75, d66, input, capInfo, sans, avecPer, perSave, dons, save75, save66, final, saved: sans.impotFinal - final, verse: per + d75 + d66 };
  }, [income, perPayment, perCollectif, dons75, dons66, perNotice, status, parts, household, params, rates, year]);

  const placements = useMemo(() => placementTax(state, rates, household.couple, today), [state, rates, household.couple]); // eslint-disable-line react-hooks/exhaustive-deps
  const review = useMemo(() => taxReview(state, r.input, params, rates, today, placements), [state, r.input, params, rates, placements]); // eslint-disable-line react-hooks/exhaustive-deps
  const urgent = review.filter((i) => i.yearEnd), other = review.filter((i) => !i.yearEnd);
  const daysLeft = Math.ceil((new Date(year, 11, 31, 23, 59).getTime() - today.getTime()) / 864e5);
  const verifiedAt = new Date(rates.verifiedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).replace(...FIRST);
  const card = `${DASH_FRAME} p-6`;

  return (
    <div className="mx-auto flex max-w-page flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] font-semibold text-ink">Fiscalité</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => go?.('settings')} className="inline-flex items-center gap-2 rounded-full border border-line bg-bg-card px-3 py-2 text-[13px] text-ink hover:bg-bg-hover"
          title={voted ? `Barème ${params.paramsYear} du budget voté le 18 décembre 2026. Le Conseil constitutionnel doit encore rendre sa décision.` : undefined}>
          <span className={`h-2 w-2 rounded-full ${ratesOk ? 'bg-gain' : 'bg-accent-amber'}`} />
          {!ratesOk ? 'Des taux sont à mettre à jour' : voted ? `Barème ${params.paramsYear} voté, publication attendue` : `Barème ${params.paramsYear ?? year} · vérifié le ${verifiedAt}`}
          <span className="font-medium text-brand">Détails</span>
        </button>
        <button onClick={onReturn} className="btn-primary">Préparer ma déclaration</button>
        </div>
      </div>

      <TaxHero year={year} income={r.inc} final={r.final} without={r.sans.impotFinal} saved={r.saved} tmi={r.avecPer.tmi} withheld={toNum(withheld)}
        brackets={r.sans.brackets} parts={r.sans.parts} bracketParts={r.sans.bracketParts} decote={r.sans.decote} kids={r.sans.qfAdvantage} kidsCapped={r.sans.qfCapped} abattement={status === 'salarie' ? ' de 10\u00a0%' : ''} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 min-[1800px]:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] [&>*]:min-w-0">
      {/* On a wide window: the household beside the simulation, then what is urgent beside the investments. */}
      <Household half={urgent.length > 0} prof={prof} save={save} income={income} setIncome={bind(setIncomeRaw, 'income')} withheld={withheld} setWithheld={bind(setWithheldRaw, 'withheld')} payFromBudget={yearlyPayFromBudget(state)} />

      {urgent.length > 0 && (
        <section className={`${card} min-[1800px]:order-2 ${placements.rows.length ? '' : 'min-[1800px]:col-span-full'}`} aria-label="Avant le 31 décembre">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
            <h2 className="text-[15px] font-semibold text-ink">Avant le 31 décembre</h2>
            {daysLeft <= 90 && <span className="num text-[13px] font-medium text-ink">{daysLeft > 1 ? `encore ${daysLeft} jours` : 'dernier jour'}</span>}
          </div>
          <ReviewList items={urgent} />
        </section>
      )}

      {/* Leviers */}
      <section className={`${card} col-span-full min-[1800px]:order-1 min-[1800px]:col-span-1`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
          <h2 className="text-[15px] font-semibold text-ink">Simuler une baisse d’impôt</h2>
          {r.verse > 0 && <span className="num text-[13px] text-ink-muted">Tu verses {eur0(r.verse)} · impôt en moins {eur0(r.saved)} · coût réel {eur0(r.verse - r.saved)}</span>}
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <Lever title="PER" help="Plan d’épargne retraite : les versements se déduisent du revenu imposable."
            desc={`Déduit de ton revenu : l’économie dépend de ta tranche (${(toNum(income) ?? 0) > 0 ? pct(r.avecPer.tmi, 0) : 'indique ton revenu en haut pour la connaître'}). Bloqué jusqu’à la retraite, sauf cas prévus (achat de la résidence principale…).`}
            value={perPayment} onChange={setPerPayment} cap={r.capInfo.cap} fill={r.capInfo.cap ? r.per / r.capInfo.cap : 0}
            capText={r.capInfo.estimated
              ? `plafond ${year} : ${eur0(r.capInfo.cap)} (estimé) · ${r.per < r.capInfo.cap ? `encore ${eur0(r.capInfo.cap - r.per)}` : 'atteint'} · le montant exact est sur ton avis d’impôt`
              : `plafond de ton avis d’impôt : ${eur0(r.capInfo.cap)} · ${r.per < r.capInfo.cap ? `encore ${eur0(r.capInfo.cap - r.per)}` : 'atteint'}`}
            save={r.perSave} real={r.per - r.perSave}
            extra={(
              <div className="mt-2">
                {perCollectif > 0 && <p className="num mb-2 text-xs text-ink-muted">+ {eur0(perCollectif)} versés sur ton PER collectif en {year} (Épargne salariale), comptés dans le total.</p>}
                {!showNotice ? (
                  <button onClick={() => setShowNotice(true)} className="text-xs font-medium text-brand hover:underline">Mettre le plafond de mon avis d’impôt</button>
                ) : (
                  <label className="block"><span className="mb-1 block text-xs text-ink-muted">Plafond indiqué sur ton avis (rubrique épargne retraite)</span>
                    <input inputMode="decimal" value={perNotice} onChange={(e) => setPerNotice(e.target.value)} placeholder="ex. 12 500" aria-label="Plafond PER de l’avis d’impôt" className="input-base num w-full text-right" /></label>
                )}
              </div>
            )} />
          <Lever title="Dons aide aux personnes" help="Organismes d’aide aux personnes en difficulté (repas, soins, logement)."
            desc={`Restos du Cœur, Secours populaire… ${params.dons75Rate} % du don en réduction d’impôt.`}
            value={dons75} onChange={setDons75} cap={params.dons75Cap} fill={params.dons75Cap ? r.d75 / params.dons75Cap : 0}
            capText={r.dons.excess > 0 ? `${eur0(params.dons75Cap)} à ${params.dons75Rate} %, ${eur0(r.dons.excess)} à ${params.dons66Rate} %` : `plafond ${eur0(params.dons75Cap)} à ${params.dons75Rate} % · au-delà, ${params.dons66Rate} %`} save={r.save75} real={r.d75 - r.save75} />
          <Lever title="Autres dons" help="Associations et fondations reconnues d’intérêt général."
            desc={`Associations d’intérêt général : ${params.dons66Rate} % du don, dans la limite de ${params.dons66CapRate} % du revenu imposable.`}
            value={dons66} onChange={setDons66} cap={r.dons.plafond66} fill={r.dons.plafond66 ? r.d66 / r.dons.plafond66 : 0}
            capText={r.inc > 0 ? `plafond ${eur0(r.dons.plafond66)}` : 'plafond : 20 % de ton revenu imposable'} save={r.save66} real={r.d66 - r.save66} />
        </div>
        <p className="mt-4 text-xs text-ink-muted">Estimation simplifiée : un seul type de revenu, sans crédits d’impôt (emploi à domicile, garde d’enfants…) ni loyers. Pour ta déclaration, le simulateur officiel d’impots.gouv.fr fait foi.</p>
      </section>

      {placements.rows.length > 0 && <div className={`col-span-full grid min-[1800px]:order-3 ${urgent.length ? 'min-[1800px]:col-span-1' : ''}`}><PlacementsCard data={placements} year={year} /></div>}
      </div>

      {other.length > 0 && (
        <details className={card}>
          <summary className="cursor-pointer text-[15px] font-semibold text-ink">Bon à savoir <span className="ml-1 text-[13px] font-normal text-ink-muted">{other.length} point{other.length > 1 ? 's' : ''} d’après tes données</span></summary>
          <div className="mt-2 border-t border-line"><ReviewList items={other} /></div>
          <p className="mt-2 text-xs text-ink-muted">Des pistes à étudier, pas un conseil personnalisé. En cas de doute, ton centre des impôts peut trancher.</p>
        </details>
      )}
    </div>
  );
}
