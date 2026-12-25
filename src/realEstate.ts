import type { AppState, LoanTerms } from '@/types';

/** Months between two dates, counted by calendar month (2022-05 → 2026-12 = 55). */
export const monthsBetween = (from: string, to: Date): number => {
  const [y, m] = from.split('-').map(Number);
  if (!y || !m) return 0;
  return Math.max(0, (to.getFullYear() - y) * 12 + (to.getMonth() - (m - 1)));
};

/** Monthly payment of an amortizing loan, insurance excluded. */
export function annuity(capital: number, annualRate: number, months: number): number {
  if (capital <= 0 || months <= 0) return 0;
  const r = annualRate / 100 / 12;
  if (r === 0) return capital / months;
  return (capital * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}

/** Balance after `paid` monthly payments, starting from `balance`. */
function amortize(balance: number, annualRate: number, payment: number, paid: number): number {
  const r = annualRate / 100 / 12;
  let b = balance;
  for (let i = 0; i < paid && b > 0; i++) b = Math.max(0, b - (payment - b * r));
  return b;
}

/** A payment typed to the cent leaves up to 4 € after 25 or 30 years: that goes with the last payment, not a month more. */
export const ROUNDING = 5;

export const hasLoan = (a: LoanTerms) => (a.loanInitialCapital || 0) > 0 || (a.loanMonthlyPayment || 0) > 0;
export const loanStartOf = (a: LoanTerms): string | undefined => a.loanStart ?? a.purchaseDate?.slice(0, 7) ?? undefined;
export const paymentOf = (a: LoanTerms): number =>
  a.loanMonthlyPayment > 0 ? a.loanMonthlyPayment : annuity(a.loanInitialCapital, a.loanRate, a.loanDurationMonths);

/**
 * Capital still due on the 1st of the month of `today`: from the last correction
 * (amortization table) if any, else from the start of the loan. Without enough
 * loan data, the value typed by hand is kept.
 */
export function currentRemaining(a: LoanTerms, today = new Date()): number {
  if (!hasLoan(a)) return 0;
  const pay = paymentOf(a);
  const start = loanStartOf(a);
  if (start && a.loanDurationMonths > 0 && monthsBetween(start, today) >= a.loanDurationMonths) return 0;
  if (a.creditCheckpoint && pay > 0) {
    return +amortize(a.creditCheckpoint.value, a.loanRate || 0, pay, monthsBetween(a.creditCheckpoint.date, today)).toFixed(2);
  }
  // (After the last payment nothing is due: the bank adjusts the last one for rounding.)
  if (a.loanInitialCapital > 0 && a.loanDurationMonths > 0 && start && pay > 0) {
    return +amortize(a.loanInitialCapital, a.loanRate || 0, pay, Math.min(monthsBetween(start, today), a.loanDurationMonths)).toFixed(2);
  }
  return a.remainingCredit || 0;
}

/** Amount borrowed at the very start, before any change of loan. */
export const borrowedOf = (a: LoanTerms): number => a.pastLoans?.[0]?.loanInitialCapital || a.loanInitialCapital || 0;
export const addMonths = (ym: string, n: number): string => {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};

/** Month of the last payment (YYYY-MM): the schedule's when there is one, else from the start and the length. */
export function loanEnd(a: LoanTerms): string | undefined {
  const last = loanSchedule(a)?.at(-1);
  if (last && last.remaining <= 0.005) return last.month;
  const start = loanStartOf(a);
  return start && a.loanDurationMonths > 0 ? addMonths(start, a.loanDurationMonths) : undefined;
}

/**
 * Brings every remaining capital up to date. A loan typed before this calculation
 * existed keeps its value: it becomes the starting point (checkpoint) of this month.
 */
export function syncCredits(state: AppState, today = new Date()): AppState {
  const firstOfMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
  let changed = false;
  const assets = (state.realEstateAssets ?? []).map((a) => {
    let next = a;
    // Saved by the old page (no loanStart): the value typed then is the user's, keep it as the starting point.
    if (hasLoan(a) && !a.creditCheckpoint && !a.loanStart && a.remainingCredit > 0) {
      next = { ...a, creditCheckpoint: { date: firstOfMonth, value: a.remainingCredit } };
    }
    const rc = currentRemaining(next, today);
    if (rc !== next.remainingCredit) next = { ...next, remainingCredit: rc };
    if (next !== a) changed = true;
    return next;
  });
  const loans = state.loans?.map((l) => {
    const rc = currentRemaining(l, today);
    if (rc === l.remainingCredit) return l;
    changed = true;
    return { ...l, remainingCredit: rc };
  });
  return changed ? { ...state, realEstateAssets: assets, ...(loans ? { loans } : {}) } : state;
}

export interface LoanPayment { month: string; interest: number; principal: number; remaining: number }

/**
 * Month-by-month schedule of the loan, from the first payment to the last: interest, capital repaid
 * and capital still due after the payment. The same calculation as `currentRemaining` (payment of
 * month k after k months), and it starts again from the correction typed from the amortization table.
 * Undefined without the loan's start, amount and payment. After a change of loan, the payments made
 * on the former one come first, up to the month of the change.
 */
export function loanSchedule(a: LoanTerms): LoanPayment[] | undefined {
  const rows = rowsOf(a);
  if (!rows || !a.pastLoans?.length) return rows;
  return [...a.pastLoans.flatMap((p, i) => (rowsOf({ ...p, remainingCredit: 0 }) ?? []).filter((r) => r.month <= p.until && (i === 0 || r.month > a.pastLoans![i - 1].until))), ...rows];
}

function rowsOf(a: LoanTerms): LoanPayment[] | undefined {
  const start = loanStartOf(a);
  const pay = paymentOf(a);
  if (!hasLoan(a) || !start || !(a.loanInitialCapital > 0) || !(pay > 0)) return undefined;
  const [y, m] = start.split('-').map(Number);
  if (!y || !m) return undefined;
  const r = (a.loanRate || 0) / 100 / 12;
  const fix = a.creditCheckpoint ? monthsBetween(start, new Date(`${a.creditCheckpoint.date.slice(0, 7)}-01T12:00:00`)) : -1;
  const max = Math.max(a.loanDurationMonths || 0, 1) + 24; // a little room if the payment typed is lower than the offer's
  const out: LoanPayment[] = [];
  // The corrected value is what is due once the payment of its month is made (as in currentRemaining):
  // that month's row ends on it, so the table and the « restant dû » of today always agree.
  const cp = a.creditCheckpoint;
  let b = cp && fix === 0 ? cp.value : a.loanInitialCapital;
  for (let k = 1; k <= max && b > 0.005; k++) {
    const interest = b * r;
    // The last payment takes the rounding left over (see ROUNDING), as the bank does.
    let principal = b - (pay - interest) < ROUNDING ? b : pay - interest;
    if (principal <= 0) return undefined; // payment below the interest: the schedule would never end
    if (cp && k === fix) principal = Math.max(0, b - cp.value);
    b = cp && k === fix ? cp.value : Math.max(0, b - principal);
    const t = y * 12 + (m - 1) + k;
    out.push({ month: `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`, interest: +interest.toFixed(2), principal: +principal.toFixed(2), remaining: +b.toFixed(2) });
  }
  return out;
}
