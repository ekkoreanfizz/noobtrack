import { eur0 } from '@/format';
import type { AppState } from '@/types';
import { getMonthData, incomeForMonth, loanExpenses, rentIncomes } from '@/budgetPlan';

export type MonthTotals = { month: number; income: number; fixed: number; courantes: number; savings: number; reste: number; custom: boolean };

const sum = (l: { amount: number }[]) => l.reduce((s, x) => s + (x.amount || 0), 0);

/** Planned figures of one month: its own amounts, or the budget type; rents and loans come from Immobilier. */
export function monthTotals(state: AppState, month: number, year?: number): MonthTotals {
  const d = getMonthData(state, month);
  const incomes = [...rentIncomes(state), ...(d.incomeSources ?? [])];
  const income = incomes.reduce((a, i) => a + incomeForMonth(i, month), 0);
  const fixed = sum(loanExpenses(state, year && `${year}-${String(month + 1).padStart(2, '0')}` || undefined)) + sum((d.budgetExpenses ?? []).filter((e) => e.kind === 'fixe'));
  const courantes = sum((d.budgetExpenses ?? []).filter((e) => e.kind === 'courante'));
  const savings = sum(d.budgetSavings ?? []);
  return { month, income, fixed, courantes, savings, reste: income - fixed - courantes - savings, custom: !!state.budgetMonths?.[month] };
}

/** The 12 months of the year, planned. */
export const yearTotals = (state: AppState, year?: number): MonthTotals[] => Array.from({ length: 12 }, (_, m) => monthTotals(state, m, year));

/** How to balance a month that lacks money: plan less savings, as far as they go. */
export function lowerSavings({ reste, savings }: Pick<MonthTotals, 'reste' | 'savings'>): string | null {
  if (reste > -0.5 || savings <= 0) return null;
  return -reste <= savings ? `Pour y arriver, prévois ${eur0(-reste)} d’épargne en moins.` : `Même sans épargne, il manque ${eur0(-reste - savings)} : regarde aussi tes dépenses.`;
}
