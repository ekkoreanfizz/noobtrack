import { isOpen } from '@/closeAccount';
import { useSlideIn } from '@/useGlide';
import DebitChecks, { debitChecksText } from '@/components/DebitChecks';
import Subscriptions, { subscriptionsText } from '@/components/Subscriptions';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, BudgetExpense, BudgetSaving, ExpenseKind, IncomeSource } from '@/types';
import { eur, eur0, fr, uid } from '@/format';
import { categoryOfName, getFixedCategories, getVariableCategories, shownCategory } from '@/budgetCategories';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import BudgetHero from '@/components/budget/BudgetHero';
import RealHero from '@/components/budget/RealHero';
import MonthBars from '@/components/budget/MonthBars';
import { CategorySelect, Row, Section, selectCls } from '@/components/budget/PlanRows';
import Toast from '@/components/Toast';
import { BandDrawing, FlowCard } from '@/components/budget/BudgetDrawing';
import FoldCard from '@/components/FoldCard';
import { withGoal } from '@/budgetGoals';
import { yearTotals } from '@/budgetYear';
import { countAsIncome, lastImported, realGroups, realMonth, type RealMonth } from '@/budgetReal';
import { QUICK_ACTION_EVENT } from '@/components/Sidebar';
import type { FlowGroup } from '@/components/BudgetFlow';
import StatementImport from '@/components/StatementImport';
import RealVsPlanned from '@/components/RealVsPlanned';
import { applyFrom, getMonthData, incomeForMonth, incomeKindOf, INCOME_KINDS, RENT_PREFIX, rentIncomes, LOAN_PREFIX, loanExpenses, linkSaving, likelyTarget, sameNameTarget, savedInMonth, type BudgetData } from '@/budgetPlan';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Undo = { label: string; restore: () => void } | null;

/**
 * Budget v2: one month at a time. A month follows the "budget type" until it is
 * edited; the budget type is edited on purpose, from its own mode.
 */
export default function Budget({ state: current, set, year, stateFor, setYear }: {
  state: AppState; set: (fn: (p: AppState) => AppState) => void; year?: number;
  /** Past years: in January, December is still to be read (its statement is imported once the month is over). */
  stateFor?: (y: number) => AppState | undefined; setYear?: (y: number, fn: (p: AppState) => AppState) => void;
}) {
  const now = new Date();
  const lastYear = year ?? now.getFullYear();
  // Opens on the last month with a statement: that is where the real figures are.
  const [start] = useState(() => { const m = lastImported(current, now); return m && (m.year === lastYear || (setYear && stateFor?.(m.year))) ? m : null; });
  const [thisYear, setThisYear] = useState(start?.year ?? lastYear);
  const past = thisYear !== lastYear ? stateFor?.(thisYear) : undefined;
  // A past year keeps its own planned amounts; accounts and statements are always the ones of today.
  const state = useMemo<AppState>(() => (past ? { ...current, budgetMonths: past.budgetMonths, incomeSources: past.incomeSources, budgetExpenses: past.budgetExpenses, budgetSavings: past.budgetSavings } : current), [current, past]);
  const setPlan = (fn: (p: AppState) => AppState) => (past && setYear ? setYear(thisYear, fn) : set(fn));
  /** The years from the one shown to the current one. */
  const yearsOn = Array.from({ length: lastYear - thisYear + 1 }, (_, i) => thisYear + i);
  const setIn = (y: number, fn: (p: AppState) => AppState) => (y === lastYear ? set(fn) : setYear?.(y, fn));
  const canOpen = (y: number) => y === lastYear || !!(setYear && stateFor?.(y));
  const [importing, setImporting] = useState(false);
  const [monthIdx, setMonthIdx] = useState(start?.month ?? (thisYear === now.getFullYear() ? now.getMonth() : 0));
  const [editType, setEditType] = useState(false);
  /** Month (year × 12 + month) whose changes stay in that month; for the others, they hold for the next months too. */
  const [alone, setAlone] = useState<number | null>(null);
  const onlyMonth = alone === thisYear * 12 + monthIdx;
  const hero = useRef<HTMLDivElement>(null);
  useSlideIn(hero, thisYear * 12 + monthIdx);
  /** Month `m` of the year shown; -1 is December of the year before, 12 January of the next one. */
  const openMonth = (m: number, y = thisYear) => {
    const d = new Date(y, m, 1);
    if (!canOpen(d.getFullYear())) return;
    setThisYear(d.getFullYear());
    setMonthIdx(d.getMonth());
  };
  const [undo, setUndo] = useState<Undo>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  /** « Ajouter une dépense » asked while another month was open: written once the current month is shown. */
  const [adding, setAdding] = useState(false);
  const undoTimer = useRef<number>();

  const isCustom = !!state.budgetMonths?.[monthIdx];
  const data: BudgetData = editType
    ? { incomeSources: state.incomeSources, budgetExpenses: state.budgetExpenses, budgetSavings: state.budgetSavings }
    : getMonthData(state, monthIdx);

  // Property loans (monthly payment + insurance) come from Immobilier: shown here, edited there.
  const loans = useMemo<BudgetExpense[]>(() => loanExpenses(state, editType ? undefined : `${thisYear}-${String(monthIdx + 1).padStart(2, '0')}`), [state, editType, thisYear, monthIdx]);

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
  const write = (fn: (d: BudgetData) => BudgetData) => {
    if (editType) setPlan((p) => {
      const d = fn({ incomeSources: p.incomeSources, budgetExpenses: p.budgetExpenses, budgetSavings: p.budgetSavings });
      return { ...p, incomeSources: d.incomeSources, budgetExpenses: d.budgetExpenses, budgetSavings: d.budgetSavings };
    });
    else if (onlyMonth) setPlan((p) => ({ ...p, budgetMonths: { ...(p.budgetMonths ?? {}), [monthIdx]: fn(getMonthData(p, monthIdx)) } }));
    else { const after = fn(data); for (const y of yearsOn) setIn(y, (p) => applyFrom(p, y === thisYear ? monthIdx : -1, data, after)); }
  };
  // Undo restores only the budget (other pages may have changed meanwhile).
  const snapshot = () => {
    const was = yearsOn.flatMap((y) => { const s = y === lastYear ? current : stateFor?.(y); return s ? [{ y, s }] : []; });
    return () => { for (const { y, s: { incomeSources, budgetExpenses, budgetSavings, budgetMonths } } of was) setIn(y, (p) => ({ ...p, incomeSources, budgetExpenses, budgetSavings, budgetMonths })); };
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
    const on = (e: Event) => { if ((e as CustomEvent).detail === 'expense') { e.preventDefault(); if (lastYear === now.getFullYear() && (thisYear !== lastYear || monthIdx !== now.getMonth())) { openMonth(now.getMonth(), lastYear); setAdding(true); } else addExpense('courante'); } };
    window.addEventListener(QUICK_ACTION_EVENT, on);
    return () => window.removeEventListener(QUICK_ACTION_EVENT, on);
  });

  useEffect(() => { if (adding) { setAdding(false); addExpense('courante'); } }, [adding]); // eslint-disable-line react-hooks/exhaustive-deps

  /** A goal holds every month: budget type, and the months from this one on that have their own amounts. */
  const setGoal = (c: string, v: number) => setPlan((p) => ({ ...p, budgetExpenses: withGoal(p.budgetExpenses, c, v),
    budgetMonths: Object.fromEntries(Object.entries(p.budgetMonths ?? {}).map(([k, d]) => [k, d && Number(k) >= monthIdx ? { ...d, budgetExpenses: withGoal(d.budgetExpenses, c, v) } : d])) }));

  const num = (raw: string) => (raw === '' ? 0 : Math.max(0, Number(raw.replace(',', '.')) || 0));
  const addIncome = (name = '') => { const id = uid(); setFocusId(id); write((d) => ({ ...d, incomeSources: [...d.incomeSources, { id, name, amount: 0 }] })); };
  const setIncome = (id: string, patch: Partial<IncomeSource>) => write((d) => ({ ...d, incomeSources: d.incomeSources.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const addExpense = (kind: ExpenseKind, name = '', category = categoryOfName(name, kind)) => { const id = uid(); setFocusId(id); write((d) => ({ ...d, budgetExpenses: [...d.budgetExpenses, { id, name, kind, category, amount: 0 }] })); };
  const setExpense = (id: string, patch: Partial<BudgetExpense>) => write((d) => ({ ...d, budgetExpenses: d.budgetExpenses.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  const addSaving = (name = '') => { const id = uid(); setFocusId(id); write((d) => ({ ...d, budgetSavings: [...d.budgetSavings, { id, name, amount: 0 }] })); };
  const setSaving = (id: string, patch: Partial<BudgetSaving>) => write((d) => ({ ...d, budgetSavings: d.budgetSavings.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const remove = (kind: 'income' | 'expense' | 'saving', id: string, name: string) => withUndo(`« ${name || 'Ligne sans nom'} » supprimée`, () => write((d) => ({
    incomeSources: kind === 'income' ? d.incomeSources.filter((x) => x.id !== id) : d.incomeSources,
    budgetExpenses: kind === 'expense' ? d.budgetExpenses.filter((x) => x.id !== id) : d.budgetExpenses,
    budgetSavings: kind === 'saving' ? d.budgetSavings.filter((x) => x.id !== id) : d.budgetSavings,
  })));
  const resetMonth = () => withUndo(`${cap(MONTHS[monthIdx])} suit de nouveau le budget type`, () => setPlan((p) => {
    const months = { ...(p.budgetMonths ?? {}) };
    delete months[monthIdx];
    return { ...p, budgetMonths: months };
  }));

  // Account choices for savings lines.
  const targets = [
    ...state.brokerEnvelopes.filter((e) => isOpen(e) || savings.some((s) => s.target === `broker:${e.id}`)).map((e) => ({ id: `broker:${e.id}`, label: isOpen(e) ? e.name : `${e.name} (fermé)`, group: 'Investissements' })),
    ...state.savingsAccounts.map((a) => ({ id: `savings:${a.id}`, label: a.name, group: 'Épargne' })),
  ];
  const targetLabel = (t?: string) => targets.find((x) => x.id === t)?.label;
  // A savings line named like an account (« PEA », « Livret A ») is linked to it by itself.
  const autoLinks = savings.flatMap((s) => { const t = s.target !== undefined ? null : sameNameTarget(s.name, targets); return t ? [{ id: s.id, t }] : []; });
  const autoKey = autoLinks.map((x) => `${x.id}:${x.t.id}`).join(',');
  useEffect(() => {
    if (autoLinks.length) setPlan((p) => autoLinks.reduce((acc, x) => linkSaving(acc, x.id, x.t.id, x.t.label), p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoKey]);

  const monthName = cap(MONTHS[monthIdx]);
  const card = DASH_FRAME;
  const year12 = useMemo(() => yearTotals(state, thisYear), [state, thisYear]);
  // With a statement, the month shows what really happened; the planned amounts fold up below.
  const real = useMemo(() => (editType ? null : realMonth(state, thisYear, monthIdx)), [state, thisYear, monthIdx, editType]);
  const before = useMemo(() => {
    const out: RealMonth[] = [];
    for (let m = monthIdx - 1; m >= 0 && out.length < 2; m--) { const r = realMonth(state, thisYear, m); if (r && r.income > 0) out.push(r); }
    return out;
  }, [state, thisYear, monthIdx]);
  const months = useMemo(() => year12.map((t) => { const r = realMonth(state, thisYear, t.month); return r && r.income > 0 ? { month: t.month, value: r.left, income: r.income, spent: r.spent, saved: r.saved, real: true } : { month: t.month, value: t.reste, income: t.income, spent: t.fixed + t.courantes, saved: t.savings }; }), [state, thisYear, year12]);
  // A line being added is never hidden in a folded card.
  const folded = !!real && !focusId;
  // Flow diagram: incomes of the month, then each block, then (detailed view) each category.
  const byCategory = (list: BudgetExpense[]) => {
    const m = new Map<string, number>();
    for (const e of list) if (e.amount > 0) { const c = shownCategory(e.category); m.set(c, (m.get(c) ?? 0) + e.amount); }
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

  const noteFor = (s: BudgetSaving, i: number): { text: React.ReactNode; warn?: boolean } => {
    const label = targetLabel(s.target), pi = paid[i];
    // Not linked (or to an account that no longer exists): what is paid in is not followed. « Compte… » chosen by hand is left alone.
    if (!label || (!editType && !pi)) {
      if (s.target === '') return { text: 'Sans compte : le versé n’est pas suivi' };
      const guess = likelyTarget(s.name, targets);
      return guess
        ? { text: <>Pas reliée à ton {guess.label}. <button type="button" onClick={() => setPlan((p) => linkSaving(p, s.id, guess.id, guess.label))} className="font-medium text-brand hover:underline">Relier</button></>, warn: true }
        : { text: 'Reliée à aucun compte', warn: targets.length > 0 };
    }
    if (editType || !pi) return { text: `Vers ${label}` };
    const left = Math.max(0, s.amount - pi.paid - pi.scheduled);
    const parts: string[] = [];
    if (pi.paid > 0) parts.push(`${eur(pi.paid)} versés`);
    if (pi.scheduled > 0) parts.push(`${eur(pi.scheduled)} programmés${pi.nextDate ? ` le ${pi.nextDate}` : ''}`);
    if (s.amount > 0 && left <= 0.005) return { text: parts.length ? `${parts.join(' · ')} · objectif atteint` : 'Objectif atteint' };
    if (pi.future) return { text: parts.length ? `${parts.join(' · ')} · ${eur(left)} à compléter` : 'Mois à venir' };
    if (!parts.length) return { text: 'Pas encore versé ce mois', warn: true };
    return { text: `${parts.join(' · ')} · ${eur(left)} à compléter` };
  };

  const scope = (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-muted">
      <span>{isCustom ? `${monthName} a ses propres montants. ` : ''}Tes changements comptent pour</span>
      <div role="radiogroup" aria-label="Mois changés" className="flex gap-1 rounded-lg bg-bg-hover p-0.5">
        {([[false, `${MONTHS[monthIdx]} et les mois suivants`], [true, `${MONTHS[monthIdx]} seulement`]] as const).map(([v, l]) => (
          <button key={l} type="button" role="radio" aria-checked={onlyMonth === v} onClick={() => setAlone(v ? thisYear * 12 + monthIdx : null)} className={`rounded-md px-2 py-0.5 ${onlyMonth === v ? 'bg-bg-card font-medium text-ink shadow-sm' : 'hover:text-ink'}`}>{l}</button>
        ))}
      </div>
    </div>
  );
  // Les quatre blocs
  const blocks = (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Section title="Revenus" total={totalIncome} sub="Net versé, après impôt à la source. Les loyers viennent de l’Immobilier" color="#b9a48c" ideas={['Salaire', 'Prime', 'Aides']} onIdea={addIncome} onAdd={() => addIncome()} addLabel="Ajouter un revenu" empty="Aucun revenu pour l’instant.">
          {manualRentLike && <p className="border-t border-line py-2 text-xs text-accent-amber">Les loyers sont repris de la page Immobilier : vérifie qu’une ligne saisie à la main ne fait pas doublon.</p>}
          {incomes.map((i) => i.id.startsWith(RENT_PREFIX) ? (
            <Row key={i.id} name={i.name} note="Loyer mensuel, repris de la page Immobilier" tag={<span className="text-xs text-ink-muted">Loyer</span>} amount={i.amount} locked />
          ) : (
            <Row key={i.id} name={i.name} placeholder="Ex. Salaire" amount={i.amount} autoFocus={focusId === i.id}
              unit={i.frequency === 'yearly' ? '€/an' : '€'} note={incomeNote(i)}
              tagLabel="Type et rythme" tag={(
                <div className="flex gap-2">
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
        </Section>

        <Section title="Dépenses fixes" total={totalFixed} sub="Loyer, crédits, abonnements" color="#c98fb5" ideas={['Loyer', 'Électricité', 'Téléphone', 'Assurances']} onIdea={(n) => addExpense('fixe', n)} onAdd={() => addExpense('fixe')} addLabel="Ajouter une dépense fixe" empty="Aucune dépense fixe.">
          {loans.length > 0 && manualLoanLike && (
            <p className="border-t border-line py-2 text-xs text-accent-amber">Tes crédits sont repris de la page Crédits : vérifie qu’une ligne saisie à la main ne fait pas doublon.</p>
          )}
          {fixed.map((e) => e.id.startsWith(LOAN_PREFIX) ? (
            <Row key={e.id} name={e.name} note="Mensualité + assurance, reprise de la page Crédits" tag={<span className="text-xs text-ink-muted">Crédits</span>} amount={e.amount} locked />
          ) : (
            <Row key={e.id} name={e.name} placeholder="Ex. Loyer" amount={e.amount} autoFocus={focusId === e.id}
              tagLabel="Changer la catégorie" tag={<CategorySelect value={e.category} options={getFixedCategories(state.customFixedCategories)} onChange={(v) => setExpense(e.id, { category: v })} onCreate={(name) => set((p) => ({ ...p, customFixedCategories: [...p.customFixedCategories, name] }))} />}
              onName={(v) => setExpense(e.id, { name: v })} onAmount={(v) => setExpense(e.id, { amount: num(v) })}
              menu={[{ label: 'Supprimer', danger: true, onClick: () => remove('expense', e.id, e.name) }]} />
          ))}
        </Section>

        <Section title="Dépenses courantes" total={totalCourantes} sub="Montants prévus, ajustables chaque mois" color="#e0ac4a" ideas={['Courses', 'Transports', 'Restaurants', 'Loisirs']} onIdea={(n) => addExpense('courante', n)} onAdd={() => addExpense('courante')} addLabel="Ajouter une dépense courante" empty="Aucune dépense courante.">
          {courantes.map((e) => (
            <Row key={e.id} name={e.name} placeholder="Ex. Courses" amount={e.amount} autoFocus={focusId === e.id}
              tagLabel="Changer la catégorie" tag={<CategorySelect value={e.category} options={getVariableCategories(state.customVariableCategories)} onChange={(v) => setExpense(e.id, { category: v })} onCreate={(name) => set((p) => ({ ...p, customVariableCategories: [...p.customVariableCategories, name] }))} />}
              onName={(v) => setExpense(e.id, { name: v })} onAmount={(v) => setExpense(e.id, { amount: num(v) })}
              menu={[{ label: 'Supprimer', danger: true, onClick: () => remove('expense', e.id, e.name) }]} />
          ))}
        </Section>

        <Section title="Épargne prévue" total={totalSavings} sub="Relie chaque ligne à un compte (pour tous les mois) : le versé se met à jour tout seul" color="#7fc79a" ideas={targets.length ? targets.slice(0, 4).map((t) => t.label) : ['Livret A', 'PEA']} onIdea={addSaving} onAdd={() => addSaving()} addLabel="Ajouter une épargne" empty="Aucune épargne prévue.">
          {savings.map((s, i) => {
            const note = noteFor(s, i);
            return (
              <Row key={s.id} name={s.name} placeholder="Ex. PEA" amount={s.amount} autoFocus={focusId === s.id} note={note.text} warn={note.warn}
                tagLabel="Choisir le compte" tag={(
                  <select aria-label={`Compte de ${s.name || 'cette épargne'}`} value={s.target ?? ''} onChange={(ev) => {
                    // « Compte… » chosen by hand: '' (no account, and no automatic link any more).
                    const t = ev.target.value;
                    const lbl = targets.find((x) => x.id === t)?.label;
                    // The link counts for every month (budget type and months with their own figures).
                    setPlan((p) => linkSaving(p, s.id, t, lbl));
                  }} className={selectCls}>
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
        </Section>
      </div>
  );

  return (
    <div className="mx-auto flex max-w-page flex-col gap-6">
      {editType ? (
        <div>
          <h1 className="font-display text-[22px] font-semibold text-ink">Ton budget type</h1>
          <p className="mt-2 text-[13px] text-ink-muted">
            Sert à tous les mois que tu n’as pas modifiés.{' '}
            <button onClick={() => setEditType(false)} className="font-medium text-brand hover:underline">Retour à {MONTHS[monthIdx]}</button>
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-[22px] font-semibold text-ink">Budget</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {isCustom && <button onClick={resetMonth} className="rounded-full border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-hover" title={`${monthName} reprend les montants du budget type`}>Revenir au budget type</button>}
            <button onClick={() => setEditType(true)} className="rounded-full bg-brand px-4 py-1.5 text-[13px] font-medium text-on-brand hover:opacity-90" title="Le budget type sert à tous les mois qui n’ont pas leurs propres montants">Modifier le budget type</button>
          </div>
        </div>
      )}

      <div ref={hero}>
      {real ? <RealHero real={real} drawn={realGroups(state, real)} plan={{ month: monthIdx, income: totalIncome, fixed: totalFixed, courantes: totalCourantes, savings: totalSavings, reste, custom: isCustom }} before={before} onIncome={(op) => set((p) => countAsIncome(p, op))}
        year={thisYear} month={monthIdx} onMonth={openMonth} canBack={monthIdx > 0 || canOpen(thisYear - 1)} canNext={monthIdx < 11 || canOpen(thisYear + 1)} /> : (
      <BudgetHero year={thisYear} month={monthIdx} editType={editType} onMonth={openMonth} canBack={monthIdx > 0 || canOpen(thisYear - 1)} canNext={monthIdx < 11 || canOpen(thisYear + 1)}
        totals={{ month: monthIdx, income: totalIncome, fixed: totalFixed, courantes: totalCourantes, savings: totalSavings, reste, custom: isCustom }}
        flow={<BandDrawing income={totalIncome} incomes={flowIncomes} groups={flowGroups} short={reste < 0} />}
        paid={paidTotal} scheduled={scheduledTotal} />
      )}
      </div>
      {!folded && <div className="flex flex-col gap-3">{!editType && scope}{blocks}</div>}

      {!editType && (
        <section className={`${card} px-6 py-4`}>
          <RealVsPlanned state={state} set={set} ym={`${thisYear}-${String(monthIdx + 1).padStart(2, '0')}`} planned={[...fixed, ...courantes]} onImport={() => setImporting(true)}
            onGoal={(c, v) => withUndo(v > 0 ? `Objectif ${c} : ${eur0(v)} par mois` : `Objectif ${c} retiré`, () => setGoal(c, v))} />
        </section>
      )}
      {/* Folded cards go two by two; an opened one takes the whole line and the next ones fill the hole. */}
      <div className="grid grid-flow-row-dense grid-cols-1 gap-4 lg:grid-cols-2 [&>section]:min-w-0">
        {!editType && (state.realOps ?? []).length > 0 && (
          <FoldCard half={folded} id="budget-a-verifier" title="Prélèvements à vérifier" summary={debitChecksText(state)}><DebitChecks state={state} set={set} /></FoldCard>
        )}
        {folded ? (
          <FoldCard half={folded} id="budget-abonnements" title="Abonnements" summary={subscriptionsText(state)}><Subscriptions state={state} set={set} inFold /></FoldCard>
        ) : !editType && (state.realOps ?? []).length > 0 && (
          <section className={`${card} col-span-full px-6 py-4`}>
            <Subscriptions state={state} set={set} />
          </section>
        )}
        {folded ? (
          <>
            <FoldCard half={folded} id="budget-flux" title="Où vont tes revenus" summary={totalIncome > 0 ? `budget prévu : ${eur0(totalIncome)} par mois, ${reste < 0 ? `il manque ${eur0(-reste)}` : `${fr(savingRate, 1)}\u00a0% épargnés`}` : 'aucun revenu prévu'}><FlowCard incomes={flowIncomes} groups={flowGroups} /></FoldCard>
            <FoldCard half={folded} id="budget-prevus" title="Mes montants prévus" summary={`Revenus ${eur0(totalIncome)} · fixes ${eur0(totalFixed)} · courantes ${eur0(totalCourantes)} · épargne ${eur0(totalSavings)}`}>
              <div className="mb-3">{scope}</div>
              {blocks}
            </FoldCard>
            <FoldCard id="budget-mois" title="Mois par mois" summary={[...(real!.income > 0 ? [real!] : []), ...before].map((r) => `${MONTHS[Number(r.ym.slice(5)) - 1]} ${eur0(r.left)}`).join(' · ') || 'réel et prévu, sur l’année'}>
              <p className="text-[12.5px] text-ink-muted">Ce qu’il t’est resté les mois importés ; en plus clair, ce qui est prévu les autres mois. Clique sur un mois pour l’ouvrir.</p>
              <MonthBars months={months} onMonth={openMonth} height={210} />
            </FoldCard>
          </>
        ) : !editType && (
          <FoldCard id="budget-mois" title="Mois par mois" summary="reste libre prévu, sur l’année"><MonthBars months={months} onMonth={openMonth} height={210} /></FoldCard>
        )}
      </div>
      <StatementImport open={importing} onClose={() => setImporting(false)} onSaved={(ym) => openMonth(Number(ym.slice(5)) - 1, Number(ym.slice(0, 4)))} state={state} set={set} />

      {undo && (
        <Toast className="num inset-x-4 bottom-24 z-50 flex items-center justify-between gap-4 rounded-lg bg-ink px-4 py-3 text-sm text-bg-base shadow-xl md:inset-x-auto md:bottom-7 md:left-1/2 md:-translate-x-1/2">
          {undo.label}
          <button onClick={() => { undo.restore(); setUndo(null); }} className="font-medium text-[#E9C9A8] hover:underline">Annuler</button>
        </Toast>
      )}
    </div>
  );
}

