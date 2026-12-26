import type { LoanTerms, PastLoan } from '@/types';
import { ROUNDING, annuity, currentRemaining, hasLoan, loanStartOf, monthsBetween, paymentOf } from '@/realEstate';

/** « Mon prêt change »: another bank takes over the loan (rachat) or the same bank changes its terms (renégociation). */
export interface LoanChange {
  how: PastLoan['how'];
  /** Month of the change (YYYY-MM): the payment of that month is still the former one. */
  month: string;
  rate: number; months: number; insurance: number;
  fees: number; feesInLoan: boolean;
}
export interface LoanComparison {
  due: number;
  /** Per month, insurance included. */
  before: number; after: number;
  /** Interest and insurance left to pay, and the costs for the new loan. */
  costBefore: number; costAfter: number;
  gain: number;
  /** Months until the costs are won back (0: from the start, null: never). */
  wonBack: number | null;
}

interface Month { paid: number; left: number }
/** Payments left from `due`; a small rounding goes with the last one, as in the schedule. Null when it would never end. */
function run(due: number, rate: number, pay: number): Month[] | null {
  const r = rate / 1200, out: Month[] = [];
  if (due > 0 && pay <= due * r) return null;
  for (let b = due; b > 0.005 && out.length < 600;) {
    const all = b * (1 + r), paid = all - pay < ROUNDING ? all : pay;
    b = all - paid;
    out.push({ paid, left: b });
  }
  return out;
}

const dayOf = (ym: string) => new Date(`${ym}-01T12:00:00`);
export const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
/** Capital still due once the payment of that month is made. */
export const dueIn = (a: LoanTerms, month: string) => currentRemaining(a, dayOf(month));
/** First month a change can be dated from: the start of the loan, or its last correction. */
export const firstChange = (a: LoanTerms, now: string) => {
  const from = [loanStartOf(a), a.creditCheckpoint?.date.slice(0, 7)].filter((x): x is string => !!x).sort().at(-1) ?? now;
  return from > now ? now : from;
};

/** Payments left on the loan of today at that month; undefined when the loan is over or not known well enough. */
export function monthsLeft(a: LoanTerms, month: string): number | undefined {
  const due = hasLoan(a) ? dueIn(a, month) : 0;
  return (due > 0 && run(due, a.loanRate || 0, paymentOf(a))?.length) || undefined;
}

/** The most a bank may ask to let the loan go (service-public.gouv.fr, F1669): six months of interest, never above 3 % of what is due. */
export const maxPenalty = (due: number, rate: number) => Math.min((due * rate) / 200, due * 0.03);

export function compareLoans(a: LoanTerms, c: LoanChange): LoanComparison | null {
  const due = dueIn(a, c.month), was = a.loanMonthlyInsurance || 0;
  if (!(due > 0) || !(c.months > 0)) return null;
  const capital = due + (c.feesInLoan ? c.fees : 0), cash = c.feesInLoan ? 0 : c.fees;
  const A = run(due, a.loanRate || 0, paymentOf(a)), B = run(capital, c.rate, annuity(capital, c.rate, c.months));
  if (!A?.length || !B?.length) return null;
  const total = (rows: Month[], insurance: number) => rows.reduce((s, x) => s + x.paid + insurance, 0);
  const costBefore = total(A, was) - due, costAfter = total(B, c.insurance) + cash - due;
  // What is left in the pocket so far, and what is owed less: won back once this stays above zero.
  const last = Math.max(A.length, B.length);
  let kept = -cash, behind = 0;
  for (let k = 0; k < last; k++) {
    kept += (A[k] ? A[k].paid + was : 0) - (B[k] ? B[k].paid + c.insurance : 0);
    if (kept + (A[k]?.left ?? 0) - (B[k]?.left ?? 0) < -0.5) behind = k + 1;
  }
  return { due, before: A[0].paid + was, after: B[0].paid + c.insurance, costBefore, costAfter, gain: costBefore - costAfter, wonBack: behind >= last ? null : behind && behind + 1 };
}

/** The loan after the change: its former terms are kept in `pastLoans`, for the schedule and the balance sheet. */
export function changeLoan<T extends LoanTerms>(a: T, c: LoanChange, today = new Date()): T {
  const capital = +(dueIn(a, c.month) + (c.feesInLoan ? c.fees : 0)).toFixed(2);
  const past: PastLoan = {
    until: c.month, how: c.how, fees: c.fees, ...(c.feesInLoan ? { feesInLoan: true } : {}),
    loanInitialCapital: a.loanInitialCapital, loanRate: a.loanRate, loanDurationMonths: a.loanDurationMonths, loanMonthlyPayment: a.loanMonthlyPayment,
    loanMonthlyInsurance: a.loanMonthlyInsurance, loanStart: loanStartOf(a), ...(a.creditCheckpoint ? { creditCheckpoint: a.creditCheckpoint } : {}),
  };
  const next: T = {
    ...a, pastLoans: [...(a.pastLoans ?? []), past], creditCheckpoint: undefined, loanStart: c.month, loanInitialCapital: capital, loanRate: c.rate,
    loanDurationMonths: c.months, loanMonthlyPayment: +annuity(capital, c.rate, c.months).toFixed(2), loanMonthlyInsurance: c.insurance,
  };
  return { ...next, remainingCredit: currentRemaining(next, today) };
}

/** Takes the last change back: the former loan runs again as if nothing had happened. */
export function undoLoanChange<T extends LoanTerms>(a: T, today = new Date()): T {
  const list = a.pastLoans ?? [], last = list.at(-1);
  if (!last) return a;
  const next: T = {
    ...a, pastLoans: list.length > 1 ? list.slice(0, -1) : undefined, creditCheckpoint: last.creditCheckpoint, loanStart: last.loanStart, loanInitialCapital: last.loanInitialCapital,
    loanRate: last.loanRate, loanDurationMonths: last.loanDurationMonths, loanMonthlyPayment: last.loanMonthlyPayment, loanMonthlyInsurance: last.loanMonthlyInsurance,
  };
  return { ...next, remainingCredit: currentRemaining(next, today) };
}

/** The successive loans, for the bar of the property: rate, length and how far each one is. */
export function loanPeriods(a: LoanTerms, end: string | undefined, today: Date): { rate: number; from?: string; months: number; done: number }[] {
  const list = [...(a.pastLoans ?? []).map((p) => ({ rate: p.loanRate, from: p.loanStart, to: p.until as string | undefined })), { rate: a.loanRate, from: loanStartOf(a), to: end }];
  return list.map(({ rate, from, to }) => {
    const months = from && to ? Math.max(1, monthsBetween(from, dayOf(to))) : 0;
    return { rate, from, months, done: months && from ? Math.min(1, monthsBetween(from, today) / months) : 0 };
  });
}
