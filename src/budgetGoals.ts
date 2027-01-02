import type { AppState, BudgetExpense } from '@/types';
import { shownCategory } from '@/budgetCategories';
import { REFUND, UNSORTED } from '@/statementImport';
import { uid } from '@/format';

/** Amounts nobody chooses month after month: no goal is offered for them. */
const NO_GOAL = ['Loyer', 'Crédits', 'Copropriété', 'Impôts', 'Cotisations', 'Pension versée', REFUND, UNSORTED];
export const canHaveGoal = (category: string) => !NO_GOAL.includes(category);

/** Average spent per month in a category over the (up to) three imported months before `ym`; null without any. */
export function usualSpent(state: Pick<AppState, 'realOps'>, category: string, ym: string): { amount: number; months: number } | null {
  const ops = state.realOps ?? [];
  const months = [...new Set(ops.map((o) => o.date.slice(0, 7)))].filter((m) => m < ym).sort().slice(-3);
  if (!months.length) return null;
  const total = -ops.filter((o) => o.category === category && months.includes(o.date.slice(0, 7))).reduce((s, o) => s + o.amount, 0);
  return { amount: Math.max(0, total) / months.length, months: months.length };
}

const cents = (v: number) => Math.round(v * 100) / 100;

/**
 * The goal of a category is what the budget plans for it, never a second amount: its « dépenses courantes », plus its fixed ones if any.
 * A new goal moves the largest « courante » line, or all of them in proportion when that one is too small; 0 removes them.
 */
export function withGoal(list: BudgetExpense[], category: string, goal: number): BudgetExpense[] {
  const same = list.filter((e) => shownCategory(e.category) === category), mine = same.filter((e) => e.kind === 'courante');
  if (goal <= 0) return list.filter((e) => !mine.includes(e));
  const sum = (l: BudgetExpense[]) => l.reduce((s, e) => s + (e.amount || 0), 0);
  const amount = cents(goal - sum(same.filter((e) => e.kind === 'fixe')));
  if (amount <= 0) return list;
  if (!mine.length) return [...list, { id: uid(), name: category, kind: 'courante', category: category === 'Autre' ? 'Autre Variable' : category, amount }];
  const big = mine.reduce((a, b) => ((b.amount || 0) > (a.amount || 0) ? b : a)), others = sum(mine.filter((e) => e !== big));
  if (amount > others) return list.map((e) => (e === big ? { ...e, amount: cents(amount - others) } : e));
  const total = sum(mine), small = new Map(mine.filter((e) => e !== big).map((e) => [e, cents((e.amount || 0) * amount / total)]));
  const left = cents(amount - [...small.values()].reduce((a, b) => a + b, 0));
  return list.map((e) => (e === big ? { ...e, amount: left } : small.has(e) ? { ...e, amount: small.get(e)! } : e));
}
