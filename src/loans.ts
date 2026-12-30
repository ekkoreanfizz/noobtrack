import type { AppState, ConsumerLoan, LoanTerms } from '@/types';
import { ROUNDING, borrowedOf, currentRemaining, hasLoan, loanEnd, loanSchedule, paymentOf } from '@/realEstate';
import { getMonthData, incomeForYear, rentIncomes } from '@/budgetPlan';

/** Page « Crédits »: the loans of the properties (typed in Immobilier) and the others, side by side. */
export interface LoanView {
  id: string; name: string; badge: string;
  /** The loan of a property: it is changed in Immobilier. */
  property: boolean;
  due: number; monthly: number; insurance: number; rate: number;
  /** Month of the last payment (YYYY-MM); undefined when it can't be known. */
  end?: string;
  /** Share of the capital already repaid (0 to 1); null when the amount borrowed is not known. */
  repaid: number | null;
  terms: LoanTerms;
  own?: ConsumerLoan;
}

const ymAfter = (d: Date, months: number) => { const t = d.getFullYear() * 12 + d.getMonth() + months; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };

/** Last payment: from the schedule, else the loan's length, else counted from what is due today at the current payment. */
export function lastPayment(l: LoanTerms, today = new Date()): string | undefined {
  const rows = loanSchedule(l);
  if (rows?.length && rows[rows.length - 1].remaining < 1) return rows[rows.length - 1].month;
  const planned = loanEnd(l);
  // A schedule that stops with capital left (payment too low for the length typed): counted below from what is due.
  if (planned && !rows?.length) return planned;
  const pay = paymentOf(l), r = (l.loanRate || 0) / 100 / 12;
  let due = currentRemaining(l, today);
  if (!(pay > 0) || !(due > 0) || pay <= due * r) return undefined;
  let n = 0;
  // As in the schedule, a small rounding left over goes with the last payment.
  while (due >= ROUNDING && n < 600) { due -= pay - due * r; n++; }
  return ymAfter(today, n);
}

function viewOf(l: LoanTerms, today: Date) {
  const due = currentRemaining(l, today);
  return {
    due, monthly: paymentOf(l) + (l.loanMonthlyInsurance || 0), insurance: l.loanMonthlyInsurance || 0, rate: l.loanRate || 0,
    end: lastPayment(l, today), terms: l,
    repaid: borrowedOf(l) > 0 ? Math.max(0, Math.min(1, (borrowedOf(l) - due) / borrowedOf(l))) : null,
  };
}

/** Every loan still running, the largest first, and those that are over (only the ones typed here). */
export function loansOf(state: Pick<AppState, 'realEstateAssets' | 'loans'>, today = new Date()): { running: LoanView[]; over: LoanView[] } {
  const all: LoanView[] = [
    ...(state.realEstateAssets ?? []).filter(hasLoan).map((a) => ({ id: a.id, name: a.name, badge: 'Immobilier', property: true, ...viewOf(a, today) })),
    ...(state.loans ?? []).map((l) => ({ id: l.id, name: l.name, badge: l.kind, property: false, own: l, ...viewOf(l, today) })),
  ];
  return { running: all.filter((l) => l.due > 0).sort((a, b) => b.due - a.due), over: all.filter((l) => !(l.due > 0) && !l.property) };
}

/** Income of an average month in the budget, rents included. */
export function monthlyIncome(state: AppState, month: number): number {
  return [...(getMonthData(state, month).incomeSources ?? []), ...rentIncomes(state)].reduce((s, i) => s + incomeForYear(i) / 12, 0);
}

/** A fixed expense typed by hand in the budget that looks like this loan (same amount within 1 €): it would count twice. */
export function twiceInBudget(state: AppState, l: LoanView, month: number) {
  return (getMonthData(state, month).budgetExpenses ?? []).find((e) => Math.abs(e.amount - l.monthly) < 1 && (e.category === 'Crédits' || /cr[ée]dit|pr[êe]t|emprunt/i.test(e.name)));
}

/** The payments to come: read in the schedule when it goes to the end, else counted from what is due today at the current payment. Null when the payment never ends the loan. */
export function toCome(l: LoanView, today: Date) {
  const all = loanSchedule(l.terms), whole = !!all?.length && all[all.length - 1].remaining < 1;
  const rows: { interest: number; principal: number }[] = whole ? all.filter((r) => r.month > ymAfter(today, 0)) : [];
  if (!whole) {
    const pay = l.monthly - l.insurance, r = l.rate / 1200;
    for (let due = l.due; due > 0.005 && rows.length < 600;) {
      const interest = due * r, principal = due - (pay - interest) < ROUNDING ? due : pay - interest;
      if (principal <= 0) return null;
      rows.push({ interest, principal });
      due -= principal;
    }
  }
  return rows.length && rows.length < 600 ? { next: rows[0], interest: rows.reduce((s, r) => s + r.interest, 0), insurance: rows.length * l.insurance } : null;
}
