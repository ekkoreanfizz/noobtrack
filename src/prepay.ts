import type { LoanView } from '@/loans';
import { ROUNDING } from '@/realEstate';

/**
 * « Rembourser en avance ou placer ? »: what an early repayment saves when the monthly payment stays the same and the
 * loan ends sooner, against placing the same money until the planned end.
 */
export interface Prepay {
  amount: number; fee: number;
  /** Interest and insurance no longer paid, and how many months sooner the loan ends. */
  interest: number; insurance: number; monthsLess: number; monthsLeft: number;
  /** Yearly return a placement must beat, in % after tax; null when repaying saves nothing. */
  breakEven: number | null;
  /** What placing at `ratePct` leaves more (+) or less (−) than repaying, at the planned end of the loan. */
  placedMinusRepaid: (ratePct: number) => number;
}

/** Payments left, insurance excluded; as in the schedule, a small rounding goes with the last one. Null if it never ends. */
function paymentsLeft(due: number, ratePct: number, pay: number): number[] | null {
  const r = ratePct / 1200, out: number[] = [];
  if (due > 0 && pay <= due * r) return null;
  for (let b = due; b > 0.005 && out.length < 600;) {
    const all = b * (1 + r), p = all - pay < ROUNDING ? all : pay;
    out.push(p);
    b = all - p;
  }
  return out;
}
const sum = (l: number[]) => l.reduce((s, x) => s + x, 0);
const payOf = (l: LoanView) => l.monthly - l.insurance;
export const canPrepay = (l: LoanView) => l.due > 0 && !!paymentsLeft(l.due, l.rate, payOf(l))?.length;

/**
 * The most the law allows (service-public.gouv.fr, read in December 2026): on a home, six months of interest on the sum
 * repaid, never above 3 % of what is due (F1669); on a consumer loan, nothing up to 10 000 € over 12 months, then 1 %,
 * or 0,5 % in its last year (F2440).
 */
export function maxFee(l: LoanView, amount: number, monthsLeft: number): number {
  if (l.property) return Math.min((amount * l.rate) / 200, l.due * 0.03);
  return amount <= 10000 ? 0 : amount * (monthsLeft > 12 ? 0.01 : 0.005);
}

/** Null without an amount, or when the payment does not cover the interest. `fee`: typed by the user, else the legal maximum. */
export function prepayOf(l: LoanView, asked: number, fee?: number): Prepay | null {
  const amount = Math.min(asked, l.due), pay = payOf(l);
  const before = paymentsLeft(l.due, l.rate, pay), after = paymentsLeft(l.due - amount, l.rate, pay);
  if (!(amount > 0) || !before?.length || !after) return null;
  const monthsLeft = before.length, monthsLess = monthsLeft - after.length;
  const cost = fee ?? maxFee(l, amount, monthsLeft), out = amount + cost;
  // Money no longer paid each month: nothing at first, then whole payments once the loan is over.
  const freed = before.map((p, i) => p - (after[i] ?? 0) + (i >= after.length ? l.insurance : 0));
  const placedMinusRepaid = (ratePct: number) => {
    const k = Math.pow(1 + ratePct / 100, 1 / 12);
    return out * Math.pow(k, monthsLeft) - freed.reduce((s, f, i) => s + f * Math.pow(k, monthsLeft - 1 - i), 0);
  };
  let breakEven: number | null = null;
  if (sum(freed) - out > 0.5) {
    let lo = 0, hi = 100;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (placedMinusRepaid(mid) < 0) lo = mid; else hi = mid; }
    breakEven = lo;
  }
  return { amount, fee: cost, interest: sum(before) - sum(after) - amount, insurance: monthsLess * l.insurance, monthsLess, monthsLeft, breakEven, placedMinusRepaid };
}

/** « 1 an et 8 mois ». */
export function lengthText(months: number): string {
  const y = Math.floor(months / 12), m = months % 12;
  return [y && `${y} an${y > 1 ? 's' : ''}`, m && `${m} mois`].filter(Boolean).join(' et ') || 'moins d’un mois';
}
