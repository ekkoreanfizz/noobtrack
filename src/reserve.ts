import type { AppState } from '@/types';
import { monthTotals } from '@/budgetYear';
import { realMonth, ymOf } from '@/budgetReal';

/** « Réserve de sécurité »: how many months of expenses the savings accounts would cover. */
export interface Reserve {
  /** On all the savings accounts. */ total: number; months: number; goal: number; /** Expenses of a month: the planned ones, or the real ones when they are higher. */ spend: number; beyond: number;
  /** Planned this month, loans included. */
  fixed: number; courantes: number;
  /** Statement months (AAAA-MM) whose average is `spend`; empty: the planned budget is used. */
  from: string[];
}
export const DEFAULT_RESERVE = 6;

/** Average spent over the last finished months with a statement (3 at most, of the last 6). */
function realSpend(state: AppState, today: Date): { spend: number; from: string[] } {
  const months = Array.from({ length: 6 }, (_, i) => new Date(today.getFullYear(), today.getMonth() - 1 - i, 1))
    .flatMap((d) => { const r = realMonth(state, d.getFullYear(), d.getMonth(), today); return r && r.spent > 0 ? [{ ym: ymOf(d.getFullYear(), d.getMonth()), spent: r.spent }] : []; })
    .slice(0, 3);
  return { spend: months.length ? months.reduce((s, m) => s + m.spent, 0) / months.length : 0, from: months.map((m) => m.ym).reverse() };
}

/** Null without any expense, planned or real: there is nothing to divide by. */
export function reserveOf(state: AppState, month: number, today = new Date()): Reserve | null {
  const { fixed, courantes } = monthTotals(state, month);
  // The higher of the two: a budget not filled in, or a rent missing from the statement, must not make the reserve look bigger.
  const real = realSpend(state, today), useReal = real.spend > fixed + courantes;
  const spend = useReal ? real.spend : fixed + courantes;
  if (!(spend > 0)) return null;
  const total = state.savingsAccounts.reduce((s, a) => s + a.balance, 0);
  const goal = state.reserveMonths ?? DEFAULT_RESERVE;
  return { total, months: total / spend, goal, spend, beyond: total - goal * spend, fixed, courantes, from: useReal ? real.from : [] };
}

/** « 8 mois », « 1,5 mois »: rounded down, so that a month is never announced before it is covered (a day short is covered: 4,99 is 5). */
export const monthsText = (n: number) => { const m = n + 0.035, v = m >= 3 ? Math.floor(m) : Math.floor(m * 2) / 2; return `${String(v).replace('.', ',')} mois`; };
