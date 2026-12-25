import type { RealEstateAsset } from '@/types';
import { currentRemaining, paymentOf } from '@/realEstate';

/** Share of the property already owned (0 to 1). */
export const ownedShare = (a: RealEstateAsset, today: Date) => (a.estimatedValue > 0 ? Math.max(0, Math.min(1, 1 - currentRemaining(a, today) / a.estimatedValue)) : 0);

/** What comes in (+) and goes out (−) each month. */
export function monthlyLines(a: RealEstateAsset, today: Date): { label: string; value: number }[] {
  const running = currentRemaining(a, today) > 0;
  return [
    ...(a.monthlyRent > 0 ? [{ label: 'Loyer', value: a.monthlyRent }] : []),
    ...(running && paymentOf(a) > 0 ? [{ label: 'Mensualité du crédit', value: -paymentOf(a) }] : []),
    ...(running && a.loanMonthlyInsurance > 0 ? [{ label: 'Assurance du crédit', value: -a.loanMonthlyInsurance }] : []),
    ...(a.monthlyCharges > 0 ? [{ label: 'Charges', value: -a.monthlyCharges }] : []),
  ];
}
export const monthlyBalance = (a: RealEstateAsset, today: Date) => monthlyLines(a, today).reduce((s, l) => s + l.value, 0);
