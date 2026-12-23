import Subscriptions from '@/components/Subscriptions';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import type { AppState, BudgetExpense, BudgetSaving, ExpenseKind, IncomeSource } from '@/types';
import { eur, eur0, fr, uid } from '@/format';
import { getFixedCategories, getVariableCategories } from '@/defaults';
import { RowMenu } from '@/components/ui';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import BudgetHero from '@/components/budget/BudgetHero';
import { yearTotals } from '@/budgetYear';
import { maquette } from '@/maquette';
import { MonthPace, YearStacked } from '@/components/budget/HeroVariants';
import { QUICK_ACTION_EVENT } from '@/components/Sidebar';
import BudgetFlow, { type FlowGroup } from '@/components/BudgetFlow';
import StatementImport from '@/components/StatementImport';
import RealVsPlanned from '@/components/RealVsPlanned';
import { useLocalStorage } from '@/useLocalStorage';
import { getMonthData, incomeForMonth, incomeKindOf, INCOME_KINDS, RENT_PREFIX, rentIncomes, LOAN_PREFIX, loanExpenses, linkSaving, sameNameTarget, savedInMonth, type BudgetData } from '@/budgetPlan';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Undo = { label: string; restore: () => void } | null;

/**
 * Budget v2: one month at a time. A month follows the "budget type" until it is
 * edited; the budget type is edited on purpose, from its own mode.
 */
export default function Budget({ state, set, year }: { state: AppState; set: (fn: (p: AppState) => AppState) => void; year?: number }) {
  const thisYear = year ?? new Date().getFullYear();
  const now = new Date();
  const [importing, setImporting] = useState(false);
  const [monthIdx, setMonthIdx] = useState(thisYear === now.getFullYear() ? now.getMonth() : 0);
  const [editType, setEditType] = useState(false);
  const [undo, setUndo] = useState<Undo>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const undoTimer = useRef<number>();

  const isCustom = !!state.budgetMonths?.[monthIdx];
  const data: BudgetData = editType
    ? { incomeSources: state.incomeSources, budgetExpenses: state.budgetExpenses, budgetSavings: state.budgetSavings }
    : getMonthData(state, monthIdx);
  const monthsOnType = Array.from({ length: 12 }, (_, m) => m).filter((m) => !state.budgetMonths?.[m]).length;

  // Property loans (monthly payment + insurance) come from Immobilier: shown here, edited there.
  const loans = useMemo<BudgetExpense[]>(() => loanExpenses(state), [state]);

  const rents = useMemo(() => rentIncomes(state), [state]);
  const ownIncomes = data.incomeSources ?? [];
  const incomes = [...rents, ...ownIncomes];
  const manualRentLike = rents.length > 0 && ownIncomes.some((i) => incomeKindOf(i) === 'loyer');
  const fixed = [...loans, ...(data.budgetExpenses ?? []).filter((e) => e.kind === 'fixe')];
  const courantes = (data.budgetExpenses ?? []).filter((e) => e.kind === 'courante');
  const savings = data.budgetSavings ?? [];
  const sum = (l: { amount: number }[]) => l.reduce((s, x) => s + (x.amount || 0), 0);
  // Yearly incomes count in their month, or 1/12 each month when spread.
  const totalIncome = incomes.reduce((a, i) => a + incomeForMonth(i, monthIdx), 0);
  const totalFixed = sum(fixed);
  const totalCourantes = sum(courantes);
  const totalSavings = sum(savings);
  const reste = totalIncome - totalFixed - totalCourantes - totalSavings;
  const savingRate = totalIncome > 0 ? (totalSavings / totalIncome) * 100 : 0;
  const manualLoanLike = (data.budgetExpenses ?? []).some((e) => e.kind === 'fixe' && (e.category === 'Crédits' || /cr[ée]dit|pr[êe]t|emprunt/i.test(e.name)));

  // Savings actually paid in (or scheduled) this month, per line linked to an account.
  const monthState = editType ? null : { year: thisYear, month: monthIdx };
  const paid = savings.map((s) => (monthState ? savedInMonth(state, s.target, monthState.year, monthState.month, now) : null));
  const paidTotal = paid.reduce((a, p) => a + (p?.paid ?? 0), 0);
  const scheduledTotal = paid.reduce((a, p) => a + (p?.scheduled ?? 0), 0);

  // ── Writing: either this month (it then gets its own figures) or the budget type ──
  const write = (fn: (d: BudgetData) => BudgetData) => set((p) => {
    if (editType) {
      const d = fn({ incomeSources: p.incomeSources, budgetExpenses: p.budgetExpenses, budgetSavings: p.budgetSavings });
      return { ...p, incomeSources: d.incomeSources, budgetExpenses: d.budgetExpenses, budgetSavings: d.budgetSavings };
    }
    return { ...p, budgetMonths: { ...(p.budgetMonths ?? {}), [monthIdx]: fn(getMonthData(p, monthIdx)) } };
  });
  // Undo restores only the budget (other pages may have changed meanwhile).
  const snapshot = () => {
    const { incomeSources, budgetExpenses, budgetSavings, budgetMonths } = state;
    return () => set((p) => ({ ...p, incomeSources, budgetExpenses, budgetSavings, budgetMonths }));
  };
  const withUndo = (label: string, fn: () => void) => {
    const restore = snapshot();
    fn();
    window.clearTimeout(undoTimer.current);
    setUndo({ label, restore });
    undoTimer.current = window.setTimeout(() => setUndo(null), 7000);
  };
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);
  useEffect(() => {
    const on = (e: Event) => { if ((e as CustomEvent).detail === 'expense') { e.preventDefault(); addExpense('courante'); } };
    window.addEventListener(QUICK_ACTION_EVENT, on);
    return () => window.removeEventListener(QUICK_ACTION_EVENT, on);
  });

  const num = (raw: string) => (raw === '' ? 0 : Math.max(0, Number(raw.replace(',', '.')) || 0));
  const addIncome = () => { const id = uid(); setFocusId(id); write((d) => ({ ...d, incomeSources: [...d.incomeSources, { id, name: '', amount: 0 }] })); };
  const setIncome = (id: string, patch: Partial<IncomeSource>) => write((d) => ({ ...d, incomeSources: d.incomeSources.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const addExpense = (kind: ExpenseKind) => { const id = uid(); setFocusId(id); write((d) => ({ ...d, budgetExpenses: [...d.budgetExpenses, { id, name: '', kind, category: kind === 'fixe' ? 'Autre Fixe' : 'Autre Variable', amount: 0 }] })); };
  const setExpense = (id: string, patch: Partial<BudgetExpense>) => write((d) => ({ ...d, budgetExpenses: d.budgetExpenses.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  const addSaving = () => { const id = uid(); setFocusId(id); write((d) => ({ ...d, budgetSavings: [...d.budgetSavings, { id, name: '', amount: 0 }] })); };
  const setSaving = (id: string, patch: Partial<BudgetSaving>) => write((d) => ({ ...d, budgetSavings: d.budgetSavings.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const remove = (kind: 'income' | 'expense' | 'saving', id: string, name: string) => withUndo(`« ${name || 'Ligne sans nom'} » supprimée`, () => write((d) => ({
    incomeSources: kind === 'income' ? d.incomeSources.filter((x) => x.id !== id) : d.incomeSources,
    budgetExpenses: kind === 'expense' ? d.budgetExpenses.filter((x) => x.id !== id) : d.budgetExpenses,
    budgetSavings: kind === 'saving' ? d.budgetSavings.filter((x) => x.id !== id) : d.budgetSavings,
  })));
  const resetMonth = () => withUndo(`${cap(MONTHS[monthIdx])} suit de nouveau le budget type`, () => set((p) => {
    const months = { ...(p.budgetMonths ?? {}) };
    delete months[monthIdx];
    return { ...p, budgetMonths: months };
  }));

  // Account choices for savings lines.
  const targets = [
    ...state.brokerEnvelopes.map((e) => ({ id: `broker:${e.id}`, label: e.name, group: 'Investissements' })),
    ...state.savingsAccounts.map((a) => ({ id: `savings:${a.id}`, label: a.name, group: 'Épargne' })),
  ];
  const targetLabel = (t?: string) => targets.find((x) => x.id === t)?.label;
  // A savings line named like an account (« PEA », « Livret A ») is linked to it by itself.
  const autoLinks = savings.flatMap((s) => { const t = s.target !== undefined ? null : sameNameTarget(s.name, targets); return t ? [{ id: s.id, t }] : []; });
  const autoKey = autoLinks.map((x) => `${x.id}:${x.t.id}`).join(',');
  useEffect(() => {
    if (autoLinks.length) set((p) => autoLinks.reduce((acc, x) => linkSaving(acc, x.id, x.t.id, x.t.label), p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoKey]);

  const monthName = cap(MONTHS[monthIdx]);
  const mq = maquette();
  const ym = `${thisYear}-${String(monthIdx + 1).padStart(2, '0')}`;
  const monthOps = (state.realOps ?? []).filter((o) => o.date.startsWith(ym) && o.amount < 0);
  const plannedCats = (() => {
    const m = new Map<string, number>();
    for (const e of [...fixed, ...courantes]) if (e.amount > 0) { const c = e.category.replace(/^Autre (Fixe|Variable)$/, 'Autre'); m.set(c, (m.get(c) ?? 0) + e.amount); }
    return [...m].map(([label, planned]) => ({ label, planned, real: monthOps.filter((o) => o.category === label).reduce((a, o) => a - o.amount, 0) })).sort((a, b) => b.planned - a.planned);
  })();
  const daysIn = new Date(thisYear, monthIdx + 1, 0).getDate();
  const dayNow = thisYear === now.getFullYear() && monthIdx === now.getMonth() ? now.getDate() : monthIdx < now.getMonth() || thisYear < now.getFullYear() ? daysIn : 1;
  const [tab, setTab] = useState('Revenus');
  const BLOCKS = [{ id: 'Revenus', label: 'Revenus', total: totalIncome }, { id: 'Dépenses fixes', label: 'Fixes', total: totalFixed }, { id: 'Dépenses courantes', label: 'Courantes', total: totalCourantes }, { id: 'Épargne prévue', label: 'Épargne', total: totalSavings }];
  const blockCls = (id: string) => (mq === 'budget3' && tab !== id ? 'hidden' : 'contents');
  const heroRight = editType ? undefined
    : mq === 'budget1' ? <YearStacked year12={yearTotals(state)} month={monthIdx} onMonth={setMonthIdx} />
    : mq === 'budget2' ? <MonthPace reste={reste} day={dayNow} days={daysIn} cats={plannedCats} hasReal={monthOps.length > 0} />
    : undefined;
  const card = DASH_FRAME;
  const year12 = useMemo(() => yearTotals(state), [state]);
  // Flow diagram: incomes of the month, then each block, then (detailed view) each category.
  const [flowView, setFlowView] = useLocalStorage<'global' | 'detailed'>('budget-flow-view', 'detailed');
  const byCategory = (list: BudgetExpense[]) => {
    const m = new Map<string, number>();
    for (const e of list) if (e.amount > 0) { const c = e.category.replace(/^Autre (Fixe|Variable)$/, 'Autre'); m.set(c, (m.get(c) ?? 0) + e.amount); }
    return [...m].map(([label, value]) => ({ label, value }));
  };
  const flowIncomes = incomes.map((i) => ({ label: i.name || 'Revenu', value: incomeForMonth(i, monthIdx) }));
  const flowGroups: FlowGroup[] = [
    { id: 'fixes', label: 'Dépenses fixes', items: byCategory(fixed) },
    { id: 'courantes', label: 'Dépenses courantes', items: byCategory(courantes) },
    { id: 'epargne', label: 'Épargne', items: savings.filter((x) => x.amount > 0).map((x) => ({ label: x.name || targetLabel(x.target) || 'Épargne', value: x.amount })) },
    { id: 'reste', label: 'Reste libre', items: reste > 0 ? [{ label: 'Reste libre', value: reste }] : [] },
  ];

  const incomeNote = (i: IncomeSource): string | undefined => {
    if (i.frequency !== 'yearly') return undefined;
    if (i.payMonth === undefined) return `Lissé : ${eur(i.amount / 12)} par mois`;
    return i.payMonth === monthIdx && !editType ? `Versé ce mois-ci (une fois par an)` : `Versé en ${MONTHS[i.payMonth]}`;
  };

  const noteFor = (s: BudgetSaving, i: number): { text: string; warn?: boolean } => {
    if (editType) return { text: s.target ? `Vers ${targetLabel(s.target) ?? 'un compte supprimé'}` : 'Choisis le compte pour suivre le versé' };
    const pi = paid[i];
    if (!s.target || !pi) return { text: 'Choisis le compte pour suivre le versé chaque mois' };
    const left = Math.max(0, s.amount - pi.paid - pi.scheduled);
    const parts: string[] = [];
    if (pi.paid > 0) parts.push(`${eur(pi.paid)} versés`);
    if (pi.scheduled > 0) parts.push(`${eur(pi.scheduled)} programmés${pi.nextDate ? ` le ${pi.nextDate}` : ''}`);
    if (s.amount > 0 && left <= 0.005) return { text: parts.length ? `${parts.join(' · ')} · objectif atteint` : 'Objectif atteint' };
    if (pi.future) return { text: parts.length ? `${parts.join(' · ')} · ${eur(left)} à compléter` : 'Mois à venir' };
    if (!parts.length) return { text: 'Pas encore versé ce mois', warn: true };
    return { text: `${parts.join(' · ')} · ${eur(left)} à compléter` };
  };

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      {editType ? (
        <div>
          <h1 className="font-display text-[30px] sm:text-[34px] font-semibold leading-tight text-ink">Ton budget type</h1>
          <p className="mt-1.5 text-[13px] text-ink-muted">
            Utilisé par les mois qui n’ont pas leurs propres montants ({monthsOnType} mois sur 12 en {thisYear}). Chaque changement s’applique à tous ces mois.{' '}
            <button onClick={() => setEditType(false)} className="font-semibold text-brand hover:underline">Retour à {MONTHS[monthIdx]}</button>
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[13px] text-ink-muted">Budget mensuel</div>
            <h1 className="font-display mt-1 text-[30px] sm:text-[34px] font-semibold leading-tight text-ink">Budget</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {isCustom && <button onClick={resetMonth} className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-3.5 py-1.5 text-[13px] font-semibold text-ink hover:bg-bg-hover" title={`${monthName} reprend les montants du budget type`}>Revenir au budget type</button>}
            <button onClick={() => setEditType(true)} className="rounded-full bg-brand px-3.5 py-1.5 text-[13px] font-semibold text-white hover:opacity-90" title="Le budget type sert à tous les mois qui n’ont pas leurs propres montants">Modifier le budget type</button>
          </div>
        </div>
      )}

      <BudgetHero year={thisYear} month={monthIdx} editType={editType} onMonth={(m) => setMonthIdx(Math.max(0, Math.min(11, m)))}
        totals={{ month: monthIdx, income: totalIncome, fixed: totalFixed, courantes: totalCourantes, savings: totalSavings, reste, custom: isCustom }}
        year12={editType ? Array.from({ length: 12 }, (_, m) => ({ month: m, income: totalIncome, fixed: totalFixed, courantes: totalCourantes, savings: totalSavings, reste, custom: false })) : year12}
        paid={paidTotal} scheduled={scheduledTotal} right={heroRight}
        pace={mq === 'budget4' && thisYear === now.getFullYear() && monthIdx === now.getMonth() ? { day: dayNow, days: daysIn } : undefined} />
      {!editType && <p className="-mt-2 text-[12.5px] text-ink-muted">{isCustom ? `${monthName} a ses propres montants.` : `Une modification ici ne change que ${MONTHS[monthIdx]} ; le budget type reste le même.`}</p>}

      {!editType && (
        <section className={`${card} px-5 py-4`}>
          <RealVsPlanned state={state} set={set} ym={`${thisYear}-${String(monthIdx + 1).padStart(2, '0')}`} planned={[...fixed, ...courantes]} plannedIncome={totalIncome} onImport={() => setImporting(true)} />
        </section>
      )}
      {!editType && (state.realOps ?? []).length > 0 && (
        <section className={`${card} px-5 py-4`}>
          <Subscriptions ops={state.realOps ?? []} />
        </section>
      )}
      <StatementImport open={importing} onClose={() => setImporting(false)} state={state} set={set} />

      {mq === 'budget3' ? (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Où va l'argent */}
      <section className={`${card} px-5 py-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">{totalIncome > 0 ? `Où vont tes ${eur0(totalIncome)}` : 'Où va ton argent'}</h2>
            {totalIncome > 0 && <span className="num text-[13px] text-ink-muted">taux d’épargne prévu : {fr(savingRate, 1)}&nbsp;%</span>}
          </div>
          <div role="radiogroup" aria-label="Vue du flux" className="hidden gap-1 sm:flex rounded-lg bg-bg-hover p-1 text-[13px]">
            {([['global', 'Vue globale'], ['detailed', 'Vue détaillée']] as const).map(([v, l]) => (
              <button key={v} role="radio" aria-checked={flowView === v} onClick={() => setFlowView(v)}
                className={`rounded-md px-2.5 py-1 ${flowView === v ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{l}</button>
            ))}
          </div>
        </div>
        {reste < 0 && <p className="mt-2 rounded-lg bg-accent-red/10 px-3 py-2 text-[13px] text-accent-red">Il manque {eur(-reste)} : les dépenses et l’épargne prévues dépassent les revenus de ce mois.</p>}
        <div className="mt-2">
          <BudgetFlow incomes={flowIncomes} groups={flowGroups} detailed={flowView === 'detailed'} />
        </div>
      </section>

          <div className="flex flex-col gap-3">
            <div role="tablist" aria-label="Partie du budget" className="flex gap-1 rounded-full border-[1.5px] border-line-strong/60 bg-bg-card p-1 text-[13px]">
              {BLOCKS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`flex-1 rounded-full px-2 py-1.5 ${tab === t.id ? 'bg-brand font-semibold text-white' : 'text-ink-muted hover:text-ink'}`}>{t.label} <span className="num text-[12px] opacity-80">{eur0(t.total)}</span></button>)}
            </div>
        <div className={blockCls('Revenus')}><Section title="Revenus" total={totalIncome} sub="Net versé, après impôt à la source. Les loyers viennent de l’Immobilier" onAdd={addIncome} addLabel="Ajouter un revenu" empty="Aucun revenu pour l’instant.">
          {manualRentLike && <p className="border-t border-line py-2 text-xs text-accent-amber">Les loyers sont repris de la page Immobilier : vérifie qu’une ligne saisie à la main ne fait pas doublon.</p>}
          {incomes.map((i) => i.id.startsWith(RENT_PREFIX) ? (
            <Row key={i.id} name={i.name} note="Loyer mensuel, repris de la page Immobilier" tag={<span className="text-xs text-ink-muted">Loyer</span>} amount={i.amount} locked />
          ) : (
            <Row key={i.id} name={i.name} placeholder="Ex. Salaire" amount={i.amount} autoFocus={focusId === i.id}
              unit={i.frequency === 'yearly' ? '€/an' : '€'} note={incomeNote(i)}
              tag={(
                <div className="flex flex-wrap gap-1 sm:flex-col sm:flex-nowrap">
                  <select aria-label={`Type de ${i.name || 'ce revenu'}`} value={incomeKindOf(i) ?? ''} onChange={(e) => setIncome(i.id, { kind: (e.target.value || undefined) as IncomeSource['kind'] })} className={selectCls}>
                    <option value="">Type…</option>
                    {INCOME_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                  </select>
                  <select aria-label={`Rythme de ${i.name || 'ce revenu'}`} value={i.frequency !== 'yearly' ? 'm' : i.payMonth === undefined ? 'y' : String(i.payMonth)}
                    onChange={(e) => {
                      const v = e.target.value;
                      const wasYearly = i.frequency === 'yearly';
                      if (v === 'm') setIncome(i.id, { frequency: undefined, payMonth: undefined, amount: wasYearly ? +(i.amount / 12).toFixed(2) : i.amount });
                      else setIncome(i.id, { frequency: 'yearly', payMonth: v === 'y' ? undefined : Number(v), amount: wasYearly ? i.amount : +(i.amount * 12).toFixed(2) });
                    }} className={selectCls}>
                    <option value="m">Chaque mois</option>
                    <option value="y">Par an, lissé</option>
                    {MONTHS.map((m, k) => <option key={m} value={k}>Par an, en {m}</option>)}
                  </select>
                </div>
              )}
              onName={(v) => setIncome(i.id, { name: v })} onAmount={(v) => setIncome(i.id, { amount: num(v) })}
              menu={[{ label: 'Supprimer', danger: true, onClick: () => remove('income', i.id, i.name) }]} />
          ))}
        </Section></div>

        <div className={blockCls('Dépenses fixes')}><Section title="Dépenses fixes" total={totalFixed} sub="Loyer, crédits, abonnements" onAdd={() => addExpense('fixe')} addLabel="Ajouter une dépense fixe" empty="Aucune dépense fixe.">
          {loans.length > 0 && manualLoanLike && (
            <p className="border-t border-line py-2 text-xs text-accent-amber">Les crédits immobiliers sont repris de la page Immobilier : vérifie qu’une ligne saisie à la main ne fait pas doublon.</p>
          )}
          {fixed.map((e) => e.id.startsWith(LOAN_PREFIX) ? (
            <Row key={e.id} name={e.name} note="Mensualité + assurance, reprise de la page Immobilier" tag={<span className="text-xs text-ink-muted">Crédits</span>} amount={e.amount} locked />
          ) : (
            <Row key={e.id} name={e.name} placeholder="Ex. Loyer" amount={e.amount} autoFocus={focusId === e.id}
              tag={<CategorySelect value={e.category} options={getFixedCategories(state.customFixedCategories)} onChange={(v) => setExpense(e.id, { category: v })} onCreate={(name) => set((p) => ({ ...p, customFixedCategories: [...p.customFixedCategories, name] }))} />}
              onName={(v) => setExpense(e.id, { name: v })} onAmount={(v) => setExpense(e.id, { amount: num(v) })}
              menu={[{ label: 'Supprimer', danger: true, onClick: () => remove('expense', e.id, e.name) }]} />
          ))}
        </Section></div>

        <div className={blockCls('Dépenses courantes')}><Section title="Dépenses courantes" total={totalCourantes} sub="Montants prévus, ajustables chaque mois" onAdd={() => addExpense('courante')} addLabel="Ajouter une dépense courante" empty="Aucune dépense courante.">
          {courantes.map((e) => (
            <Row key={e.id} name={e.name} placeholder="Ex. Courses" amount={e.amount} autoFocus={focusId === e.id}
              tag={<CategorySelect value={e.category} options={getVariableCategories(state.customVariableCategories)} onChange={(v) => setExpense(e.id, { category: v })} onCreate={(name) => set((p) => ({ ...p, customVariableCategories: [...p.customVariableCategories, name] }))} />}
              onName={(v) => setExpense(e.id, { name: v })} onAmount={(v) => setExpense(e.id, { amount: num(v) })}
              menu={[{ label: 'Supprimer', danger: true, onClick: () => remove('expense', e.id, e.name) }]} />
          ))}
        </Section></div>

        <div className={blockCls('Épargne prévue')}><Section title="Épargne prévue" total={totalSavings} sub="Relie chaque ligne à un compte (pour tous les mois) : le versé se met à jour tout seul" onAdd={addSaving} addLabel="Ajouter une épargne" empty="Aucune épargne prévue.">
          {savings.map((s, i) => {
            const note = noteFor(s, i);
            return (
              <Row key={s.id} name={s.name} placeholder="Ex. PEA" amount={s.amount} autoFocus={focusId === s.id} note={note.text} warn={note.warn}
                tag={(
                  <select aria-label={`Compte de ${s.name || 'cette épargne'}`} value={s.target ?? ''} onChange={(ev) => {
                    // « Compte… » chosen by hand: '' (no account, and no automatic link any more).
                    const t = ev.target.value;
                    const lbl = targets.find((x) => x.id === t)?.label;
                    // The link counts for every month (budget type and months with their own figures).
                    set((p) => linkSaving(p, s.id, t, lbl));
                  }} className="max-w-[140px] rounded-md border border-line bg-bg-input px-1.5 py-1 text-xs text-ink-muted">
                    <option value="">Compte…</option>
                    {['Investissements', 'Épargne'].map((g) => targets.some((x) => x.group === g) && (
                      <optgroup key={g} label={g}>{targets.filter((x) => x.group === g).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>
                    ))}
                  </select>
                )}
                onName={(v) => setSaving(s.id, { name: v })} onAmount={(v) => setSaving(s.id, { amount: num(v) })}
                menu={[{ label: 'Supprimer', danger: true, onClick: () => remove('saving', s.id, s.name) }]} />
            );
          })}
        </Section></div>
          </div>
        </div>
      ) : (<>
      {/* Où va l'argent */}
      <section className={`${card} px-5 py-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">{totalIncome > 0 ? `Où vont tes ${eur0(totalIncome)}` : 'Où va ton argent'}</h2>
            {totalIncome > 0 && <span className="num text-[13px] text-ink-muted">taux d’épargne prévu : {fr(savingRate, 1)}&nbsp;%</span>}
          </div>
          <div role="radiogroup" aria-label="Vue du flux" className="hidden gap-1 sm:flex rounded-lg bg-bg-hover p-1 text-[13px]">
            {([['global', 'Vue globale'], ['detailed', 'Vue détaillée']] as const).map(([v, l]) => (
              <button key={v} role="radio" aria-checked={flowView === v} onClick={() => setFlowView(v)}
                className={`rounded-md px-2.5 py-1 ${flowView === v ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{l}</button>
            ))}
          </div>
        </div>
        {reste < 0 && <p className="mt-2 rounded-lg bg-accent-red/10 px-3 py-2 text-[13px] text-accent-red">Il manque {eur(-reste)} : les dépenses et l’épargne prévues dépassent les revenus de ce mois.</p>}
        <div className="mt-2">
          <BudgetFlow incomes={flowIncomes} groups={flowGroups} detailed={flowView === 'detailed'} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={blockCls('Revenus')}><Section title="Revenus" total={totalIncome} sub="Net versé, après impôt à la source. Les loyers viennent de l’Immobilier" onAdd={addIncome} addLabel="Ajouter un revenu" empty="Aucun revenu pour l’instant.">
          {manualRentLike && <p className="border-t border-line py-2 text-xs text-accent-amber">Les loyers sont repris de la page Immobilier : vérifie qu’une ligne saisie à la main ne fait pas doublon.</p>}
          {incomes.map((i) => i.id.startsWith(RENT_PREFIX) ? (
            <Row key={i.id} name={i.name} note="Loyer mensuel, repris de la page Immobilier" tag={<span className="text-xs text-ink-muted">Loyer</span>} amount={i.amount} locked />
          ) : (
            <Row key={i.id} name={i.name} placeholder="Ex. Salaire" amount={i.amount} autoFocus={focusId === i.id}
              unit={i.frequency === 'yearly' ? '€/an' : '€'} note={incomeNote(i)}
              tag={(
                <div className="flex flex-wrap gap-1 sm:flex-col sm:flex-nowrap">
                  <select aria-label={`Type de ${i.name || 'ce revenu'}`} value={incomeKindOf(i) ?? ''} onChange={(e) => setIncome(i.id, { kind: (e.target.value || undefined) as IncomeSource['kind'] })} className={selectCls}>
                    <option value="">Type…</option>
                    {INCOME_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                  </select>
                  <select aria-label={`Rythme de ${i.name || 'ce revenu'}`} value={i.frequency !== 'yearly' ? 'm' : i.payMonth === undefined ? 'y' : String(i.payMonth)}
                    onChange={(e) => {
                      const v = e.target.value;
                      const wasYearly = i.frequency === 'yearly';
                      if (v === 'm') setIncome(i.id, { frequency: undefined, payMonth: undefined, amount: wasYearly ? +(i.amount / 12).toFixed(2) : i.amount });
                      else setIncome(i.id, { frequency: 'yearly', payMonth: v === 'y' ? undefined : Number(v), amount: wasYearly ? i.amount : +(i.amount * 12).toFixed(2) });
                    }} className={selectCls}>
                    <option value="m">Chaque mois</option>
                    <option value="y">Par an, lissé</option>
                    {MONTHS.map((m, k) => <option key={m} value={k}>Par an, en {m}</option>)}
                  </select>
                </div>
              )}
              onName={(v) => setIncome(i.id, { name: v })} onAmount={(v) => setIncome(i.id, { amount: num(v) })}
              menu={[{ label: 'Supprimer', danger: true, onClick: () => remove('income', i.id, i.name) }]} />
          ))}
        </Section></div>

        <div className={blockCls('Dépenses fixes')}><Section title="Dépenses fixes" total={totalFixed} sub="Loyer, crédits, abonnements" onAdd={() => addExpense('fixe')} addLabel="Ajouter une dépense fixe" empty="Aucune dépense fixe.">
          {loans.length > 0 && manualLoanLike && (
            <p className="border-t border-line py-2 text-xs text-accent-amber">Les crédits immobiliers sont repris de la page Immobilier : vérifie qu’une ligne saisie à la main ne fait pas doublon.</p>
          )}
          {fixed.map((e) => e.id.startsWith(LOAN_PREFIX) ? (
            <Row key={e.id} name={e.name} note="Mensualité + assurance, reprise de la page Immobilier" tag={<span className="text-xs text-ink-muted">Crédits</span>} amount={e.amount} locked />
          ) : (
            <Row key={e.id} name={e.name} placeholder="Ex. Loyer" amount={e.amount} autoFocus={focusId === e.id}
              tag={<CategorySelect value={e.category} options={getFixedCategories(state.customFixedCategories)} onChange={(v) => setExpense(e.id, { category: v })} onCreate={(name) => set((p) => ({ ...p, customFixedCategories: [...p.customFixedCategories, name] }))} />}
              onName={(v) => setExpense(e.id, { name: v })} onAmount={(v) => setExpense(e.id, { amount: num(v) })}
              menu={[{ label: 'Supprimer', danger: true, onClick: () => remove('expense', e.id, e.name) }]} />
          ))}
        </Section></div>

        <div className={blockCls('Dépenses courantes')}><Section title="Dépenses courantes" total={totalCourantes} sub="Montants prévus, ajustables chaque mois" onAdd={() => addExpense('courante')} addLabel="Ajouter une dépense courante" empty="Aucune dépense courante.">
          {courantes.map((e) => (
            <Row key={e.id} name={e.name} placeholder="Ex. Courses" amount={e.amount} autoFocus={focusId === e.id}
              tag={<CategorySelect value={e.category} options={getVariableCategories(state.customVariableCategories)} onChange={(v) => setExpense(e.id, { category: v })} onCreate={(name) => set((p) => ({ ...p, customVariableCategories: [...p.customVariableCategories, name] }))} />}
              onName={(v) => setExpense(e.id, { name: v })} onAmount={(v) => setExpense(e.id, { amount: num(v) })}
              menu={[{ label: 'Supprimer', danger: true, onClick: () => remove('expense', e.id, e.name) }]} />
          ))}
        </Section></div>

        <div className={blockCls('Épargne prévue')}><Section title="Épargne prévue" total={totalSavings} sub="Relie chaque ligne à un compte (pour tous les mois) : le versé se met à jour tout seul" onAdd={addSaving} addLabel="Ajouter une épargne" empty="Aucune épargne prévue.">
          {savings.map((s, i) => {
            const note = noteFor(s, i);
            return (
              <Row key={s.id} name={s.name} placeholder="Ex. PEA" amount={s.amount} autoFocus={focusId === s.id} note={note.text} warn={note.warn}
                tag={(
                  <select aria-label={`Compte de ${s.name || 'cette épargne'}`} value={s.target ?? ''} onChange={(ev) => {
                    // « Compte… » chosen by hand: '' (no account, and no automatic link any more).
                    const t = ev.target.value;
                    const lbl = targets.find((x) => x.id === t)?.label;
                    // The link counts for every month (budget type and months with their own figures).
                    set((p) => linkSaving(p, s.id, t, lbl));
                  }} className="max-w-[140px] rounded-md border border-line bg-bg-input px-1.5 py-1 text-xs text-ink-muted">
                    <option value="">Compte…</option>
                    {['Investissements', 'Épargne'].map((g) => targets.some((x) => x.group === g) && (
                      <optgroup key={g} label={g}>{targets.filter((x) => x.group === g).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>
                    ))}
                  </select>
                )}
                onName={(v) => setSaving(s.id, { name: v })} onAmount={(v) => setSaving(s.id, { amount: num(v) })}
                menu={[{ label: 'Supprimer', danger: true, onClick: () => remove('saving', s.id, s.name) }]} />
            );
          })}
        </Section></div>
      </div>
      </>)}

      {undo && (
        <div role="status" className="num fixed inset-x-4 bottom-24 z-50 flex items-center justify-between gap-4 rounded-lg bg-ink px-4 py-3 text-sm text-bg-base shadow-xl md:inset-x-auto md:bottom-7 md:left-1/2 md:-translate-x-1/2">
          {undo.label}
          <button onClick={() => { undo.restore(); setUndo(null); }} className="font-semibold text-[#E9C9A8] hover:underline">Annuler</button>
        </div>
      )}
    </div>
  );
}

function Section({ title, total, sub, onAdd, addLabel, empty, children }: { title: string; total: number; sub: string; onAdd: () => void; addLabel: string; empty: string; children: React.ReactNode }) {
  const hasRows = Array.isArray(children) ? children.flat().some(Boolean) : !!children;
  return (
    <section className={`${DASH_FRAME} px-5 py-4`}>
      <div className="flex items-baseline justify-between gap-2 border-b border-line pb-2">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        <span className="num font-semibold text-ink">{eur(total)}</span>
      </div>
      <p className="mt-0.5 mb-2 text-[12.5px] text-ink-muted">{sub}</p>
      {hasRows ? children : <p className="border-t border-line py-3 text-sm text-ink-faint">{empty}</p>}
      <button onClick={onAdd} className="mt-2.5 text-[13px] font-semibold text-brand hover:underline" aria-label={addLabel}>+ Ajouter</button>
    </section>
  );
}

const NEW_CATEGORY = '__new__';

/** Category of an expense, with "+ Nouvelle catégorie…" to create one in place (kept for every month). */
function CategorySelect({ value, options, onChange, onCreate }: { value: string; options: string[]; onChange: (v: string) => void; onCreate: (name: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const list = options.includes(value) ? options : [value, ...options];
  if (draft !== null) {
    const save = () => {
      const name = draft.trim();
      if (name) {
        const same = options.find((o) => o.toLowerCase() === name.toLowerCase());
        if (!same) onCreate(name);
        onChange(same ?? name);
      }
      setDraft(null);
    };
    return (
      <input autoFocus aria-label="Nouvelle catégorie" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Nom de la catégorie" maxLength={30}
        onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setDraft(null); }} onBlur={save}
        className="w-[140px] rounded-md border border-line bg-bg-input px-1.5 py-1 text-xs text-ink" />
    );
  }
  return (
    <select aria-label="Catégorie" value={value} onChange={(e) => (e.target.value === NEW_CATEGORY ? setDraft('') : onChange(e.target.value))} className="max-w-[140px] rounded-md border border-line bg-bg-input px-1.5 py-1 text-xs text-ink-muted">
      {list.map((c) => <option key={c} value={c}>{c.replace(/^Autre (Fixe|Variable)$/, 'Autre')}</option>)}
      <option value={NEW_CATEGORY}>+ Nouvelle catégorie…</option>
    </select>
  );
}

const selectCls = 'max-w-[150px] rounded-md border border-line bg-bg-input px-1.5 py-1 text-xs text-ink-muted';

function Row({ name, placeholder, amount, note, warn, tag, locked, autoFocus, onName, onAmount, menu, unit = '€' }: {
  name: string; placeholder?: string; amount: number; note?: string; warn?: boolean; tag?: React.ReactNode; locked?: boolean; autoFocus?: boolean; unit?: string;
  onName?: (v: string) => void; onAmount?: (v: string) => void; menu?: { label: string; onClick: () => void; danger?: boolean }[];
}) {
  // Amount typed as text so that "12,5" works; saved as a number on each change.
  const [draft, setDraft] = useState(amount ? String(amount).replace('.', ',') : '');
  useEffect(() => {
    setDraft((d) => (Number(d.replace(',', '.')) === amount ? d : amount ? String(amount).replace('.', ',') : ''));
  }, [amount]);
  return (
    <div className="num grid grid-cols-[minmax(0,1fr)_116px_28px] items-center gap-x-2.5 gap-y-1 border-t border-line py-2 sm:grid-cols-[minmax(0,1fr)_auto_116px_28px] lg:grid-cols-[minmax(0,1fr)_116px_28px] xl:grid-cols-[minmax(0,1fr)_auto_116px_28px]">
      <div className="min-w-0">
        {locked ? <div className="truncate px-1 font-medium text-ink">{name}</div> : (
          <input value={name} onChange={(e) => onName?.(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} aria-label="Nom"
            className="w-full truncate rounded-md border border-transparent bg-transparent px-1 py-0.5 font-medium text-ink hover:border-line focus:border-line focus:bg-bg-input focus:outline-none" />
        )}
        {note && <div className={`px-1 text-xs leading-snug ${warn ? 'text-accent-amber' : 'text-ink-muted'}`}>{note}</div>}
      </div>
      {/* Phone, and two narrow columns (1024–1280 px): the tag goes under the name; otherwise its own column. */}
      <div className={`col-start-1 row-start-2 px-1 sm:col-start-auto sm:row-start-auto sm:px-0 lg:col-start-1 lg:row-start-2 lg:px-1 xl:col-start-auto xl:row-start-auto xl:px-0 ${tag ? '' : 'hidden sm:block lg:hidden xl:block'}`}>{tag}</div>
      {locked ? (
        <span className="rounded-md bg-line-soft px-2.5 py-1.5 text-right text-ink">{eur(amount)}</span>
      ) : (
        <div className="relative">
          <input inputMode="decimal" value={draft} aria-label={`Montant ${name || ''}`.trim()} placeholder="0"
            onChange={(e) => { const v = e.target.value.replace(/[^\d.,]/g, ''); setDraft(v); onAmount?.(v); }}
            className={`w-full rounded-md border border-line bg-bg-input py-1.5 pl-2 text-right text-ink focus:border-brand focus:outline-none ${unit.length > 1 ? 'pr-12' : 'pr-6'}`} />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted">{unit}</span>
        </div>
      )}
      {locked ? <span className="grid place-items-center text-ink-muted" title="Modifiable dans la page Immobilier"><Lock className="h-3.5 w-3.5" /></span>
        : menu ? <RowMenu label={`Plus d’actions pour ${name || 'cette ligne'}`} items={menu} /> : <span />}
    </div>
  );
}
