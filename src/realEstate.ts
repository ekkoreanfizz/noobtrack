import type { AppState, RealEstateAsset } from '@/types';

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

export const hasLoan = (a: RealEstateAsset) => (a.loanInitialCapital || 0) > 0 || (a.loanMonthlyPayment || 0) > 0;
export const loanStartOf = (a: RealEstateAsset): string | undefined => a.loanStart ?? a.purchaseDate?.slice(0, 7) ?? undefined;
export const paymentOf = (a: RealEstateAsset): number =>
  a.loanMonthlyPayment > 0 ? a.loanMonthlyPayment : annuity(a.loanInitialCapital, a.loanRate, a.loanDurationMonths);

/**
 * Capital still due on the 1st of the month of `today`: from the last correction
 * (amortization table) if any, else from the start of the loan. Without enough
 * loan data, the value typed by hand is kept.
 */
export function currentRemaining(a: RealEstateAsset, today = new Date()): number {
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

/** Month of the last payment (YYYY-MM), when the loan start and duration are known. */
export function loanEnd(a: RealEstateAsset): string | undefined {
  const start = loanStartOf(a);
  if (!start || !(a.loanDurationMonths > 0)) return undefined;
  const [y, m] = start.split('-').map(Number);
  const t = y * 12 + (m - 1) + a.loanDurationMonths;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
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
  return changed ? { ...state, realEstateAssets: assets } : state;
}
