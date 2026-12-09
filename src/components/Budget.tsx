import { useMemo, useState } from 'react';
import { Plus, Trash2, TrendingUp, Wallet, PiggyBank, Lock, ShoppingCart, ChevronLeft, ChevronRight, Layers, ListTree } from 'lucide-react';
import type { AppState, IncomeSource, BudgetExpense, BudgetSaving, ExpenseKind, FixedExpenseCategory, VariableExpenseCategory, BudgetMonthData } from '@/types';
import { eur0, uid, fr } from '@/format';
import {
  getFixedCategories,
  getVariableCategories,
  BUDGET_FIXED_COLOR,
  BUDGET_VARIABLE_COLOR,
  BUDGET_INCOME_COLOR,
  BUDGET_SAVING_COLOR,
  BUDGET_DISPONIBLE_COLOR,
  BUDGET_CATEGORY_COLORS,
} from '@/defaults';
import { Panel } from '@/components/ui';
import { useChartColors } from '@/theme';
import { useLocalStorage } from '@/useLocalStorage';
import SankeyDiagram from '@/components/SankeyDiagram';
import { getMonthData, type BudgetData } from '@/budgetPlan';

type SankeyView = 'global' | 'detailed';
const LOAN_PREFIX = 'loan-';

const MONTH_NAMES = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];

export default function Budget({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const cc = useChartColors();
  const [monthIdx, setMonthIdx] = useState(new Date().getMonth());
  const [sankeyView, setSankeyView] = useLocalStorage<SankeyView>('budget-sankey-view', 'detailed');

  const data = getMonthData(state, monthIdx);
  const isCustom = !!state.budgetMonths?.[monthIdx];

  const incomeSources = useMemo(() => data.incomeSources ?? [], [data.incomeSources]);
  const manualExpenses = useMemo(() => data.budgetExpenses ?? [], [data.budgetExpenses]);
  // Property loans (monthly payment + insurance) come from Immobilier: shown here, edited there.
  const loanExpenses = useMemo<BudgetExpense[]>(() => (state.realEstateAssets ?? [])
    .filter((a) => (a.loanMonthlyPayment || 0) + (a.loanMonthlyInsurance || 0) > 0 && (a.remainingCredit || 0) > 0)
    .map((a) => ({ id: `${LOAN_PREFIX}${a.id}`, name: `Crédit ${a.name}`, category: 'Crédits', kind: 'fixe' as const, amount: (a.loanMonthlyPayment || 0) + (a.loanMonthlyInsurance || 0) })),
  [state.realEstateAssets]);
  const budgetExpenses = useMemo(() => [...loanExpenses, ...manualExpenses], [loanExpenses, manualExpenses]);
  const manualLoanLike = manualExpenses.some((e) => e.kind === 'fixe' && (e.category === 'Crédits' || /cr[ée]dit|pr[êe]t|emprunt/i.test(e.name)));
  const budgetSavings = useMemo(() => data.budgetSavings ?? [], [data.budgetSavings]);

  const totalIncome = useMemo(
    () => incomeSources.reduce((s, i) => s + (i.amount || 0), 0),
    [incomeSources],
  );
  const totalFixed = useMemo(
    () => budgetExpenses.filter((e) => e.kind === 'fixe').reduce((s, e) => s + (e.amount || 0), 0),
    [budgetExpenses],
  );
  const totalVariable = useMemo(
    () => budgetExpenses.filter((e) => e.kind === 'courante').reduce((s, e) => s + (e.amount || 0), 0),
    [budgetExpenses],
  );
  const totalExpenses = totalFixed + totalVariable;
  const totalSavings = useMemo(
    () => budgetSavings.reduce((s, e) => s + (e.amount || 0), 0),
    [budgetSavings],
  );
  const reste = totalIncome - totalExpenses - totalSavings;
  const savingRate = totalIncome > 0 ? (totalSavings / totalIncome) * 100 : 0;
  const possibleSavingRate = totalIncome > 0 ? ((totalIncome - totalExpenses) / totalIncome) * 100 : 0;

  const fixedExpenses = budgetExpenses.filter((e) => e.kind === 'fixe');
  const variableExpenses = budgetExpenses.filter((e) => e.kind === 'courante');

  const sankeyData = useMemo(() => {
    const nodes: { name: string; color?: string; order?: number; align?: 'top' | 'bottom' }[] = [];
    const links: { source: number; target: number; value: number; color?: string }[] = [];

    const findOrCreate = (name: string, color?: string, order?: number, align?: 'top' | 'bottom'): number => {
      const idx = nodes.findIndex((n) => n.name === name);
      if (idx >= 0) return idx;
      nodes.push({ name, color, order, align });
      return nodes.length - 1;
    };

    const budgetIdx = findOrCreate('Budget', '#e6edf3', undefined, 'bottom' as const);
    for (const inc of incomeSources) {
      if (inc.amount > 0) {
        const idx = findOrCreate(inc.name, BUDGET_INCOME_COLOR);
        links.push({ source: idx, target: budgetIdx, value: inc.amount, color: BUDGET_INCOME_COLOR });
      }
    }

    let nextOrder = 0;

    if (sankeyView === 'global') {
      if (totalFixed > 0) {
        const idx = findOrCreate('Dépenses Fixes', BUDGET_FIXED_COLOR, nextOrder++);
        links.push({ source: budgetIdx, target: idx, value: totalFixed, color: BUDGET_FIXED_COLOR });
      }
      if (totalVariable > 0) {
        const idx = findOrCreate('Dépenses Courantes', BUDGET_VARIABLE_COLOR, nextOrder++);
        links.push({ source: budgetIdx, target: idx, value: totalVariable, color: BUDGET_VARIABLE_COLOR });
      }
    } else {
      const fixedByCategory = new Map<string, number>();
      for (const exp of fixedExpenses) {
        if (exp.amount > 0) {
          fixedByCategory.set(exp.category, (fixedByCategory.get(exp.category) ?? 0) + exp.amount);
        }
      }
      const hasSpecificFixed = Array.from(fixedByCategory.keys()).some((c) => c !== 'Autre Fixe');
      for (const [cat, val] of fixedByCategory) {
        if (val > 0 && (cat !== 'Autre Fixe' || !hasSpecificFixed)) {
          const color = BUDGET_CATEGORY_COLORS[cat] ?? BUDGET_FIXED_COLOR;
          const idx = findOrCreate(cat, color, nextOrder++);
          links.push({ source: budgetIdx, target: idx, value: val, color });
        }
      }

      const variableByCategory = new Map<string, number>();
      for (const exp of variableExpenses) {
        if (exp.amount > 0) {
          variableByCategory.set(exp.category, (variableByCategory.get(exp.category) ?? 0) + exp.amount);
        }
      }
      const hasSpecificCategories = Array.from(variableByCategory.keys()).some((c) => c !== 'Autre Variable');
      for (const [cat, val] of variableByCategory) {
        if (val > 0 && (cat !== 'Autre Variable' || !hasSpecificCategories)) {
          const color = BUDGET_CATEGORY_COLORS[cat] ?? BUDGET_VARIABLE_COLOR;
          const idx = findOrCreate(cat, color, nextOrder++);
          links.push({ source: budgetIdx, target: idx, value: val, color });
        }
      }
    }

    if (totalSavings > 0) {
      const idx = findOrCreate('Épargne', BUDGET_SAVING_COLOR, nextOrder++);
      links.push({ source: budgetIdx, target: idx, value: totalSavings, color: BUDGET_SAVING_COLOR });
    }
    if (reste > 0) {
      const idx = findOrCreate('Disponible', BUDGET_DISPONIBLE_COLOR, nextOrder++);
      links.push({ source: budgetIdx, target: idx, value: reste, color: BUDGET_DISPONIBLE_COLOR });
    }
    return { nodes, links };
  }, [incomeSources, fixedExpenses, variableExpenses, totalFixed, totalVariable, totalSavings, reste, sankeyView]);

  const setMonthData = (updater: (d: BudgetData) => BudgetData) =>
    set((p) => {
      const cur = getMonthData(p, monthIdx);
      const updated = updater(cur);
      return {
        ...p,
        budgetMonths: {
          ...(p.budgetMonths ?? {}),
          [monthIdx]: updated,
        },
      };
    });

  const resetMonth = () =>
    set((p) => {
      const months = { ...(p.budgetMonths ?? {}) };
      delete months[monthIdx];
      return { ...p, budgetMonths: months };
    });

  const addIncome = () =>
    setMonthData((d) => ({ ...d, incomeSources: [...d.incomeSources, { id: uid(), name: '', amount: 0 }] }));
  const updateIncome = (id: string, field: keyof IncomeSource, raw: string) =>
    setMonthData((d) => ({
      ...d,
      incomeSources: d.incomeSources.map((i) =>
        i.id === id
          ? { ...i, [field]: field === 'amount' ? (raw === '' ? 0 : Math.max(0, Number(raw))) : raw }
          : i,
      ),
    }));
  const delIncome = (id: string) => {
    if (!confirm('Supprimer cette source de revenu ?')) return;
    setMonthData((d) => ({ ...d, incomeSources: d.incomeSources.filter((i) => i.id !== id) }));
  };

  const addExpense = (kind: ExpenseKind) =>
    setMonthData((d) => ({
      ...d,
      budgetExpenses: [
        ...d.budgetExpenses,
        { id: uid(), name: '', kind, category: kind === 'fixe' ? 'Autre Fixe' : 'Autre Variable', amount: 0 },
      ],
    }));
  const updateExpense = (id: string, field: keyof BudgetExpense, raw: string) =>
    setMonthData((d) => ({
      ...d,
      budgetExpenses: d.budgetExpenses.map((e) =>
        e.id === id
          ? {
              ...e,
              [field]: field === 'amount'
                ? raw === '' ? 0 : Math.max(0, Number(raw))
                : field === 'category' ? (raw as FixedExpenseCategory | VariableExpenseCategory) : raw,
            }
          : e,
      ),
    }));
  const delExpense = (id: string) => {
    if (!confirm('Supprimer cette d\u00e9pense ?')) return;
    setMonthData((d) => ({ ...d, budgetExpenses: d.budgetExpenses.filter((e) => e.id !== id) }));
  };

  const addSaving = () =>
    setMonthData((d) => ({ ...d, budgetSavings: [...d.budgetSavings, { id: uid(), name: '', amount: 0 }] }));
  const updateSaving = (id: string, field: keyof BudgetSaving, raw: string) =>
    setMonthData((d) => ({
      ...d,
      budgetSavings: d.budgetSavings.map((e) =>
        e.id === id ? { ...e, [field]: field === 'amount' ? (raw === '' ? 0 : Math.max(0, Number(raw))) : raw } : e,
      ),
    }));
  const delSaving = (id: string) => {
    if (!confirm('Supprimer ce versement d\'\u00e9pargne ?')) return;
    setMonthData((d) => ({ ...d, budgetSavings: d.budgetSavings.filter((e) => e.id !== id) }));
  };

  const [autoFilledFrom, setAutoFilledFrom] = useState<number | null>(null);

  const cloneRecurringTo = (targetIdx: number) => {
    if (state.budgetMonths?.[targetIdx]) {
      setAutoFilledFrom(null);
      return;
    }
    const sourceIdx = monthIdx;
    set((p) => {
      const src = getMonthData(p, sourceIdx);
      const cloned: BudgetMonthData = {
        incomeSources: src.incomeSources.map((i) => ({ ...i, id: uid() })),
        budgetExpenses: src.budgetExpenses
          .filter((e) => e.kind === 'fixe')
          .map((e) => ({ ...e, id: uid() })),
        budgetSavings: src.budgetSavings.map((s) => ({ ...s, id: uid() })),
      };
      return {
        ...p,
        budgetMonths: { ...(p.budgetMonths ?? {}), [targetIdx]: cloned },
      };
    });
    setAutoFilledFrom(sourceIdx);
  };

  const prevMonth = () => {
    const target = (monthIdx + 11) % 12;
    cloneRecurringTo(target);
    setMonthIdx(target);
  };
  const nextMonth = () => {
    const target = (monthIdx + 1) % 12;
    cloneRecurringTo(target);
    setMonthIdx(target);
  };

  return (
    <div className="space-y-5">
      {/* Month selector */}
      <div className="flex items-center justify-center gap-4">
        <button onClick={prevMonth} className="btn-ghost p-2" aria-label="Mois précédent">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="text-center min-w-[180px]">
          <span className="text-lg font-semibold text-ink">
            {MONTH_NAMES[monthIdx]} {new Date().getFullYear()}
          </span>
          {autoFilledFrom !== null && (
            <span className="block text-xs text-ink-faint">
              Revenus, charges fixes et épargne reportés depuis {MONTH_NAMES[autoFilledFrom]}
            </span>
          )}
          {isCustom && (
            <button onClick={resetMonth} className="block mx-auto mt-0.5 text-xs text-ink-faint hover:text-accent-red transition">
              Réinitialiser ce mois
            </button>
          )}
        </div>
        <button onClick={nextMonth} className="btn-ghost p-2" aria-label="Mois suivant">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard icon={<TrendingUp className="h-5 w-5" />} label="Revenus" value={eur0(totalIncome)} color={BUDGET_INCOME_COLOR} />
        <StatCard icon={<Lock className="h-5 w-5" />} label="Fixes" value={eur0(totalFixed)} color={BUDGET_FIXED_COLOR} />
        <StatCard icon={<ShoppingCart className="h-5 w-5" />} label="Courantes" value={eur0(totalVariable)} color={BUDGET_VARIABLE_COLOR} />
        <StatCard icon={<Wallet className="h-5 w-5" />} label="Dépenses" value={eur0(totalExpenses)} color="#64748b" />
        <StatCard icon={<PiggyBank className="h-5 w-5" />} label="Épargne" value={eur0(totalSavings)} color={BUDGET_SAVING_COLOR} />
        <StatCard
          icon={<Wallet className="h-5 w-5" />}
          label={reste >= 0 ? 'Disponible' : 'Déficit'}
          value={eur0(reste)}
          color={reste >= 0 ? BUDGET_DISPONIBLE_COLOR : '#ef4444'}
          tone={reste >= 0 ? 'pos' : 'neg'}
        />
      </div>

      {/* Summary sentence */}
      <div className="card p-4">
        <p className="text-sm text-ink-muted leading-relaxed">
          Votre taux d'épargne est de{' '}
          <span className="num font-semibold" style={{ color: BUDGET_SAVING_COLOR }}>{fr(savingRate, 0)}&nbsp;%</span>{' '}
          (taux d'épargne possible :{' '}
          <span className="num font-semibold" style={{ color: BUDGET_SAVING_COLOR }}>{fr(possibleSavingRate, 0)}&nbsp;%</span>).{' '}
          Vous avez un revenu total de{' '}
          <span className="num font-semibold" style={{ color: BUDGET_INCOME_COLOR }}>{eur0(totalIncome)}</span>,{' '}
          des dépenses fixes de{' '}
          <span className="num font-semibold" style={{ color: BUDGET_FIXED_COLOR }}>{eur0(totalFixed)}</span>,{' '}
          des dépenses courantes de{' '}
          <span className="num font-semibold" style={{ color: BUDGET_VARIABLE_COLOR }}>{eur0(totalVariable)}</span>,{' '}
          et investissez{' '}
          <span className="num font-semibold" style={{ color: BUDGET_SAVING_COLOR }}>{eur0(totalSavings)}</span>{' '}
          tous les mois, il vous reste{' '}
          <span className="num font-semibold" style={{ color: reste >= 0 ? BUDGET_DISPONIBLE_COLOR : '#ef4444' }}>
            {eur0(reste)}
          </span>{' '}
          disponible.
        </p>
      </div>

      {/* Sankey diagram + side panels (Revenus, Épargne) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 w-full">
        <div className="lg:col-span-2 lg:h-full">
          <Panel
            title="Diagramme de flux"
            subtitle="Revenus → Budget → Fixes, Courantes, Épargne & Disponible"
            className="h-full"
            right={
              <div className="inline-flex items-center rounded-lg border border-line-soft bg-bg-panel p-0.5">
                <button
                  onClick={() => setSankeyView('global')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${sankeyView === 'global' ? 'bg-accent-blue text-white' : 'text-ink-muted hover:text-ink'}`}
                >
                  <Layers className="h-3.5 w-3.5" /> Vue globale
                </button>
                <button
                  onClick={() => setSankeyView('detailed')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${sankeyView === 'detailed' ? 'bg-accent-blue text-white' : 'text-ink-muted hover:text-ink'}`}
                >
                  <ListTree className="h-3.5 w-3.5" /> Vue détaillée
                </button>
              </div>
            }
          >
            <div className="h-[420px] lg:h-full lg:flex-1">
              {totalIncome === 0 && totalExpenses === 0 && totalSavings === 0 ? (
                <div className="h-full grid place-items-center text-ink-faint text-sm">
                  Ajoutez des revenus et des dépenses pour visualiser le flux.
                </div>
              ) : (
                <SankeyDiagram
                  nodes={sankeyData.nodes}
                  links={sankeyData.links}
                  bg={cc.bg}
                  textColor={cc.text}
                  mutedColor={cc.muted}
                  borderColor={cc.border}
                />
              )}
            </div>
          </Panel>
        </div>

        <div className="flex flex-col gap-4 lg:h-full">
          <Panel
            title="Revenus"
            subtitle={`Total : ${eur0(totalIncome)}`}
            right={
              <button onClick={addIncome} className="btn-ghost text-xs">
                <Plus className="h-3.5 w-3.5" /> Ajouter
              </button>
            }
            bodyClass="p-0"
          >
            <div className="divide-y divide-line-soft">
              {incomeSources.length === 0 && (
                <div className="px-5 py-8 text-center text-ink-faint text-sm">Aucune source de revenu.</div>
              )}
              {incomeSources.map((inc) => (
                <div key={inc.id} className="flex items-center gap-2 w-full px-3 py-2.5 group">
                  <div className="w-8 shrink-0 grid place-items-center">
                    <TrendingUp className="h-4 w-4" style={{ color: BUDGET_INCOME_COLOR }} />
                  </div>
                  <input
                    type="text"
                    value={inc.name}
                    onChange={(e) => updateIncome(inc.id, 'name', e.target.value)}
                    placeholder="Source (ex: Salaire)"
                    className="input-base flex-1 min-w-0 text-sm"
                  />
                  <div className="w-28 shrink-0">
                    <input
                      type="number"
                      value={inc.amount || ''}
                      onChange={(e) => updateIncome(inc.id, 'amount', e.target.value)}
                      placeholder="0"
                      className="input-base w-full text-right text-sm num"
                    />
                  </div>
                  <button
                    onClick={() => delIncome(inc.id)}
                    className="w-8 shrink-0 grid place-items-center opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-red"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </Panel>

          <Panel
            title="Épargne / Investissements"
            subtitle={`Total : ${eur0(totalSavings)}`}
            right={
              <button onClick={addSaving} className="btn-ghost text-xs">
                <Plus className="h-3.5 w-3.5" /> Ajouter
              </button>
            }
            bodyClass="p-0"
          >
            <div className="divide-y divide-line-soft">
              {budgetSavings.length === 0 && (
                <div className="px-5 py-8 text-center text-ink-faint text-sm">Aucun versement.</div>
              )}
              {budgetSavings.map((sav) => (
                <div key={sav.id} className="flex items-center gap-2 w-full px-3 py-2.5 group">
                  <div className="w-8 shrink-0 grid place-items-center">
                    <PiggyBank className="h-4 w-4" style={{ color: BUDGET_SAVING_COLOR }} />
                  </div>
                  <input
                    type="text"
                    value={sav.name}
                    onChange={(e) => updateSaving(sav.id, 'name', e.target.value)}
                    placeholder="Enveloppe (ex: PEA)"
                    className="input-base flex-1 min-w-0 text-sm"
                  />
                  <div className="w-28 shrink-0">
                    <input
                      type="number"
                      value={sav.amount || ''}
                      onChange={(e) => updateSaving(sav.id, 'amount', e.target.value)}
                      placeholder="0"
                      className="input-base w-full text-right text-sm num"
                    />
                  </div>
                  <button
                    onClick={() => delSaving(sav.id)}
                    className="w-8 shrink-0 grid place-items-center opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-red"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      {/* Expense forms below the diagram */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
        <Panel
          title="Dépenses Fixes"
          subtitle={`Charges incompressibles · ${eur0(totalFixed)}`}
          right={
            <button onClick={() => addExpense('fixe')} className="btn-ghost text-xs">
              <Plus className="h-3.5 w-3.5" /> Ajouter
            </button>
          }
          bodyClass="p-0"
        >
          <div className="divide-y divide-line-soft">
            {fixedExpenses.length === 0 && (
              <div className="px-5 py-8 text-center text-ink-faint text-sm">Aucune charge fixe.</div>
            )}
            {loanExpenses.length > 0 && manualLoanLike && (
              <div className="px-4 py-2 text-xs text-accent-amber bg-accent-amber/10">
                Les crédits immobiliers sont repris automatiquement depuis la page Immobilier : vérifiez qu'une ligne saisie à la main ne fait pas doublon.
              </div>
            )}
            {loanExpenses.map((exp) => (
              <div key={exp.id} className="flex items-center gap-2 w-full px-3 py-2.5" title="Mensualité + assurance, modifiable dans Immobilier">
                <div className="w-8 shrink-0 grid place-items-center">
                  <Lock className="h-4 w-4" style={{ color: BUDGET_FIXED_COLOR }} />
                </div>
                <div className="flex-1 min-w-0 text-sm text-ink truncate px-1">{exp.name}</div>
                <div className="w-36 shrink-0 text-xs text-ink-faint px-1">Depuis Immobilier</div>
                <div className="w-28 shrink-0 text-right text-sm num text-ink px-3">{eur0(exp.amount)}</div>
                <div className="w-8 shrink-0" />
              </div>
            ))}
            {fixedExpenses.filter((e) => !e.id.startsWith(LOAN_PREFIX)).map((exp) => (
              <div key={exp.id} className="flex items-center gap-2 w-full px-3 py-2.5 group">
                <div className="w-8 shrink-0 grid place-items-center">
                  <Lock className="h-4 w-4" style={{ color: BUDGET_FIXED_COLOR }} />
                </div>
                <input
                  type="text"
                  value={exp.name}
                  onChange={(e) => updateExpense(exp.id, 'name', e.target.value)}
                  placeholder="Nom (ex: Loyer)"
                  className="input-base flex-1 min-w-0 text-sm"
                />
                <select
                  value={exp.category}
                  onChange={(e) => updateExpense(exp.id, 'category', e.target.value)}
                  className="input-base w-36 shrink-0 text-xs"
                >
                  {getFixedCategories(state.customFixedCategories).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <div className="w-28 shrink-0">
                  <input
                    type="number"
                    value={exp.amount || ''}
                    onChange={(e) => updateExpense(exp.id, 'amount', e.target.value)}
                    placeholder="0"
                    className="input-base w-full text-right text-sm num"
                  />
                </div>
                <button
                  onClick={() => delExpense(exp.id)}
                  className="w-8 shrink-0 grid place-items-center opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-red"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title="Dépenses Courantes"
          subtitle={`Reste à vivre · ${eur0(totalVariable)}`}
          right={
            <button onClick={() => addExpense('courante')} className="btn-ghost text-xs">
              <Plus className="h-3.5 w-3.5" /> Ajouter
            </button>
          }
          bodyClass="p-0"
        >
          <div className="divide-y divide-line-soft">
            {variableExpenses.length === 0 && (
              <div className="px-5 py-8 text-center text-ink-faint text-sm">Aucune dépense courante.</div>
            )}
            {variableExpenses.map((exp) => (
              <div key={exp.id} className="flex items-center gap-2 w-full px-3 py-2.5 group">
                <div className="w-8 shrink-0 grid place-items-center">
                  <ShoppingCart className="h-4 w-4" style={{ color: BUDGET_VARIABLE_COLOR }} />
                </div>
                <input
                  type="text"
                  value={exp.name}
                  onChange={(e) => updateExpense(exp.id, 'name', e.target.value)}
                  placeholder="Nom (ex: Courses)"
                  className="input-base flex-1 min-w-0 text-sm"
                />
                <select
                  value={exp.category}
                  onChange={(e) => updateExpense(exp.id, 'category', e.target.value)}
                  className="input-base w-36 shrink-0 text-xs"
                >
                  {getVariableCategories(state.customVariableCategories).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <div className="w-28 shrink-0">
                  <input
                    type="number"
                    value={exp.amount || ''}
                    onChange={(e) => updateExpense(exp.id, 'amount', e.target.value)}
                    placeholder="0"
                    className="input-base w-full text-right text-sm num"
                  />
                </div>
                <button
                  onClick={() => delExpense(exp.id)}
                  className="w-8 shrink-0 grid place-items-center opacity-0 group-hover:opacity-100 transition text-ink-faint hover:text-accent-red"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone = 'default',
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: 'default' | 'pos' | 'neg';
  color?: string;
}) {
  return (
    <div className="card p-4 flex items-center gap-3">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-bg-hover" style={color ? { color } : undefined}>
        {icon}
      </div>
      <div>
        <span className="label-cap">{label}</span>
        <div className={`num text-lg font-semibold ${tone === 'pos' ? '' : tone === 'neg' ? '' : ''}`} style={{ color: color ?? undefined }}>
          {value}
        </div>
      </div>
    </div>
  );
}
