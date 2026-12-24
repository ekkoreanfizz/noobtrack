import type { AppState } from '@/types';
import { monthTotals } from '@/budgetYear';

/** « Réserve de sécurité »: how many months of expenses the savings accounts would cover. */
export interface Reserve { months: number; goal: number; spend: number; beyond: number }
export const DEFAULT_RESERVE = 6;

/** Null when the budget has no expense yet: there is nothing to divide by. */
export function reserveOf(state: AppState, month: number): Reserve | null {
  const t = monthTotals(state, month);
  const spend = t.fixed + t.courantes;
  if (!(spend > 0)) return null;
  const total = state.savingsAccounts.reduce((s, a) => s + a.balance, 0);
  const goal = state.reserveMonths ?? DEFAULT_RESERVE;
  return { months: total / spend, goal, spend, beyond: total - goal * spend };
}

/** « 8 mois », « 1,5 mois »: rounded down, so that a month is never announced before it is covered. */
export const monthsText = (m: number) => { const v = m >= 3 ? Math.floor(m) : Math.floor(m * 2) / 2; return `${String(v).replace('.', ',')} mois`; };
