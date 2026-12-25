import type { SavingsAccount, SavingsDeposit } from '@/types';

export type SavingsPeriod = '6m' | '1y' | 'all';

/** Start of the period (ISO date); for « all », the day before the first recorded move, so that this move is in the change. */
export function savingsFrom(period: SavingsPeriod, today: string, deposits: SavingsDeposit[]): string {
  const d = new Date(today + 'T12:00:00');
  if (period === 'all') {
    const first = deposits.reduce((m, x) => (x.date < m ? x.date : m), today);
    if (!deposits.length) return today;
    d.setTime(Date.parse(first + 'T12:00:00') - 864e5);
    return d.toISOString().slice(0, 10);
  }
  d.setMonth(d.getMonth() - (period === '6m' ? 6 : 12));
  return d.toISOString().slice(0, 10);
}

/**
 * Balance of all the livrets day by day, rebuilt backwards from today's balances and the recorded moves
 * (a move dated after a day was not in the balance that day). One point at the start, one per move date, one today.
 */
export function savingsCurve(accounts: SavingsAccount[], deposits: SavingsDeposit[], from: string, today: string) {
  const ids = new Set(accounts.map((a) => a.id));
  const moves = deposits.filter((d) => ids.has(d.accountId) && d.date <= today);
  const now = accounts.reduce((s, a) => s + a.balance, 0);
  const at = (day: string) => Math.max(0, now - moves.filter((d) => d.date > day).reduce((s, d) => s + d.amount, 0));
  const days = [...new Set([from, ...moves.map((d) => d.date).filter((d) => d > from), today])].sort();
  return days.map((date) => ({ date, value: Math.round(at(date) * 100) / 100 }));
}

/** The biggest move of the period (at least 500 €), to point at the jump it makes on the curve. */
export function biggestMove(deposits: SavingsDeposit[], from: string, today: string) {
  let best: SavingsDeposit | null = null;
  for (const d of deposits) {
    if (d.date <= from || d.date > today || d.interest) continue;
    if (!best || Math.abs(d.amount) > Math.abs(best.amount)) best = d;
  }
  return best && Math.abs(best.amount) >= 500 ? best : null;
}

/** Put aside in the year (deposits minus withdrawals, interest left out). */
export const paidInYear = (deposits: SavingsDeposit[], year: number) =>
  deposits.filter((d) => !d.interest && d.date.startsWith(String(year))).reduce((s, d) => s + d.amount, 0);
