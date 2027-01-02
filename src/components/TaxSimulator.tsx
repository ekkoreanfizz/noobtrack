import { useMemo, useState, type ReactNode } from 'react';
import type { AppState, TaxProfile } from '@/types';
import { FIRST, eur0, fr } from '@/format';
import { claimed, computeDons, computeIncomeTax, firstTaxedIncome } from '@/tax';
import { yearlyPayFromBudget } from '@/budgetPlan';
import { appliedRates, paramsForIncomeOf, stateDifferences } from '@/rates';
import { perCapFor, taxReview } from '@/taxReview';
import { perAdvice, perMonthly } from '@/perAdvice';
import { placementTax } from '@/placementTax';
import { declaredYear, perCollectifPaid } from '@/taxReturn';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import TaxHero from '@/components/tax/TaxHero';
import Household from '@/components/tax/Household';
import { readHousehold } from '@/household';
import { rightRate, yearWithheld } from '@/withheld';
import Lever, { Gifts } from '@/components/tax/Lever';
import WorkCosts from '@/components/tax/WorkCosts';
import { realCosts, withRealCosts } from '@/workCosts';
import Credits from '@/components/tax/Credits';
import { taxCredits } from '@/taxCredits';
import PerAdvice from '@/components/tax/PerAdvice';
import PerCap from '@/components/tax/PerCap';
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

function Simulator({ state, set, go, stateFor, onReturn }: Props & { onReturn: () => void }) {
  const today = new Date();
  const year = today.getFullYear();
  const rates = useMemo(() => appliedRates(), []);
  const { params, voted } = useMemo(() => paramsForIncomeOf(state.taxParams, year), [state.taxParams, year]);
  // Kept in the year's data (taxProfile) so that they are there next time and reused elsewhere.
  const prof: TaxProfile = useMemo(() => state.taxProfile ?? {}, [state.taxProfile]);
  const save = (patch: Partial<TaxProfile>) => set?.((p) => ({ ...p, taxProfile: { ...(p.taxProfile ?? {}), ...patch } }));
  const str = (v?: number) => (v === undefined ? '' : String(v).replace('.', ','));
  const [income, setIncomeRaw] = useState(str(prof.income));
  const [perPayment, setPerRaw] = useState(str(prof.perPayment));
  const [dons75, setD75Raw] = useState(str(prof.dons75));
  const [dons66, setD66Raw] = useState(str(prof.dons66));
  const [perNotice, setPerNoticeRaw] = useState(str(prof.perCapNotice));
  const bind = (setRaw: (v: string) => void, key: keyof TaxProfile) => (v: string) => { const c = v.replace(/[^\d.,\s]/g, ''); setRaw(c); save({ [key]: toNum(c) }); };
  const setPerPayment = bind(setPerRaw, 'perPayment');
  const setDons75 = bind(setD75Raw, 'dons75');
  const setDons66 = bind(setD66Raw, 'dons66');
  const setPerNotice = bind(setPerNoticeRaw, 'perCapNotice');
  const status = prof.status ?? 'salarie';
  const { parts, household, children } = useMemo(() => readHousehold(prof), [prof]);
  const ratesOk = stateDifferences(state, rates).length === 0;

  // Voluntary payments of the year on a PER collectif (Épargne salariale): same cap as an individual PER.
  const perCollectif = perCollectifPaid(state, year), lastIncome = stateFor?.(year - 1)?.taxProfile?.income;

  const r = useMemo(() => {
    const inc = toNum(income) ?? 0;
    const per = (toNum(perPayment) ?? 0) + perCollectif;
    const d75 = toNum(dons75) ?? 0;
    const d66 = toNum(dons66) ?? 0;
    const input = { income: inc, status, parts, household, perPayment: per, perCapNotice: toNum(perNotice), lastIncome, perUnused: prof.perUnused };
    const capInfo = perCapFor(input, params, rates, year);
    // Real work expenses, when they are better than the automatic 10 %, from here on.
    const own = withRealCosts(params, prof, household.couple), real = realCosts(prof, household.couple, params);
    // Under 61 €, nothing is claimed.
    const taxOf = (i: number, less: number, p = own) => { const t = computeIncomeTax(i, p, status, parts, less, household); return { ...t, impotFinal: claimed(t.impotFinal) }; };
    const less = Math.min(per, capInfo.cap), sans = taxOf(inc, 0, params), noPer = taxOf(inc, 0), avecPer = taxOf(inc, less);
    const perSave = Math.max(0, noPer.impotFinal - avecPer.impotFinal), realSave = Math.max(0, sans.impotFinal - noPer.impotFinal);
    const dons = computeDons(d75, d66, avecPer.netImposableApresAbattement, params);
    // Reductions for gifts cannot exceed the tax left after the PER deduction.
    const save75 = Math.min(dons.reduction75, avecPer.impotFinal);
    const save66 = Math.min(dons.reduction66, Math.max(0, avecPer.impotFinal - save75));
    const final = claimed(avecPer.impotFinal - save75 - save66);
    // Given back even beyond the tax: `back` = what is paid out.
    const credits = taxCredits(prof, children, household.couple, real.better), after = final - credits.total;
    // Paid every month: only the past months are paid for sure, the advice is the pace from now on.
    const monthly = perMonthly(prof), past = monthly ? monthly * new Date().getMonth() + perCollectif : per;
    const advice = perAdvice({ income: inc, status, parts, household, paid: past, cap: capInfo.cap }, own);
    const over = Math.max(0, per - capInfo.cap), extra = advice?.kind === 'amount' ? Math.max(0, avecPer.impotFinal - taxOf(inc, advice.total).impotFinal) : 0;
    return { credits, back: Math.max(0, -after), monthly, over, extra, real, realSave, advice, from: firstTaxedIncome(params, status, parts, household), more: sans.impotFinal ? taxOf(inc + 1000, less).impotFinal - avecPer.impotFinal : taxOf(inc + 1000, 0).impotFinal, inc, per, d75, d66, input, capInfo, sans, avecPer, perSave, dons, save75, save66, final: Math.max(0, after), lowered: perSave + save75 + save66, saved: sans.impotFinal - Math.max(0, after), verse: per + d75 + d66 };
  }, [income, perPayment, perCollectif, dons75, dons66, perNotice, prof, lastIncome, status, parts, household, children, params, rates, year]);

  const withheld = yearWithheld(prof, year, today);
  const placements = useMemo(() => placementTax(state, rates, household.couple, today), [state, rates, household.couple]); // eslint-disable-line react-hooks/exhaustive-deps
  const review = useMemo(() => taxReview(state, rates, today, placements), [state, rates, placements]); // eslint-disable-line react-hooks/exhaustive-deps
  const urgent = review.filter((i) => i.yearEnd), other = review.filter((i) => !i.yearEnd);
  const daysLeft = Math.ceil((new Date(year, 11, 31, 23, 59).getTime() - today.getTime()) / 864e5);
  const verifiedAt = new Date(rates.verifiedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).replace(...FIRST);
  // Nothing to lower: said in words, a bare « 0 € » looks like a fault.
  const noTax = r.inc > 0 && r.sans.impotFinal < 0.5 ? 'Ton impôt est déjà à 0 € : rien à économiser.' : undefined;
  const [anyway, setAnyway] = useState(false);
  // Its ceiling is known for one share only, on the notice's reference income, close to the income after the allowance.
  const lep = parts === 1 && r.sans.netImposableApresAbattement <= LEP_INCOME && !state.savingsAccounts.some((a) => a.presetKey === 'lep') ? { lep: rates.livrets.lep, livretA: rates.livrets.livretA } : null;
  const card = `${DASH_FRAME} p-6`;
  const credits = r.inc > 0 && <Credits prof={prof} save={save} r={r.credits} kids={children} couple={household.couple} employee={status === 'salarie'} />;

  return (
    <div className="mx-auto flex max-w-page flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[22px] font-semibold text-ink">Fiscalité</h1>
        <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => go?.('settings')} className="inline-flex items-center gap-2 rounded-full border border-line bg-bg-card px-3 py-1.5 text-[13px] text-ink hover:bg-bg-hover"
          title={voted ? (year < (params.paramsYear ?? year) ? `Barème ${params.paramsYear} de la loi de finances du 30 décembre 2026.` : `Dernier barème connu. Celui de tes revenus ${year} sera fixé par le budget ${year + 1}.`) : undefined}>
          <span className={`h-2 w-2 rounded-full ${ratesOk ? 'bg-gain' : 'bg-accent-amber'}`} />
          {!ratesOk ? 'Des taux sont à mettre à jour' : voted ? `Barème ${params.paramsYear} en vigueur` : `Barème ${params.paramsYear ?? year} · vérifié le ${verifiedAt}`}
          <span className="font-medium text-brand">Détails</span>
        </button>
        <button onClick={onReturn} className="btn-primary py-1.5 text-[13px]">Préparer ma déclaration</button>
        </div>
      </div>

      <TaxHero back={r.back} from={r.from} more={r.more} year={year} income={r.inc} final={r.final} without={r.sans.impotFinal} saved={r.saved} by={[r.realSave > 0.5 && 'aux frais réels', r.perSave > 0.5 && 'au PER', r.save75 + r.save66 > 0.5 && 'aux dons', r.credits.total > 0.5 && 'aux crédits d’impôt'].filter((x): x is string => !!x)} tmi={r.avecPer.tmi} withheld={withheld} onAddRate={status === 'salarie' ? () => { const f = document.getElementById('tax-taken'); f?.scrollIntoView({ block: 'center', behavior: 'smooth' }); f?.focus({ preventScroll: true }); } : undefined}
        brackets={r.sans.brackets} parts={r.sans.parts} bracketParts={r.sans.bracketParts} decote={r.sans.decote} kids={r.sans.qfAdvantage} kidsCapped={r.sans.qfCapped} abattement={status === 'salarie' ? ' de 10\u00a0%' : ''} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 min-[1800px]:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] [&>*]:min-w-0">
      {/* On a wide window: the household beside the simulation, then what is urgent beside the investments. */}
      <Household half={urgent.length > 0} prof={prof} save={save} income={income} setIncome={bind(setIncomeRaw, 'income')} right={rightRate(r.avecPer.impotFinal, r.inc, withheld?.amount ?? null)} payFromBudget={yearlyPayFromBudget(state)} />

      {urgent.length > 0 && (
        <section className={`${card} min-[1800px]:order-2 ${placements.rows.length ? '' : 'min-[1800px]:col-span-full'}`} aria-label="Avant le 31 décembre">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
            <h2 className="text-[15px] font-semibold text-ink">Avant le 31 décembre</h2>
            {daysLeft <= 90 && <span className="num text-[13px] font-medium text-ink">{daysLeft > 1 ? `encore ${daysLeft} jours` : 'dernier jour'}</span>}
          </div>
          <ReviewList short items={urgent} />
        </section>
      )}

      {/* Leviers */}
      <section className={`${card} col-span-full min-[1800px]:order-1 min-[1800px]:col-span-1`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
          <h2 className="text-[15px] font-semibold text-ink">{noTax && !anyway ? 'Ce qui te sert, sans impôt à payer' : 'Simuler une baisse d’impôt'}</h2>
          {r.verse > 0 && !noTax && <span className="num text-[13px] text-ink-muted">Tu verses {eur0(r.verse)} · impôt en moins {eur0(r.lowered)}</span>}
        </div>
        {noTax && !anyway ? <NothingToSave from={r.from} cap={r.capInfo.cap} onTry={() => setAnyway(true)} lep={lep}>{credits}</NothingToSave> : <>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Lever title="PER" help="Plan d’épargne retraite : les versements se déduisent du revenu imposable."
            desc={(toNum(income) ?? 0) > 0 ? `Déduit de ton revenu${noTax ? '' : `, taxé à ${pct(r.avecPer.tmi, 0)}`}. Argent bloqué jusqu’à la retraite, sauf exceptions.` : 'Indique ton revenu pour connaître l’économie.'}
            value={perPayment} onChange={setPerPayment} cap={r.capInfo.cap} fill={r.capInfo.cap ? r.per / r.capInfo.cap : 0}
            capText={r.capInfo.estimated
              ? `plafond ${year} : ${eur0(r.capInfo.cap)} (estimé) · ${r.per < r.capInfo.cap ? `encore ${eur0(r.capInfo.cap - r.per)}` : (r.over >= 1 ? `dépassé de ${eur0(r.over)}` : 'atteint')}`
              : `plafond de ton avis d’impôt : ${eur0(r.capInfo.cap)} · ${r.per < r.capInfo.cap ? `encore ${eur0(r.capInfo.cap - r.per)}` : (r.over >= 1 ? `dépassé de ${eur0(r.over)}` : 'atteint')}`}
            save={r.perSave} none={noTax} monthly={r.monthly} onMonthly={(v) => { setPerRaw(v ? str(Math.round(v * 12)) : ''); save({ perMonthly: v, perPayment: v && v * 12 }); }}
            extra={(
              <div className="mt-2">
                {perCollectif > 0 && <p className="num mb-2 text-xs text-ink-muted">+ {eur0(perCollectif)} versés sur ton PER collectif en {year} (Épargne salariale), comptés dans le total.</p>}
                {r.advice && <PerAdvice advice={r.advice} year={year} monthly={r.monthly} over={r.over} extra={r.extra} />}
                <div className="mt-3"><PerCap year={year} info={r.capInfo} status={status} notice={perNotice} setNotice={setPerNotice} unused={prof.perUnused} setUnused={(perUnused) => save({ perUnused })} expires={rates.per.expiring.find((x) => x.expireLe.startsWith(String(year)))} onFix={onReturn} /></div>
              </div>
            )} />
          <div className="flex flex-col gap-4">
          <Gifts save={r.save75 + r.save66} none={noTax ?? (r.inc > 0 && r.avecPer.impotFinal < 0.5 ? 'Ton PER ramène déjà ton impôt à 0 € : rien de plus à économiser.' : undefined)} rows={[
            { label: 'Aide aux personnes', name: 'Dons aide aux personnes', help: `Restos du Cœur, Secours populaire… ${params.dons75Rate} % du don en réduction d’impôt, puis ${params.dons66Rate} % au-delà du plafond.`, value: dons75, onChange: setDons75, cap: `${params.dons75Rate} % en moins sur l’impôt, jusqu’à ${eur0(params.dons75Cap)}` },
            { label: 'Autres associations', name: 'Autres dons', help: `Associations et fondations d’intérêt général, dans la limite de ${params.dons66CapRate} % du revenu imposable.`, value: dons66, onChange: setDons66, cap: `${params.dons66Rate} % en moins sur l’impôt${r.inc > 0 ? `, jusqu’à ${eur0(r.dons.plafond66)}` : ''}` },
          ]} />
            {status === 'salarie' && !noTax && r.inc > 0 && <WorkCosts value={prof.realCosts} onChange={(v) => save({ realCosts: v })} r={r.real} couple={household.couple} save={r.realSave} />}
          </div>
          {credits}
        </div>
        </>}
        <p className="mt-4 text-xs text-ink-muted">Estimation simplifiée : un seul type de revenu, sans pension versée ni loyers. Pour ta déclaration, le simulateur officiel d’impots.gouv.fr fait foi.</p>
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

/** Reference income of the tax notice under which the LEP is open, one share, in 2026 (service-public.gouv.fr, 8 April 2026: to read again each year). */
const LEP_INCOME = 23028;

/** Without any tax to pay: what is useful instead of a PER or gifts. */
function NothingToSave({ from, cap, onTry, lep, children }: { children?: ReactNode; from: number; cap: number; onTry: () => void; lep: { lep: { rate: number; ceiling: number }; livretA: { rate: number } } | null }) {
  const row = (title: string, text: string, side: string) => (
    <div className="flex items-start justify-between gap-6 border-t border-line py-3">
      <div className="min-w-0"><div className="font-medium text-ink">{title}</div><div className="num mt-0.5 text-[13px] text-ink-muted">{text}</div></div>
      <div className="num shrink-0 text-right text-[14px] font-medium text-ink">{side}</div>
    </div>
  );
  return (
    <div className="mt-3">
      {lep && row('Le LEP, le livret pour les revenus modestes', `Ouvert si le revenu fiscal de référence de ton avis d’impôt ne dépasse pas ${eur0(LEP_INCOME)} (une part, en 2026). Jusqu’à ${eur0(lep.lep.ceiling)}, sans impôt.`, `${fr(lep.lep.rate, 1)}\u00a0% au lieu de ${fr(lep.livretA.rate, 1)}\u00a0% sur le Livret A`)}
      {row('PER et dons : rien à gagner cette année', `Ils font baisser l’impôt, et le tien est déjà à 0 €. Ils deviennent utiles au-delà d’environ ${eur0(from)}. Le plafond PER que tu n’utilises pas (${eur0(cap)}) se garde pour les années suivantes.`, '0 € d’économie')}
      <button type="button" onClick={onTry} className="mt-1 text-[13px] font-medium text-brand hover:underline">Essayer quand même un montant</button>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
