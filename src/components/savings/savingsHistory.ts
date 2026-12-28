import type { CurvePeriod } from '@/chartDates';
import { periodStart } from '@/dailyPerformance';
import type { SavingsAccount, SavingsDeposit } from '@/types';

/** Start of the period (ISO date); for « all », the day before the first recorded move, so that this move is in the change. */
export function savingsFrom(period: CurvePeriod, today: string, deposits: SavingsDeposit[]): string {
  if (period === 'all') {
    const first = deposits.reduce((m, x) => (x.date < m ? x.date : m), today);
    if (!deposits.length) return today;
    return new Date(Date.parse(`${first}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
  }
  return periodStart(today, period)!;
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

/** The same balances with one point a month: the last day of each month, then today. The first one is the start of the period. */
export function monthlyCurve(accounts: SavingsAccount[], deposits: SavingsDeposit[], from: string, today: string) {
  const days = savingsCurve(accounts, deposits, from, today), out = [days[0]];
  const d = new Date(`${from.slice(0, 7)}-01T12:00:00Z`);
  for (;;) {
    d.setUTCMonth(d.getUTCMonth() + 1, 0);
    const end = d.toISOString().slice(0, 10);
    if (end >= today) break;
    if (end > from) out.push({ date: end, value: days.filter((x) => x.date <= end).at(-1)!.value });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  if (today > from) out.push(days[days.length - 1]);
  // A start a few days before the end of its month would put two points side by side: the month's one says it all.
  return out.length > 2 && Date.parse(out[1].date) - Date.parse(out[0].date) < 10 * 864e5 && out[1].value === out[0].value ? out.slice(1) : out;
}

/** Put aside per month over the period (deposits minus withdrawals, interest left out), from its first move on. Null with less than 2 months. */
export function paidPerMonth(deposits: SavingsDeposit[], from: string, today: string): number | null {
  const paid = deposits.filter((d) => !d.interest && d.date > from && d.date <= today);
  if (!paid.length) return null;
  // Moves older than the period: the whole period counts, even if nothing was paid at its start.
  const start = deposits.some((d) => !d.interest && d.date <= from) ? from : paid.reduce((m, d) => (d.date < m ? d.date : m), today);
  const months = (Date.parse(today) - Date.parse(start)) / 864e5 / 30.44;
  return months < 2 ? null : paid.reduce((s, d) => s + d.amount, 0) / months;
}

/** Put aside in the year (deposits minus withdrawals, interest left out). */
export const paidInYear = (deposits: SavingsDeposit[], year: number) =>
  deposits.filter((d) => !d.interest && d.date.startsWith(String(year))).reduce((s, d) => s + d.amount, 0);
