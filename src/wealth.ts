import { employeeTotal } from '@/employee';
import type { AppState, RealEstateAsset } from '@/types';
import { portfolioTotals } from '@/positions';
import type { NetWorthSnapshot } from '@/localSnapshots';
import { valuablesTotals } from '@/valuables';

/** Monthly cost of a property: loan, insurance and charges (rent not deducted). */
export const monthlyCost = (a: RealEstateAsset) => (a.loanMonthlyPayment || 0) + (a.loanMonthlyInsurance || 0) + (a.monthlyCharges || 0);
export const isRental = (a: RealEstateAsset) => a.kind === 'Investissement locatif';

/** The figures shown everywhere (sidebar, overview): one computation, one truth. */
export function wealthTotals(state: AppState, year: number) {
  const savingsTotal = state.savingsAccounts.reduce((s, a) => s + a.balance, 0);
  const pf = portfolioTotals(state);
  const employeeSavingsTotal = employeeTotal(state);
  const realEstateGross = state.realEstateAssets.reduce((s, a) => s + a.estimatedValue, 0);
  const realEstateDebt = state.realEstateAssets.reduce((s, a) => s + a.remainingCredit, 0);
  const realEstateNet = realEstateGross - realEstateDebt;
  const valuablesTotal = valuablesTotals(state).value;
  const netWorth = savingsTotal + pf.totalValue + employeeSavingsTotal + realEstateNet + valuablesTotal;
  const savingsInterest = state.savingsAccounts.reduce((sum, a) => {
    const eff = a.ceiling > 0 ? Math.min(a.balance, a.ceiling) : a.balance;
    return sum + (eff * a.rate) / 100;
  }, 0);
  const ownCost = state.realEstateAssets.filter((a) => !isRental(a)).reduce((s, a) => s + monthlyCost(a), 0);
  const rentalCashFlow = state.realEstateAssets.filter(isRental).reduce((s, a) => s + (a.monthlyRent || 0) - monthlyCost(a), 0);
  const ytdContribution = Object.values(state.savingsMatrix).reduce(
    (sum, months) => sum + Object.values(months).reduce((s, v) => s + (v ?? 0), 0), 0,
  ) + (state.brokerOrders ?? [])
    .filter((o) => (o.ticker === 'DCA' || o.ticker === 'DEPOT') && o.date.startsWith(String(year)))
    // Withdrawals count negatively (side "sell", or the former « Retrait rapide » entries).
    .reduce((s, o) => s + (o.side === 'sell' || /^retrait/i.test(o.name) ? -1 : 1) * o.qty * o.price, 0)
  + (state.savingsDeposits ?? [])
    .filter((d) => d.date.startsWith(String(year)))
    .reduce((s, d) => s + d.amount, 0);
  return {
    savingsTotal, investmentsTotal: pf.totalValue, stocksValue: pf.stocksValue, cash: pf.totalCash,
    investPv: pf.pnl, investPvPct: pf.pnlPct, employeeSavingsTotal,
    realEstateGross, realEstateDebt, realEstateNet, valuablesTotal, netWorth, savingsInterest, ownCost, rentalCashFlow,
    hasRental: state.realEstateAssets.some(isRental), ytdContribution,
  };
}

/**
 * Money put aside during a year: payments minus withdrawals on the savings accounts (interest left out)
 * and on the investment accounts. Money already there before, interest and market gains don't count.
 */
export function savedInYear(state: AppState, year: number): { savings: number; invest: number; total: number } {
  const y = String(year);
  const savings = (state.savingsDeposits ?? []).filter((d) => !d.interest && d.date.startsWith(y)).reduce((s, d) => s + d.amount, 0);
  const invest = (state.brokerOrders ?? [])
    .filter((o) => (o.ticker === 'DCA' || o.ticker === 'DEPOT') && !o.initial && o.date.startsWith(y))
    .reduce((s, o) => s + (o.side === 'sell' || /^retrait/i.test(o.name) ? -1 : 1) * o.qty * o.price, 0);
  return { savings, invest, total: savings + invest };
}

/** Change of net worth since the start of the current month, from the daily history. */
export function changeThisMonth(snaps: NetWorthSnapshot[], netWorth: number, today = new Date()): { delta: number; since: string } | null {
  const monthStart = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
  const before = snaps.filter((s) => s.date < monthStart).at(-1);
  const ref = before ?? snaps.find((s) => s.date >= monthStart);
  if (!ref) return null;
  const todayIso = today.toISOString().slice(0, 10);
  if (!before && ref.date >= todayIso) return null;
  return { delta: netWorth - ref.total, since: before ? monthStart : ref.date };
}
