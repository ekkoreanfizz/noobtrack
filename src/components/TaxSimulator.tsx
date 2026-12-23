import { useMemo, useState } from 'react';
import type { AppState, ProfessionalStatus, TaxParams, TaxProfile } from '@/types';
import { eur0, fr } from '@/format';
import { computeDons66, computeDons75, computeIncomeTax } from '@/tax';
import { yearlyPayFromBudget } from '@/budgetPlan';
import { appliedRates, stateDifferences } from '@/rates';
import { perCapFor, taxReview, type ReviewItem } from '@/taxReview';
import { isRetirementPlan } from '@/employee';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import TaxHero from '@/components/tax/TaxHero';
import { BeforeAfter, BracketGauge } from '@/components/tax/HeroVariants';
import { maquette } from '@/maquette';

const STATUSES: { value: ProfessionalStatus; label: string; help: string }[] = [
  { value: 'salarie', label: 'Salarié', help: 'Salaires : abattement automatique de 10 % (ou frais réels).' },
  { value: 'micro_bnc', label: 'Micro-BNC', help: 'Professions libérales en micro-entreprise : abattement forfaitaire de 34 %.' },
  { value: 'micro_bic', label: 'Micro-BIC', help: 'Vente de marchandises en micro-entreprise : abattement forfaitaire de 71 %.' },
  { value: 'reel_controlee', label: 'Réel', help: 'Bénéfice réel ou déclaration contrôlée : aucun abattement forfaitaire.' },
];
const PARTS = [1, 1.5, 2, 2.5, 3];
const pct = (v: number, d = 1) => `${fr(v, d)}\u00a0%`;
const toNum = (v: string) => (v.trim() === '' ? undefined : Math.max(0, Number(v.replace(/\s/g, '').replace(',', '.')) || 0));

function Help({ text }: { text: string }) {
  return <span title={text} aria-label={text} className="ml-1 inline-grid h-4 w-4 cursor-help place-items-center rounded-full border border-line align-middle text-[10.5px] font-bold text-ink-muted">?</span>;
}

export default function TaxSimulator({ state, set, go }: { state: AppState; set?: (fn: (p: AppState) => AppState) => void; go?: (tab: 'settings') => void }) {
  const today = new Date();
  const year = today.getFullYear();
  const rates = useMemo(() => appliedRates(), []);
  const params: TaxParams = state.taxParams;
  // Kept in the year's data (taxProfile) so that they are there next time and reused elsewhere.
  const prof: TaxProfile = state.taxProfile ?? {};
  const save = (patch: Partial<TaxProfile>) => set?.((p) => ({ ...p, taxProfile: { ...(p.taxProfile ?? {}), ...patch } }));
  const str = (v?: number) => (v === undefined ? '' : String(v).replace('.', ','));
  const [income, setIncomeRaw] = useState(str(prof.income));
  const [perPayment, setPerRaw] = useState(str(prof.perPayment));
  const [dons75, setD75Raw] = useState(str(prof.dons75));
  const [dons66, setD66Raw] = useState(str(prof.dons66));
  const [perNotice, setPerNoticeRaw] = useState(str(prof.perCapNotice));
  const [showNotice, setShowNotice] = useState(!!prof.perCapNotice);
  const [status, setStatusRaw] = useState<ProfessionalStatus>(prof.status ?? 'salarie');
  const [parts, setPartsRaw] = useState<number>(prof.parts ?? 1);
  const [customParts, setCustomParts] = useState(!PARTS.includes(prof.parts ?? 1));
  const bind = (setRaw: (v: string) => void, key: keyof TaxProfile) => (v: string) => { const c = v.replace(/[^\d.,\s]/g, ''); setRaw(c); save({ [key]: toNum(c) }); };
  const setIncome = bind(setIncomeRaw, 'income');
  const setPerPayment = bind(setPerRaw, 'perPayment');
  const setDons75 = bind(setD75Raw, 'dons75');
  const setDons66 = bind(setD66Raw, 'dons66');
  const setPerNotice = bind(setPerNoticeRaw, 'perCapNotice');
  const setStatus = (v: ProfessionalStatus) => { setStatusRaw(v); save({ status: v }); };
  const setParts = (v: number) => { const n = Math.max(1, v || 1); setPartsRaw(n); save({ parts: n }); };
  const payFromBudget = yearlyPayFromBudget(state);
  const ratesOk = stateDifferences(state, rates).length === 0;

  // Voluntary payments of the year on a PER collectif / PERCO (Épargne salariale): same cap as an individual PER.
  const perCollectif = (state.employeeMoves ?? []).filter((m) => m.kind === 'versement' && m.date.startsWith(String(year))
    && (state.employeePlans ?? []).some((p) => p.id === m.planId && isRetirementPlan(p.kind))).reduce((s, m) => s + m.amount, 0);

  const r = useMemo(() => {
    const inc = toNum(income) ?? 0;
    const per = (toNum(perPayment) ?? 0) + perCollectif;
    const d75 = toNum(dons75) ?? 0;
    const d66 = toNum(dons66) ?? 0;
    const input = { income: inc, status, parts, perPayment: per, perCapNotice: toNum(perNotice) };
    const capInfo = perCapFor(input, params, rates, year);
    const perDeductible = Math.min(per, capInfo.cap);
    const sans = computeIncomeTax(inc, params, status, parts);
    const avecPer = computeIncomeTax(inc, params, status, parts, perDeductible);
    const perSave = Math.max(0, sans.impotFinal - avecPer.impotFinal);
    const r75 = computeDons75(d75, params);
    const r66 = computeDons66(d66, avecPer.netImposableApresAbattement, params);
    // Reductions for gifts cannot exceed the tax left after the PER deduction.
    const donsCap = avecPer.impotFinal;
    const save75 = Math.min(r75.reduction, donsCap);
    const save66 = Math.min(r66.reduction, Math.max(0, donsCap - save75));
    const final = Math.max(0, avecPer.impotFinal - save75 - save66);
    const saved = sans.impotFinal - final;
    return { inc, per, d75, d66, input, capInfo, perDeductible, sans, avecPer, perSave, r75, r66, save75, save66, final, saved, verse: per + d75 + d66 };
  }, [income, perPayment, perCollectif, dons75, dons66, perNotice, status, parts, params, rates, year]);

  const review = useMemo(() => taxReview(state, r.input, params, rates, today), [state, r.input, params, rates]); // eslint-disable-line react-hooks/exhaustive-deps
  const verifiedAt = new Date(rates.verifiedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

  const card = `${DASH_FRAME} px-5 py-5 sm:px-6`;
  const mq = maquette();
  const seg = (on: boolean) => `whitespace-nowrap rounded-md px-1 py-1.5 text-center text-[13px] ${on ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`;

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[13px] text-ink-muted">Simulateur d’impôt sur le revenu · barème {params.paramsYear ?? year}</div>
          <h1 className="font-display mt-1 text-[30px] sm:text-[34px] font-semibold leading-tight text-ink">Fiscalité</h1>
        </div>
        <button onClick={() => go?.('settings')} className="inline-flex items-center gap-2 rounded-full border border-line bg-bg-card px-3 py-2 text-[13px] text-ink hover:bg-bg-hover">
          <span className={`h-2 w-2 rounded-full ${ratesOk ? 'bg-gain' : 'bg-accent-amber'}`} />
          {ratesOk ? `Taux et barèmes à jour · vérifiés le ${verifiedAt}` : 'Des taux sont à mettre à jour'}
          <span className="font-semibold text-brand">Détails</span>
        </button>
      </div>

      {mq === 'impot3' ? (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[400px_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
      <section className={card}>
        <h2 className="border-b border-line pb-2 text-[15px] font-semibold text-ink">Ton foyer</h2>
        <div className={`mt-3 grid items-start gap-5 ${mq === 'impot3' ? '' : 'lg:grid-cols-[1.25fr_1fr_1fr]'}`}>
        <div>
          <div className="mb-1.5 text-[12.5px] text-ink-muted">Situation<Help text="Le type de revenus décide de l’abattement appliqué avant le calcul de l’impôt." /></div>
          <div role="radiogroup" aria-label="Situation" className="grid grid-cols-4 gap-1 rounded-lg bg-bg-hover p-1">
            {STATUSES.map((s) => <button key={s.value} role="radio" aria-checked={status === s.value} title={s.help} onClick={() => setStatus(s.value)} className={seg(status === s.value)}>{s.label}</button>)}
          </div>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-[12.5px] text-ink-muted">Revenu net imposable de l’année<Help text="Le montant annuel avant abattement : « net imposable » en cumul sur ta fiche de paie de décembre, ou la case revenus de ta déclaration." /></span>
          <div className="relative">
            <input inputMode="decimal" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="Sur ta fiche de paie de décembre" aria-label="Revenu net imposable de l’année"
              className="input-base num w-full pr-8 text-right text-base font-medium" />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">€</span>
          </div>
          <span className="mt-1 block text-xs text-ink-muted">
            {!income && payFromBudget > 0
              ? <>D’après ton budget : {eur0(payFromBudget)} de salaires et primes nets versés par an. Le net imposable est en général un peu plus élevé : prends celui de ta fiche de paie.{' '}
                <button type="button" onClick={(e) => { e.preventDefault(); setIncome(String(Math.round(payFromBudget))); }} className="font-semibold text-brand hover:underline"
                  title="Remplit le revenu avec le total de ton budget, pour une première estimation">Utiliser les {eur0(payFromBudget)} du budget</button></>
              : 'Le montant « net imposable » de ta fiche de paie de décembre (cumul annuel).'}
          </span>
        </label>
        <div>
          <div className="mb-1.5 text-[12.5px] text-ink-muted">Parts fiscales<Help text="Le revenu est divisé par le nombre de parts avant d’appliquer le barème." /></div>
          <div role="radiogroup" aria-label="Parts fiscales" className="num grid grid-cols-6 gap-1 rounded-lg bg-bg-hover p-1">
            {PARTS.map((q) => <button key={q} role="radio" aria-checked={!customParts && parts === q} onClick={() => { setCustomParts(false); setParts(q); }} className={seg(!customParts && parts === q)}>{fr(q, q % 1 ? 1 : 0)}</button>)}
            <button role="radio" aria-checked={customParts} onClick={() => setCustomParts(true)} className={seg(customParts)}>+</button>
          </div>
          {customParts && (
            <input inputMode="decimal" aria-label="Nombre de parts" defaultValue={parts > 3 ? String(parts).replace('.', ',') : ''} placeholder="ex. 3,5"
              onChange={(e) => { const n = toNum(e.target.value); if (n) setParts(n); }} className="input-base num mt-2 w-28 text-right" />
          )}
          <span className="mt-1 block text-xs text-ink-muted">1 = seul · 2 = couple · +0,5 par enfant pour les deux premiers, +1 à partir du 3ᵉ.</span>
        </div>
        </div>
      </section>

      {/* Leviers */}
      <section className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
          <h2 className="text-[15px] font-semibold text-ink">Réduire ton impôt</h2>
          {r.verse > 0 && <span className="num text-[13px] text-ink-muted">Tu verses {eur0(r.verse)} · l’État en prend {eur0(r.saved)} à sa charge · coût réel {eur0(r.verse - r.saved)}</span>}
        </div>
        <div className={`mt-3.5 grid grid-cols-1 gap-4 ${mq === 'impot3' ? '' : 'md:grid-cols-3'}`}>
          <Lever title="PER" help="Plan d’épargne retraite : les versements se déduisent du revenu imposable."
            desc={`Déduit de ton revenu : l’économie dépend de ta tranche (${(toNum(income) ?? 0) > 0 ? pct(r.avecPer.tmi, 0) : 'indique ton revenu en haut pour la connaître'}). Bloqué jusqu’à la retraite, sauf cas prévus (achat de la résidence principale…).`}
            value={perPayment} onChange={setPerPayment} cap={r.capInfo.cap} fill={r.capInfo.cap ? r.per / r.capInfo.cap : 0}
            capText={r.capInfo.estimated
              ? `plafond ${year} : ${eur0(r.capInfo.cap)} (estimé) · ${r.per < r.capInfo.cap ? `encore ${eur0(r.capInfo.cap - r.per)}` : 'atteint'} · le montant exact est sur ton avis d’impôt`
              : `plafond de ton avis d’impôt : ${eur0(r.capInfo.cap)} · ${r.per < r.capInfo.cap ? `encore ${eur0(r.capInfo.cap - r.per)}` : 'atteint'}`}
            save={r.perSave} real={r.per - r.perSave}
            extra={(
              <div className="mt-2">
                {perCollectif > 0 && <p className="num mb-1.5 text-xs text-ink-muted">+ {eur0(perCollectif)} versés sur ton PER collectif en {year} (Épargne salariale), comptés dans le total.</p>}
                {!showNotice ? (
                  <button onClick={() => setShowNotice(true)} className="text-xs font-semibold text-brand hover:underline">Mettre le plafond de mon avis d’impôt</button>
                ) : (
                  <label className="block"><span className="mb-1 block text-xs text-ink-muted">Plafond indiqué sur ton avis (rubrique épargne retraite)</span>
                    <input inputMode="decimal" value={perNotice} onChange={(e) => setPerNotice(e.target.value)} placeholder="ex. 12 500" aria-label="Plafond PER de l’avis d’impôt" className="input-base num w-full text-right" /></label>
                )}
              </div>
            )} />
          <Lever title="Dons aide aux personnes" help="Organismes d’aide aux personnes en difficulté (repas, soins, logement)."
            desc={`Restos du Cœur, Secours populaire… ${params.dons75Rate} % du don en réduction d’impôt.`}
            value={dons75} onChange={setDons75} cap={params.dons75Cap} fill={params.dons75Cap ? r.d75 / params.dons75Cap : 0}
            capText={`plafond ${eur0(params.dons75Cap)} à ${params.dons75Rate} % · au-delà, ${params.dons66Rate} %`} save={r.save75} real={r.d75 - r.save75} />
          <Lever title="Autres dons" help="Associations et fondations reconnues d’intérêt général."
            desc={`Associations d’intérêt général : ${params.dons66Rate} % du don, dans la limite de ${params.dons66CapRate} % du revenu imposable.`}
            value={dons66} onChange={setDons66} cap={r.r66.plafond} fill={r.r66.plafond ? r.d66 / r.r66.plafond : 0}
            capText={r.inc > 0 ? `plafond ${eur0(r.r66.plafond)}` : 'plafond : 20 % de ton revenu imposable'} save={r.save66} real={r.d66 - r.save66} />
        </div>
        <p className="mt-3.5 text-xs text-ink-muted">Estimation simplifiée : un seul type de revenu, sans crédits d’impôt (emploi à domicile, garde d’enfants…) ni autres revenus. Pour ta déclaration, le simulateur officiel d’impots.gouv.fr fait foi.</p>
      </section>

          </div>
          <div className="flex flex-col gap-4 lg:sticky lg:top-4">
      <TaxHero year={year} income={r.inc} final={r.final} without={r.sans.impotFinal} saved={r.saved} tmi={r.avecPer.tmi}
        brackets={r.sans.brackets} parts={r.sans.parts} decote={r.sans.decote} abattement={status === 'salarie' ? ' de 10 %' : ''} single={mq === 'impot3'}
        right={(mq as string) === 'impot1' ? <BracketGauge brackets={r.sans.brackets} parts={r.sans.parts} tmi={r.sans.tmi} taxable={r.sans.netImposableApresAbattement} perCap={r.capInfo.cap} />
          : (mq as string) === 'impot2' ? <BeforeAfter without={r.sans.impotFinal} final={r.final} perSave={r.perSave} giftSave={r.save75 + r.save66} tmi={r.avecPer.tmi} /> : undefined} />

      {/* Revue */}
      <section className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
          <h2 className="text-[15px] font-semibold text-ink">Revue de ta fiscalité</h2>
          <span className="text-[12.5px] text-ink-muted">D’après tes données</span>
        </div>
        <div>
          {review.length === 0 && <p className="py-3 text-sm text-ink-faint">Ajoute ton revenu et tes comptes pour voir les pistes qui te concernent.</p>}
          {review.map((it, i) => <ReviewRow key={it.id} it={it} first={i === 0} />)}
        </div>
        <p className="mt-1.5 text-xs text-ink-muted">Des pistes à étudier, pas un conseil personnalisé : chaque cas dépend de ta situation et de tes projets. En cas de doute, un conseiller en gestion de patrimoine ou ton centre des impôts peut trancher.</p>
      </section>
          </div>
        </div>
      ) : (<>
      <TaxHero year={year} income={r.inc} final={r.final} without={r.sans.impotFinal} saved={r.saved} tmi={r.avecPer.tmi}
        brackets={r.sans.brackets} parts={r.sans.parts} decote={r.sans.decote} abattement={status === 'salarie' ? ' de 10 %' : ''} single={mq === 'impot3'}
        right={(mq as string) === 'impot1' ? <BracketGauge brackets={r.sans.brackets} parts={r.sans.parts} tmi={r.sans.tmi} taxable={r.sans.netImposableApresAbattement} perCap={r.capInfo.cap} />
          : (mq as string) === 'impot2' ? <BeforeAfter without={r.sans.impotFinal} final={r.final} perSave={r.perSave} giftSave={r.save75 + r.save66} tmi={r.avecPer.tmi} /> : undefined} />

      <section className={card}>
        <h2 className="border-b border-line pb-2 text-[15px] font-semibold text-ink">Ton foyer</h2>
        <div className={`mt-3 grid items-start gap-5 ${mq === 'impot3' ? '' : 'lg:grid-cols-[1.25fr_1fr_1fr]'}`}>
        <div>
          <div className="mb-1.5 text-[12.5px] text-ink-muted">Situation<Help text="Le type de revenus décide de l’abattement appliqué avant le calcul de l’impôt." /></div>
          <div role="radiogroup" aria-label="Situation" className="grid grid-cols-4 gap-1 rounded-lg bg-bg-hover p-1">
            {STATUSES.map((s) => <button key={s.value} role="radio" aria-checked={status === s.value} title={s.help} onClick={() => setStatus(s.value)} className={seg(status === s.value)}>{s.label}</button>)}
          </div>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-[12.5px] text-ink-muted">Revenu net imposable de l’année<Help text="Le montant annuel avant abattement : « net imposable » en cumul sur ta fiche de paie de décembre, ou la case revenus de ta déclaration." /></span>
          <div className="relative">
            <input inputMode="decimal" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="Sur ta fiche de paie de décembre" aria-label="Revenu net imposable de l’année"
              className="input-base num w-full pr-8 text-right text-base font-medium" />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">€</span>
          </div>
          <span className="mt-1 block text-xs text-ink-muted">
            {!income && payFromBudget > 0
              ? <>D’après ton budget : {eur0(payFromBudget)} de salaires et primes nets versés par an. Le net imposable est en général un peu plus élevé : prends celui de ta fiche de paie.{' '}
                <button type="button" onClick={(e) => { e.preventDefault(); setIncome(String(Math.round(payFromBudget))); }} className="font-semibold text-brand hover:underline"
                  title="Remplit le revenu avec le total de ton budget, pour une première estimation">Utiliser les {eur0(payFromBudget)} du budget</button></>
              : 'Le montant « net imposable » de ta fiche de paie de décembre (cumul annuel).'}
          </span>
        </label>
        <div>
          <div className="mb-1.5 text-[12.5px] text-ink-muted">Parts fiscales<Help text="Le revenu est divisé par le nombre de parts avant d’appliquer le barème." /></div>
          <div role="radiogroup" aria-label="Parts fiscales" className="num grid grid-cols-6 gap-1 rounded-lg bg-bg-hover p-1">
            {PARTS.map((q) => <button key={q} role="radio" aria-checked={!customParts && parts === q} onClick={() => { setCustomParts(false); setParts(q); }} className={seg(!customParts && parts === q)}>{fr(q, q % 1 ? 1 : 0)}</button>)}
            <button role="radio" aria-checked={customParts} onClick={() => setCustomParts(true)} className={seg(customParts)}>+</button>
          </div>
          {customParts && (
            <input inputMode="decimal" aria-label="Nombre de parts" defaultValue={parts > 3 ? String(parts).replace('.', ',') : ''} placeholder="ex. 3,5"
              onChange={(e) => { const n = toNum(e.target.value); if (n) setParts(n); }} className="input-base num mt-2 w-28 text-right" />
          )}
          <span className="mt-1 block text-xs text-ink-muted">1 = seul · 2 = couple · +0,5 par enfant pour les deux premiers, +1 à partir du 3ᵉ.</span>
        </div>
        </div>
      </section>

      {/* Leviers */}
      <section className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
          <h2 className="text-[15px] font-semibold text-ink">Réduire ton impôt</h2>
          {r.verse > 0 && <span className="num text-[13px] text-ink-muted">Tu verses {eur0(r.verse)} · l’État en prend {eur0(r.saved)} à sa charge · coût réel {eur0(r.verse - r.saved)}</span>}
        </div>
        <div className={`mt-3.5 grid grid-cols-1 gap-4 ${mq === 'impot3' ? '' : 'md:grid-cols-3'}`}>
          <Lever title="PER" help="Plan d’épargne retraite : les versements se déduisent du revenu imposable."
            desc={`Déduit de ton revenu : l’économie dépend de ta tranche (${(toNum(income) ?? 0) > 0 ? pct(r.avecPer.tmi, 0) : 'indique ton revenu en haut pour la connaître'}). Bloqué jusqu’à la retraite, sauf cas prévus (achat de la résidence principale…).`}
            value={perPayment} onChange={setPerPayment} cap={r.capInfo.cap} fill={r.capInfo.cap ? r.per / r.capInfo.cap : 0}
            capText={r.capInfo.estimated
              ? `plafond ${year} : ${eur0(r.capInfo.cap)} (estimé) · ${r.per < r.capInfo.cap ? `encore ${eur0(r.capInfo.cap - r.per)}` : 'atteint'} · le montant exact est sur ton avis d’impôt`
              : `plafond de ton avis d’impôt : ${eur0(r.capInfo.cap)} · ${r.per < r.capInfo.cap ? `encore ${eur0(r.capInfo.cap - r.per)}` : 'atteint'}`}
            save={r.perSave} real={r.per - r.perSave}
            extra={(
              <div className="mt-2">
                {perCollectif > 0 && <p className="num mb-1.5 text-xs text-ink-muted">+ {eur0(perCollectif)} versés sur ton PER collectif en {year} (Épargne salariale), comptés dans le total.</p>}
                {!showNotice ? (
                  <button onClick={() => setShowNotice(true)} className="text-xs font-semibold text-brand hover:underline">Mettre le plafond de mon avis d’impôt</button>
                ) : (
                  <label className="block"><span className="mb-1 block text-xs text-ink-muted">Plafond indiqué sur ton avis (rubrique épargne retraite)</span>
                    <input inputMode="decimal" value={perNotice} onChange={(e) => setPerNotice(e.target.value)} placeholder="ex. 12 500" aria-label="Plafond PER de l’avis d’impôt" className="input-base num w-full text-right" /></label>
                )}
              </div>
            )} />
          <Lever title="Dons aide aux personnes" help="Organismes d’aide aux personnes en difficulté (repas, soins, logement)."
            desc={`Restos du Cœur, Secours populaire… ${params.dons75Rate} % du don en réduction d’impôt.`}
            value={dons75} onChange={setDons75} cap={params.dons75Cap} fill={params.dons75Cap ? r.d75 / params.dons75Cap : 0}
            capText={`plafond ${eur0(params.dons75Cap)} à ${params.dons75Rate} % · au-delà, ${params.dons66Rate} %`} save={r.save75} real={r.d75 - r.save75} />
          <Lever title="Autres dons" help="Associations et fondations reconnues d’intérêt général."
            desc={`Associations d’intérêt général : ${params.dons66Rate} % du don, dans la limite de ${params.dons66CapRate} % du revenu imposable.`}
            value={dons66} onChange={setDons66} cap={r.r66.plafond} fill={r.r66.plafond ? r.d66 / r.r66.plafond : 0}
            capText={r.inc > 0 ? `plafond ${eur0(r.r66.plafond)}` : 'plafond : 20 % de ton revenu imposable'} save={r.save66} real={r.d66 - r.save66} />
        </div>
        <p className="mt-3.5 text-xs text-ink-muted">Estimation simplifiée : un seul type de revenu, sans crédits d’impôt (emploi à domicile, garde d’enfants…) ni autres revenus. Pour ta déclaration, le simulateur officiel d’impots.gouv.fr fait foi.</p>
      </section>

      {/* Revue */}
      <section className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
          <h2 className="text-[15px] font-semibold text-ink">Revue de ta fiscalité</h2>
          <span className="text-[12.5px] text-ink-muted">D’après tes données</span>
        </div>
        <div>
          {review.length === 0 && <p className="py-3 text-sm text-ink-faint">Ajoute ton revenu et tes comptes pour voir les pistes qui te concernent.</p>}
          {review.map((it, i) => <ReviewRow key={it.id} it={it} first={i === 0} />)}
        </div>
        <p className="mt-1.5 text-xs text-ink-muted">Des pistes à étudier, pas un conseil personnalisé : chaque cas dépend de ta situation et de tes projets. En cas de doute, un conseiller en gestion de patrimoine ou ton centre des impôts peut trancher.</p>
      </section>
      </>)}
    </div>
  );
}

function ReviewRow({ it, first }: { it: ReviewItem; first?: boolean }) {
  const tone = { todo: 'bg-warn-bg text-accent-amber', ok: 'bg-gain/15 text-gain', info: 'bg-bg-hover text-brand' }[it.kind];
  const icon = { todo: '!', ok: '✓', info: 'i' }[it.kind];
  return (
    <div className={`grid grid-cols-[26px_minmax(0,1fr)] gap-3 py-3.5 ${first ? '' : 'border-t border-line'} sm:grid-cols-[26px_minmax(0,1fr)_auto]`}>
      <span aria-hidden="true" className={`grid h-6 w-6 place-items-center rounded-md text-xs font-bold ${tone}`}>{icon}</span>
      <div>
        <div className="font-semibold text-ink">{it.title} <span className={`ml-1 rounded-full px-2 py-px text-[11.5px] font-semibold ${tone}`}>{it.tag}</span></div>
        <div className="mt-1 text-[13px] text-ink-muted">{it.text}</div>
        {it.caveat && <div className="mt-1 text-xs italic text-ink-muted">{it.caveat}</div>}
      </div>
      {it.gain && (
        <div className="num col-start-2 text-left sm:col-start-auto sm:text-right sm:whitespace-nowrap">
          <div className={`font-semibold ${it.kind === 'todo' ? 'text-gain' : 'text-ink-muted'}`}>{it.gain}</div>
          <div className="text-xs text-ink-muted">{it.gainNote}</div>
        </div>
      )}
    </div>
  );
}

function Lever({ title, help, desc, value, onChange, fill, capText, save, real, extra }: {
  title: string; help: string; desc: string; value: string; onChange: (v: string) => void; cap: number; fill: number; capText: string; save: number; real: number; extra?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border-[1.5px] border-line bg-bg-hover/60 p-4">
      <div className="font-semibold text-ink">{title}<Help text={help} /></div>
      <div className="mt-0.5 min-h-[36px] text-[12.5px] text-ink-muted">{desc}</div>
      <div className="relative mt-2.5">
        <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" aria-label={`Montant versé : ${title}`} className="input-base num w-full pr-20 text-right" />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">€ versés</span>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded bg-line-soft"><div className="h-1.5 rounded bg-brand" style={{ width: `${Math.min(100, Math.max(0, fill * 100))}%` }} /></div>
      <div className="num mt-1 text-xs text-ink-muted">{capText}</div>
      {extra}
      <div className="num mt-3 flex justify-between border-t border-line pt-2.5 text-[13.5px]"><span className="text-ink-muted">Économie d’impôt</span><span className="font-semibold text-gain">{eur0(save)}</span></div>
      <div className="num mt-1 flex justify-between text-[13.5px]"><span className="text-ink-muted">Ce que ça te coûte vraiment</span><span className="font-semibold text-ink">{eur0(real)}</span></div>
    </div>
  );
}
