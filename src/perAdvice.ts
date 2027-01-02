import { claimed, computeIncomeTax, type Household } from '@/tax';
import type { ProfessionalStatus, TaxParams } from '@/types';

/** From this bracket on, what the PER saves is worth the money being locked away; under it (11 %), no amount is advised. */
const WORTH_RATE = 30;

/** What is paid each month, when it was typed that way and the year's total was not changed since. */
export const perMonthly = (p: { perPayment?: number; perMonthly?: number }): number | undefined => (p.perMonthly && Math.abs(p.perMonthly * 12 - (p.perPayment ?? 0)) < 0.5 ? p.perMonthly : undefined);

export interface PerAdviceInput { income: number; status: ProfessionalStatus; parts: number; household?: Household; /** Paid since January 1st. */ paid: number; cap: number }
export type PerAdvice =
  /** `total`: advised for the whole year; `left`: still to pay, `perMonth` over `months` (this one included); `save`: tax taken off by `left`. */
  | { kind: 'amount'; total: number; left: number; months: number; perMonth: number; save: number; limit: 'cap' | 'bracket'; rate: number; nextRate: number }
  | { kind: 'done'; total: number }
  /** Not taxed at 30 %: `trySave` is what `tryPay` would really take off. */
  | { kind: 'low'; rate: number; tryPay: number; trySave: number };

/**
 * How much to pay on a PER this year: everything taxed at 30 % or more, within the deduction cap. Beyond, a euro
 * paid saves 11 cents or nothing. Null without a tax to lower.
 */
export function perAdvice(i: PerAdviceInput, params: TaxParams, today = new Date()): PerAdvice | null {
  const at = (x: number) => computeIncomeTax(i.income, params, i.status, i.parts, x, i.household);
  const tax = (x: number) => claimed(at(x).impotFinal);
  const now = at(0);
  if (i.income <= 0 || tax(0) <= 0) return null;
  if (now.tmi < WORTH_RATE) {
    const tryPay = Math.min(1000, Math.floor(i.cap));
    return { kind: 'low', rate: now.tmi, tryPay, trySave: tax(0) - tax(tryPay) };
  }
  // Searched on the real calculation rather than on the brackets: the cap on the children's shares moves the threshold.
  const worth = (x: number) => at(x).tmi >= WORTH_RATE;
  let low = 0, high = now.netImposableApresAbattement;
  while (high - low > 0.01) { const mid = (low + high) / 2; if (worth(mid)) low = mid; else high = mid; }
  const limit = i.cap <= high ? 'cap' : 'bracket';
  const total = Math.floor(Math.min(i.cap, high) + 0.01), left = Math.max(0, total - i.paid), months = 12 - today.getMonth();
  if (left < 1) return { kind: 'done', total };
  return { kind: 'amount', total, left, months, perMonth: Math.max(1, Math.floor(left / months)), save: tax(i.paid) - tax(total), limit, rate: now.tmi, nextRate: at(high + 1).tmi };
}
