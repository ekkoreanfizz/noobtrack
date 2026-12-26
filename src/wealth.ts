import { employeeOut, employeeTotal } from '@/employee';
import type { AppState, RealEstateAsset } from '@/types';
import { portfolioTotals } from '@/positions';
import { valuablesTotals } from '@/valuables';

/** Monthly cost of a property: loan, insurance and charges (rent not deducted). */
export const monthlyCost = (a: RealEstateAsset) => (a.loanMonthlyPayment || 0) + (a.loanMonthlyInsurance || 0) + (a.monthlyCharges || 0);
export const isRental = (a: RealEstateAsset) => a.kind === 'Investissement locatif';

/** The figures shown everywhere (sidebar, overview): one computation, one truth. */
// `_year` is no longer used (the former « saved since January » figure was never shown); kept so the callers don't change.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function wealthTotals(state: AppState, _year?: number) {
  const savingsTotal = state.savingsAccounts.reduce((s, a) => s + a.balance, 0);
  const pf = portfolioTotals(state);
  const employeeSavingsTotal = employeeTotal(state);
  const realEstateGross = state.realEstateAssets.reduce((s, a) => s + a.estimatedValue, 0);
  const realEstateDebt = state.realEstateAssets.reduce((s, a) => s + a.remainingCredit, 0);
  const realEstateNet = realEstateGross - realEstateDebt;
  const valuablesTotal = valuablesTotals(state).value;
  /** Loans that are not on a property: they come off the net worth on their own (those of the properties are in realEstateNet). */
  const otherDebt = (state.loans ?? []).reduce((s, l) => s + (l.remainingCredit || 0), 0);
  const netWorth = savingsTotal + pf.totalValue + employeeSavingsTotal + realEstateNet + valuablesTotal - otherDebt;
  const savingsInterest = state.savingsAccounts.reduce((sum, a) => {
    const eff = a.ceiling > 0 ? Math.min(a.balance, a.ceiling) : a.balance;
    return sum + (eff * a.rate) / 100;
  }, 0);
  const ownCost = state.realEstateAssets.filter((a) => !isRental(a)).reduce((s, a) => s + monthlyCost(a), 0);
  const rentalCashFlow = state.realEstateAssets.filter(isRental).reduce((s, a) => s + (a.monthlyRent || 0) - monthlyCost(a), 0);
  return {
    savingsTotal, investmentsTotal: pf.totalValue, stocksValue: pf.stocksValue, cash: pf.totalCash,
    investPv: pf.pnl, investPvPct: pf.pnlPct, employeeSavingsTotal,
    realEstateGross, realEstateDebt, realEstateNet, valuablesTotal, otherDebt, netWorth, savingsInterest, ownCost, rentalCashFlow,
    hasRental: state.realEstateAssets.some(isRental),
  };
}

/**
 * Money put aside during a year: payments minus withdrawals on the savings accounts (interest left out)
 * and on the investment accounts, less what came out of the employee plans. Money already there before, interest and market gains don't count.
 */
export function savedInYear(state: AppState, year: number): { savings: number; invest: number; total: number } {
  const y = String(year);
  const savings = (state.savingsDeposits ?? []).filter((d) => !d.interest && !d.owned && d.date.startsWith(y)).reduce((s, d) => s + d.amount, 0);
  const invest = (state.brokerOrders ?? [])
    .filter((o) => (o.ticker === 'DCA' || o.ticker === 'DEPOT') && !o.initial && !o.owned && o.date.startsWith(y))
    .reduce((s, o) => s + (o.side === 'sell' || /^retrait/i.test(o.name) ? -1 : 1) * o.qty * o.price, 0);
  return { savings, invest, total: savings + invest - employeeOut(state, (d) => d.startsWith(y)) };
}

