import type { AppState, BudgetExpense } from '@/types';
import { uid } from '@/format';

/** « Autre Fixe » and « Autre Variable » are both shown as « Autre ». */
export const catName = (c: string) => c.replace(/^Autre (Fixe|Variable)$/, 'Autre');

/** Average spent per month in a category over the (up to) three imported months before `ym`; null without any. */
export function usualSpent(state: Pick<AppState, 'realOps'>, category: string, ym: string): { amount: number; months: number } | null {
  const ops = state.realOps ?? [];
  const months = [...new Set(ops.map((o) => o.date.slice(0, 7)))].filter((m) => m < ym).sort().slice(-3);
  if (!months.length) return null;
  const total = -ops.filter((o) => o.category === category && months.includes(o.date.slice(0, 7))).reduce((s, o) => s + o.amount, 0);
  return { amount: Math.max(0, total) / months.length, months: months.length };
}

/** The goal of a category is the sum of its planned « dépenses courantes »: one amount, never two. Changing it moves the first line; 0 removes them. */
export function withGoal(list: BudgetExpense[], category: string, amount: number): BudgetExpense[] {
  const mine = list.filter((e) => e.kind === 'courante' && catName(e.category) === category);
  if (amount <= 0) return list.filter((e) => !mine.includes(e));
  if (!mine.length) return [...list, { id: uid(), name: category, kind: 'courante', category, amount }];
  const others = mine.slice(1).reduce((s, e) => s + e.amount, 0);
  // A goal under the other lines of the category: a single line takes it all.
  if (amount < others) return list.filter((e) => e === mine[0] || !mine.includes(e)).map((e) => (e === mine[0] ? { ...e, amount } : e));
  return list.map((e) => (e === mine[0] ? { ...e, amount: amount - others } : e));
}
