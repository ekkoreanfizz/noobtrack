import type { AppState, BudgetExpense, BudgetSaving, IncomeSource } from '@/types';

export type BudgetData = {
  incomeSources: IncomeSource[];
  budgetExpenses: BudgetExpense[];
  budgetSavings: BudgetSaving[];
};

/** A month's budget: its own figures if edited, otherwise the default budget. */
export function getMonthData(state: AppState, monthIdx: number): BudgetData {
  const md = state.budgetMonths?.[monthIdx];
  if (md) return md;
  return { incomeSources: state.incomeSources, budgetExpenses: state.budgetExpenses, budgetSavings: state.budgetSavings };
}

/** Savings planned in the budget: whole year, and up to the current month included. */
export function plannedSavings(state: AppState, year: number, today = new Date()) {
  const perMonth = Array.from({ length: 12 }, (_, m) =>
    (getMonthData(state, m).budgetSavings ?? []).reduce((s, x) => s + (x.amount || 0), 0));
  const lastMonth = year < today.getFullYear() ? 11 : year > today.getFullYear() ? -1 : today.getMonth();
  return {
    year: perMonth.reduce((a, b) => a + b, 0),
    toDate: perMonth.slice(0, lastMonth + 1).reduce((a, b) => a + b, 0),
    monthsElapsed: lastMonth + 1,
  };
}
