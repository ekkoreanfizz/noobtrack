import type { TaxProfile } from '@/types';

/**
 * What is taken from the pay over the whole year, never only since January: the year's total read on December's pay slip,
 * else the rate, or the monthly amount, of any pay slip.
 */
export function yearWithheld(prof: TaxProfile, year: number, today = new Date()): { amount: number; exact: boolean } | null {
  const over = year < today.getFullYear() || today.getMonth() === 11;
  if (over && prof.withheld !== undefined) return { amount: prof.withheld, exact: true };
  if ((prof.status ?? 'salarie') !== 'salarie') return null;
  if (prof.withheldMonthly !== undefined) return { amount: prof.withheldMonthly * 12, exact: false };
  if (prof.withheldRate !== undefined && prof.income) return { amount: (prof.income * prof.withheldRate) / 100, exact: false };
  return null;
}

/**
 * The rate that would take just the year's tax: tax ÷ net taxable income. `tax` comes before gifts and credits, which the tax
 * office leaves out of the rate. `off`: far enough from what is withheld to be worth a change (over 10 % and 100 €).
 */
export function rightRate(tax: number, income: number, withheld: number | null): { rate: number; off: boolean } | null {
  if (income <= 0) return null;
  return { rate: (tax / income) * 100, off: withheld !== null && Math.abs(withheld - tax) >= 100 && Math.abs(withheld - tax) > 0.1 * Math.max(withheld, tax) };
}
